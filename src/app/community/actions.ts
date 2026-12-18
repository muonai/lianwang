"use server";
import { getTr } from "@/i18n/server";
import { getForumLabels } from "@/lib/language";
import { redirect } from "@/lib/action";
import { withContext, type Tx } from "@/lib/db";
import { getContext } from "@/lib/auth";
import { can, isChapterAdmin } from "@/lib/access";
import { audit } from "@/lib/audit";
import { safeNext, withQuery } from "@/lib/guard";
import { IMAGE_PATH, MAX_IMAGES, isUuid } from "@/lib/community";
import { invalidateSite } from "@/lib/site";
import { sendEmail } from "@/lib/email";
import { listGroups } from "@/lib/community";
import { timeZoneOr } from "@/lib/timezones";
import { notifyReply } from "@/lib/notify";
import { settleAgentItem } from "@/lib/agent";
import { RESERVED_SLUGS, slugSchema } from "@/lib/slugs";
import { globalUrl } from "./member";

const TOPICS_PER_HOUR = 10;
const REPLIES_PER_HOUR = 60;

type Member = { chapterId: string; personId: string; isAdmin: boolean; actorKind: "admin" | "platform"; muted: boolean };

/** Runs a member's change inside the chapter's context, after checking they belong here. */
async function asMember<T>(fn: (tx: Tx, m: Member) => Promise<T>): Promise<T> {
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect("/signin?next=/community");
  if (!can(ctx.viewer, "community.post")) redirect("/community");
  return withContext({ chapterId: ctx.chapter.id, personId: person.id }, (tx) =>
    fn(tx, {
      chapterId: ctx.chapter.id, personId: person.id, isAdmin: can(ctx.viewer, "community.moderate"),
      // A muted member cannot post, reply or organise events until an admin lifts it.
      muted: Boolean(ctx.viewer.membership?.muted),
      actorKind: isChapterAdmin(ctx.viewer) ? "admin" : "platform",
    }),
  );
}

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
const backOf = (form: FormData, fallback = "/community") => safeNext(String(form.get("back") ?? ""), fallback);

function imagesOf(form: FormData): string[] {
  try {
    const list = JSON.parse(String(form.get("images") ?? "[]"));
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === "string" && IMAGE_PATH.test(v)).slice(0, MAX_IMAGES) : [];
  } catch {
    return [];
  }
}

export async function createTopicAction(form: FormData) {
  const tr = await getTr();
  const back = backOf(form);
  const body = text(form, "body", 5000);
  const title = text(form, "title", 100);
  const slug = text(form, "space", 80);
  const labels = await getForumLabels();
  const result = await asMember(async (tx, m) => {
    const [space] = await tx<{ id: string; with_title: boolean; max_audience: string; admins_only: boolean }[]>`
      select id, with_title, max_audience, admins_only from spaces where chapter_id = ${m.chapterId} and slug = ${slug} and kind = 'posts'`;
    if (m.muted) return tr("community.an_admin_has_muted_you_in_this");
    if (!space || (space.admins_only && !m.isAdmin)) return tr("community.that_space_does_not_exist");
    // A post can be narrower than its space, never wider.
    const audience = space.max_audience === "network" && form.get("audience") !== "chapter" ? "network" : "chapter";
    if (!body || (space.with_title && !title)) return slug === "groups" ? tr("community.add_a_group_name_and_a_description") : space.with_title ? tr("community.add_a_title_and_some_text") : tr("community.write_something_first");
    const [{ n }] = await tx<{ n: number }[]>`
      select count(*)::int as n from topics where chapter_id = ${m.chapterId} and author_id = ${m.personId} and created_at > now() - interval '1 hour'`;
    if (n >= TOPICS_PER_HOUR) return tr("community.you_are_posting_too_often_try_again");
    const label = labels.some((l) => l.code === form.get("label")) ? String(form.get("label")) : null;
    // Only a forum post can belong to a group. The database checks the group is one of this chapter's.
    const group = slug === "forum" && isUuid(text(form, "group", 40)) ? text(form, "group", 40) : null;
    if (group && !(await listGroups(tx, m.chapterId)).some((g) => g.id === group)) return tr("community.this_group_has_ended_and_takes_no");
    await tx`insert into topics (chapter_id, space_id, author_id, title, body_md, images, audience, label, group_id)
             values (${m.chapterId}, ${space.id}, ${m.personId}, ${space.with_title ? title : ""}, ${body}, ${tx.json(imagesOf(form) as never)}, ${audience}, ${label}, ${group})`;
    await settleAgentItem(tx, m, form.get("agent_item"));
    return null;
  });
  redirect(withQuery(back, result ? { error: result } : { notice: slug === "groups" ? tr("community.group_created_you_can_now_post_in") : tr("community.posted") }));
}

/**
 * The author changes their post: title, text and pictures. A group's page can also
 * be changed by the chapter's admins, since a group outlives whoever started it;
 * that is written to the audit log.
 */
export async function updateTopicAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  const body = text(form, "body", 5000);
  const title = text(form, "title", 100);
  const back = `/community/t/${id}`;
  if (!isUuid(id)) redirect("/community");
  const images = form.getAll("image").map(String).filter((v) => IMAGE_PATH.test(v)).slice(0, MAX_IMAGES);
  const saved = await asMember(async (tx, m) => {
    const [row] = await tx<{ author_id: string; is_group: boolean }[]>`
      update topics t set body_md = ${body}, title = case when t.title = '' then '' else ${title || tr("community.untitled")} end,
                          images = ${tx.json(images as never)}, updated_at = now()
      from spaces s
      where s.id = t.space_id and t.chapter_id = ${m.chapterId} and t.id = ${id} and t.deleted_at is null
        and (t.author_id = ${m.personId} or (${m.isAdmin} and s.slug = 'groups'))
        -- a forward may have no words of its own; any other post needs some
        and (${body} <> '' or t.source_topic_id is not null or t.source_event_id is not null)
      returning t.author_id, s.slug = 'groups' as is_group`;
    if (row && row.author_id !== m.personId) {
      await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: "group.edited", target: id });
    }
    return row;
  });
  redirect(withQuery(back, saved ? { notice: saved.is_group ? tr("community.group_details_saved") : tr("common.saved") } : { error: tr("community.that_could_not_be_saved") }));
}

/** Authors delete their own posts; admins can delete any, and that is written to the audit log. */
export async function deleteTopicAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  if (!isUuid(id)) redirect("/community");
  await asMember(async (tx, m) => {
    const [row] = await tx<{ author_id: string }[]>`
      update topics set deleted_at = now()
      where chapter_id = ${m.chapterId} and id = ${id} and deleted_at is null and (author_id = ${m.personId} or ${m.isAdmin})
      returning author_id`;
    if (row && row.author_id !== m.personId) {
      await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: "topic.deleted", target: id });
    }
  });
  redirect(withQuery(backOf(form), { notice: tr("community.post_deleted") }));
}

export async function pinTopicAction(form: FormData) {
  const id = text(form, "id", 40);
  if (!isUuid(id)) redirect("/community");
  await asMember(async (tx, m) => {
    if (!m.isAdmin) return;
    await tx`update topics set pinned = not pinned where chapter_id = ${m.chapterId} and id = ${id}`;
    await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: "topic.pin_toggled", target: id });
  });
  redirect(`/community/t/${id}`);
}

/**
 * Changes who can see and reply to a post. The author can switch either way
 * within what the space allows; a chapter admin can narrow any post to this chapter.
 */
export async function setAudienceAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  const to = form.get("audience") === "network" ? "network" : "chapter";
  if (!isUuid(id)) redirect("/community");
  const done = await asMember(async (tx, m) => {
    const [row] = await tx<{ author_id: string }[]>`
      update topics t set audience = ${to}
      where t.chapter_id = ${m.chapterId} and t.id = ${id} and t.deleted_at is null
        -- The author switches either way. An admin can narrow any post, and can also widen a group.
        and (t.author_id = ${m.personId} or (${m.isAdmin} and (${to} = 'chapter'
             or exists (select 1 from spaces s where s.id = t.space_id and s.slug = 'groups'))))
        and (${to} = 'chapter' or exists (select 1 from spaces s where s.id = t.space_id and s.max_audience = 'network'))
      returning author_id`;
    if (row && row.author_id !== m.personId) {
      await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: to === "chapter" ? "topic.narrowed" : "group.widened", target: id });
    }
    return Boolean(row);
  });
  redirect(withQuery(`/community/t/${id}`, done ? { notice: to === "network" ? tr("community.everyone_in_every_chapter_can_now_see") : tr("community.only_members_of_this_chapter_can_now") } : { error: tr("community.that_could_not_be_changed") }));
}

/** Resolved: the author (or an admin) marks a question or listing as done. */
/** An admin marks a photo from a post as one of the site's own pictures, so it can be used on public pages. */
export async function addToLibraryAction(form: FormData) {
  const tr = await getTr();
  const id = /\/files\/([0-9a-f-]{36})\./i.exec(String(form.get("src") ?? ""))?.[1];
  const ctx = await getContext();
  if (!ctx || !can(ctx.viewer, "content.edit")) redirect("/community/photos");
  const done = id
    ? await asMember(async (tx, m) => {
        const [row] = await tx`update assets set in_library = true where chapter_id = ${m.chapterId} and id = ${id} returning id`;
        if (row) await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: "picture.added_to_library", target: id });
        return Boolean(row);
      })
    : false;
  redirect(withQuery("/community/photos", done ? { notice: tr("community.added_to_the_picture_library_copy_its") } : { error: tr("community.this_photo_was_not_uploaded_in_this") }));
}

export async function toggleResolvedAction(form: FormData) {
  const id = text(form, "id", 40);
  if (!isUuid(id)) redirect("/community");
  await asMember(async (tx, m) => {
    await tx`update topics set resolved_at = case when resolved_at is null then now() end
             where chapter_id = ${m.chapterId} and id = ${id} and deleted_at is null and (author_id = ${m.personId} or ${m.isAdmin})`;
  });
  redirect(`/community/t/${id}`);
}

export async function createReplyAction(form: FormData) {
  const tr = await getTr();
  const topicId = text(form, "topic", 40);
  const eventId = text(form, "event", 40);
  const body = text(form, "body", 3000);
  const back = backOf(form);
  if ((!isUuid(topicId) && !isUuid(eventId)) || !body) redirect(withQuery(back, { error: tr("community.write_a_reply_first") }));
  const error = await asMember(async (tx, m) => {
    const [{ n }] = await tx<{ n: number }[]>`
      select count(*)::int as n from replies where chapter_id = ${m.chapterId} and author_id = ${m.personId} and created_at > now() - interval '1 hour'`;
    if (m.muted) return tr("community.an_admin_has_muted_you_in_this");
    if (n >= REPLIES_PER_HOUR) return tr("community.you_are_replying_too_often_try_again");
    if (isUuid(topicId)) {
      const [t] = await tx`update topics set last_activity_at = now() where chapter_id = ${m.chapterId} and id = ${topicId} and deleted_at is null returning id`;
      if (!t) return tr("community.that_post_no_longer_exists");
      await tx`insert into replies (chapter_id, topic_id, author_id, body_md) values (${m.chapterId}, ${topicId}, ${m.personId}, ${body})`;
    } else {
      const [e] = await tx`select id from events where chapter_id = ${m.chapterId} and id = ${eventId}`;
      if (!e) return tr("community.that_event_no_longer_exists");
      await tx`insert into replies (chapter_id, event_id, author_id, body_md) values (${m.chapterId}, ${eventId}, ${m.personId}, ${body})`;
    }
    await settleAgentItem(tx, m, form.get("agent_item"));
    return null;
  });
  if (!error) {
    const ctx = await getContext();
    const person = ctx?.session?.person;
    if (ctx && person) {
      await notifyReply({
        chapterId: ctx.chapter.id, personId: person.id, replierName: person.name,
        on: isUuid(topicId) ? { topicId } : { eventId }, globalOrigin: await globalUrl(""),
      });
    }
  }
  redirect(withQuery(back, error ? { error } : {}));
}

export async function deleteReplyAction(form: FormData) {
  const id = text(form, "id", 40);
  if (!isUuid(id)) redirect("/community");
  await asMember(async (tx, m) => {
    const [row] = await tx<{ author_id: string }[]>`
      update replies set deleted_at = now()
      where chapter_id = ${m.chapterId} and id = ${id} and deleted_at is null and (author_id = ${m.personId} or ${m.isAdmin})
      returning author_id`;
    if (row && row.author_id !== m.personId) {
      await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: "reply.deleted", target: id });
    }
  });
  redirect(backOf(form));
}

/** I'm going: a social signal among members. Registration itself stays wherever the sign-up link leads. */
export async function toggleAttendAction(form: FormData) {
  const eventId = text(form, "event", 40);
  if (!isUuid(eventId)) redirect("/community");
  await asMember(async (tx, m) => {
    await settleAgentItem(tx, m, form.get("agent_item"));
    const adding = Boolean(form.get("agent_item"));
    const [gone] = adding ? [] : await tx`delete from event_attendees where chapter_id = ${m.chapterId} and event_id = ${eventId} and person_id = ${m.personId} returning event_id`;
    if (gone) return;
    const [e] = await tx`select id from events where chapter_id = ${m.chapterId} and id = ${eventId}`;
    if (e) await tx`insert into event_attendees (chapter_id, event_id, person_id) values (${m.chapterId}, ${eventId}, ${m.personId}) on conflict do nothing`;
  });
  redirect(backOf(form));
}

// ---------- events: any member can organise one ----------

function eventFields(form: FormData, isAdmin: boolean, chapterZone: string) {
  const local = text(form, "starts_at", 20);
  const luma = text(form, "luma_url", 600);
  const wanted = String(form.get("visibility"));
  return {
    title: text(form, "title", 120),
    // The time is typed as wall-clock time in the zone chosen on the form.
    zone: timeZoneOr(form.get("timezone"), chapterZone),
    local: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? local : null,
    location: text(form, "location", 200),
    luma: /^https?:\/\/[^\s]+$/i.test(luma) ? luma : null,
    summary: text(form, "summary", 500),
    details: text(form, "details_md", 10000),
    cover: IMAGE_PATH.test(text(form, "cover_url", 200)) ? text(form, "cover_url", 200) : null,
    // Putting an event on the public site is the chapter's call, so only its admins can.
    visibility: wanted === "members" ? "members" : wanted === "public" && isAdmin ? "public" : "network",
  };
}

export async function createEventAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const f = eventFields(form, Boolean(ctx && can(ctx.viewer, "community.moderate")), timeZoneOr(ctx?.chapter.settings.timezone));
  if (!f.title || !f.local) redirect(withQuery("/community/e/new", { error: tr("community.add_a_name_and_a_time") }));
  const id = await asMember(async (tx, m) => {
    if (m.muted) return null;
    const [row] = await tx<{ id: string }[]>`
      insert into events (chapter_id, title, starts_at, timezone, location, luma_url, summary, details_md, visibility, created_by, cover_url)
      values (${m.chapterId}, ${f.title}, (${f.local}::text::timestamp at time zone ${f.zone}), ${f.zone}, ${f.location}, ${f.luma},
              ${f.summary}, ${f.details}, ${f.visibility}, ${m.personId}, ${f.cover})
      returning id`;
    // The organiser is going, naturally.
    await tx`insert into event_attendees (chapter_id, event_id, person_id) values (${m.chapterId}, ${row.id}, ${m.personId})`;
    await settleAgentItem(tx, m, form.get("agent_item"));
    return row.id;
  });
  if (!id) redirect(withQuery("/community/e/new", { error: tr("community.an_admin_has_muted_you_in_this") }));
  invalidateSite((await getContext())!.chapter.id);
  redirect(withQuery(`/community/e/${id}`, { notice: tr("community.event_published_share_it") }));
}

export async function updateEventAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  if (!isUuid(id)) redirect("/community");
  const ctx = await getContext();
  const f = eventFields(form, Boolean(ctx && can(ctx.viewer, "community.moderate")), timeZoneOr(ctx?.chapter.settings.timezone));
  if (!f.title || !f.local) redirect(withQuery(`/community/e/${id}`, { edit: "1", error: tr("community.add_a_name_and_a_time") }));
  await asMember(async (tx, m) => {
    await tx`update events set title = ${f.title}, starts_at = (${f.local}::text::timestamp at time zone ${f.zone}), timezone = ${f.zone},
               location = ${f.location}, luma_url = ${f.luma}, summary = ${f.summary}, details_md = ${f.details}, visibility = ${f.visibility}, cover_url = ${f.cover}
             where chapter_id = ${m.chapterId} and id = ${id} and (created_by = ${m.personId} or ${m.isAdmin})`;
  });
  invalidateSite(ctx!.chapter.id);
  redirect(withQuery(`/community/e/${id}`, { notice: tr("common.saved") }));
}

/** The organiser cancels their own event; an admin can remove any, and that is logged. */
export async function deleteEventAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  if (!isUuid(id)) redirect("/community");
  await asMember(async (tx, m) => {
    const [row] = await tx<{ created_by: string | null; title: string }[]>`
      delete from events where chapter_id = ${m.chapterId} and id = ${id} and (created_by = ${m.personId} or ${m.isAdmin})
      returning created_by, title`;
    if (row && row.created_by !== m.personId) {
      await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: "event.deleted", target: row.title });
    }
  });
  invalidateSite((await getContext())!.chapter.id);
  redirect(withQuery("/community/s/events", { notice: tr("community.event_cancelled") }));
}

/**
 * Apply to join for someone who is already a member of another chapter. They do not
 * need to prove they belong again, but this chapter's admins decide.
 * (An invitation from a member of this chapter still admits them at once.)
 */
export async function requestJoinAction() {
  const tr = await getTr();
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect("/signin?next=/community");
  if (ctx.chapter.kind !== "chapter" || !ctx.viewer.isActiveMemberAnywhere || ctx.viewer.membership) redirect("/community");
  await withContext({ chapterId: ctx.chapter.id, personId: person.id }, async (tx) => {
    await tx`insert into memberships (chapter_id, person_id, role, status) values (${ctx.chapter.id}, ${person.id}, 'member', 'pending')
             on conflict (chapter_id, person_id) do nothing`;
    await audit(tx, { chapterId: ctx.chapter.id, actorId: person.id, actorKind: "member", action: "member.join_requested", target: person.id });
  });
  const to = ctx.chapter.settings.contactEmail;
  if (to) {
    await sendEmail({
      to,
      subject: tr("community.applied_to_join", [person.name, ctx.chapter.name]),
      text: tr("community.is_already_a_member_of_another_chapter", [person.name, ctx.chapter.name]),
    }).catch(() => {});
  }
  redirect(withQuery("/community", { notice: tr("community.application_submitted_you_will_get_in_once") }));
}

/** Admins rename a space and, for a page space, edit what it says. */
export async function saveSpaceAction(form: FormData) {
  const tr = await getTr();
  const slug = text(form, "slug", 80);
  const name = text(form, "name", 20);
  const back = `/community/s/${slug}`;
  if (!name) redirect(withQuery(back, { edit: "1", error: tr("community.a_name_is_required") }));
  await asMember(async (tx, m) => {
    if (!m.isAdmin) return;
    await tx`update spaces set name = ${name}, body_md = case when kind in ('page', 'posts') then ${text(form, "body", 20000)} else body_md end
             where chapter_id = ${m.chapterId} and slug = ${slug}`;
    await audit(tx, { chapterId: m.chapterId, actorId: m.personId, actorKind: m.actorKind, action: "space.saved", target: slug });
  });
  redirect(withQuery(back, { notice: tr("common.saved") }));
}

// ---------- what a person's AI agent prepared ----------

export async function discardAgentItemAction(form: FormData) {
  const tr = await getTr();
  await asMember(async (tx, m) => {
    await tx`update agent_items set status = 'discarded', decided_at = now()
             where chapter_id = ${m.chapterId} and person_id = ${m.personId} and id = ${text(form, "id", 40)} and status = 'waiting'`;
  });
  redirect(withQuery("/community/waiting", { notice: tr("community.discarded") }));
}

/**
 * Opens a page or news item an admin's agent prepared in the ordinary editor, where the
 * admin previews and saves it. A new one is first created empty, as a draft nobody sees.
 */
export async function openPreparedAction(form: FormData) {
  const tr = await getTr();
  const id = text(form, "id", 40);
  const ctx = await getContext();
  if (!ctx || !can(ctx.viewer, "content.edit")) redirect("/community/waiting");
  const to = await asMember(async (tx, m) => {
    const [item] = await tx<{ kind: string; payload: Record<string, string> }[]>`
      select kind, payload from agent_items where chapter_id = ${m.chapterId} and person_id = ${m.personId} and id = ${id} and status = 'waiting' and kind in ('page', 'news')`;
    if (!item) return null;
    const p = item.payload;
    if (item.kind === "news") {
      const target = p.id || (await tx<{ id: string }[]>`
        insert into posts (chapter_id, title, summary, published_at) values (${m.chapterId}, ${p.title}, ${p.summary ?? ""}, 'infinity') returning id`)[0].id;
      return `/admin/posts/${target}?from=${id}`;
    }
    if (p.id) return `/admin/pages/${p.id}?from=${id}`;
    const wanted = slugSchema.safeParse(p.slug);
    const base = wanted.success && !RESERVED_SLUGS.has(wanted.data.toLowerCase()) ? wanted.data : `page-${id.slice(0, 6)}`;
    const [taken] = await tx`select 1 from pages where chapter_id = ${m.chapterId} and slug = ${base}`;
    const [row] = await tx<{ id: string }[]>`
      insert into pages (chapter_id, slug, title, status, show_in_nav, nav_order, updated_by)
      values (${m.chapterId}, ${taken ? `${base}-${id.slice(0, 6)}` : base}, ${p.title}, 'draft', false,
              (select coalesce(max(nav_order), 0) + 1 from pages where chapter_id = ${m.chapterId}), ${m.personId})
      returning id`;
    // From now on the item points at the page it made, so opening it again does not make another.
    await tx`update agent_items set payload = payload || ${tx.json({ id: row.id } as never)} where id = ${id}`;
    return `/admin/pages/${row.id}?from=${id}`;
  });
  redirect(to ?? withQuery("/community/waiting", { error: tr("community.this_item_has_already_been_dealt_with") }));
}
