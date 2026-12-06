import { getTr } from "@/i18n/server";
import { notFound } from "next/navigation";
import { requirePerson } from "@/lib/guard";
import { can } from "@/lib/access";
import { MemberDirectory } from "@/components/MemberDirectory";

export async function generateMetadata() {
  return { title: (await getTr())("common.member_directory") };
}

/** The member list for people outside this chapter's community: other chapters' members and the network home. */
export default async function Directory({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person, viewer } = await requirePerson("/directory");
  if (!can(viewer, "directory.read")) notFound();
  return <MemberDirectory chapter={chapter} personId={person.id} basePath="/directory" sp={await searchParams} />;
}
