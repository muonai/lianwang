import { tr } from "@/i18n";
import type { EventCard } from "@/lib/community";
import { ImageField } from "@/components/ImageField";
import { TIME_ZONES, wallClock } from "@/lib/timezones";

/** The form any member uses to organise an event, and to change one they organised. */
export function EventForm({ action, event, canPublic, cancelHref, zone, draft, agentItem }: {
  action: (form: FormData) => void | Promise<void>;
  event?: EventCard;
  /** Only chapter admins may put an event on the public site. */
  canPublic: boolean;
  cancelHref: string;
  /** The chapter's time zone, used for a new event. An existing event keeps its own. */
  zone: string;
  /** Values an agent prepared, for the member to check before publishing. */
  draft?: Record<string, string>;
  agentItem?: string;
}) {
  const tz = event?.timezone ?? (draft?.timezone || zone);
  const visibility = event?.visibility ?? "network";
  return (
    <form action={action} className="card grid gap-3 sm:grid-cols-2" data-testid="event-form">
      {event && <input type="hidden" name="id" value={event.id} />}
      {agentItem && <input type="hidden" name="agent_item" value={agentItem} />}
      <div className="sm:col-span-2"><label className="label" htmlFor="title">{tr("community.event_name")}</label><input id="title" name="title" className="input" defaultValue={event?.title ?? draft?.title} placeholder={tr("community.e_g_saturday_hike_up_mission_peak")} maxLength={120} required /></div>
      <div><label className="label" htmlFor="starts_at">{tr("common.time")}</label><input id="starts_at" name="starts_at" type="datetime-local" className="input" defaultValue={event ? wallClock(event.starts_at, tz) : draft?.starts_at} required /></div>
      <div>
        <label className="label" htmlFor="timezone">{tr("community.time_zone_where_the_event_is")}</label>
        <select id="timezone" name="timezone" className="select" defaultValue={tz}>
          {TIME_ZONES.map((z) => <option key={z.id} value={z.id}>{tr(z.label)}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2"><label className="label" htmlFor="location">{tr("community.place")}</label><input id="location" name="location" className="input" defaultValue={event?.location ?? draft?.location} placeholder={tr("community.meeting_point_or_address")} maxLength={200} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="summary">{tr("community.one_line_summary")}</label><input id="summary" name="summary" className="input" defaultValue={event?.summary ?? draft?.summary} maxLength={500} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="details_md">{tr("community.details_optional_markdown_supported")}</label><textarea id="details_md" name="details_md" className="textarea" defaultValue={event?.details_md ?? draft?.details_md} placeholder={tr("community.route_what_to_bring_rides")} maxLength={10000} /></div>
      <div><label className="label" htmlFor="luma_url">{tr("community.luma_registration_link_optional")}</label><input id="luma_url" name="luma_url" type="url" className="input" defaultValue={event?.luma_url ?? draft?.luma_url ?? ""} placeholder="https://lu.ma/..." /></div>
      <div>
        <label className="label" htmlFor="visibility">{tr("community.who_can_see_it")}</label>
        <select id="visibility" name="visibility" className="select" defaultValue={visibility === "public" && !canPublic ? "network" : visibility}>
          {canPublic && <option value="public">{tr("community.public_anyone_including_the_public_site")}</option>}
          <option value="network">{tr("community.all_chapters_members_everywhere_can_see_it")}</option>
          <option value="members">{tr("community.this_chapter_only")}</option>
        </select>
      </div>
      <div className="sm:col-span-2"><ImageField name="cover_url" initial={event?.cover_url} uploadTo="/community/upload" label={tr("community.cover_picture_optional")} /></div>
      <div className="sm:col-span-2 flex gap-2">
        <button className="btn" type="submit">{event ? tr("common.save") : tr("community.publish_event")}</button>
        <a className="btn btn-ghost" href={cancelHref}>{tr("common.cancel")}</a>
      </div>
    </form>
  );
}
