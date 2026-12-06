import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, locale } from "@/i18n";
import { notFound } from "next/navigation";
import { db, withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { getHost, urlOn } from "@/lib/tenant";
import { getSiteLanguage } from "@/lib/language";
import { Notice, flash } from "@/components/Notice";
import { PageEditor } from "@/components/PageEditor";
import type { PageRow } from "@/lib/types";
import { deletePageAction, publishPageAction, restorePageVersionAction, saveDraftPageAction } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function EditPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { chapter, person } = await requireCan("content.edit", `/admin/pages/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { error, notice } = flash(await searchParams);
  const { page, versions, pictures } = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => ({
    page: (await tx<PageRow[]>`select id, slug, title, html, status, show_in_nav, nav_order, updated_at from pages
                               where chapter_id = ${chapter.id} and id = ${id}`)[0],
    versions: await tx<{ id: string; saved_at: Date; by: string | null }[]>`
      select v.id, v.saved_at, p.name as by from page_versions v left join persons p on p.id = v.saved_by
      where v.chapter_id = ${chapter.id} and v.page_id = ${id} order by v.saved_at desc`,
    pictures: await tx<{ id: string; filename: string; storage_key: string }[]>`
      select id, filename, storage_key from assets where chapter_id = ${chapter.id} and in_library order by created_at desc limit 60`,
  }));
  if (!page) notFound();
  const isHome = page.slug === "";
  // Opened from 待我确认: the box starts with what the admin's agent prepared, not yet saved.
  const from = (await searchParams).from ?? "";
  const [prepared] = /^[0-9a-f-]{36}$/i.test(from)
    ? await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
        tx<{ payload: { html?: string } }[]>`select payload from agent_items where chapter_id = ${chapter.id} and person_id = ${person.id} and id = ${from} and status = 'waiting'`)
    : [];
  const host = await getHost();
  const ownHosts = (await db()<{ host: string }[]>`select host from chapter_hosts`).map((h) => h.host);
  const when = new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short", timeZone: chapter.settings.timezone ?? "America/Los_Angeles" });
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
        {prepared && <input type="hidden" name="agent_item" value={from} />}
        {prepared && <p className="notice notice-ok">{tr("下面是你的 AI 助手准备的内容，还没有保存。看一下预览，满意后再保存；不想要就直接离开这个页面。")}</p>}
        <section className="card grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="title">{tr("标题")}</label><input id="title" name="title" className="input" defaultValue={page.title} required maxLength={80} /></div>
          <div>
            <label className="label" htmlFor="slug">{tr("网址")}</label>
            {isHome ? <input id="slug" className="input" value={tr("/（首页）")} disabled /> : <input id="slug" name="slug" className="input" defaultValue={page.slug} required maxLength={80} />}
          </div>
          <div><label className="label" htmlFor="nav_order">{tr("导航顺序")}</label><input id="nav_order" name="nav_order" type="number" className="input" defaultValue={page.nav_order} /></div>
          <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name="show_in_nav" defaultChecked={page.show_in_nav} />{tr(" 显示在导航栏")}</label>
        </section>
        <PageEditor
          initial={prepared?.payload.html ?? page.html}
          prompt={{
            siteName: chapter.name, siteUrl: urlOn(host), pageTitle: page.title, pageUrl: urlOn(host, `/${page.slug}`),
            primaryColor: chapter.settings.primaryColor ?? "#1f5a2e", accentColor: chapter.settings.accentColor ?? "#b8503c",
          }}
          pictures={pictures.map((a) => ({ url: urlOn(host, `/files/${a.id}.${a.storage_key.split(".").pop()}`), name: a.filename }))}
          ownHosts={ownHosts}
          lang={(await getSiteLanguage()).lang}
          uploadTo="/admin/upload"
        />
        <div className="flex flex-wrap gap-3 sticky bottom-0 bg-white/95 border-t py-3 px-1" style={{ borderColor: "var(--line)" }}>
          <button className="btn" type="submit">{tr("保存并发布")}</button>
          <button className="btn btn-ghost" type="submit" formAction={saveDraftPageAction}>{tr("保存为草稿")}</button>
          <span className="muted text-sm self-center">{tr("当前状态：")}{page.status === "published" ? tr("已发布") : tr("草稿")}</span>
        </div>
      </form>
      {versions.length > 0 && (
        <section className="card grid gap-2" data-testid="page-versions">
          <h2 className="font-bold">{tr("以前的版本")}</h2>
          <p className="muted text-sm">{tr("每次保存前的内容都会留在这里（最近 20 次）。恢复后，现在的内容也会成为一个版本，可以再换回来。")}</p>
          <ul className="grid gap-2">
            {versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 text-sm">
                <span>{when.format(v.saved_at)}{v.by ? ` · ${v.by}` : ""}</span>
                <form action={restorePageVersionAction}>
                  <input type="hidden" name="id" value={page.id} />
                  <input type="hidden" name="version" value={v.id} />
                  <ConfirmSubmit className="btn btn-ghost btn-sm" label={tr("恢复这个版本")} />
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!isHome && (
        <form action={deletePageAction}>
          <input type="hidden" name="id" value={page.id} />
          <ConfirmSubmit className="btn btn-danger btn-sm" label={tr("删除这个页面")} />
        </form>
      )}
    </div>
  );
}
