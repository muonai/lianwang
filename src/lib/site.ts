// Read-side queries for the public chapter site. Cached in memory and
// invalidated whenever an admin changes something in that chapter.
import { withContext } from "./db";
import { cached, invalidate, PUBLIC_TTL_MS } from "./cache";
import type { EventRow, PostRow } from "./types";

export type NavItem = { slug: string; title: string };
export type PublicPage = { id: string; slug: string; title: string; html: string };

export function invalidateSite(chapterId: string) {
  invalidate(`site:${chapterId}:`);
}

export function getNav(chapterId: string): Promise<NavItem[]> {
  return cached(`site:${chapterId}:nav`, PUBLIC_TTL_MS, () =>
    withContext({ chapterId }, async (tx) => [
      ...(await tx<NavItem[]>`
        select slug, title from pages
        where chapter_id = ${chapterId} and status = 'published' and show_in_nav
        order by nav_order, title`),
    ]),
  );
}

export function getPublicPage(chapterId: string, slug: string): Promise<PublicPage | null> {
  return cached(`site:${chapterId}:page:${slug}`, PUBLIC_TTL_MS, () =>
    withContext({ chapterId }, async (tx) => {
      const [row] = await tx<PublicPage[]>`
        select id, slug, title, html from pages
        where chapter_id = ${chapterId} and slug = ${slug} and status = 'published'`;
      return row ?? null;
    }),
  );
}

export function listPosts(chapterId: string, limit: number): Promise<PostRow[]> {
  return cached(`site:${chapterId}:posts:${limit}`, PUBLIC_TTL_MS, () =>
    withContext({ chapterId }, async (tx) => [
      ...(await tx<PostRow[]>`
        select id, title, summary, cover_url, external_url, body_md, published_at, (html <> '' or body_md <> '') as has_body from posts
        where chapter_id = ${chapterId} and published_at <= now()
        order by published_at desc limit ${limit}`),
    ]),
  );
}

export function getPost(chapterId: string, id: string): Promise<PostRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Promise.resolve(null);
  return cached(`site:${chapterId}:post:${id}`, PUBLIC_TTL_MS, () =>
    withContext({ chapterId }, async (tx) => {
      const [row] = await tx<PostRow[]>`
        select id, title, summary, cover_url, external_url, body_md, html, published_at from posts
        where chapter_id = ${chapterId} and id = ${id} and published_at <= now()`;
      return row ?? null;
    }),
  );
}

export function listEvents(chapterId: string, limit: number): Promise<EventRow[]> {
  return cached(`site:${chapterId}:events:${limit}`, PUBLIC_TTL_MS, () =>
    withContext({ chapterId }, async (tx) => [
      ...(await tx<EventRow[]>`
        select id, title, starts_at, location, luma_url, summary, timezone from events
        where chapter_id = ${chapterId} and visibility = 'public'
        order by (starts_at < now() - interval '1 day'), abs(extract(epoch from starts_at - now()))
        limit ${limit}`),
    ]),
  );
}
