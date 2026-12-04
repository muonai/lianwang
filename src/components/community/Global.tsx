import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, msg } from "@/i18n";
// The global community's pages. Everything shown here comes through the
// database doorways: content each chapter's members marked for all chapters.
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { ANNOUNCEMENT_DAYS, eventDate, isUuid, likePattern, networkEvents, networkReplies, networkTopics, type EventCard, type TopicCard } from "@/lib/community";
import { TOPIC_LABELS, isLabel } from "@/lib/spaces";
import { getHost, hostForChapter, listChapters, urlOn } from "@/lib/tenant";
import { Avatar, Icon } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { Notice, flash } from "@/components/Notice";
import { Byline, EventCardView, Photos, ReplyForm, ReplyList, TopicCardView, type View } from "./Cards";
import { ShareButton } from "./ShareButton";
import type { networkViewer } from "@/app/community/member";
import {
  createAnnouncementAction, deleteAnnouncementAction, forwardAction, narrowTopicAction, networkDeleteReplyAction, networkReplyAction, networkToggleAttendAction,
  saveFollowAction,
} from "@/app/community/network-actions";

type Net = NonNullable<Awaited<ReturnType<typeof networkViewer>>>;
type SP = Record<string, string | undefined>;

const VIEW: View = { global: true, memberBase: "/directory", globalOrigin: null };
const SPACES: Record<string, { name: string; line: string }> = {
  announcements: { name: msg("公告"), line: msg("平台管理员发布，关于平台维护和整个联网的事。") },
  forum: { name: msg("论坛"), line: msg("各地校友会成员分享给全部校友的帖子。") },
  hello: { name: msg("打个招呼"), line: msg("各地新加入的校友。") },
  groups: { name: msg("兴趣小组"), line: msg("各地校友发起的小组，很多可以线上参加。") },
  events: { name: msg("活动"), line: msg("各地校友会公开的活动，以及面向全部校友的活动。") },
};

/** Members write in their own chapter; this says so and links there. */
async function WhereToPost({ net }: { net: Net }) {
  const host = await getHost();
  const chapters = await listChapters();
  const mine = await Promise.all(
    net.memberships.filter((m) => m.status === "active").map(async (m) => ({
      name: chapters.find((c) => c.id === m.chapter_id)?.name,
      host: await hostForChapter(m.chapter_id, host),
    })),
  );
  return (
    <section className="card !py-4 text-sm" data-testid="where-to-post">
      <span className="muted">{tr("想发帖？在自己校友会的社区发帖，保持“各地校友都能看到和回复”，就会出现在这里。")}</span>{" "}
      {mine.filter((m) => m.host && m.name).map((m) => (
        <a key={m.host} className="font-semibold mr-3" href={urlOn(m.host!, "/community")}>{tr("去")}{m.name}</a>
      ))}
    </section>
  );
}

/**
 * Which chapters the reader sees here. All of them unless they turned some off;
 * the chips then show only the ones they kept, and the choice is one tap away.
 */
function ChapterFilter({ chapters, hidden, current, base }: { chapters: { id: string; slug: string; name: string }[]; hidden: string[]; current?: string; base: string }) {
  const shown = chapters.filter((c) => !hidden.includes(c.id) || c.slug === current);
  const some = shown.length < chapters.length;
  return (
    <div className="grid gap-2">
      <nav aria-label={tr("按校友会筛选")} className="flex flex-wrap gap-2">
        <a className="chip-link" href={base} aria-current={!current ? "page" : undefined}>{some ? tr("我关注的校友会") : tr("全部校友会")}</a>
        {shown.map((c) => (
          <a key={c.slug} className="chip-link" href={`${base}?chapter=${c.slug}`} aria-current={current === c.slug ? "page" : undefined}>{c.name}</a>
        ))}
      </nav>
      <details className="text-sm" data-testid="follow">
        <summary className="cursor-pointer muted">
          {some ? tr("正在显示 {0} / {1} 个校友会的内容", [chapters.length - hidden.filter((h) => chapters.some((c) => c.id === h)).length, chapters.length]) : tr("正在显示全部校友会的内容")}
          {tr(" · ")}<span style={{ color: "var(--brand)" }}>{tr("选择校友会")}</span>
        </summary>
        <form action={saveFollowAction} className="card mt-2 grid gap-3">
          <input type="hidden" name="back" value={base} />
          <p className="muted">{tr("只显示您勾选的校友会分享的帖子和活动。新加入的校友会默认显示。公告始终显示。")}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {chapters.map((c) => (
              <label key={c.id} className="flex items-center gap-2"><input type="checkbox" name="show" value={c.id} defaultChecked={!hidden.includes(c.id)} />{c.name}</label>
            ))}
          </div>
          <div><button className="btn btn-sm" type="submit">{tr("保存")}</button></div>
        </form>
      </details>
    </div>
  );
}

/**
 * Lets a member bring a shared post or event into their own chapter's 论坛.
 * Offered for each chapter they belong to other than the one it came from.
 */
async function ForwardBox({ net, target, sourceChapterId, back }: { net: Net; target: { topic: string } | { event: string }; sourceChapterId?: string; back: string }) {
  const chapters = await listChapters();
  const mine = net.memberships
    .filter((m) => m.status === "active" && m.chapter_id !== sourceChapterId)
    .map((m) => chapters.find((c) => c.id === m.chapter_id && c.kind === "chapter"))
    .filter((c) => c !== undefined);
  if (mine.length === 0) return null;
  return (
    <form action={forwardAction} className="card grid gap-3" data-testid="forward-box">
      <h2 className="font-bold">{tr("转发到本会")}</h2>
      <p className="muted text-sm">{tr("转发后会出现在您所在校友会的论坛和动态里，附带原内容的预览，方便附近的校友会互相分享活动。")}</p>
      {"topic" in target ? <input type="hidden" name="topic" value={target.topic} /> : <input type="hidden" name="event" value={target.event} />}
      <input type="hidden" name="back" value={back} />
      {mine.length > 1 ? (
        <select name="chapter" className="select" aria-label={tr("转发到哪个校友会")}>
          {mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      ) : (
        <input type="hidden" name="chapter" value={mine[0].id} />
      )}
      <textarea name="comment" className="textarea !min-h-[3.5rem]" placeholder={tr("说点什么（选填）")} aria-label={tr("转发附言")} maxLength={1000} />
      <div><button className="btn btn-sm" type="submit">{tr("转发到")}{mine.length === 1 ? mine[0].name : tr("所选校友会")}</button></div>
    </form>
  );
}

type Item = { at: Date } & ({ kind: "topic"; topic: TopicCard } | { kind: "event"; event: EventCard });

export async function GlobalFeed({ net, sp }: { net: Net; sp: SP }) {
  const { error, notice } = flash(sp);
  const chapters = (await listChapters()).filter((c) => c.kind === "chapter");
  const chapter = chapters.find((c) => c.slug === sp.chapter);
  const hidden = net.person.hidden_chapters;
  const off = chapter ? [] : hidden; // a chapter opened by its chip is shown whatever the choice
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? new Date(sp.before) : undefined;
  const PAGE = 30;
  const data = await withContext({ chapterId: net.chapter.id, personId: net.person.id }, async (tx) => ({
    announcements: before || chapter ? [] : await networkTopics(tx, { space: "announcements", limit: 3 }),
    // Greetings have their own tab so they do not crowd the feed.
    topics: await networkTopics(tx, { exclude: ["announcements", "hello"], chapterId: chapter?.id, before, limit: PAGE, hidden: off }),
    events: before ? [] : await networkEvents(tx, { chapterId: chapter?.id, upcoming: true, hidden: off }),
  }));
  const items: Item[] = [
    ...data.topics.map((topic) => ({ kind: "topic" as const, topic, at: topic.last_activity_at })),
    ...data.events.slice(0, 10).map((event) => ({ kind: "event" as const, event, at: event.created_at })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const last = data.topics.at(-1);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="grid grid-cols-1 gap-4 content-start min-w-0">
        <div>
          <h1 className="text-2xl font-bold">{tr("全球校友社区")}</h1>
          <p className="muted text-sm mt-1">{tr("各地校友会成员分享给全部校友的帖子和活动。每条内容都标明来自哪个校友会。")}</p>
        </div>
        <Notice error={error} notice={notice} />
        <ChapterFilter chapters={chapters} hidden={hidden} current={chapter?.slug} base="/community" />
        <WhereToPost net={net} />
        {data.announcements.map((a) => (
          <section key={a.id} className="card" data-testid="announcement" style={{ borderColor: "color-mix(in srgb, var(--brand) 35%, white)" }}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold"><a href={`/community/t/${a.id}`} style={{ color: "var(--ink)" }}>{a.title}</a></h2>
              <span className="badge"><Icon name="pin" size={13} />{tr("公告")}</span>
            </div>
            <div className="mt-2"><Markdown>{a.body_md}</Markdown></div>
          </section>
        ))}
        {items.length === 0 && <p className="muted">{tr("还没有校友会分享内容。")}</p>}
        {items.map((item) =>
          item.kind === "topic"
            ? <TopicCardView key={item.topic.id} topic={item.topic} view={VIEW} />
            : <EventCardView key={item.event.id} event={item.event} back="/community" view={VIEW} attendAction={networkToggleAttendAction} />,
        )}
        {data.topics.length === PAGE && last && (
          <a className="btn btn-ghost justify-self-center" href={`/community?${chapter ? `chapter=${chapter.slug}&` : ""}before=${encodeURIComponent(last.last_activity_at.toISOString())}`}>{tr("更早的帖子")}</a>
        )}
      </div>
      <aside className="grid gap-4 content-start">
        <section className="card">
          <h2 className="font-bold mb-3">{tr("各地近期活动")}</h2>
          {data.events.length === 0 ? <p className="muted text-sm">{tr("暂无活动。")}</p> : (
            <ul className="grid gap-3">
              {data.events.slice(0, 5).map((e) => {
                const d = eventDate(e.starts_at, e.timezone);
                return (
                  <li key={e.id} className="flex gap-3">
                    <div className="date-tile"><b>{d.day}</b><span>{d.month}</span></div>
                    <div className="min-w-0 leading-snug">
                      <a className="font-semibold" style={{ color: "var(--ink)" }} href={`/community/e/${e.id}`}>{e.title}</a>
                      <div className="muted text-sm">{e.chapter_name}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

export async function GlobalSpace({ net, slug, sp }: { net: Net; slug: string; sp: SP }) {
  const space = SPACES[slug];
  if (!space) notFound();
  const { error, notice } = flash(sp);
  const chapters = (await listChapters()).filter((c) => c.kind === "chapter");
  const chapter = chapters.find((c) => c.slug === sp.chapter);
  const hidden = net.person.hidden_chapters;
  const off = chapter ? [] : hidden; // a chapter opened by its chip is shown whatever the choice
  const base = `/community/s/${slug}`;
  const label = slug === "forum" && isLabel(sp.label) ? sp.label : null;
  const data = await withContext({ chapterId: net.chapter.id, personId: net.person.id }, async (tx) => ({
    topics: slug === "events" ? [] : await networkTopics(tx, { space: slug, chapterId: chapter?.id, limit: 60, label, q: likePattern(sp.q), hidden: slug === "announcements" ? [] : off }),
    events: slug === "events" ? await networkEvents(tx, { chapterId: chapter?.id, hidden: off }) : [],
  }));
  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold">{tr(space.name)}</h1>
        <p className="muted text-sm mt-1">{tr(space.line)}</p>
      </div>
      <Notice error={error} notice={notice} />
      {slug === "announcements" ? (
        net.isPlatformAdmin && (
          <form action={createAnnouncementAction} className="card grid gap-3" data-testid="announce-form">
            <p className="text-sm muted">{tr("公告会置顶显示在每个校友会的动态里 ")}{ANNOUNCEMENT_DAYS}{tr(" 天。请只用于平台维护和关系到整个联网的事。")}</p>
            <input name="title" className="input font-semibold" placeholder={tr("标题")} aria-label={tr("标题")} maxLength={100} required />
            <textarea name="body" className="textarea" placeholder={tr("公告内容")} aria-label={tr("正文")} maxLength={5000} required />
            <div><button className="btn" type="submit">{tr("发布公告")}</button></div>
          </form>
        )
      ) : (
        <>
          <ChapterFilter chapters={chapters} hidden={hidden} current={chapter?.slug} base={base} />
          {slug === "forum" && (
            <div className="flex flex-wrap items-center justify-between gap-3" data-testid="forum-tools">
              <nav aria-label={tr("按类型筛选")} className="flex flex-wrap gap-2">
                <a className="chip-link" href={base} aria-current={!label ? "page" : undefined}>{tr("全部类型")}</a>
                {TOPIC_LABELS.map((l) => <a key={l} className="chip-link" href={`${base}?label=${encodeURIComponent(l)}`} aria-current={label === l ? "page" : undefined}>{tr(l)}</a>)}
              </nav>
              <form action={base} className="flex gap-2">
                {label && <input type="hidden" name="label" value={label} />}
                <input name="q" className="input !w-44 !py-1" placeholder={tr("搜索帖子")} defaultValue={sp.q ?? ""} aria-label={tr("搜索帖子")} />
                <button className="btn btn-sm btn-ghost" type="submit">{tr("搜索")}</button>
              </form>
            </div>
          )}
          {slug !== "events" && <WhereToPost net={net} />}
        </>
      )}
      {slug === "events"
        ? data.events.map((e) => <EventCardView key={e.id} event={e} back={base} view={VIEW} attendAction={networkToggleAttendAction} />)
        : data.topics.map((t) => <TopicCardView key={t.id} topic={t} view={VIEW} />)}
      {data.topics.length + data.events.length === 0 && <p className="muted">{tr("这里还没有内容。")}</p>}
    </div>
  );
}

export async function GlobalTopic({ net, id, sp }: { net: Net; id: string; sp: SP }) {
  if (!isUuid(id)) notFound();
  const { error, notice } = flash(sp);
  const data = await withContext({ chapterId: net.chapter.id, personId: net.person.id }, async (tx) => {
    const [topic] = await networkTopics(tx, { id });
    if (!topic) return null;
    // A shared group's page lists its posts that were shared too.
    const posts = topic.space_slug === "groups" ? await networkTopics(tx, { groupId: id, limit: 50 }) : [];
    return { topic, posts, replies: await networkReplies(tx, { topicId: id }) };
  });
  if (!data) notFound(); // not shared with all chapters, or deleted
  const { topic, replies } = data;
  const here = `/community/t/${topic.id}`;
  const isAnnouncement = topic.space_slug === "announcements";
  const isGroup = topic.space_slug === "groups";
  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl">
      <a className="text-sm" href={`/community/s/${topic.space_slug}`}>← {tr(SPACES[topic.space_slug]?.name ?? "全球校友社区")}</a>
      <Notice error={error} notice={notice} />
      <article className="card">
        {isGroup ? (
          <div>
            <span className="tag">{tr("兴趣小组")}</span>
            <h1 className="text-2xl font-bold mt-2">{topic.title}</h1>
            <p className="muted text-sm mt-1">{topic.chapter_name} · {tr("发起人 ")}<a href={`/directory/${topic.author_id}`} style={{ color: "var(--muted)" }}>{topic.author_name}</a></p>
          </div>
        ) : (
          <Byline id={topic.author_id} name={topic.author_name} when={topic.created_at} memberBase="/directory" where={isAnnouncement ? tr("公告") : topic.chapter_name} />
        )}
        <div className="mt-3">
          {topic.title && !isGroup && <h1 className="text-xl font-bold mb-2">{topic.title}</h1>}
          {topic.group_id && <p className="text-sm mb-2">{tr("小组：")}<a href={`/community/t/${topic.group_id}`}>{topic.group_title}</a></p>}
          <Markdown>{topic.body_md}</Markdown>
          <Photos images={topic.images} />
        </div>
        <div className="meta-row mt-4 pt-3 border-t" style={{ borderColor: "var(--line)" }}>
          <ShareButton title={topic.title || tr("{0}的帖子", [topic.author_name])} path={here} />
          {net.isPlatformAdmin && (isAnnouncement ? (
            <form action={deleteAnnouncementAction}><input type="hidden" name="id" value={topic.id} /><ConfirmSubmit label={tr("删除公告")} /></form>
          ) : (
            <form action={narrowTopicAction}><input type="hidden" name="id" value={topic.id} /><button type="submit">{tr("移出全球社区")}</button></form>
          ))}
        </div>
      </article>
      {data.posts.length > 0 && (
        <section className="grid gap-4" data-testid="group-posts">
          <h2 className="font-bold">{tr("小组帖子（{0}）", [data.posts.length])}</h2>
          {data.posts.map((p) => <TopicCardView key={p.id} topic={p} view={VIEW} />)}
        </section>
      )}
      <section className="card grid gap-4">
        <h2 className="font-bold">{replies.length > 0 ? tr("{0} 条回复", [replies.length]) : tr("回复")}</h2>
        <ReplyList replies={replies} back={here} memberBase="/directory" deleteAction={networkDeleteReplyAction} canDelete={(r) => r.author_id === net.person.id} />
        <ReplyForm action={networkReplyAction} target={{ topic: topic.id }} back={here} avatar={<Avatar id={net.person.id} name={net.person.name} size={34} />} />
      </section>
      {!isAnnouncement && <ForwardBox net={net} target={{ topic: topic.id }} sourceChapterId={topic.chapter_id} back={here} />}
    </div>
  );
}

export async function GlobalEvent({ net, id, sp }: { net: Net; id: string; sp: SP }) {
  if (!isUuid(id)) notFound();
  const { error, notice } = flash(sp);
  const data = await withContext({ chapterId: net.chapter.id, personId: net.person.id }, async (tx) => {
    const [event] = await networkEvents(tx, { id });
    return event ? { event, replies: await networkReplies(tx, { eventId: id }) } : null;
  });
  if (!data) notFound();
  const { event, replies } = data;
  const here = `/community/e/${event.id}`;
  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl">
      <a className="text-sm" href="/community/s/events">{tr("← 活动")}</a>
      <Notice error={error} notice={notice} />
      <EventCardView event={event} back={here} view={VIEW} attendAction={networkToggleAttendAction} />
      {event.details_md && <section className="card"><h2 className="font-bold mb-2">{tr("活动详情")}</h2><Markdown>{event.details_md}</Markdown></section>}
      {event.going_names.length > 0 && (
        <section className="card">
          <h2 className="font-bold mb-3">{tr("谁会去")}</h2>
          <ul className="flex flex-wrap gap-2" data-testid="going-list">{event.going_names.map((n, i) => <li key={i} className="tag !text-sm">{n}</li>)}</ul>
        </section>
      )}
      <section className="card grid gap-4">
        <h2 className="font-bold">{replies.length > 0 ? tr("{0} 条回复", [replies.length]) : tr("回复")}</h2>
        <ReplyList replies={replies} back={here} memberBase="/directory" deleteAction={networkDeleteReplyAction} canDelete={(r) => r.author_id === net.person.id} />
        <ReplyForm action={networkReplyAction} target={{ event: event.id }} back={here} avatar={<Avatar id={net.person.id} name={net.person.name} size={34} />} placeholder={tr("有问题？在这里说…")} />
      </section>
      <ForwardBox net={net} target={{ event: event.id }} sourceChapterId={event.chapter_id} back={here} />
    </div>
  );
}
