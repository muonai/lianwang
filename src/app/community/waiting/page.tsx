import { tr } from "@/i18n";
import { getTr } from "@/i18n/server";
import { timeAgo } from "@/lib/community";
import { listWaiting, type ItemKind } from "@/lib/agent";
import { Notice, flash } from "@/components/Notice";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { msg } from "@/i18n/core";
import { communityMember } from "../member";
import { discardAgentItemAction, openPreparedAction } from "../actions";

export async function generateMetadata() {
  return { title: (await getTr())("community.waiting_for_me_2") };
}

const KIND: Record<ItemKind, string> = { post: msg("community.post"), reply: msg("community.reply"), event: msg("common.events"), going: msg("community.attending"), page: msg("common.pages"), news: msg("common.news"), language: msg("common.interface_language") };

/** Everything the member's AI agents prepared and the member has not yet sent or discarded. */
export default async function Waiting({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const member = await communityMember();
  if (!member) return null;
  const { error, notice } = flash(await searchParams);
  const items = await listWaiting(member.chapter.id, member.person.id);
  return (
    <div className="grid gap-5 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">{tr("community.waiting_for_me_2")}</h1>
        <p className="muted text-sm mt-1">{tr("community.your_ai_assistant_prepared_these_for_you")} <a href="/me/agents">{tr("community.manage_my_connections")}</a></p>
      </div>
      <Notice error={error} notice={notice} />
      {items.length === 0 ? <p className="muted">{tr("community.nothing_is_waiting_for_you")}</p> : (
        <ul className="grid gap-3" data-testid="waiting">
          {items.map((i) => (
            <li key={i.id} className="card grid gap-2">
              <div className="text-sm muted">{tr(KIND[i.kind])} · {i.connection ?? tr("community.a_connection_that_has_ended")} · {timeAgo(i.created_at)}</div>
              <div className="font-semibold">{i.payload.title || i.payload.name || tr(KIND[i.kind])}</div>
              {i.payload.body && <p className="text-sm whitespace-pre-line line-clamp-4">{i.payload.body}</p>}
              {i.kind === "event" && <p className="text-sm">{i.payload.starts_at.replace("T", " ")} · {i.payload.location}</p>}
              <div className="flex flex-wrap gap-2">
                {i.kind === "language" ? (
                  <a className="btn btn-sm" href={`/admin/languages/review/${i.id}`}>{tr("community.open_the_preview")}</a>
                ) : i.kind === "page" || i.kind === "news" ? (
                  <form action={openPreparedAction}><input type="hidden" name="id" value={i.id} /><button className="btn btn-sm" type="submit">{tr("community.open_the_preview")}</button></form>
                ) : (
                  <a className="btn btn-sm" href={`/community/waiting/${i.id}`}>{tr("community.review_and_send")}</a>
                )}
                <form action={discardAgentItemAction}><input type="hidden" name="id" value={i.id} /><ConfirmSubmit className="btn btn-sm btn-ghost" label={tr("community.discard")} /></form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
