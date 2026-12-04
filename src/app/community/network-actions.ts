"use server";
import { getTr } from "@/i18n/server";
// Actions taken from the global community. Reading and taking part across
// chapters goes through the database doorways in db/schema/0003_sharing.sql; only
// announcements are written here directly, in the network home's own chapter.
import { redirect } from "next/navigation";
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
  if ((!isUuid(topic) && !isUuid(event)) || !body) redirect(withQuery(back, { error: tr("请填写回复内容。") }));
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
  redirect(withQuery(back, ok ? {} : { error: tr("这条内容已不再对各地校友开放。") }));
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

/** 转发到本会: forwards a shared post or event into one of the member's own chapters. */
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
  redirect(withQuery(back, ok ? { notice: tr("已转发到本会的论坛，本会成员都能看到。") } : { error: tr("无法转发：您不是该校友会的成员，或内容已不再对各地校友开放。") }));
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
  redirect(withQuery("/community", { notice: tr("已从全球校友社区移出，帖子仍保留在它所属的校友会。") }));
}

/** Announcements: platform admins only, and sparingly. Shown at the top of every chapter's feed. */
export async function createAnnouncementAction(form: FormData) {
  const tr = await getTr();
  const title = text(form, "title", 100);
  const body = text(form, "body", 5000);
  const back = "/community/s/announcements";
  if (!title || !body) redirect(withQuery(back, { error: tr("请填写标题和正文。") }));
  await asNetworkMember(async (tx, n) => {
    if (!n.isPlatformAdmin) return;
    await tx`insert into topics (chapter_id, space_id, author_id, title, body_md, audience)
             select ${n.chapterId}, s.id, ${n.personId}, ${title}, ${body}, 'network'
             from spaces s where s.chapter_id = ${n.chapterId} and s.slug = 'announcements'`;
    await audit(tx, { chapterId: n.chapterId, actorId: n.personId, actorKind: "platform", action: "announcement.created", target: title });
  });
  redirect(withQuery(back, { notice: tr("公告已发布，将在各地校友会的动态顶部显示两周。") }));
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
  redirect(withQuery("/community/s/announcements", { notice: tr("公告已删除。") }));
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
  if (chapters.length > 0 && hidden.length === chapters.length) redirect(withQuery(back, { error: tr("请至少选择一个校友会。") }));
  await db()`update persons set hidden_chapters = ${hidden}::uuid[] where id = ${net.person.id}`;
  redirect(withQuery(back, { notice: hidden.length ? tr("已保存，现在只显示您选择的校友会。") : tr("已保存，现在显示全部校友会。") }));
}
