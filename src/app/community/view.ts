import type { View } from "@/components/community/Cards";
import type { Space } from "@/lib/community";
import { globalUrl } from "./member";

/** How cards behave inside a chapter's community. */
export async function chapterView(): Promise<View> {
  const url = await globalUrl("");
  return { global: false, memberBase: "/community/members", globalOrigin: url };
}

export const composerSpaces = (spaces: Space[], isAdmin: boolean, groups: { id: string; title: string }[] = [], labels: { code: string; name: string }[] = []) =>
  spaces
    .filter((s) => s.kind === "posts" && (!s.admins_only || isAdmin))
    // Labels are offered in the forum, where posts of every kind land, when the installation defined any.
    .map((s) => ({ slug: s.slug, name: s.name, withTitle: s.with_title, maxAudience: s.max_audience, defaultAudience: s.default_audience, labels: s.slug === "forum" && labels.length > 0 ? labels : undefined,
      // A forum post can belong to one interest group.
      groups: s.slug === "forum" ? groups : undefined }));
