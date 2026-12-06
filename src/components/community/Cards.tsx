import { Photos } from "./Photos";
export { Photos };
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, rich } from "@/i18n";
/* eslint-disable @next/next/no-img-element */
import type { EventCard, ReplyRow, TopicCard } from "@/lib/community";
import { eventDate, plainText, timeAgo } from "@/lib/community";
import { AUDIENCE_LABEL, labelKey } from "@/lib/spaces";
import { mapUrl } from "@/lib/ics";
import { Avatar, Icon } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { ShareButton } from "./ShareButton";
import { LocalTime } from "@/components/LocalTime";

const PREVIEW_CHARS = 420;

/**
 * Where a card is being shown. In a chapter, member links stay in the chapter
 * and shared posts are shared by their global address, which every member can
 * open. In the global community, each card names the chapter it came from.
 */
export type View = { global: boolean; memberBase: string; globalOrigin: string | null };

type FormAction = (form: FormData) => void | Promise<void>;

export function AudienceBadge({ audience }: { audience: "network" | "chapter" | "public" }) {
  if (audience === "public") return <span className="badge badge-quiet"><Icon name="globe" size={12} />{tr("community.public")}</span>;
  return audience === "network"
    ? <span className="badge badge-quiet" title={tr("common.everyone_in_every_chapter_can_see_and")}><Icon name="globe" size={12} />{tr(AUDIENCE_LABEL.network)}</span>
    : <span className="badge" title={tr("common.only_members_of_this_chapter_can_see")}><Icon name="lock" size={12} />{tr(AUDIENCE_LABEL.chapter)}</span>;
}


export function Byline({ id, name, when, where, memberBase }: { id: string; name: string; when: Date; where?: React.ReactNode; memberBase: string }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar id={id} name={name} />
      <div className="min-w-0 leading-tight">
        <a className="font-semibold" style={{ color: "var(--ink)" }} href={`${memberBase}/${id}`}>{name}</a>
        <div className="muted text-sm">
          {where}{where && " · "}<time dateTime={when.toISOString()}>{timeAgo(when)}</time>
        </div>
      </div>
    </div>
  );
}

/**
 * The original inside a forward: where it came from, what it is, and a link to
 * it in the global community, where the reader can reply or say I'm going.
 */
export function ForwardedFrom({ topic, view }: { topic: TopicCard; view: View }) {
  if (!topic.source_topic_id && !topic.source_event_id) return null;
  const box = "mt-3 rounded-xl border p-4";
  if (!topic.source) {
    return <div className={`${box} muted text-sm`} style={{ borderColor: "var(--line)", background: "var(--wash)" }} data-testid="forwarded">{tr("community.the_original_was_deleted_or_is_no")}</div>;
  }
  const { topic: t, event: e } = topic.source;
  const href = `${view.globalOrigin ?? ""}/community/${t ? `t/${t.id}` : `e/${e!.id}`}`;
  const d = e ? eventDate(e.starts_at, e.timezone) : null;
  return (
    <a href={href} className={`${box} block hover:no-underline`} style={{ borderColor: "var(--line)", background: "var(--wash)", color: "var(--ink)" }} data-testid="forwarded">
      <div className="muted text-sm mb-1">{t ? tr("community.forwarded_from_chapter_by", [t.chapter_name ?? "", t.author_name]) : tr("community.forwarded_from_chapter", [e!.chapter_name ?? ""])}</div>
      {t && (
        <>
          {t.title && <div className="font-bold">{t.title}</div>}
          <p className="text-[0.95rem] whitespace-pre-line">{plainText(t.body_md).length > 160 ? `${plainText(t.body_md).slice(0, 160)}…` : plainText(t.body_md)}</p>
        </>
      )}
      {e && d && (
        <div className="flex gap-3 items-center">
          <div className="date-tile"><b>{d.day}</b><span>{d.month}</span></div>
          <div className="min-w-0">
            <div className="font-bold">{e.title}</div>
            <div className="muted text-sm">{d.full}{e.location ? ` · ${e.location}` : ""}</div>
          </div>
        </div>
      )}
      <div className="text-sm mt-2" style={{ color: "var(--brand)" }}>{t ? tr("community.open_the_original_and_reply") : tr("community.open_the_event_to_register_or_say")}</div>
    </a>
  );
}

/** The address to share: shared posts and events use their global address so any member can open the link. */
function shareUrl(view: View, path: string, shared: boolean): string | undefined {
  return shared && view.globalOrigin ? `${view.globalOrigin}${path}` : undefined;
}

/**
 * An interest group in a list. The group is the subject: its name leads, and who
 * started it is a quiet line at the bottom.
 */
function GroupCardView({ topic, view }: { topic: TopicCard; view: View }) {
  const href = `/community/t/${topic.id}`;
  const intro = plainText(topic.body_md);
  return (
    <article className="card" data-testid="topic">
      <div className="flex items-start gap-3">
        <div className="date-tile max-sm:!hidden" aria-hidden style={{ color: "var(--brand)" }}><Icon name="members" size={22} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-lg font-bold"><a href={href} style={{ color: "var(--ink)" }}>{topic.title}</a></h2>
            <div className="flex flex-wrap justify-end gap-1">
              <span className="tag">{tr("common.interest_groups")}</span>
              {topic.resolved_at && <span className="badge badge-quiet">{tr("community.ended")}</span>}
              {!view.global && <AudienceBadge audience={topic.audience} />}
            </div>
          </div>
          <p className="mt-1 whitespace-pre-line">{intro.length > 140 ? `${intro.slice(0, 140)}…` : intro}</p>
          <div className="muted text-sm mt-2">
            {view.global && <>{topic.chapter_name} · </>}
            {topic.group_posts !== undefined && <>{tr("community.posts", [topic.group_posts])} · </>}
            {rich(tr, "community.organised_by_and_last_active", [<a href={`${view.memberBase}/${topic.author_id}`} style={{ color: "var(--muted)" }}>{topic.author_name}</a>, timeAgo(topic.last_activity_at)])}
          </div>
        </div>
      </div>
      <div className="meta-row mt-3 pt-3 border-t" style={{ borderColor: "var(--line)" }}>
        <a href={href}><Icon name="posts" size={16} />{tr("community.open_group")}</a>
        <ShareButton title={topic.title} path={href} url={shareUrl(view, href, topic.audience === "network")} />
      </div>
    </article>
  );
}

/** A post as it appears in a feed or a space. */
export function TopicCardView({ topic, view }: { topic: TopicCard; view: View }) {
  if (topic.space_slug === "groups" && topic.title) return <GroupCardView topic={topic} view={view} />;
  const href = `/community/t/${topic.id}`;
  const long = topic.body_md.length > PREVIEW_CHARS;
  const space = (
    <>
      <a href={`/community/s/${topic.space_slug}`} style={{ color: "var(--muted)" }}>{topic.space_name}</a>
      {topic.group_id && <> · <a href={`/community/t/${topic.group_id}`} data-testid="group-chip">{topic.group_title}</a></>}
    </>
  );
  return (
    <article className="card" data-testid="topic">
      <div className="flex items-start justify-between gap-3">
        <Byline
          id={topic.author_id} name={topic.author_name} when={topic.created_at} memberBase={view.memberBase}
          where={view.global ? <>{topic.chapter_name} · {space}</> : <>{topic.source_topic_id || topic.source_event_id ? tr("community.forwarded_to") : tr("community.posted_in")} {space}</>}
        />
        <div className="flex flex-wrap justify-end gap-1">
          {topic.pinned && <span className="badge"><Icon name="pin" size={13} />{tr("community.pinned")}</span>}
          {topic.resolved_at && <span className="badge badge-quiet">{topic.space_slug === "groups" ? tr("community.ended") : tr("community.resolved")}</span>}
          {!view.global && <AudienceBadge audience={topic.audience} />}
        </div>
      </div>
      <div className="mt-3">
        {topic.title && (
          <h2 className="text-lg font-bold mb-1">
            {topic.label && <span className="tag mr-2 align-middle">{tr(labelKey(topic.label))}</span>}
            <a href={href} style={{ color: "var(--ink)" }}>{topic.title}</a>
          </h2>
        )}
        {long ? (
          <p className="whitespace-pre-line">{plainText(topic.body_md).slice(0, PREVIEW_CHARS)}… <a href={href}>{tr("community.read_more")}</a></p>
        ) : (
          <Markdown>{topic.body_md}</Markdown>
        )}
        <Photos images={topic.images} />
        <ForwardedFrom topic={topic} view={view} />
      </div>
      <div className="meta-row mt-3 pt-3 border-t" style={{ borderColor: "var(--line)" }}>
        <a href={href}><Icon name="reply" size={16} />{topic.reply_count > 0 ? tr("community.replies", [topic.reply_count]) : tr("community.reply")}</a>
        <ShareButton title={topic.title || tr("community.post_by", [topic.author_name])} path={href} url={shareUrl(view, href, topic.audience === "network")} />
      </div>
    </article>
  );
}

/** An event as members see it: when, where, who is going, and one tap to say you are. */
export function EventCardView({ event, back, view, attendAction }: { event: EventCard; back: string; view: View; attendAction: FormAction }) {
  const d = eventDate(event.starts_at, event.timezone);
  const href = `/community/e/${event.id}`;
  const past = event.starts_at.getTime() < Date.now() - 6 * 3600 * 1000;
  return (
    <article className="card" data-testid="event">
      {event.cover_url && <a href={href}><img src={event.cover_url} alt="" className="w-full max-h-56 object-cover rounded-lg mb-4 border" style={{ borderColor: "var(--line)" }} /></a>}
      <div className="flex gap-4">
        <div className="date-tile"><b>{d.day}</b><span>{d.month}</span></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-snug"><a href={href} style={{ color: "var(--ink)" }}>{event.title}</a></h2>
          <div className="meta-row mt-1">
            {view.global && <span className="font-semibold">{event.chapter_name}</span>}
            <span>{d.full}</span>
            <LocalTime iso={event.starts_at.toISOString()} zone={event.timezone} />
            {event.location && <a href={mapUrl(event.location)} target="_blank" rel="noopener noreferrer" title={tr("community.open_in_a_map")}><Icon name="place" size={15} />{event.location}</a>}
            {event.organizer_name && <span>{tr("community.organised_by_name", [event.organizer_name])}</span>}
            {!view.global && <AudienceBadge audience={event.visibility === "members" ? "chapter" : event.visibility} />}
            {past && <span>{tr("community.ended")}</span>}
          </div>
          {event.summary && <p className="mt-2">{event.summary}</p>}
        </div>
      </div>
      <div className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-3" style={{ borderColor: "var(--line)" }}>
        <div className="meta-row">
          <span data-testid="going-count">{event.going_count > 0 ? tr("community.going", [event.going_count]) : tr("community.nobody_yet_be_the_first")}</span>
          <a href={href}><Icon name="reply" size={16} />{event.reply_count > 0 ? tr("community.replies", [event.reply_count]) : tr("community.reply")}</a>
          {/* A public event is shared by its public page, which guests can open without signing in. */}
          {!view.global && event.visibility === "public"
            ? <ShareButton title={event.title} path={`/events/${event.id}`} />
            : <ShareButton title={event.title} path={href} url={shareUrl(view, href, event.visibility !== "members")} />}
          <a href={`${href}/ics`}><Icon name="events" size={16} />{tr("common.add_to_calendar")}</a>
        </div>
        <div className="flex gap-2">
          {event.luma_url && <a className="btn btn-sm btn-ghost" href={event.luma_url} target="_blank" rel="noopener noreferrer">{tr("community.register_on_luma")}</a>}
          {!past && (
            <form action={attendAction}>
              <input type="hidden" name="event" value={event.id} />
              <input type="hidden" name="back" value={back} />
              <button className={`btn btn-sm ${event.going ? "" : "btn-ghost"}`} type="submit" aria-pressed={event.going}>{event.going ? tr("community.going_2") : tr("community.i_m_going")}</button>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}

export function ReplyList({ replies, canDelete, deleteAction, back, memberBase }: {
  replies: ReplyRow[];
  canDelete: (r: ReplyRow) => boolean;
  deleteAction: FormAction;
  back: string;
  memberBase: string;
}) {
  if (replies.length === 0) return <p className="muted text-sm">{tr("community.no_replies_yet")}</p>;
  return (
    <ul className="grid gap-4" data-testid="replies">
      {replies.map((r) => (
        <li key={r.id} className="flex gap-3">
          <Avatar id={r.author_id} name={r.author_name} size={34} />
          <div className="min-w-0 flex-1">
            <div className="text-sm">
              <a className="font-semibold" style={{ color: "var(--ink)" }} href={`${memberBase}/${r.author_id}`}>{r.author_name}</a>
              <span className="muted"> · {timeAgo(r.created_at)}</span>
            </div>
            <Markdown>{r.body_md}</Markdown>
            {canDelete(r) && (
              <form action={deleteAction} className="meta-row">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="back" value={back} />
                <ConfirmSubmit label={tr("common.delete")} />
              </form>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ReplyForm({ action, target, back, avatar, placeholder = tr("community.write_a_reply") }: {
  action: FormAction; target: { topic: string } | { event: string }; back: string; avatar: React.ReactNode; placeholder?: string;
}) {
  return (
    <form action={action} className="flex gap-3 items-start pt-2">
      {avatar}
      {"topic" in target ? <input type="hidden" name="topic" value={target.topic} /> : <input type="hidden" name="event" value={target.event} />}
      <input type="hidden" name="back" value={back} />
      <div className="flex-1 grid gap-2">
        <textarea name="body" className="textarea !min-h-[4.5rem]" placeholder={placeholder} aria-label={tr("community.your_reply")} maxLength={3000} required />
        <div><button className="btn btn-sm" type="submit">{tr("community.reply")}</button></div>
      </div>
    </form>
  );
}
