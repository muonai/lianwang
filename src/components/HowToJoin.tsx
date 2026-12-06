import { tr } from "@/i18n";
import type { Chapter } from "@/lib/types";

/** How someone without an invitation gets one. Shown wherever a visitor hits the invitation wall. */
export function HowToJoin({ chapter }: { chapter: Chapter }) {
  const email = chapter.settings.contactEmail;
  if (chapter.kind === "network") {
    return (
      <>{tr("ui.join_any_chapter_to_get_in_joining")}<a href="/">{tr("ui.see_all_chapters")}</a></>
    );
  }
  return (
    <>
      {tr("ui.joining_is_by_invitation_ask_any_member")}
      {email ? <>{tr("ui.or_email")}<a href={`mailto:${email}`}>{email}</a>{tr("ui.with_a_few_words_about_yourself")}</> : tr("ui.or_contact_this_chapter_s_organisers")}{tr("common.period")}
    </>
  );
}
