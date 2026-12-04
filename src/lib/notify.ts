import { getTr } from "@/i18n/server";
// The one notification the platform sends: an email to the author of a post (or
// the organiser of an event) when someone else replies. Members can switch it
// off in their profile. A failure here never blocks the reply itself.
import { withContext } from "./db";
import { sendEmail } from "./email";
import { getHost, urlOn } from "./tenant";

export async function notifyReply(opts: {
  chapterId: string; personId: string; replierName: string;
  on: { topicId: string } | { eventId: string };
  /** Address of the global community, for content shared with every chapter. */
  globalOrigin: string | null;
}): Promise<void> {
  try {
    const tr = await getTr();
    const topicId = "topicId" in opts.on ? opts.on.topicId : null;
    const eventId = "eventId" in opts.on ? opts.on.eventId : null;
    const [to] = await withContext({ chapterId: opts.chapterId, personId: opts.personId }, (tx) =>
      tx<{ email: string; name: string; title: string; shared: boolean }[]>`select * from reply_recipient(${topicId}, ${eventId})`,
    );
    if (!to) return;
    const path = topicId ? `/community/t/${topicId}` : `/community/e/${eventId}`;
    // Shared content has a page in the global community; local content lives on its chapter's address.
    const link = to.shared && opts.globalOrigin ? `${opts.globalOrigin}${path}` : urlOn(await getHost(), path);
    await sendEmail({
      to: to.email,
      subject: tr("{0} 回复了「{1}」", [opts.replierName, to.title]),
      text: tr("{0}，您好！\n\n{1} 回复了「{2}」。点这里查看：\n\n{3}\n\n不想收到这类邮件？可以在“我的档案”里关闭。", [to.name, opts.replierName, to.title, link]),
    });
  } catch (error) {
    console.error("reply notification failed", error);
  }
}
