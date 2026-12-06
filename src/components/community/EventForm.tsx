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
      <div className="sm:col-span-2"><label className="label" htmlFor="title">{tr("活动名称")}</label><input id="title" name="title" className="input" defaultValue={event?.title ?? draft?.title} placeholder={tr("例如：周六 Mission Peak 爬山")} maxLength={120} required /></div>
      <div><label className="label" htmlFor="starts_at">{tr("时间")}</label><input id="starts_at" name="starts_at" type="datetime-local" className="input" defaultValue={event ? wallClock(event.starts_at, tz) : draft?.starts_at} required /></div>
      <div>
        <label className="label" htmlFor="timezone">{tr("时区（活动所在地）")}</label>
        <select id="timezone" name="timezone" className="select" defaultValue={tz}>
          {TIME_ZONES.map((z) => <option key={z.id} value={z.id}>{tr(z.label)}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2"><label className="label" htmlFor="location">{tr("地点")}</label><input id="location" name="location" className="input" defaultValue={event?.location ?? draft?.location} placeholder={tr("集合地点或地址")} maxLength={200} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="summary">{tr("一句话介绍")}</label><input id="summary" name="summary" className="input" defaultValue={event?.summary ?? draft?.summary} maxLength={500} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="details_md">{tr("详情（选填，支持 Markdown）")}</label><textarea id="details_md" name="details_md" className="textarea" defaultValue={event?.details_md ?? draft?.details_md} placeholder={tr("路线、要带什么、怎么拼车…")} maxLength={10000} /></div>
      <div><label className="label" htmlFor="luma_url">{tr("Luma 报名链接（选填）")}</label><input id="luma_url" name="luma_url" type="url" className="input" defaultValue={event?.luma_url ?? draft?.luma_url ?? ""} placeholder="https://lu.ma/..." /></div>
      <div>
        <label className="label" htmlFor="visibility">{tr("谁能看到")}</label>
        <select id="visibility" name="visibility" className="select" defaultValue={visibility === "public" && !canPublic ? "network" : visibility}>
          {canPublic && <option value="public">{tr("公开：任何人都能看到，包括公开网站")}</option>}
          <option value="network">{tr("全部校友会：各地校友都能看到和参加")}</option>
          <option value="members">{tr("仅本会：只有本会成员能看到")}</option>
        </select>
      </div>
      <div className="sm:col-span-2"><ImageField name="cover_url" initial={event?.cover_url} uploadTo="/community/upload" label={tr("封面图片（选填）")} /></div>
      <div className="sm:col-span-2 flex gap-2">
        <button className="btn" type="submit">{event ? tr("保存") : tr("发布活动")}</button>
        <a className="btn btn-ghost" href={cancelHref}>{tr("取消")}</a>
      </div>
    </form>
  );
}
