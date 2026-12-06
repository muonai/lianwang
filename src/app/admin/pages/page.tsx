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
      <h1 className="text-2xl font-bold">{tr("页面")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card overflow-x-auto">
        <table className="grid-table">
          <thead><tr><th>{tr("标题")}</th><th>{tr("网址")}</th><th>{tr("状态")}</th><th>{tr("导航")}</th><th>{tr("更新时间")}</th><th></th></tr></thead>
          <tbody>
            {pages.map((p) => (
              <tr key={p.id}>
                <td className="font-semibold">{p.title}{needsReview(inspectPage(p.html)) && <span className="text-xs font-normal ml-2 px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--line)" }} data-testid="has-scripts">{tr("含脚本或外部内容")}</span>}</td>
                <td>/{p.slug}</td>
                <td>{p.status === "published" ? tr("已发布") : tr("草稿")}</td>
                <td>{p.show_in_nav ? tr("显示（{0}）", [p.nav_order]) : tr("隐藏")}</td>
                <td className="whitespace-nowrap">{p.updated_at.toLocaleDateString(locale())}</td>
                <td><a className="btn btn-sm btn-ghost" href={`/admin/pages/${p.id}`}>{tr("编辑")}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2 className="font-bold mb-3">{tr("新建页面")}</h2>
        <form action={createPageAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
          <div><label className="label" htmlFor="title">{tr("标题")}</label><input id="title" name="title" className="input" required maxLength={80} /></div>
          <div><label className="label" htmlFor="slug">{tr("网址（如：加入我们）")}</label><input id="slug" name="slug" className="input" required maxLength={80} /></div>
          <button className="btn" type="submit">{tr("新建")}</button>
        </form>
      </section>
    </div>
  );
}
