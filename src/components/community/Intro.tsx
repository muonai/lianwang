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
    ["posts", tr("community.what_members_share"), tr("community.posts_that_members_of_every_chapter_shared")],
    ["events", tr("community.events_everywhere"), tr("community.travelling_or_moving_see_what_the_local")],
    ["members", tr("common.member_directory"), tr("community.find_members_everywhere_by_year_and_major")],
  ] : [
    ["hello", tr("community.meet_members"), tr("community.see_who_is_nearby_and_say_hello")],
    ["posts", tr("community.share_what_is_happening"), tr("community.catch_up_ask_questions_and_swap")],
    ["events", tr("community.join_events"), tr("community.see_upcoming_gatherings_and_who_is_going")],
  ];
  return (
    <div className="mx-auto max-w-2xl">
      {teaser && (
        <section className="card mb-4" data-testid="teaser">
          <div className="muted text-sm">{teaser.chapter_name}{tr("community.members_shared")}</div>
          <div className="text-lg font-bold mt-1">{teaser.title}</div>
          <div className="muted text-sm mt-1">{tr("community.sign_in_to_read_it_and_reply")}</div>
        </section>
      )}
      <section className="card !p-8 sm:!p-10 text-center">
        <h1 className="text-2xl sm:text-3xl font-bold">{isNetwork ? tr("common.global_community") : tr("common.community")}</h1>
        <p className="muted mt-3 text-[1.05rem]">
          {isNetwork ? tr("community.a_community_for_members_of_every_chapter") : tr("community.a_private_space_for_members_of", [chapter.name])}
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
        {count > 0 && <p className="mt-8 text-sm muted" data-testid="member-count">{tr("community.text")}{count}{tr("community.members_have_joined")}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!session?.person && <a className="btn" href={`/signin?next=${encodeURIComponent(path)}`}>{tr("common.sign_in")}</a>}
          {alumnusElsewhere && <form action={requestJoinAction}><button className="btn" type="submit">{tr("community.apply_to_join")}{chapter.name}</button></form>}
          {global && can(viewer, "directory.read") && <a className="btn" href={global}>{tr("community.go_to_the_global_community")}</a>}
          {can(viewer, "directory.read") && <a className="btn btn-ghost" href="/directory">{tr("community.see_the_member_directory")}</a>}
        </div>
        {alumnusElsewhere && (
          <p className="notice notice-ok mt-6 text-left" role="status">
            {session!.person!.name}{tr("community.you_are_already_a_member_of_another")}{chapter.name}{tr("community.its_admins_will_review_your_application_an")}
          </p>
        )}
        {viewer.membership?.status === "pending" && (
          <p className="notice notice-ok mt-6 text-left" role="status">
            {session!.person!.name}{tr("community.your_application_to_join")}{chapter.name}{tr("community.has_been_submitted_and_is_waiting_for")}
          </p>
        )}
        {session?.person && !isNetwork && !alumnusElsewhere && viewer.membership?.status !== "active" && viewer.membership?.status !== "pending" && (
          <p className="notice notice-err mt-6 text-left" role="status">
            {session.person.name}{tr("community.you_are_not_a_member_of")}{chapter.name}{tr("community.so_you_cannot_see_what_is_here")}<HowToJoin chapter={chapter} />
          </p>
        )}
        {upcoming.length > 0 && (
          <div className="mt-6 text-left" data-testid="intro-events">
            <div className="font-semibold mb-2">{chapter.name}{tr("community.upcoming_events")}</div>
            <ul className="grid gap-2 text-sm">
              {upcoming.map((e) => <li key={e.id}>{eventDate(e.starts_at, e.timezone).full} · {global ? <a href={`${global.replace(/\/community$/, "")}/community/e/${e.id}`}>{e.title}</a> : e.title}</li>)}
            </ul>
          </div>
        )}
        {!session?.person && <p className="muted text-sm mt-6" data-testid="how-to-join"><HowToJoin chapter={chapter} /></p>}
        {session?.person && isNetwork && <p className="notice notice-err mt-6 text-left" role="status">{tr("community.you_have_not_joined_a_chapter_yet")}</p>}
      </section>
    </div>
  );
}
