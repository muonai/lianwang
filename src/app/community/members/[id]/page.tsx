import { notFound } from "next/navigation";
import { MemberProfile } from "@/components/MemberDirectory";
import { communityMember } from "../../member";

export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const member = await communityMember();
  if (!member) return null;
  const { id } = await params;
  return (await MemberProfile({ chapter: member.chapter, personId: member.person.id, basePath: "/community/members", id })) ?? notFound();
}
