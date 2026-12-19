import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, rich } from "@/i18n";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { MAX_IMAGES, attachSources, getTopic, listReplies, listSpaces, listTopics } from "@/lib/community";
import { AUDIENCE_LINE } from "@/lib/spaces";
import { LabelTag } from "@/components/community/LabelTag";
import { getForumLabels } from "@/lib/language";
import { Avatar, Icon } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { Notice, flash } from "@/components/Notice";
import { AudienceBadge, Byline, ForwardedFrom, Photos, ReplyForm, ReplyList, TopicCardView } from "@/components/community/Cards";
import { Composer } from "@/components/community/Composer";
import { ImageField } from "@/components/ImageField";
import { ShareButton } from "@/components/community/ShareButton";
import { GlobalTopic } from "@/components/community/Global";
import { communityMember, networkViewer } from "../../member";
import { chapterView, composerSpaces } from "../../view";
import { createTopicAction, createReplyAction, deleteReplyAction, deleteTopicAction, pinTopicAction, setAudienceAction, toggleResolvedAction, updateTopicAction } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function TopicPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const net = await networkViewer();
  if (net) return <GlobalTopic net={net} id={id} sp={sp} />;
  const member = await communityMember();
  if (!member) return null;
  const { chapter, person, isAdmin } = member;
  const { error, notice } = flash(sp);
  const view = await chapterView();
  const data = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => {
    const topic = await getTopic(tx, chapter.id, id);
    if (!topic) return null;
    await attachSources(tx, [topic]);
    const space = (await listSpaces(tx, chapter.id)).find((s) => s.slug === topic.space_slug);
    const isGroup = topic.space_slug === "groups";
    return {
      topic, isGroup, replies: await listReplies(tx, chapter.id, { topicId: topic.id }), canShare: space?.max_audience === "network",
      // A group's page lists the forum posts that belong to it.
      posts: isGroup ? await attachSources(tx, await listTopics(tx, chapter.id, { groupId: topic.id, limit: 50 })) : [],
      forum: isGroup ? composerSpaces((await listSpaces(tx, chapter.id)).filter((s) => s.slug === "forum"), isAdmin, [], await getForumLabels()) : [],
    };
  });
  if (!data) notFound();
  const { topic, replies, isGroup } = data;
  const mine = topic.author_id === person.id;
  // A group's name, introduction and pictures can be kept up to date by whoever started it and by admins.
  const canEdit = mine || (isAdmin && isGroup);
  const editing = canEdit && sp.edit === "1";
  const here = `/community/t/${topic.id}`;
  const spaceHref = `/community/s/${topic.space_slug}`;
  const shared = topic.audience === "network";
  // The author can switch either way within what the space allows. An admin can narrow any post, and widen a group.
  const canChange = (mine && data.canShare) || (isAdmin && (shared || (isGroup && data.canShare)));

  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl">
      <a className="text-sm" href={spaceHref}>← {topic.space_name}</a>
      <Notice error={error} notice={notice} />
      <article className="card">
        {isGroup ? (
          // A group's page leads with the group. Who started it is shown, quietly.
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="tag">{tr("common.interest_groups")}</span>
              {!editing && <h1 className="text-2xl font-bold mt-2">{topic.title}</h1>}
              <p className="muted text-sm mt-1">{rich(tr, "community.organised_by_name", [<a href={`${view.memberBase}/${topic.author_id}`} style={{ color: "var(--muted)" }}>{topic.author_name}</a>])} · {tr("community.posts", [data.posts.length])}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {topic.pinned && <span className="badge"><Icon name="pin" size={13} />{tr("community.pinned")}</span>}
              {topic.resolved_at && <span className="badge badge-quiet">{tr("community.ended")}</span>}
              <AudienceBadge audience={topic.audience} />
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <Byline id={topic.author_id} name={topic.author_name} when={topic.created_at} memberBase={view.memberBase} />
            <div className="flex flex-wrap justify-end gap-1">
              {topic.pinned && <span className="badge"><Icon name="pin" size={13} />{tr("community.pinned")}</span>}
              {topic.resolved_at && <span className="badge badge-quiet">{isGroup ? tr("community.ended") : tr("community.resolved")}</span>}
              <AudienceBadge audience={topic.audience} />
            </div>
          </div>
        )}
        {editing ? (
          <form action={updateTopicAction} className="grid gap-3 mt-4" data-testid="edit-topic">
            <input type="hidden" name="id" value={topic.id} />
            {isGroup && <h2 className="font-bold">{tr("community.group_settings")}</h2>}
            {topic.title && <input name="title" className="input font-semibold" defaultValue={topic.title} aria-label={isGroup ? tr("community.group_name") : tr("common.title")} maxLength={100} required />}
            <textarea name="body" className="textarea" style={{ minHeight: "10rem" }} defaultValue={topic.body_md} aria-label={isGroup ? tr("community.about_the_group") : tr("community.text_2")} maxLength={5000} required={!topic.source_topic_id && !topic.source_event_id} />
            {/* Pictures can be replaced, which matters for a WeChat group's QR code: it expires. */}
            <div className="grid gap-3 sm:grid-cols-2">
              {[...topic.images, ...(topic.images.length < MAX_IMAGES ? [""] : [])].map((src, i) => (
                <ImageField key={src || "new"} name="image" initial={src} uploadTo="/community/upload" label={isGroup ? tr("community.picture_for_example_a_wechat_group_qr", [i + 1]) : tr("community.photos_2", [` ${i + 1}`])} />
              ))}
            </div>
            <div className="flex gap-2"><button className="btn" type="submit">{tr("common.save")}</button><a className="btn btn-ghost" href={here}>{tr("common.cancel")}</a></div>
          </form>
        ) : (
          <div className="mt-3">
            {topic.title && !isGroup && <h1 className="text-xl font-bold mb-2"><LabelTag code={topic.label} />{topic.title}</h1>}
            {topic.group_id && <p className="text-sm mb-2">{rich(tr, "community.in_group", [<a href={`/community/t/${topic.group_id}`}>{topic.group_title}</a>])}</p>}
            <Markdown>{topic.body_md}</Markdown>
            <Photos images={topic.images} />
            <ForwardedFrom topic={topic} view={view} />
          </div>
        )}
        <div className="meta-row mt-4 pt-3 border-t" style={{ borderColor: "var(--line)" }}>
          <ShareButton title={topic.title || tr("community.post_by", [topic.author_name])} path={here} url={shared && view.globalOrigin ? `${view.globalOrigin}${here}` : undefined} />
          {canEdit && !editing && <a href={`${here}?edit=1`}>{isGroup ? tr("community.group_settings") : tr("common.edit")}</a>}
          {isAdmin && (
            <form action={pinTopicAction}><input type="hidden" name="id" value={topic.id} /><button type="submit">{topic.pinned ? tr("community.unpin") : tr("community.pinned")}</button></form>
          )}
          {(mine || isAdmin) && topic.title && (
            <form action={toggleResolvedAction}><input type="hidden" name="id" value={topic.id} /><button type="submit">{isGroup ? (topic.resolved_at ? tr("community.reopen_this_group") : tr("community.end_this_group")) : topic.resolved_at ? tr("community.reopen") : tr("community.mark_as_resolved")}</button></form>
          )}
          {(mine || isAdmin) && (
            <form action={deleteTopicAction}>
              <input type="hidden" name="id" value={topic.id} />
              <input type="hidden" name="back" value={spaceHref} />
              <ConfirmSubmit label={isGroup ? tr("community.delete_group") : tr("common.delete")} question={isGroup ? tr("community.the_group_will_be_deleted_its_posts") : undefined} />
            </form>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm muted mt-3" data-testid="audience">
          <span>{tr(AUDIENCE_LINE[topic.audience])}</span>
          {canChange && (
            <form action={setAudienceAction}>
              <input type="hidden" name="id" value={topic.id} />
              <input type="hidden" name="audience" value={shared ? "chapter" : "network"} />
              <button type="submit" className="underline" style={{ color: "var(--brand)" }}>{shared ? tr("community.limit_to_this_chapter") : tr("community.share_with_all_chapters")}</button>
            </form>
          )}
        </div>
      </article>

      {isGroup && (
        <section className="grid gap-4" data-testid="group-posts">
          <h2 className="font-bold">{data.posts.length > 0 ? tr("community.posts_in_this_group_2", [data.posts.length]) : tr("community.posts_in_this_group")}</h2>
          {topic.resolved_at
            ? <p className="muted text-sm">{tr("community.this_group_has_ended_and_takes_no")}</p>
            : data.forum.length > 0 && <Composer action={createTopicAction} back={here} avatar={<Avatar id={person.id} name={person.name} size={36} />} spaces={data.forum} group={{ id: topic.id, title: topic.title }} />}
          {data.posts.length === 0 && !topic.resolved_at && <p className="muted text-sm">{tr("community.no_posts_yet_a_post_made_here")}</p>}
          {data.posts.map((p) => <TopicCardView key={p.id} topic={p} view={view} />)}
        </section>
      )}

      <section className="card grid gap-4">
        <h2 className="font-bold">{replies.length > 0 ? tr("community.replies", [replies.length]) : tr("community.reply")}</h2>
        <ReplyList replies={replies} back={here} memberBase={view.memberBase} deleteAction={deleteReplyAction} canDelete={(r) => isAdmin || r.author_id === person.id} />
        <ReplyForm action={createReplyAction} target={{ topic: topic.id }} back={here} avatar={<Avatar id={person.id} name={person.name} size={34} />} />
      </section>
    </div>
  );
}
