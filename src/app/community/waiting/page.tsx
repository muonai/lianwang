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
  return { title: (await getTr())("待我确认") };
}

const KIND: Record<ItemKind, string> = { post: msg("帖子"), reply: msg("回复"), event: msg("活动"), going: msg("报名参加"), page: msg("页面"), news: msg("新闻") };

/** Everything the member's AI agents prepared and the member has not yet sent or discarded. */
export default async function Waiting({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const member = await communityMember();
  if (!member) return null;
  const { error, notice } = flash(await searchParams);
  const items = await listWaiting(member.chapter.id, member.person.id);
  return (
    <div className="grid gap-5 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">{tr("待我确认")}</h1>
        <p className="muted text-sm mt-1">{tr("这些是你的 AI 助手替你准备的，别人还看不到。打开看一看，可以修改，由你自己发出；不想要就丢弃。")} <a href="/me/agents">{tr("管理我的连接")}</a></p>
      </div>
      <Notice error={error} notice={notice} />
      {items.length === 0 ? <p className="muted">{tr("没有等待确认的内容。")}</p> : (
        <ul className="grid gap-3" data-testid="waiting">
          {items.map((i) => (
            <li key={i.id} className="card grid gap-2">
              <div className="text-sm muted">{tr(KIND[i.kind])} · {i.connection ?? tr("已结束的连接")} · {timeAgo(i.created_at)}</div>
              <div className="font-semibold">{i.payload.title || tr(KIND[i.kind])}</div>
              {i.payload.body && <p className="text-sm whitespace-pre-line line-clamp-4">{i.payload.body}</p>}
              {i.kind === "event" && <p className="text-sm">{i.payload.starts_at.replace("T", " ")} · {i.payload.location}</p>}
              <div className="flex flex-wrap gap-2">
                {i.kind === "page" || i.kind === "news" ? (
                  <form action={openPreparedAction}><input type="hidden" name="id" value={i.id} /><button className="btn btn-sm" type="submit">{tr("打开预览")}</button></form>
                ) : (
                  <a className="btn btn-sm" href={`/community/waiting/${i.id}`}>{tr("查看并发出")}</a>
                )}
                <form action={discardAgentItemAction}><input type="hidden" name="id" value={i.id} /><ConfirmSubmit className="btn btn-sm btn-ghost" label={tr("丢弃")} /></form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
