import { tr, locale } from "@/i18n";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { Notice, flash } from "@/components/Notice";
import type { PageRow } from "@/lib/types";
import { inspectPage, needsReview } from "@/lib/page-html";
import { createPageAction } from "../actions";

export default async function AdminPages({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("content.edit", "/admin/pages");
  const { error, notice } = flash(await searchParams);
  const pages = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<PageRow[]>`select id, slug, title, html, status, show_in_nav, nav_order, updated_at from pages
                  where chapter_id = ${chapter.id} order by nav_order, title`,
  );
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("common.pages")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card overflow-x-auto">
        <table className="grid-table">
          <thead><tr><th>{tr("common.title")}</th><th>{tr("admin.address")}</th><th>{tr("common.status")}</th><th>{tr("admin.menu")}</th><th>{tr("admin.updated")}</th><th></th></tr></thead>
          <tbody>
            {pages.map((p) => (
              <tr key={p.id}>
                <td className="font-semibold">{p.title}{needsReview(inspectPage(p.html)) && <span className="text-xs font-normal ml-2 px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--line)" }} data-testid="has-scripts">{tr("admin.scripts_or_outside_content")}</span>}</td>
                <td>/{p.slug}</td>
                <td>{p.status === "published" ? tr("admin.published") : tr("admin.draft")}</td>
                <td>{p.show_in_nav ? tr("admin.shown", [p.nav_order]) : tr("admin.hidden")}</td>
                <td className="whitespace-nowrap">{p.updated_at.toLocaleDateString(locale())}</td>
                <td><a className="btn btn-sm btn-ghost" href={`/admin/pages/${p.id}`}>{tr("common.edit")}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2 className="font-bold mb-3">{tr("admin.new_page")}</h2>
        <form action={createPageAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
          <div><label className="label" htmlFor="title">{tr("common.title")}</label><input id="title" name="title" className="input" required maxLength={80} /></div>
          <div><label className="label" htmlFor="slug">{tr("admin.address_e_g_join_us")}</label><input id="slug" name="slug" className="input" required maxLength={80} /></div>
          <button className="btn" type="submit">{tr("admin.create")}</button>
        </form>
      </section>
    </div>
  );
}
