import { notFound } from "next/navigation";
import { requirePerson } from "@/lib/guard";
import { can } from "@/lib/access";
import { MemberProfile } from "@/components/MemberDirectory";

export default async function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { chapter, person, viewer } = await requirePerson(`/directory/${id}`);
  if (!can(viewer, "directory.read")) notFound();
  return (await MemberProfile({ chapter, personId: person.id, basePath: "/directory", id })) ?? notFound();
}
