import { tr } from "@/i18n";
import { getTr } from "@/i18n/server";
import { Notice, flash } from "@/components/Notice";
import { EventForm } from "@/components/community/EventForm";
import { EventFill } from "@/components/community/EventFill";
import { timeZoneOr } from "@/lib/timezones";
import { communityMember } from "../../member";
import { createEventAction } from "../../actions";

export async function generateMetadata() {
  return { title: (await getTr())("community.organise_an_event") };
}

export default async function NewEvent({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const member = await communityMember();
  if (!member) return null;
  const { error, notice } = flash(await searchParams);
  return (
    <div className="grid grid-cols-1 gap-4 max-w-5xl">
      <a className="text-sm" href="/community/s/events">{tr("community.events")}</a>
      <div>
        <h1 className="text-2xl font-bold">{tr("community.organise_an_event")}</h1>
        <p className="muted text-sm mt-1">{tr("community.a_hike_a_dinner_a_reading_group")}</p>
      </div>
      <Notice error={error} notice={notice} />
      <EventFill chapterName={member.chapter.name} zone={timeZoneOr(member.chapter.settings.timezone)} />
      <EventForm action={createEventAction} canPublic={member.isAdmin} cancelHref="/community/s/events" zone={timeZoneOr(member.chapter.settings.timezone)} />
    </div>
  );
}
