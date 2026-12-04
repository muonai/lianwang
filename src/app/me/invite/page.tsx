import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, locale } from "@/i18n";
import { getTr } from "@/i18n/server";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { requirePerson } from "@/lib/guard";
import { can } from "@/lib/access";
import { getHost, urlOn } from "@/lib/tenant";
import { invitationState, STATE_LABEL, PERSONAL_DAYS, PERSONAL_MAX_USES, type Invitation } from "@/lib/invitations";
import { Notice, flash } from "@/components/Notice";
import { createPersonalInviteAction, revokeOwnInviteAction } from "../actions";

export async function generateMetadata() {
  return { title: (await getTr())("邀请校友") };
}

export default async function Invite({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { chapter, person, viewer } = await requirePerson("/me/invite");
  if (!can(viewer, "invite.create")) notFound();
  const { error, notice } = flash(sp);
  const host = await getHost();
  const link = sp.token && /^[A-Za-z0-9_-]{10,80}$/.test(sp.token) ? urlOn(host, `/join/${sp.token}`) : null;
  const invitations = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<Invitation[]>`
      select id, chapter_id, created_by, email, note, grant_role, max_uses, used_count, expires_at, revoked_at, created_at
      from invitations where chapter_id = ${chapter.id} and created_by = ${person.id} and email is null
      order by created_at desc limit 20`,
  );

  return (
    <div className="mx-auto max-w-2xl grid gap-6">
      <section className="card">
        <h1 className="text-xl font-bold mb-2">{tr("邀请校友加入")}{chapter.name}</h1>
        <Notice error={error} notice={notice} />
        <p className="text-sm mb-4">{tr("生成一个邀请链接，发给您认识的校友。每个链接最多可邀请 ")}{PERSONAL_MAX_USES}{tr(" 人，")}{PERSONAL_DAYS}{tr(" 天内有效。对方加入后，系统会记录是您邀请的。")}</p>
        {link && (
          <div className="notice notice-ok mb-4">
            <div className="text-sm mb-1">{tr("新的邀请链接（只显示这一次，请现在复制）：")}</div>
            <code data-testid="invite-link" className="block break-all select-all text-sm">{link}</code>
          </div>
        )}
        <form action={createPersonalInviteAction}><button className="btn" type="submit">{tr("生成邀请链接")}</button></form>
      </section>
      {invitations.length > 0 && (
        <section className="card overflow-x-auto">
          <h2 className="font-bold mb-2">{tr("我生成的链接")}</h2>
          <table className="grid-table">
            <thead><tr><th>{tr("生成时间")}</th><th>{tr("已使用")}</th><th>{tr("状态")}</th><th></th></tr></thead>
            <tbody>
              {invitations.map((inv) => {
                const state = invitationState(inv);
                return (
                  <tr key={inv.id}>
                    <td>{inv.created_at.toLocaleDateString(locale())}</td>
                    <td>{inv.used_count} / {inv.max_uses}</td>
                    <td>{tr(STATE_LABEL[state])}</td>
                    <td>{state === "valid" && (
                      <form action={revokeOwnInviteAction}><input type="hidden" name="id" value={inv.id} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("撤销")} question={tr("撤销后这个链接立即失效。")} /></form>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
