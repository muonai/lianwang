// Read-side queries for the community. Every function takes a transaction that is
// already inside the chapter's context (see withContext in db.ts).
import type { Tx } from "./db";
import type { Audience, SpaceKind } from "./spaces";
import { zoneName } from "./timezones";
import { lang, locale, tr } from "@/i18n";

export type Space = {
  id: string; slug: string; name: string; kind: SpaceKind; group_label: string; with_title: boolean; body_md: string;
  max_audience: Audience; default_audience: Audience; admins_only: boolean;
};

export type TopicCard = {
  id: string; title: string; body_md: string; images: string[]; pinned: boolean;
  created_at: Date; updated_at: Date; last_activity_at: Date;
  author_id: string; author_name: string; space_slug: string; space_name: string; reply_count: number;
  audience: Audience;
  label: string | null; resolved_at: Date | null;
  /** The interest group this post belongs to: the id and title of the group's introduction post. */
  group_id?: string | null; group_title?: string | null;
  /** For a group's introduction post inside its chapter: how many posts the group has. */
  group_posts?: number;
  /** Set when the post is read through the global community: the chapter it belongs to. */
  chapter_id?: string; chapter_name?: string;
  /** A forward points at a post or event another chapter shared. */
  source_topic_id?: string | null; source_event_id?: string | null;
  /** The original, when it is still shared with all chapters. Filled in by attachSources(). */
  source?: { topic?: TopicCard; event?: EventCard } | null;
};

export type EventCard = {
  id: string; title: string; starts_at: Date; location: string; luma_url: string | null; summary: string;
  details_md: string; visibility: "public" | "network" | "members"; created_at: Date;
  going_count: number; going: boolean; going_names: string[]; reply_count: number;
  organizer_id: string | null; organizer_name: string | null; cover_url: string | null; timezone: string;
  chapter_id?: string; chapter_name?: string;
};

export type ReplyRow = { id: string; body_md: string; created_at: Date; author_id: string; author_name: string };
export type MemberBrief = { id: string; name: string; admission_year: number | null; major: string | null };

export const MAX_IMAGES = 4;
export const IMAGE_PATH = /^\/files\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/;
const UUID = /^[0-9a-f-]{36}$/i;
export const isUuid = (v: string) => UUID.test(v);

export async function listSpaces(tx: Tx, chapterId: string): Promise<Space[]> {
  return [...(await tx<Space[]>`
    select id, slug, name, kind, group_label, with_title, body_md, max_audience, default_audience, admins_only from spaces
    where chapter_id = ${chapterId} order by sort_order, name`)];
}

/** Turns what someone typed into a safe ILIKE pattern, or null for no search. */
export function likePattern(q: string | undefined): string | null {
  const t = (q ?? "").trim().slice(0, 60);
  return t ? `%${t.replace(/[%_\\]/g, "\\$&")}%` : null;
}

export async function listTopics(tx: Tx, chapterId: string, opts: { spaceId?: string; limit?: number; label?: string | null; q?: string | null; groupId?: string } = {}): Promise<TopicCard[]> {
  return [...(await tx<TopicCard[]>`
    select t.id, t.title, t.body_md, t.images, t.pinned, t.created_at, t.updated_at, t.last_activity_at,
           t.author_id, p.name as author_name, s.slug as space_slug, s.name as space_name,
           (select count(*)::int from replies r where r.topic_id = t.id and r.deleted_at is null) as reply_count, t.audience,
           t.source_topic_id, t.source_event_id, t.label, t.resolved_at, g.id as group_id, g.title as group_title,
           (select count(*)::int from topics x where x.group_id = t.id and x.deleted_at is null) as group_posts
    from topics t join persons p on p.id = t.author_id join spaces s on s.id = t.space_id
    left join topics g on g.id = t.group_id and g.deleted_at is null
    where t.chapter_id = ${chapterId} and t.deleted_at is null
      and (${opts.spaceId ?? null}::uuid is null or t.space_id = ${opts.spaceId ?? null})
      and (${opts.label ?? null}::text is null or t.label = ${opts.label ?? null})
      and (${opts.groupId ?? null}::uuid is null or t.group_id = ${opts.groupId ?? null})
      and (${opts.q ?? null}::text is null or t.title ilike ${opts.q ?? null} or t.body_md ilike ${opts.q ?? null})
    order by t.pinned desc, t.last_activity_at desc limit ${opts.limit ?? 30}`)];
}

/** Groups that can still be posted in: introduction posts in interest groups that are not ended. */
export async function listGroups(tx: Tx, chapterId: string): Promise<{ id: string; title: string }[]> {
  return [...(await tx<{ id: string; title: string }[]>`
    select t.id, t.title from topics t join spaces s on s.id = t.space_id
    where t.chapter_id = ${chapterId} and s.slug = 'groups' and t.deleted_at is null and t.resolved_at is null and t.title <> ''
    order by t.last_activity_at desc limit 100`)];
}

export async function getTopic(tx: Tx, chapterId: string, id: string): Promise<TopicCard | null> {
  if (!isUuid(id)) return null;
  const [row] = await tx<TopicCard[]>`
    select t.id, t.title, t.body_md, t.images, t.pinned, t.created_at, t.updated_at, t.last_activity_at,
           t.author_id, p.name as author_name, s.slug as space_slug, s.name as space_name,
           (select count(*)::int from replies r where r.topic_id = t.id and r.deleted_at is null) as reply_count, t.audience,
           t.source_topic_id, t.source_event_id, t.label, t.resolved_at, g.id as group_id, g.title as group_title,
           (select count(*)::int from topics x where x.group_id = t.id and x.deleted_at is null) as group_posts
    from topics t join persons p on p.id = t.author_id join spaces s on s.id = t.space_id
    left join topics g on g.id = t.group_id and g.deleted_at is null
    where t.chapter_id = ${chapterId} and t.id = ${id} and t.deleted_at is null`;
  return row ?? null;
}

export async function listReplies(tx: Tx, chapterId: string, on: { topicId: string } | { eventId: string }): Promise<ReplyRow[]> {
  const topicId = "topicId" in on ? on.topicId : null;
  const eventId = "eventId" in on ? on.eventId : null;
  return [...(await tx<ReplyRow[]>`
    select r.id, r.body_md, r.created_at, r.author_id, p.name as author_name
    from replies r join persons p on p.id = r.author_id
    where r.chapter_id = ${chapterId} and r.deleted_at is null
      and ((${topicId}::uuid is not null and r.topic_id = ${topicId}) or (${eventId}::uuid is not null and r.event_id = ${eventId}))
    order by r.created_at`)];
}

/** Events as members see them: public and members-only, with who is going. */
export async function listEvents(tx: Tx, chapterId: string, personId: string, opts: { upcoming?: boolean; id?: string; limit?: number } = {}): Promise<EventCard[]> {
  return [...(await tx<EventCard[]>`
    select e.id, e.title, e.starts_at, e.location, e.luma_url, e.summary, e.details_md, e.visibility, e.created_at,
           (select count(*)::int from event_attendees a where a.event_id = e.id) as going_count,
           exists (select 1 from event_attendees a where a.event_id = e.id and a.person_id = ${personId}) as going,
           array(select p.name from event_attendees a join persons p on p.id = a.person_id
                 where a.event_id = e.id order by a.created_at limit 30) as going_names,
           (select count(*)::int from replies r where r.event_id = e.id and r.deleted_at is null) as reply_count,
           e.created_by as organizer_id, o.name as organizer_name, e.cover_url, e.timezone
    from events e left join persons o on o.id = e.created_by
    where e.chapter_id = ${chapterId}
      and (${opts.id ?? null}::uuid is null or e.id = ${opts.id ?? null})
      and (${opts.upcoming ?? false} = false or e.starts_at > now() - interval '6 hours')
    order by (e.starts_at < now() - interval '6 hours'), abs(extract(epoch from e.starts_at - now()))
    limit ${opts.limit ?? 50}`)];
}

export async function newMembers(tx: Tx, chapterId: string, limit = 5): Promise<MemberBrief[]> {
  return [...(await tx<MemberBrief[]>`
    select p.id, p.name, p.admission_year, p.major from memberships m join persons p on p.id = m.person_id
    where m.chapter_id = ${chapterId} and m.status = 'active' order by m.joined_at desc limit ${limit}`)];
}

// ---------- the global community ----------
// These read through the database doorways in db/schema/0003_sharing.sql, which return
// only what was marked for every chapter, and only to an active member.

export async function networkTopics(tx: Tx, opts: { id?: string; space?: string; exclude?: string[]; chapterId?: string; before?: Date; limit?: number; label?: string | null; q?: string | null; hidden?: string[]; groupId?: string } = {}): Promise<TopicCard[]> {
  return [...(await tx<TopicCard[]>`
    select * from network_topics(${opts.id ?? null}, ${opts.space ?? null}, ${opts.exclude ?? []}, ${opts.chapterId ?? null}, ${opts.before ?? null}, ${opts.limit ?? 30}, ${opts.label ?? null}, ${opts.q ?? null}, ${opts.hidden ?? []}, ${opts.groupId ?? null})`)];
}

export async function networkEvents(tx: Tx, opts: { id?: string; chapterId?: string; upcoming?: boolean; hidden?: string[] } = {}): Promise<EventCard[]> {
  return [...(await tx<EventCard[]>`select * from network_events(${opts.id ?? null}, ${opts.chapterId ?? null}, ${opts.upcoming ?? false}, ${opts.hidden ?? []})`)];
}

export async function networkReplies(tx: Tx, on: { topicId: string } | { eventId: string }): Promise<ReplyRow[]> {
  return [...(await tx<ReplyRow[]>`
    select * from network_replies(${"topicId" in on ? on.topicId : null}, ${"eventId" in on ? on.eventId : null})`)];
}

/**
 * Loads the original behind each forward, through the same doorways as the
 * global community. A forward whose original was narrowed or deleted gets
 * `source: null`, and the card says it is no longer available.
 */
export async function attachSources(tx: Tx, topics: TopicCard[]): Promise<TopicCard[]> {
  for (const t of topics) {
    if (t.source_topic_id) t.source = { topic: (await networkTopics(tx, { id: t.source_topic_id }))[0] };
    else if (t.source_event_id) t.source = { event: (await networkEvents(tx, { id: t.source_event_id }))[0] };
    if (t.source && !t.source.topic && !t.source.event) t.source = null;
  }
  return topics;
}

/** How long a global announcement stays at the top of every chapter's feed. */
export const ANNOUNCEMENT_DAYS = 14;

/** Markdown reduced to plain words, for short previews. */
export function plainText(md: string): string {
  return md
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]+/g, "")
    .replace(/^[ \t]{0,3}(#{1,6}|>|[-+]|\d+\.)[ \t]+/gm, "")
    .trim();
}

export function timeAgo(date: Date, now: Date = new Date()): string {
  const s = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  if (s < 60) return tr("community.just_now");
  if (s < 3600) return tr("community.min_ago", [Math.floor(s / 60)]);
  if (s < 86400) return tr("community.h_ago", [Math.floor(s / 3600)]);
  if (s < 7 * 86400) return tr("community.d_ago", [Math.floor(s / 86400)]);
  return new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeZone: "America/Los_Angeles" }).format(date);
}

/** An event's date and time as local time at the event, with the zone named. */
export function eventDate(d: Date, zone: string) {
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), { timeZone: zone, ...o }).format(d);
  return {
    month: part({ month: "short" }),
    // The number alone: some languages add a word for "day" that the date tile has no room for.
    day: String(Number(new Intl.DateTimeFormat("en-US", { timeZone: zone, day: "numeric" }).format(d))),
    full: `${part({ month: "long", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} ${tr(zoneName(zone))}`,
  };
}

/** The year someone joined the organisation, as a short tag beside their name. {1} is the last two digits, for languages that use them. */
export const shortYear = (year: number) => tr("common.entered", [String(year)]);

/** A short greeting drafted from the profile. The member edits it before posting. */
export function helloDraft(p: { name: string; admission_year: number | null; major: string | null; intro_md: string }): string {
  const year = p.admission_year ? shortYear(p.admission_year) : "";
  const major = p.major ?? "";
  const hello = year && major ? tr("community.hello_named_with_both", [p.name, year, major])
    : year || major ? tr("community.hello_named_with_one", [p.name, year || major])
    : tr("community.hi_everyone_i_m", [p.name]);
  const intro = p.intro_md.trim();
  const closing = tr("community.glad_to_be_here");
  return intro ? tr("community.hello_draft_with_intro", [hello, intro, closing]) : tr("community.hello_draft", [hello, closing]);
}
