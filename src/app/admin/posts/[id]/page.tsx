import { tr } from "@/i18n";
import { notFound } from "next/navigation";
import { db, withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { getHost, urlOn } from "@/lib/tenant";
import { getSiteLanguage } from "@/lib/language";
import { Notice, flash } from "@/components/Notice";
import { PageEditor } from "@/components/PageEditor";
import type { PostRow } from "@/lib/types";
import { savePostAction } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

/** One news item: its title, summary and link, and its body, written like a page. */
export default async function EditPost({ params, searchParams }: Props) {
  const { id } = await params;
  const { chapter, person } = await requireCan("content.edit", `/admin/posts/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { error, notice } = flash(await searchParams);
  const { post, pictures } = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => ({
    post: (await tx<PostRow[]>`select id, title, summary, cover_url, external_url, body_md, html, now() as published_at from posts where chapter_id = ${chapter.id} and id = ${id}`)[0],
    pictures: await tx<{ id: string; filename: string; storage_key: string }[]>`
      select id, filename, storage_key from assets where chapter_id = ${chapter.id} and in_library order by created_at desc limit 60`,
  }));
  if (!post) notFound();
  // Opened from 待我确认: the box starts with what the admin's agent prepared, not yet saved.
  const from = (await searchParams).from ?? "";
  const [prepared] = /^[0-9a-f-]{36}$/i.test(from)
    ? await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
        tx<{ payload: { html?: string } }[]>`select payload from agent_items where chapter_id = ${chapter.id} and person_id = ${person.id} and id = ${from} and status = 'waiting'`)
    : [];
  const host = await getHost();
  const ownHosts = (await db()<{ host: string }[]>`select host from chapter_hosts`).map((h) => h.host);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{tr("编辑：")}{post.title}</h1>
        <a href={`/news/${post.id}`} target="_blank" rel="noopener noreferrer">{tr("查看页面")}</a>
      </div>
      <Notice error={error} notice={notice} />
      <form action={savePostAction} className="grid gap-5">
        <input type="hidden" name="id" value={post.id} />
        {prepared && <input type="hidden" name="agent_item" value={from} />}
        {prepared && <p className="notice notice-ok">{tr("下面是你的 AI 助手准备的内容，还没有保存。看一下预览，满意后再保存；不想要就直接离开这个页面。")}</p>}
        <section className="card grid gap-3">
          <div><label className="label" htmlFor="title">{tr("标题")}</label><input id="title" name="title" className="input" defaultValue={post.title} required maxLength={120} /></div>
          <div><label className="label" htmlFor="summary">{tr("摘要")}</label><input id="summary" name="summary" className="input" defaultValue={post.summary} maxLength={300} /></div>
          <div>
            <label className="label" htmlFor="external_url">{tr("原文链接（选填）")}</label>
            <input id="external_url" name="external_url" type="url" className="input" defaultValue={post.external_url ?? ""} placeholder="https://" />
            <p className="muted text-xs mt-1">{tr("这条新闻已经发在别处（例如公众号）时才需要填。填了以后，新闻里会多一个“阅读原文”的链接；如果下面没有写正文，点标题就直接打开原文。")}</p>
          </div>
          {!post.html && post.body_md && <p className="muted text-sm">{tr("这条新闻原来的正文是纯文字，仍会照常显示。在下面粘贴新的正文并保存后，就改用新的正文。")}</p>}
        </section>
        <PageEditor
          initial={prepared?.payload.html ?? post.html}
          prompt={{
            siteName: chapter.name, siteUrl: urlOn(host), pageTitle: post.title, pageUrl: urlOn(host, `/news/${post.id}`), news: true,
            primaryColor: chapter.settings.primaryColor ?? "#1f5a2e", accentColor: chapter.settings.accentColor ?? "#b8503c",
          }}
          pictures={pictures.map((a) => ({ url: urlOn(host, `/files/${a.id}.${a.storage_key.split(".").pop()}`), name: a.filename }))}
          ownHosts={ownHosts}
          lang={(await getSiteLanguage()).lang}
          uploadTo="/admin/upload"
        />
        <div className="flex flex-wrap gap-3 sticky bottom-0 bg-white/95 border-t py-3 px-1" style={{ borderColor: "var(--line)" }}>
          <button className="btn" type="submit">{tr("保存")}</button>
          <a className="btn btn-ghost" href="/admin/posts">{tr("返回新闻列表")}</a>
        </div>
      </form>
    </div>
  );
}
