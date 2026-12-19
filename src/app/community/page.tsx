import { tr } from "@/i18n";
import { withContext } from "@/lib/db";
import { ANNOUNCEMENT_DAYS, eventDate, listEvents, listGroups, listSpaces, networkEvents, attachSources, listTopics, networkTopics, newMembers, type EventCard, type TopicCard } from "@/lib/community";
import { Avatar, Icon } from "@/components/ui";
import { detailLine } from "@/lib/profile";
import { getForumLabels, getProfileFields } from "@/lib/language";
import { Markdown } from "@/components/Markdown";
import { Notice, flash } from "@/components/Notice";
import { Composer } from "@/components/community/Composer";
import { EventCardView, TopicCardView } from "@/components/community/Cards";
import { GlobalFeed } from "@/components/community/Global";
import { communityMember, networkViewer } from "./member";
import { chapterView, composerSpaces } from "./view";
import { createTopicAction, toggleAttendAction } from "./actions";

type Item = { at: Date; pinned: boolean } & ({ kind: "topic"; topic: TopicCard } | { kind: "event"; event: EventCard });

/**
 * the feed: the community's home. In a chapter, that chapter's own posts and events
 * (never another chapter's) plus global announcements. On the network home,
 * what every chapter shared.
 */
export default async function Feed({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const net = await networkViewer();
  if (net) return <GlobalFeed net={net} sp={sp} />;
  const member = await communityMember();
  if (!member) return null;
  const { chapter, person, isAdmin } = member;
  const { error, notice } = flash(sp);
  const view = await chapterView();
  const defs = await getProfileFields();
  const data = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => ({
    spaces: await listSpaces(tx, chapter.id),
    groups: await listGroups(tx, chapter.id),
    topics: await attachSources(tx, await listTopics(tx, chapter.id, { limit: 30 })),
    events: await listEvents(tx, chapter.id, person.id, { upcoming: true, limit: 10 }),
    // What other chapters shared with everyone, so a person learns of it without leaving home. Events only: the feed stays local.
    elsewhere: (await networkEvents(tx, { upcoming: true, hidden: person.hidden_chapters })).filter((e) => e.chapter_id !== chapter.id).slice(0, 3),
    members: await newMembers(tx, chapter.id, 5),
    announcements: (await networkTopics(tx, { space: "announcements", limit: 3 }))
      .filter((a) => a.created_at.getTime() > Date.now() - ANNOUNCEMENT_DAYS * 86400_000),
  }));
  const items: Item[] = [
    ...data.topics.map((topic) => ({ kind: "topic" as const, topic, at: topic.last_activity_at, pinned: topic.pinned })),
    ...data.events.map((event) => ({ kind: "event" as const, event, at: event.created_at, pinned: false })),
  ].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.getTime() - a.at.getTime());
  const postSpaces = composerSpaces(data.spaces.filter((s) => s.slug !== "groups"), isAdmin, data.groups, await getForumLabels()).sort((a, b) => Number(b.slug === "forum") - Number(a.slug === "forum"));
  const welcome = data.spaces.find((s) => s.kind === "page");

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="grid grid-cols-1 gap-4 content-start min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{tr("community.feed")}</h1>
          <a className="btn btn-sm btn-ghost" href="/community/e/new">{tr("community.organise_an_event")}</a>
        </div>
        <Notice error={error} notice={notice} />
        {data.announcements.map((a) => (
          <section key={a.id} className="card" data-testid="announcement" style={{ borderColor: "color-mix(in srgb, var(--brand) 35%, white)" }}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">
                {view.globalOrigin ? <a href={`${view.globalOrigin}/community/t/${a.id}`} style={{ color: "var(--ink)" }}>{a.title}</a> : a.title}
              </h2>
              <span className="badge"><Icon name="pin" size={13} />{tr("community.announcement")}</span>
            </div>
            <div className="mt-2"><Markdown>{a.body_md}</Markdown></div>
          </section>
        ))}
        <Composer action={createTopicAction} back="/community" avatar={<Avatar id={person.id} name={person.name} size={36} />} spaces={postSpaces} />
        {data.topics.length === 0 && welcome && (
          <section className="card" data-testid="welcome-card">
            <div className="flex items-center justify-between gap-3 mb-2">
              <h2 className="text-lg font-bold">{welcome.name}</h2>
              <span className="badge">{tr("community.pinned")}</span>
            </div>
            <Markdown>{welcome.body_md}</Markdown>
          </section>
        )}
        {items.map((item) =>
          item.kind === "topic"
            ? <TopicCardView key={item.topic.id} topic={item.topic} view={view} />
            : <EventCardView key={item.event.id} event={item.event} back="/community" view={view} attendAction={toggleAttendAction} />,
        )}
      </div>

      <aside className="grid gap-4 content-start">
        <section className="card">
          <h2 className="font-bold mb-3">{tr("common.upcoming_events")}</h2>
          {data.events.length === 0 && data.elsewhere.length === 0 ? <p className="muted text-sm">{tr("community.no_events_yet")}</p> : (
            <ul className="grid gap-3">
              {data.events.slice(0, 4).map((e) => {
                const d = eventDate(e.starts_at, e.timezone);
                return (
                  <li key={e.id} className="flex gap-3">
                    <div className="date-tile"><b>{d.day}</b><span>{d.month}</span></div>
                    <div className="min-w-0 leading-snug">
                      <a className="font-semibold" style={{ color: "var(--ink)" }} href={`/community/e/${e.id}`}>{e.title}</a>
                      <div className="muted text-sm">{d.full}</div>
                    </div>
                  </li>
                );
              })}
              {view.globalOrigin && data.elsewhere.map((e) => {
                const d = eventDate(e.starts_at, e.timezone);
                return (
                  <li key={e.id} className="flex gap-3" data-testid="event-elsewhere">
                    <div className="date-tile"><b>{d.day}</b><span>{d.month}</span></div>
                    <div className="min-w-0 leading-snug">
                      <a className="font-semibold" style={{ color: "var(--ink)" }} href={`${view.globalOrigin}/community/e/${e.id}`}>{e.title}</a>
                      <div className="muted text-sm">{d.full}</div>
                      <div className="muted text-sm">{e.chapter_name}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="font-bold mb-3">{tr("community.new_members")}</h2>
          <ul className="grid gap-3">
            {data.members.map((m) => (
              <li key={m.id} className="flex items-center gap-3">
                <Avatar id={m.id} name={m.name} size={34} />
                <div className="min-w-0 leading-tight">
                  <a className="font-semibold" style={{ color: "var(--ink)" }} href={`/community/members/${m.id}`}>{m.name}</a>
                  <div className="muted text-sm">{detailLine(m.fields, defs)}</div>
                </div>
              </li>
            ))}
          </ul>
          <a className="text-sm inline-block mt-3" href="/community/members">{tr("community.all_members")}</a>
        </section>
      </aside>
    </div>
  );
}
