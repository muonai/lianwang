import { redirect } from "next/navigation";
import { MemberDirectory } from "@/components/MemberDirectory";
import { communityMember, networkViewer } from "../member";

export default async function Members({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await networkViewer()) redirect("/directory");
  const member = await communityMember();
  if (!member) return null;
  return <MemberDirectory chapter={member.chapter} personId={member.person.id} basePath="/community/members" sp={await searchParams} />;
}
