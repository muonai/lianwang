import { tr } from "@/i18n";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentPath, requireSite } from "@/lib/guard";
import { CommunityShell, GlobalShell } from "@/components/community/Shell";
import { CommunityIntro } from "@/components/community/Intro";
import { communityMember, networkViewer } from "./member";

export async function generateMetadata() {
  if (await networkViewer()) return { title: tr("common.global_community") };
  if (await communityMember()) return { title: tr("common.community") };
  // Not signed in: a link to something shared with every chapter may show its title.
  const linked = (await currentPath("")).match(/^\/community\/(t|e)\/([0-9a-f-]{36})/i);
  const [teaser] = linked
    ? await db()<{ title: string }[]>`select title from shared_teaser(${linked[1] === "t" ? linked[2] : null}, ${linked[1] === "e" ? linked[2] : null})`
    : [];
  return { title: teaser?.title ?? tr("common.community") };
}

/**
 * A chapter's community is for that chapter's members; the network home's is for
 * members of any chapter. Everyone else gets the introduction, on every path.
 */
export default async function CommunityLayout({ children }: { children: ReactNode }) {
  const site = await requireSite();
  if (site.chapter.kind === "site") notFound(); // public pages only
  const member = await communityMember();
  if (member) return <CommunityShell chapterId={member.chapter.id} personId={member.person.id}>{children}</CommunityShell>;
  if (await networkViewer()) return <GlobalShell>{children}</GlobalShell>;
  return <CommunityIntro ctx={site} />;
}
