import { tr, rich } from "@/i18n";
import type { Chapter } from "@/lib/types";

/** How someone without an invitation gets one. Shown wherever a visitor hits the invitation wall. */
export function HowToJoin({ chapter }: { chapter: Chapter }) {
  const email = chapter.settings.contactEmail;
  if (chapter.kind === "network") {
    return (
      <>{tr("ui.join_any_chapter_to_get_in_joining")}{" "}<a href="/">{tr("ui.see_all_chapters")}</a></>
    );
  }
  return (
    <>{email ? rich(tr, "ui.how_to_join_with_email", [<a href={`mailto:${email}`}>{email}</a>]) : tr("ui.how_to_join")}</>
  );
}
