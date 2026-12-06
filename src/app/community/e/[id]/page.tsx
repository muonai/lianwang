import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr } from "@/i18n";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { isUuid, listEvents, listReplies } from "@/lib/community";
import { Avatar } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { Notice, flash } from "@/components/Notice";
import { EventCardView, ReplyForm, ReplyList } from "@/components/community/Cards";
import { EventForm } from "@/components/community/EventForm";
import { timeZoneOr } from "@/lib/timezones";
import { GlobalEvent } from "@/components/community/Global";
import { communityMember, networkViewer } from "../../member";
import { chapterView } from "../../view";
import { createReplyAction, deleteEventAction, deleteReplyAction, toggleAttendAction, updateEventAction } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function EventPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const net = await networkViewer();
  if (net) return <GlobalEvent net={net} id={id} sp={sp} />;
  const member = await communityMember();
  if (!member) return null;
  const { chapter, person, isAdmin } = member;
  if (!isUuid(id)) notFound();
  const { error, notice } = flash(sp);
  const view = await chapterView();
  const data = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => {
    const [event] = await listEvents(tx, chapter.id, person.id, { id });
    return event ? { event, replies: await listReplies(tx, chapter.id, { eventId: event.id }) } : null;
  });
  if (!data) notFound();
  const { event, replies } = data;
  const here = `/community/e/${event.id}`;
  const canManage = isAdmin || event.organizer_id === person.id;

  if (canManage && sp.edit === "1") {
    return (
      <div className="grid grid-cols-1 gap-4 max-w-5xl">
        <a className="text-sm" href={here}>{tr("community.back_to_the_event")}</a>
        <h1 className="text-2xl font-bold">{tr("community.edit_event")}</h1>
        <Notice error={error} notice={notice} />
        <EventForm action={updateEventAction} event={event} canPublic={isAdmin} cancelHref={here} zone={timeZoneOr(chapter.settings.timezone)} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl">
      <a className="text-sm" href="/community/s/events">{tr("community.events")}</a>
      <Notice error={error} notice={notice} />
      <EventCardView event={event} back={here} view={view} attendAction={toggleAttendAction} />
      {canManage && (
        <div className="meta-row" data-testid="event-manage">
          <a href={`${here}?edit=1`}>{tr("community.edit_event")}</a>
          <form action={deleteEventAction}><input type="hidden" name="id" value={event.id} /><ConfirmSubmit label={tr("community.cancel_event")} /></form>
        </div>
      )}
      {event.details_md && <section className="card"><h2 className="font-bold mb-2">{tr("community.details")}</h2><Markdown>{event.details_md}</Markdown></section>}
      {event.going_names.length > 0 && (
        <section className="card">
          <h2 className="font-bold mb-3">{tr("community.who_is_going")}</h2>
          <ul className="flex flex-wrap gap-2" data-testid="going-list">
            {event.going_names.map((n, i) => <li key={i} className="tag !text-sm">{n}</li>)}
          </ul>
        </section>
      )}
      <section className="card grid gap-4">
        <h2 className="font-bold">{replies.length > 0 ? tr("community.replies", [replies.length]) : tr("community.reply")}</h2>
        <ReplyList replies={replies} back={here} memberBase={view.memberBase} deleteAction={deleteReplyAction} canDelete={(r) => isAdmin || r.author_id === person.id} />
        <ReplyForm action={createReplyAction} target={{ event: event.id }} back={here} avatar={<Avatar id={person.id} name={person.name} size={34} />} placeholder={tr("community.questions_or_want_to_share_a_ride")} />
      </section>
    </div>
  );
}
