import { getContext } from "@/lib/auth";
import { can } from "@/lib/access";
import { getHost, hostForChapter, listChapters, urlOn } from "@/lib/tenant";

/**
 * The signed-in member of this chapter, or null. The community layout shows the
 * introduction to everyone else, so pages simply render nothing when this is null.
 */
export async function communityMember() {
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person || ctx.chapter.kind !== "chapter" || !can(ctx.viewer, "community.read")) return null;
  // Includes platform admins, who can open every chapter's community.
  return { chapter: ctx.chapter, person, viewer: ctx.viewer, isAdmin: can(ctx.viewer, "community.moderate") };
}

/** On the network home: a signed-in member of any chapter, or null. */
export async function networkViewer() {
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person || ctx.chapter.kind !== "network" || !can(ctx.viewer, "directory.read")) return null;
  return { chapter: ctx.chapter, person, memberships: ctx.memberships, isPlatformAdmin: ctx.viewer.isPlatformAdmin };
}

/** Address of the global community as reached from the site the visitor is on now. */
export async function globalUrl(path = "/community"): Promise<string | null> {
  const network = (await listChapters()).find((c) => c.kind === "network");
  const host = network ? await hostForChapter(network.id, await getHost()) : null;
  return host ? urlOn(host, path) : null;
}
