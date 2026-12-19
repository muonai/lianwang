import { getForumLabels } from "@/lib/language";

/** A post's label by its code. A label the installation has since removed shows nothing. */
export async function LabelTag({ code }: { code: string | null | undefined }) {
  const label = code ? (await getForumLabels()).find((l) => l.code === code) : null;
  return label ? <span className="tag mr-2 align-middle">{label.name}</span> : null;
}
