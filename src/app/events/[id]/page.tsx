import { tr, rich } from "@/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { getContext } from "@/lib/auth";
import { can } from "@/lib/access";
import { requireSite } from "@/lib/guard";
import { eventDate, isUuid } from "@/lib/community";
import { mapUrl } from "@/lib/ics";
import { Icon } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { LocalTime } from "@/components/LocalTime";

type Row = { id: string; title: string; starts_at: Date; location: string; luma_url: string | null; summary: string; details_md: string; organizer: string | null; going: number; cover_url: string | null; timezone: string };

/** A public event of this chapter, or null. Members-only and all-chapter events have no public page. */
async function publicEvent(chapterId: string, id: string): Promise<Row | null> {
  if (!isUuid(id)) return null;
  const [row] = await withContext({ chapterId }, (tx) =>
    tx<Row[]>`
      select e.id, e.title, e.starts_at, e.location, e.luma_url, e.summary, e.details_md, e.cover_url, e.timezone, o.name as organizer,
             (select count(*)::int from event_attendees a where a.event_id = e.id) as going
      from events e left join persons o on o.id = e.created_by
      where e.chapter_id = ${chapterId} and e.id = ${id} and e.visibility = 'public'`,
  );
  return row ?? null;
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { chapter } = await requireSite();
  const event = await publicEvent(chapter.id, (await params).id);
  return event ? { title: event.title, description: `${eventDate(event.starts_at, event.timezone).full} · ${event.location}`.trim() } : {};
}

/** The page a chapter shares for a public event. Anyone can open it, signed in or not. */
export default async function PublicEvent({ params }: Props) {
  const { chapter } = await requireSite();
  const { id } = await params;
  const event = await publicEvent(chapter.id, id);
  if (!event) notFound();
  const ctx = await getContext();
  const isMember = Boolean(ctx && can(ctx.viewer, "community.read"));
  const d = eventDate(event.starts_at, event.timezone);
  return (
    <article className="mx-auto max-w-2xl grid gap-4" data-testid="public-event">
      <section className="card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {event.cover_url && <img src={event.cover_url} alt="" className="w-full max-h-72 object-cover rounded-lg mb-4 border" style={{ borderColor: "var(--line)" }} />}
        <div className="flex gap-4">
          <div className="date-tile"><b>{d.day}</b><span>{d.month}</span></div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-snug">{event.title}</h1>
            <div className="meta-row mt-1">
              <span>{d.full}</span>
              <LocalTime iso={event.starts_at.toISOString()} zone={event.timezone} />
              {event.location && <a href={mapUrl(event.location)} target="_blank" rel="noopener noreferrer"><Icon name="place" size={15} />{event.location}</a>}
            </div>
            <div className="muted text-sm mt-1">{event.organizer ? tr("site.chapter_organised_by", [chapter.name, event.organizer]) : chapter.name}</div>
          </div>
        </div>
        {event.summary && <p className="mt-4">{event.summary}</p>}
        {event.details_md && <div className="mt-3"><Markdown>{event.details_md}</Markdown></div>}
        <div className="mt-5 flex flex-wrap gap-2">
          {event.luma_url && <a className="btn" href={event.luma_url} target="_blank" rel="noopener noreferrer">{tr("site.register_on_luma")}</a>}
          <a className="btn btn-ghost" href={`/events/${event.id}/ics`}>{tr("common.add_to_calendar")}</a>
        </div>
      </section>
      <section className="card text-sm">
        {event.going > 0 && <p className="mb-2">{tr("site.members_are_going", [event.going])}</p>}
        {isMember
          ? <a className="font-semibold" href={`/community/e/${event.id}`}>{tr("site.see_who_is_going_say_you_are")}</a>
          : <span className="muted">{rich(tr, "site.sign_in_to_see_who", [<a href={`/signin?next=${encodeURIComponent(`/community/e/${event.id}`)}`}>{tr("common.sign_in")}</a>])}</span>}
      </section>
    </article>
  );
}
