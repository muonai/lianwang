import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr } from "@/i18n";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { Notice, flash } from "@/components/Notice";
import type { EventRow } from "@/lib/types";
import { eventDate } from "@/lib/community";
import { TIME_ZONES, timeZoneOr } from "@/lib/timezones";
import { createEventAction, deleteEventAction } from "../actions";

export default async function AdminEvents({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("content.edit", "/admin/events");
  const { error, notice } = flash(await searchParams);
  const events = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<(EventRow & { visibility: string })[]>`select id, title, starts_at, location, luma_url, summary, visibility, timezone from events where chapter_id = ${chapter.id} order by starts_at desc limit 100`,
  );
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("活动")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card">
        <h2 className="font-bold mb-3">{tr("添加活动")}</h2>
        <p className="muted text-sm mb-3">{tr("报名仍在 Luma 进行。活动会显示在校友社区，成员可以点“我会去”。公开和面向全部校友会的活动也会出现在全球校友社区。")}</p>
        <form action={createEventAction} className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="title">{tr("活动名称")}</label><input id="title" name="title" className="input" required maxLength={120} /></div>
          <div><label className="label" htmlFor="starts_at">{tr("时间")}</label><input id="starts_at" name="starts_at" type="datetime-local" className="input" required /></div>
          <div>
            <label className="label" htmlFor="timezone">{tr("时区（活动所在地）")}</label>
            <select id="timezone" name="timezone" className="select" defaultValue={timeZoneOr(chapter.settings.timezone)}>
              {TIME_ZONES.map((z) => <option key={z.id} value={z.id}>{tr(z.label)}</option>)}
            </select>
          </div>
          <div><label className="label" htmlFor="location">{tr("地点")}</label><input id="location" name="location" className="input" maxLength={200} /></div>
          <div><label className="label" htmlFor="luma_url">{tr("Luma 报名链接")}</label><input id="luma_url" name="luma_url" type="url" className="input" placeholder="https://lu.ma/..." /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="summary">{tr("简介")}</label><input id="summary" name="summary" className="input" maxLength={500} /></div>
          <div>
            <label className="label" htmlFor="visibility">{tr("谁能看到")}</label>
            <select id="visibility" name="visibility" className="select" defaultValue="public">
              <option value="public">{tr("公开：任何人都能看到，包括公开网站")}</option>
              <option value="network">{tr("全部校友会：各地校友会的成员都能看到")}</option>
              <option value="members">{tr("仅本会：只有本会成员能看到")}</option>
            </select>
          </div>
          <div className="sm:col-span-2"><label className="label" htmlFor="details_md">{tr("给成员看的详情（选填，支持 Markdown，只在校友社区显示）")}</label><textarea id="details_md" name="details_md" className="textarea" /></div>
          <div><button className="btn" type="submit">{tr("添加")}</button></div>
        </form>
      </section>
      <section className="card overflow-x-auto">
        <table className="grid-table">
          <thead><tr><th>{tr("活动")}</th><th>{tr("时间")}</th><th>{tr("地点")}</th><th>{tr("可见范围")}</th><th></th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td className="font-semibold">{e.title}</td>
                <td className="whitespace-nowrap">{eventDate(e.starts_at, e.timezone).full}</td>
                <td>{e.location}</td>
                <td>{e.visibility === "members" ? tr("仅本会") : e.visibility === "network" ? tr("全部校友会") : tr("公开")}</td>
                <td><form action={deleteEventAction}><input type="hidden" name="id" value={e.id} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("删除")} /></form></td>
              </tr>
            ))}
          </tbody>
        </table>
        {events.length === 0 && <p className="muted text-sm">{tr("还没有活动。")}</p>}
      </section>
    </div>
  );
}
