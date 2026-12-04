import { tr } from "@/i18n";
import { db, withContext } from "@/lib/db";
import type { RequestContext } from "@/lib/auth";
import { can } from "@/lib/access";
import { currentPath } from "@/lib/guard";
import { eventDate, networkEvents } from "@/lib/community";
import { requestJoinAction } from "@/app/community/actions";
import { Icon } from "@/components/ui";
import { HowToJoin } from "@/components/HowToJoin";
import { globalUrl } from "@/app/community/member";

/** What anyone who is not a member of this chapter sees at /community: what it is, and how to get in. */
export async function CommunityIntro({ ctx }: { ctx: RequestContext }) {
  const { chapter, session, viewer } = ctx;
  const isNetwork = chapter.kind === "network";
  const count = isNetwork
    ? 0
    : (await withContext({ chapterId: chapter.id }, (tx) =>
        tx<{ n: number }[]>`select count(*)::int as n from memberships where chapter_id = ${chapter.id} and status = 'active'`))[0].n;
  const global = isNetwork ? null : await globalUrl();
  // Send the visitor back to exactly the page they tapped once they have signed in.
  const path = await currentPath("/community");
  // A link to something shared with every chapter may say what it is about before sign-in: the title only.
  const linked = path.match(/^\/community\/(t|e)\/([0-9a-f-]{36})/i);
  const [teaser] = linked
    ? await db()<{ title: string; chapter_name: string }[]>`select * from shared_teaser(${linked[1] === "t" ? linked[2] : null}, ${linked[1] === "e" ? linked[2] : null})`
    : [];
  // An alumnus of another chapter can apply to join this one, and sees what is coming up here.
  const alumnusElsewhere = !isNetwork && Boolean(session?.person) && viewer.isActiveMemberAnywhere && !viewer.membership;
  const upcoming = alumnusElsewhere || viewer.membership?.status === "pending"
    ? (await withContext({ chapterId: chapter.id, personId: session!.person!.id }, (tx) => networkEvents(tx, { chapterId: chapter.id, upcoming: true }))).slice(0, 3)
    : [];
  const points: [string, string, string][] = isNetwork ? [
    ["posts", tr("各地校友的分享"), tr("各地校友会成员分享给全部校友的帖子。")],
    ["events", tr("各地的活动"), tr("出差或搬家时，看看当地校友会的聚会。")],
    ["members", tr("校友录"), tr("按年级、专业找到各地的校友。")],
  ] : [
    ["hello", tr("认识校友"), tr("看看有哪些校友在身边，打个招呼。")],
    ["posts", tr("分享身边事"), tr("在论坛聊聊近况、提问、互相推荐。")],
    ["events", tr("一起参加活动"), tr("查看近期聚会，看看谁会去。")],
  ];
  return (
    <div className="mx-auto max-w-2xl">
      {teaser && (
        <section className="card mb-4" data-testid="teaser">
          <div className="muted text-sm">{teaser.chapter_name}{tr("的校友分享了")}</div>
          <div className="text-lg font-bold mt-1">{teaser.title}</div>
          <div className="muted text-sm mt-1">{tr("登录后查看全文和回复。")}</div>
        </section>
      )}
      <section className="card !p-8 sm:!p-10 text-center">
        <h1 className="text-2xl sm:text-3xl font-bold">{isNetwork ? tr("全球校友社区") : tr("校友社区")}</h1>
        <p className="muted mt-3 text-[1.05rem]">
          {isNetwork ? tr("各地校友会成员共用的社区，汇集各地校友会分享给全部校友的内容。") : tr("{0}成员专属的交流空间，只对本会校友开放。", [chapter.name])}
        </p>
        {(
          <ul className="grid gap-4 sm:grid-cols-3 text-left mt-8">
            {points.map(([icon, title, text]) => (
              <li key={title}>
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "var(--soft)", color: "var(--brand)" }}><Icon name={icon} /></span>
                <div className="font-semibold mt-2">{title}</div>
                <div className="muted text-sm">{text}</div>
              </li>
            ))}
          </ul>
        )}
        {count > 0 && <p className="mt-8 text-sm muted" data-testid="member-count">{tr("已有 ")}{count}{tr(" 位校友加入")}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!session?.person && <a className="btn" href={`/signin?next=${encodeURIComponent(path)}`}>{tr("登录")}</a>}
          {alumnusElsewhere && <form action={requestJoinAction}><button className="btn" type="submit">{tr("申请加入")}{chapter.name}</button></form>}
          {global && can(viewer, "directory.read") && <a className="btn" href={global}>{tr("去全球校友社区")}</a>}
          {can(viewer, "directory.read") && <a className="btn btn-ghost" href="/directory">{tr("查看各地校友录")}</a>}
        </div>
        {alumnusElsewhere && (
          <p className="notice notice-ok mt-6 text-left" role="status">
            {session!.person!.name}{tr("，您已经是其他校友会的校友，可以申请加入")}{chapter.name}{tr("，本会管理员批准后即可进入。请本会任何一位成员发一个邀请链接也可以，那样会立即加入。")}
          </p>
        )}
        {viewer.membership?.status === "pending" && (
          <p className="notice notice-ok mt-6 text-left" role="status">
            {session!.person!.name}{tr("，您加入")}{chapter.name}{tr("的申请已提交，正在等待本会管理员批准。")}
          </p>
        )}
        {session?.person && !isNetwork && !alumnusElsewhere && viewer.membership?.status !== "active" && viewer.membership?.status !== "pending" && (
          <p className="notice notice-err mt-6 text-left" role="status">
            {session.person.name}{tr("，您还不是")}{chapter.name}{tr("的成员，所以看不到这里的内容。")}<HowToJoin chapter={chapter} />
          </p>
        )}
        {upcoming.length > 0 && (
          <div className="mt-6 text-left" data-testid="intro-events">
            <div className="font-semibold mb-2">{chapter.name}{tr("的近期活动")}</div>
            <ul className="grid gap-2 text-sm">
              {upcoming.map((e) => <li key={e.id}>{eventDate(e.starts_at, e.timezone).full} · {global ? <a href={`${global.replace(/\/community$/, "")}/community/e/${e.id}`}>{e.title}</a> : e.title}</li>)}
            </ul>
          </div>
        )}
        {!session?.person && <p className="muted text-sm mt-6" data-testid="how-to-join"><HowToJoin chapter={chapter} /></p>}
        {session?.person && isNetwork && <p className="notice notice-err mt-6 text-left" role="status">{tr("您还没有加入任何校友会，所以看不到这里的内容。")}</p>}
      </section>
    </div>
  );
}
