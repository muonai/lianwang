import { tr } from "@/i18n";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { attachSources, helloDraft, likePattern, listEvents, listSpaces, listGroups, listTopics } from "@/lib/community";
import { Avatar } from "@/components/ui";
import { getForumLabels, getProfileFields } from "@/lib/language";
import { Markdown } from "@/components/Markdown";
import { Notice, flash } from "@/components/Notice";
import { Composer } from "@/components/community/Composer";
import { EventCardView, TopicCardView } from "@/components/community/Cards";
import { GlobalSpace } from "@/components/community/Global";
import { communityMember, networkViewer } from "../../member";
import { chapterView, composerSpaces } from "../../view";
import { createTopicAction, saveSpaceAction, toggleAttendAction } from "../../actions";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function SpacePage({ params, searchParams }: Props) {
  const slug = decodeURIComponent((await params).slug);
  const sp = await searchParams;
  const net = await networkViewer();
  if (net) return <GlobalSpace net={net} slug={slug} sp={sp} />;
  const member = await communityMember();
  if (!member) return null;
  const { chapter, person, isAdmin } = member;
  const { error, notice } = flash(sp);
  const back = `/community/s/${slug}`;
  const view = await chapterView();
  const labels = await getForumLabels();
  const label = labels.some((l) => l.code === sp.label) ? sp.label! : null;

  const data = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => {
    const space = (await listSpaces(tx, chapter.id)).find((s) => s.slug === slug);
    if (!space) return null;
    return {
      space,
      groups: space.slug === "forum" ? await listGroups(tx, chapter.id) : [],
      topics: space.kind === "posts" ? await attachSources(tx, await listTopics(tx, chapter.id, { spaceId: space.id, limit: 50, label, q: likePattern(sp.q) })) : [],
      events: space.kind === "events" ? await listEvents(tx, chapter.id, person.id) : [],
    };
  });
  if (!data) notFound();
  const { space } = data;

  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{space.name}</h1>
          {/* Each space states its default plainly: most people never change it. */}
          {space.kind === "posts" && space.body_md && <p className="mt-1 text-[0.95rem]">{space.body_md}</p>}
          {space.kind === "posts" && (
            <p className="muted text-sm mt-1" data-testid="space-default">
              {space.max_audience !== "network" ? tr("community.default_chapter_only") : space.default_audience === "network" ? tr("community.default_everyone_changeable") : tr("community.default_chapter_changeable")}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {space.kind === "events" && <a className="btn btn-sm" href="/community/e/new">{tr("community.organise_an_event")}</a>}
          {isAdmin && sp.edit !== "1" && <a className="btn btn-sm btn-ghost" href={`${back}?edit=1`}>{space.kind === "page" ? tr("common.edit") : tr("common.settings")}</a>}
        </div>
      </div>
      <Notice error={error} notice={notice} />

      {isAdmin && sp.edit === "1" ? (
        <form action={saveSpaceAction} className="card grid gap-3">
          <input type="hidden" name="slug" value={space.slug} />
          <div><label className="label" htmlFor="name">{tr("common.name_2")}</label><input id="name" name="name" className="input" defaultValue={space.name} maxLength={20} required /></div>
          {space.kind === "page" && (
            <div><label className="label" htmlFor="body">{tr("community.content_markdown_supported")}</label><textarea id="body" name="body" className="textarea" style={{ minHeight: "18rem" }} defaultValue={space.body_md} /></div>
          )}
          {space.kind === "posts" && (
            <div><label className="label" htmlFor="body">{tr("community.one_line_description_shown_under_the_title")}</label><input id="body" name="body" className="input" defaultValue={space.body_md} maxLength={200} /></div>
          )}
          <div className="flex gap-2"><button className="btn" type="submit">{tr("common.save")}</button><a className="btn btn-ghost" href={back}>{tr("common.cancel")}</a></div>
        </form>
      ) : (
        <>
          {space.kind === "page" && <section className="card"><Markdown>{space.body_md}</Markdown></section>}

          {space.kind === "posts" && (
            <>
              {composerSpaces([space], isAdmin, data.groups, labels).length > 0 && (
                <Composer
                  action={createTopicAction}
                  back={back}
                  avatar={<Avatar id={person.id} name={person.name} size={36} />}
                  spaces={composerSpaces([space], isAdmin, data.groups, labels)}
                  startOpen={sp.compose === "hello"}
                  initialBody={sp.compose === "hello" ? helloDraft(person, await getProfileFields()) : undefined}
                />
              )}
              {space.slug === "forum" && (
                <div className="flex flex-wrap items-center justify-between gap-3" data-testid="forum-tools">
                  <nav aria-label={tr("community.filter_by_type")} className="flex flex-wrap gap-2">
                    <a className="chip-link" href={back} aria-current={!label ? "page" : undefined}>{tr("community.all")}</a>
                    {labels.map((l) => <a key={l.code} className="chip-link" href={`${back}?label=${encodeURIComponent(l.code)}`} aria-current={label === l.code ? "page" : undefined}>{l.name}</a>)}
                  </nav>
                  <form action={back} className="flex gap-2">
                    {label && <input type="hidden" name="label" value={label} />}
                    <input name="q" className="input !w-44 !py-1" placeholder={tr("community.search_posts")} defaultValue={sp.q ?? ""} aria-label={tr("community.search_posts")} />
                    <button className="btn btn-sm btn-ghost" type="submit">{tr("common.search")}</button>
                  </form>
                </div>
              )}
              {data.topics.length === 0 && <p className="muted">{label || sp.q ? tr("community.no_posts_match") : tr("community.no_posts_here_yet_write_the_first")}</p>}
              {data.topics.map((t) => <TopicCardView key={t.id} topic={t} view={view} />)}
            </>
          )}

          {space.kind === "events" && (
            <>
              {data.events.length === 0 && <p className="muted">{tr("community.no_events_yet")}</p>}
              {data.events.map((e) => <EventCardView key={e.id} event={e} back={back} view={view} attendAction={toggleAttendAction} />)}
            </>
          )}
        </>
      )}
    </div>
  );
}
