import { tr } from "@/i18n";
import type { Chapter } from "@/lib/types";

/** How someone without an invitation gets one. Shown wherever a visitor hits the invitation wall. */
export function HowToJoin({ chapter }: { chapter: Chapter }) {
  const email = chapter.settings.contactEmail;
  if (chapter.kind === "network") {
    return (
      <>{tr("加入任何一个校友会后即可进入。校友会采用邀请制：可以在当地校友会的微信群里请校友发一个邀请链接，或者发邮件给当地校友会的管理邮箱。")}<a href="/">{tr("查看各地校友会")}</a></>
    );
  }
  return (
    <>
      {tr("校友会采用邀请制：可以在本会的微信群里请任何一位已加入的校友发一个邀请链接")}
      {email ? <>{tr("，或者发邮件到 ")}<a href={`mailto:${email}`}>{email}</a>{tr(" 说明您的年级和专业")}</> : tr("，或者联系本会理事")}{tr("。")}
    </>
  );
}
