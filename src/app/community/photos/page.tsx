import { tr } from "@/i18n";
import { redirect } from "next/navigation";
import { withContext } from "@/lib/db";
import { can } from "@/lib/access";
import { timeAgo } from "@/lib/community";
import { getContext } from "@/lib/auth";
import { Notice, flash } from "@/components/Notice";
import { PhotoWall, type WallPhoto } from "@/components/community/PhotoWall";
import { communityMember, networkViewer } from "../member";
import { addToLibraryAction } from "../actions";

const POSTS_PER_PAGE = 24;

export async function generateMetadata() {
  return { title: tr("community.photos") };
}

/** The photos of this chapter's posts, newest first. Nothing is uploaded here: it is a view of what members posted. */
export default async function CommunityPhotos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await networkViewer()) redirect("/community");
  const member = await communityMember();
  if (!member) return null;
  const sp = await searchParams;
  const { error, notice } = flash(sp);
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? new Date(sp.before) : null;
  const rows = await withContext({ chapterId: member.chapter.id, personId: member.person.id }, (tx) =>
    tx<{ id: string; title: string; created_at: Date; by: string; images: string[] }[]>`
      select t.id, t.title, t.created_at, p.name as by, t.images
      from topics t join persons p on p.id = t.author_id
      where t.chapter_id = ${member.chapter.id} and t.deleted_at is null and jsonb_array_length(t.images) > 0
        and (${before}::timestamptz is null or t.created_at < ${before})
      order by t.created_at desc limit ${POSTS_PER_PAGE + 1}`,
  );
  const more = rows.length > POSTS_PER_PAGE;
  const posts = rows.slice(0, POSTS_PER_PAGE);
  const photos: WallPhoto[] = posts.flatMap((t) => t.images.map((src) => ({ src, href: `/community/t/${t.id}`, title: t.title, by: t.by, when: timeAgo(t.created_at) })));
  const admin = can((await getContext())!.viewer, "content.edit");
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-bold">{tr("community.photos")}</h1>
        <p className="muted text-sm mt-1">{tr("community.every_photo_posted_here_is_gathered_on")}</p>
      </div>
      <Notice error={error} notice={notice} />
      {photos.length === 0 ? <p className="muted">{tr("community.no_photos_yet")}</p> : (
        <PhotoWall photos={photos} addToLibrary={admin ? addToLibraryAction : undefined} />
      )}
      {more && <a className="btn btn-ghost justify-self-start" href={`/community/photos?before=${encodeURIComponent(posts[posts.length - 1].created_at.toISOString())}`}>{tr("community.earlier_photos")}</a>}
    </div>
  );
}
