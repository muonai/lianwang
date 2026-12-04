import { tr, locale } from "@/i18n";
import { notFound } from "next/navigation";
import { requireSite } from "@/lib/guard";
import { getPost } from "@/lib/site";
import { Markdown } from "@/components/Markdown";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { chapter } = await requireSite();
  const post = await getPost(chapter.id, (await params).id);
  if (!post) notFound();
  return (
    <article className="grid gap-4">
      <h1 className="text-2xl font-bold">{post.title}</h1>
      <div className="muted text-sm">
        {new Intl.DateTimeFormat(locale(), { dateStyle: "long", timeZone: "America/Los_Angeles" }).format(post.published_at)}
      </div>
      {post.external_url && (
        <p><a href={post.external_url} target="_blank" rel="noopener noreferrer">{tr("阅读公众号原文")}</a></p>
      )}
      <Markdown>{post.body_md || post.summary}</Markdown>
    </article>
  );
}
