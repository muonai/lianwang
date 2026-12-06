import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, locale } from "@/i18n";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { Notice, flash } from "@/components/Notice";
import type { PostRow } from "@/lib/types";
import { createPostAction, deletePostAction } from "../actions";

export default async function AdminPosts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("content.edit", "/admin/posts");
  const { error, notice } = flash(await searchParams);
  const posts = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<PostRow[]>`select id, title, summary, external_url, published_at from posts where chapter_id = ${chapter.id} order by published_at desc limit 100`,
  );
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("新闻")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card">
        <h2 className="font-bold mb-1">{tr("发布新闻")}</h2>
        <p className="muted text-sm mb-3">{tr("先写标题。下一步可以补充摘要，并和你的 AI 助手一起写正文。")}</p>
        <form action={createPostAction} className="grid gap-3">
          <div><label className="label" htmlFor="title">{tr("标题")}</label><input id="title" name="title" className="input" required maxLength={120} /></div>
          <div><label className="label" htmlFor="external_url">{tr("公众号文章链接（选填，填写后点击标题直接打开原文）")}</label><input id="external_url" name="external_url" type="url" className="input" placeholder="https://mp.weixin.qq.com/s/..." /></div>
          <div><button className="btn" type="submit">{tr("发布")}</button></div>
        </form>
      </section>
      <section className="card overflow-x-auto">
        <table className="grid-table">
          <thead><tr><th>{tr("标题")}</th><th>{tr("日期")}</th><th>{tr("来源")}</th><th></th></tr></thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td className="font-semibold">{p.title}</td>
                <td className="whitespace-nowrap">{p.published_at.toLocaleDateString(locale())}</td>
                <td>{p.external_url ? tr("公众号") : tr("本站")}</td>
                <td className="flex gap-2"><a className="btn btn-sm btn-ghost" href={`/admin/posts/${p.id}`}>{tr("编辑")}</a><form action={deletePostAction}><input type="hidden" name="id" value={p.id} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("删除")} /></form></td>
              </tr>
            ))}
          </tbody>
        </table>
        {posts.length === 0 && <p className="muted text-sm">{tr("还没有新闻。")}</p>}
      </section>
    </div>
  );
}
