import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr } from "@/i18n";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { parseBlocks } from "@/lib/blocks";
import { Notice, flash } from "@/components/Notice";
import { BlockEditor } from "@/components/BlockEditor";
import type { PageRow } from "@/lib/types";
import { deletePageAction, publishPageAction, saveDraftPageAction } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function EditPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { chapter, person } = await requireCan("content.edit", `/admin/pages/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { error, notice } = flash(await searchParams);
  const [page] = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<PageRow[]>`select id, slug, title, blocks, status, show_in_nav, nav_order, updated_at from pages
                  where chapter_id = ${chapter.id} and id = ${id}`,
  );
  if (!page) notFound();
  const isHome = page.slug === "";
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{tr("编辑：")}{page.title}</h1>
        <a href={`/${encodeURIComponent(page.slug)}`} target="_blank" rel="noopener noreferrer">{tr("查看页面")}</a>
      </div>
      <Notice error={error} notice={notice} />
      <form action={publishPageAction} className="grid gap-5">
        <input type="hidden" name="id" value={page.id} />
        <input type="hidden" name="is_home" value={isHome ? "1" : "0"} />
        <section className="card grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="title">{tr("标题")}</label><input id="title" name="title" className="input" defaultValue={page.title} required maxLength={80} /></div>
          <div>
            <label className="label" htmlFor="slug">{tr("网址")}</label>
            {isHome ? <input id="slug" className="input" value={tr("/（首页）")} disabled /> : <input id="slug" name="slug" className="input" defaultValue={page.slug} required maxLength={80} />}
          </div>
          <div><label className="label" htmlFor="nav_order">{tr("导航顺序")}</label><input id="nav_order" name="nav_order" type="number" className="input" defaultValue={page.nav_order} /></div>
          <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name="show_in_nav" defaultChecked={page.show_in_nav} />{tr(" 显示在导航栏")}</label>
        </section>
        <BlockEditor initial={parseBlocks(page.blocks)} />
        <div className="flex flex-wrap gap-3 sticky bottom-0 bg-white/95 border-t py-3 px-1" style={{ borderColor: "var(--line)" }}>
          <button className="btn" type="submit">{tr("保存并发布")}</button>
          <button className="btn btn-ghost" type="submit" formAction={saveDraftPageAction}>{tr("保存为草稿")}</button>
          <span className="muted text-sm self-center">{tr("当前状态：")}{page.status === "published" ? tr("已发布") : tr("草稿")}</span>
        </div>
      </form>
      {!isHome && (
        <form action={deletePageAction}>
          <input type="hidden" name="id" value={page.id} />
          <ConfirmSubmit className="btn btn-danger btn-sm" label={tr("删除这个页面")} />
        </form>
      )}
    </div>
  );
}
