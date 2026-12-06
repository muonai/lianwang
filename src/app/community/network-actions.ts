"use server";
import { getTr } from "@/i18n/server";
// Actions taken from the global community. Reading and taking part across
// chapters goes through the database doorways in db/schema/0003_sharing.sql; only
// announcements are written here directly, in the network home's own chapter.
import { redirect } from "@/lib/action";
import { db, withContext, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { safeNext, withQuery } from "@/lib/guard";
import { isUuid } from "@/lib/community";
import { notifyReply } from "@/lib/notify";
import { getHost, listChapters, urlOn } from "@/lib/tenant";
import { networkViewer } from "./member";

type Net = { chapterId: string; personId: string; isPlatformAdmin: boolean };

async function asNetworkMember<T>(fn: (tx: Tx, n: Net) => Promise<T>): Promise<T> {
  const net = await networkViewer();
  if (!net) redirect("/community");
  return withContext({ chapterId: net.chapter.id, personId: net.person.id }, (tx) =>
    fn(tx, { chapterId: net.chapter.id, personId: net.person.id, isPlatformAdmin: net.isPlatformAdmin }),
  );
}

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
const backOf = (form: FormData) => safeNext(String(form.get("back") ?? ""), "/community");

export async function networkReplyAction(form: FormData) {
  const tr = await getTr();
  const topic = text(form, "topic", 40);
  const event = text(form, "event", 40);
  const body = text(form, "body", 3000);
  const back = backOf(form);
  if ((!isUuid(topic) && !isUuid(event)) || !body) redirect(withQuery(back, { error: tr("community.write_a_reply_first") }));
  const ok = await asNetworkMember(async (tx) => {
    try {
      await tx.savepoint((sp) => sp`select network_reply(${isUuid(topic) ? topic : null}, ${isUuid(topic) ? null : event}, ${body})`);
      return true;
    } catch {
      return false; // no longer shared with all chapters, or deleted
    }
  });
  if (ok) {
    const net = await networkViewer();
    if (net) {
      await notifyReply({
        chapterId: net.chapter.id, personId: net.person.id, replierName: net.person.name,
        on: isUuid(topic) ? { topicId: topic } : { eventId: event }, globalOrigin: urlOn(await getHost(), "").replace(/\/$/, ""),
      });
    }
  }
  redirect(withQuery(back, ok ? {} : { error: tr("community.this_is_no_longer_shared_with_everyone") }));
}

export async function networkDeleteReplyAction(form: FormData) {
  const id = text(form, "id", 40);
  if (isUuid(id)) await asNetworkMember((tx) => tx`select network_delete_reply(${id})`);
  redirect(backOf(form));
}

export async function networkToggleAttendAction(form: FormData) {
  const event = text(form, "event", 40);
  if (isUuid(event)) {
    await asNetworkMember(async (tx) => {
      await tx.savepoint((sp) => sp`select network_toggle_attend(${event})`).catch(() => null);
    });
  }
  redirect(backOf(form));
}

/** Forward to my chapter: forwards a shared post or event into one of the member's own chapters. */
export async function forwardAction(form: FormData) {
  const tr = await getTr();
  const topic = text(form, "topic", 40);
  const event = text(form, "event", 40);
  const chapter = text(form, "chapter", 40);
  const back = backOf(form);
  if ((!isUuid(topic) && !isUuid(event)) || !isUuid(chapter)) redirect(back);
  const ok = await asNetworkMember(async (tx) => {
    try {
      await tx.savepoint((sp) => sp`select network_forward(${isUuid(topic) ? topic : null}, ${isUuid(topic) ? null : event}, ${chapter}, ${text(form, "comment", 1000)})`);
      return true;
    } catch {
      return false;
    }
  });
  redirect(withQuery(back, ok ? { notice: tr("community.forwarded_to_your_chapter_s_forum_where") } : { error: tr("community.could_not_forward_you_are_not_a") }));
}

/** A platform admin takes a post out of the global community. It stays in its home chapter. */
export async function narrowTopicAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  if (isUuid(id)) {
    await asNetworkMember(async (tx, n) => {
      if (n.isPlatformAdmin) await tx`select network_narrow_topic(${id})`;
    });
  }
  redirect(withQuery("/community", { notice: tr("community.removed_from_the_global_community_the_post") }));
}

/** Announcements: platform admins only, and sparingly. Shown at the top of every chapter's feed. */
export async function createAnnouncementAction(form: FormData) {
  const tr = await getTr();
  const title = text(form, "title", 100);
  const body = text(form, "body", 5000);
  const back = "/community/s/announcements";
  if (!title || !body) redirect(withQuery(back, { error: tr("community.add_a_title_and_some_text") }));
  await asNetworkMember(async (tx, n) => {
    if (!n.isPlatformAdmin) return;
    await tx`insert into topics (chapter_id, space_id, author_id, title, body_md, audience)
             select ${n.chapterId}, s.id, ${n.personId}, ${title}, ${body}, 'network'
             from spaces s where s.chapter_id = ${n.chapterId} and s.slug = 'announcements'`;
    await audit(tx, { chapterId: n.chapterId, actorId: n.personId, actorKind: "platform", action: "announcement.created", target: title });
  });
  redirect(withQuery(back, { notice: tr("community.announcement_published_it_will_show_at_the") }));
}

export async function deleteAnnouncementAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  if (isUuid(id)) {
    await asNetworkMember(async (tx, n) => {
      if (!n.isPlatformAdmin) return;
      await tx`update topics set deleted_at = now() where chapter_id = ${n.chapterId} and id = ${id}`;
      await audit(tx, { chapterId: n.chapterId, actorId: n.personId, actorKind: "platform", action: "announcement.deleted", target: id });
    });
  }
  redirect(withQuery("/community/s/announcements", { notice: tr("community.announcement_deleted") }));
}

/** Which chapters' shared posts and events this person sees in the global community. */
export async function saveFollowAction(form: FormData) {
  const tr = await getTr();
  const net = await networkViewer();
  if (!net) redirect("/community");
  const back = backOf(form);
  const chapters = (await listChapters()).filter((c) => c.kind === "chapter").map((c) => c.id);
  const show = new Set(form.getAll("show").map(String));
  const hidden = chapters.filter((id) => !show.has(id));
  if (chapters.length > 0 && hidden.length === chapters.length) redirect(withQuery(back, { error: tr("community.choose_at_least_one_chapter") }));
  await db()`update persons set hidden_chapters = ${hidden}::uuid[] where id = ${net.person.id}`;
  redirect(withQuery(back, { notice: hidden.length ? tr("community.saved_showing_only_the_chapters_you_chose") : tr("community.saved_showing_all_chapters") }));
}
