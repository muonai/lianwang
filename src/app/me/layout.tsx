import type { ReactNode } from "react";
import { CommunityShell, GlobalShell } from "@/components/community/Shell";
import { communityMember, networkViewer } from "../community/member";

/** My profile and Invite members sit inside the community frame for members. */
export default async function MeLayout({ children }: { children: ReactNode }) {
  const member = await communityMember();
  if (member) return <CommunityShell chapterId={member.chapter.id} personId={member.person.id}>{children}</CommunityShell>;
  if (await networkViewer()) return <GlobalShell>{children}</GlobalShell>;
  return <>{children}</>;
}
