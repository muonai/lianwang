import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, locale } from "@/i18n";
import { getTr } from "@/i18n/server";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { requirePerson } from "@/lib/guard";
import { getHost, urlOn } from "@/lib/tenant";
import { CONNECTION_DAYS } from "@/lib/agent";
import { Notice, flash } from "@/components/Notice";
import { CopyButton } from "@/components/CopyButton";
import { createAgentConnectionAction, endAgentConnectionAction, renewAgentConnectionAction } from "../actions";

export async function generateMetadata() {
  return { title: (await getTr())("连接 AI 助手") };
}

type Row = { id: string; name: string; can_prepare: boolean; created_at: Date; expires_at: Date; last_used_at: Date | null; revoked_at: Date | null };

/** A person's connections for their own AI agents in this chapter: make one, see them, renew or end them. */
export default async function Agents({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { chapter, person, viewer } = await requirePerson("/me/agents");
  if (chapter.kind !== "chapter" || viewer.membership?.status !== "active") notFound();
  const { error, notice } = flash(sp);
  const host = await getHost();
  const link = sp.key && /^[A-Za-z0-9_-]{20,80}$/.test(sp.key) ? urlOn(host, `/agent/${sp.key}`) : null;
  const rows = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<Row[]>`select id, name, can_prepare, created_at, expires_at, last_used_at, revoked_at from agent_connections
              where chapter_id = ${chapter.id} and person_id = ${person.id} and revoked_at is null order by created_at desc limit 20`,
  );
  const when = new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short", timeZone: chapter.settings.timezone ?? "America/Los_Angeles" });
  const now = Date.now();
  return (
    <div className="mx-auto max-w-2xl grid gap-6">
      <section className="card grid gap-3">
        <h1 className="text-xl font-bold">{tr("连接 AI 助手")}</h1>
        <Notice error={error} notice={notice} />
        <p className="text-sm">{tr("把你自己的 AI 助手连到{0}：它可以替你留意新活动和新帖子，也可以替你准备帖子、回复和活动。", [chapter.name])}</p>
        <ul className="text-sm grid gap-1 list-disc pl-5">
          <li>{tr("它能看到你在这里能看到的内容，但看不到任何人的邮箱和联系方式。这些内容会经过运行这个助手的服务，请只连接你信任的助手。")}</li>
          <li>{tr("它不能替你发布任何东西。它准备好的内容会放在“待我确认”，你看过、点了发布才算数。")}</li>
          <li>{tr("每个连接最长 {0} 天，到期后可以一键续期，也可以随时结束。", [CONNECTION_DAYS])}</li>
        </ul>
        {link && (
          <div className="notice notice-ok grid gap-2" data-testid="agent-link">
            <div className="text-sm">{tr("新的连接地址（只显示这一次）。把它交给你的 AI 助手，告诉它“这是我校友会的连接，先读一下这个地址”：")}</div>
            <code className="block break-all select-all text-sm">{link}</code>
            <div><CopyButton className="btn btn-sm" text={link} label={tr("复制地址")} done={tr("已复制")} /></div>
            <div className="text-sm muted">{tr("拿到这个地址的人或程序就能以你的身份读取，请不要发到群里。")}</div>
          </div>
        )}
        <form action={createAgentConnectionAction} className="grid gap-3">
          <div><label className="label" htmlFor="name">{tr("给这个连接起个名字")}</label><input id="name" name="name" className="input" maxLength={60} placeholder={tr("例如：我的早间助手")} /></div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="can_prepare" className="mt-1" />{tr("也允许它替我准备帖子、回复和活动（都要我确认后才会发出）")}</label>
          <div><button className="btn" type="submit">{tr("新建连接")}</button></div>
        </form>
      </section>
      {rows.length > 0 && (
        <section className="card" data-testid="agent-connections">
          <h2 className="font-bold mb-3">{tr("我的连接")}</h2>
          <ul className="grid gap-4">
            {rows.map((r) => {
              const expired = r.expires_at.getTime() < now;
              return (
                <li key={r.id} className="grid gap-1 text-sm">
                  <div className="font-semibold">{r.name} <span className="muted font-normal">· {r.can_prepare ? tr("可以读，也可以准备") : tr("只能读")}</span></div>
                  <div className="muted">
                    {expired ? tr("已到期") : tr("{0} 到期", [when.format(r.expires_at)])} · {r.last_used_at ? tr("上次使用 {0}", [when.format(r.last_used_at)]) : tr("还没有用过")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <form action={renewAgentConnectionAction}><input type="hidden" name="id" value={r.id} /><button className="btn btn-sm btn-ghost" type="submit">{tr("续期 {0} 天", [CONNECTION_DAYS])}</button></form>
                    <form action={endAgentConnectionAction}><input type="hidden" name="id" value={r.id} /><ConfirmSubmit className="btn btn-sm btn-ghost" label={tr("结束连接")} /></form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
