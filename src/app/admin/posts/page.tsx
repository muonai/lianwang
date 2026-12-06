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
    tx<PostRow[]>`select id, title, summary, external_url, published_at from posts where chapter_id = ${chapter.id} and published_at <> 'infinity' order by published_at desc limit 100`,
  );
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("common.news")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card">
        <h2 className="font-bold mb-1">{tr("admin.publish_news")}</h2>
        <p className="muted text-sm mb-3">{tr("admin.write_the_title_first_in_the_next")}</p>
        <form action={createPostAction} className="grid gap-3">
          <div><label className="label" htmlFor="title">{tr("common.title")}</label><input id="title" name="title" className="input" required maxLength={120} /></div>
          <div><button className="btn" type="submit">{tr("common.post")}</button></div>
        </form>
      </section>
      <section className="card overflow-x-auto">
        <table className="grid-table">
          <thead><tr><th>{tr("common.title")}</th><th>{tr("admin.date")}</th><th></th></tr></thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td className="font-semibold">{p.title}</td>
                <td className="whitespace-nowrap">{p.published_at.toLocaleDateString(locale())}</td>
                <td className="flex gap-2"><a className="btn btn-sm btn-ghost" href={`/admin/posts/${p.id}`}>{tr("common.edit")}</a><form action={deletePostAction}><input type="hidden" name="id" value={p.id} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("common.delete")} /></form></td>
              </tr>
            ))}
          </tbody>
        </table>
        {posts.length === 0 && <p className="muted text-sm">{tr("admin.no_news_yet")}</p>}
      </section>
    </div>
  );
}
