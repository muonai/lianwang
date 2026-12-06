import { tr, locale } from "@/i18n";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";

export default async function AdminHome() {
  const { chapter, person } = await requireCan("content.edit", "/admin");
  const data = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => {
    const [counts] = await tx<{ pages: number; members: number; invitations: number; pending: number }[]>`
      select (select count(*)::int from pages where chapter_id = ${chapter.id}) as pages,
             (select count(*)::int from memberships where chapter_id = ${chapter.id} and status = 'active') as members,
             (select count(*)::int from memberships where chapter_id = ${chapter.id} and status = 'pending') as pending,
             (select count(*)::int from invitations where chapter_id = ${chapter.id} and revoked_at is null and expires_at > now() and used_count < max_uses) as invitations`;
    const log = await tx<{ at: Date; action: string; target: string | null; actor: string | null; actor_kind: string }[]>`
      select a.at, a.action, a.target, a.actor_kind, p.name as actor from audit_log a
      left join persons p on p.id = a.actor_person_id
      where a.chapter_id = ${chapter.id} order by a.at desc limit 15`;
    return { counts, log: [...log] };
  });
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("admin.chapter_admin_title", [chapter.name])}</h1>
      {data.counts.pending > 0 && (
        <a className="notice notice-ok block" href="/admin/members" data-testid="pending-notice">{tr("admin.pending_applications", [data.counts.pending])}</a>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <a className="card hover:no-underline" href="/admin/pages"><div className="text-3xl font-bold">{data.counts.pages}</div><div className="muted">{tr("common.pages")}</div></a>
        <a className="card hover:no-underline" href="/admin/members"><div className="text-3xl font-bold">{data.counts.members}</div><div className="muted">{tr("common.members")}</div></a>
        <a className="card hover:no-underline" href="/admin/members"><div className="text-3xl font-bold">{data.counts.invitations}</div><div className="muted">{tr("admin.open_invitations")}</div></a>
      </div>
      <section className="card overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="font-bold">{tr("admin.recent_changes")}</h2>
          <a className="btn btn-sm btn-ghost" href="/admin/export">{tr("admin.export_this_chapter_s_data")}</a>
        </div>
        <p className="muted text-sm mb-2">{tr("admin.every_change_a_platform_admin_makes_here")}</p>
        <table className="grid-table">
          <thead><tr><th>{tr("common.time")}</th><th>{tr("admin.by")}</th><th>{tr("admin.action")}</th><th>{tr("admin.target")}</th></tr></thead>
          <tbody>
            {data.log.map((l, i) => (
              <tr key={i}><td className="whitespace-nowrap">{l.at.toLocaleString(locale())}</td><td>{l.actor_kind === "platform" ? tr("admin.actor_as_platform", [l.actor ?? l.actor_kind]) : l.actor ?? l.actor_kind}</td><td>{l.action}</td><td>{l.target}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
