import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr, locale } from "@/i18n";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { invitationState, STATE_LABEL, type Invitation } from "@/lib/invitations";
import { getHost, urlOn } from "@/lib/tenant";
import { Notice, flash } from "@/components/Notice";
import { createGroupInviteAction, decideJoinRequestAction, previewInvitesAction, removeMemberAction, revokeInvitationAction, sendBatchInvitesAction, setMutedAction, setRoleAction } from "../actions";

type MemberRow = { person_id: string; name: string; admission_year: number | null; major: string | null; role: string; joined_at: Date; inviter: string | null; muted: boolean };

export default async function AdminMembers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { chapter, person } = await requireCan("members.manage", "/admin/members");
  const { error, notice } = flash(sp);
  const groupLink = sp.token && /^[A-Za-z0-9_-]{10,80}$/.test(sp.token) ? urlOn(await getHost(), `/join/${sp.token}`) : null;
  const previewId = sp.preview && /^[0-9a-f-]{36}$/i.test(sp.preview) ? sp.preview : null;
  const { members, invitations, preview, requests } = await withContext({ chapterId: chapter.id, personId: person.id }, async (tx) => ({
    requests: [...(await tx<{ person_id: string; name: string; admission_year: number | null; major: string | null; chapters: string[] }[]>`
      select m.person_id, p.name, p.admission_year, p.major,
             array(select c.name from directory_memberships() d join chapters c on c.id = d.chapter_id where d.person_id = m.person_id) as chapters
      from memberships m join persons p on p.id = m.person_id
      where m.chapter_id = ${chapter.id} and m.status = 'pending' order by m.joined_at`)],
    preview: previewId
      ? ((await tx<{ output: { name: string; email: string }[] }[]>`
          select output from drafts where chapter_id = ${chapter.id} and id = ${previewId} and kind = 'invite_list' and status = 'drafted'`)[0]?.output ?? null)
      : null,
    members: [...(await tx<MemberRow[]>`
      select m.person_id, p.name, p.admission_year, p.major, m.role, m.joined_at, i.name as inviter, m.muted_at is not null as muted
      from memberships m join persons p on p.id = m.person_id left join persons i on i.id = m.invited_by
      where m.chapter_id = ${chapter.id} and m.status = 'active' order by m.joined_at desc`)],
    invitations: [...(await tx<(Invitation & { creator: string | null })[]>`
      select v.id, v.chapter_id, v.created_by, v.email, v.note, v.grant_role, v.max_uses, v.used_count, v.expires_at, v.revoked_at, v.created_at, p.name as creator
      from invitations v left join persons p on p.id = v.created_by
      where v.chapter_id = ${chapter.id} order by v.created_at desc limit 100`)],
  }));

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("成员与邀请")}</h1>
      <Notice error={error} notice={notice} />

      {requests.length > 0 && (
        <section className="card overflow-x-auto" data-testid="join-requests">
          <h2 className="font-bold mb-2">{tr("加入申请（")}{requests.length}{tr("）")}</h2>
          <p className="muted text-sm mb-3">{tr("这些校友已经是其他校友会的成员，申请加入本会。")}</p>
          <table className="grid-table">
            <thead><tr><th>{tr("姓名")}</th><th>{tr("年级 / 专业")}</th><th>{tr("已加入的校友会")}</th><th></th></tr></thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.person_id}>
                  <td className="font-semibold"><a href={`/directory/${r.person_id}`}>{r.name}</a></td>
                  <td>{[r.admission_year ? tr("{0}级", [r.admission_year]) : null, r.major].filter(Boolean).join(" · ")}</td>
                  <td>{r.chapters.join(tr("、"))}</td>
                  <td>
                    <div className="flex gap-2">
                      <form action={decideJoinRequestAction}><input type="hidden" name="person_id" value={r.person_id} /><input type="hidden" name="decision" value="approve" /><button className="btn btn-sm" type="submit">{tr("批准")}</button></form>
                      <form action={decideJoinRequestAction}><input type="hidden" name="person_id" value={r.person_id} /><input type="hidden" name="decision" value="decline" /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("拒绝")} /></form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <h2 className="font-bold mb-2">{tr("群邀请链接")}</h2>
        <p className="muted text-sm mb-3">{tr("给整个微信群用的链接：发到群里，群友点开就能加入。建议每个微信群生成一个，方便分辨来源，链接外泄时也可以单独撤销。")}</p>
        {groupLink && (
          <div className="notice notice-ok mb-3">
            <div className="text-sm mb-1">{tr("新的群邀请链接（只显示这一次，请现在复制）：")}</div>
            <code data-testid="group-link" className="block break-all select-all text-sm">{groupLink}</code>
          </div>
        )}
        <form action={createGroupInviteAction} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] items-end">
          <div><label className="label" htmlFor="note">{tr("用在哪个群")}</label><input id="note" name="note" className="input" placeholder={tr("例如：湾区校友一群")} maxLength={60} required /></div>
          <div><label className="label" htmlFor="max_uses">{tr("人数上限")}</label><input id="max_uses" name="max_uses" type="number" className="input" defaultValue={500} min={1} max={2000} /></div>
          <div><label className="label" htmlFor="days">{tr("有效天数")}</label><input id="days" name="days" type="number" className="input" defaultValue={30} min={1} max={90} /></div>
          <button className="btn" type="submit">{tr("生成链接")}</button>
        </form>
      </section>

      <section className="card">
        <h2 className="font-bold mb-2">{tr("批量邀请")}</h2>
        <p className="muted text-sm mb-3">{tr("把名单粘贴进来，格式随意，每人一行、带邮箱即可。先预览，确认后每人会收到一封只能本人使用一次的邀请邮件。")}</p>
        {preview ? (
          <form action={sendBatchInvitesAction} className="grid gap-3">
            <input type="hidden" name="preview" value={previewId ?? ""} />
            <table className="grid-table" data-testid="invite-preview">
              <thead><tr><th>{tr("姓名")}</th><th>{tr("邮箱")}</th></tr></thead>
              <tbody>{preview.map((p) => <tr key={p.email}><td>{p.name || tr("（未识别）")}</td><td>{p.email}</td></tr>)}</tbody>
            </table>
            <div className="flex gap-3">
              <button className="btn" type="submit" disabled={preview.length === 0}>{tr("发送 ")}{preview.length}{tr(" 封邀请")}</button>
              <a className="btn btn-ghost" href="/admin/members">{tr("重新填写")}</a>
            </div>
          </form>
        ) : (
          <form action={previewInvitesAction} className="grid gap-3">
            <textarea name="list" className="textarea" aria-label={tr("邀请名单")} placeholder={tr("张三 zhangsan@example.com\n李四 <lisi@example.com>")} required />
            <div><button className="btn" type="submit">{tr("预览名单")}</button></div>
          </form>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="font-bold mb-2">{tr("成员（")}{members.length}{tr("）")}</h2>
        <table className="grid-table" data-testid="members">
          <thead><tr><th>{tr("姓名")}</th><th>{tr("年级 / 专业")}</th><th>{tr("邀请人")}</th><th>{tr("加入时间")}</th><th>{tr("角色")}</th><th></th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.person_id}>
                <td className="font-semibold"><a href={`/directory/${m.person_id}`}>{m.name}</a>{m.muted && <span className="text-xs font-normal ml-2 px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--line)" }} data-testid="muted">{tr("已禁言")}</span>}</td>
                <td>{[m.admission_year ? tr("{0}级", [m.admission_year]) : null, m.major].filter(Boolean).join(" · ")}</td>
                <td>{m.inviter ?? (m.role === "admin" ? "—" : tr("申请加入，管理员批准"))}</td>
                <td className="whitespace-nowrap">{m.joined_at.toLocaleDateString(locale())}</td>
                <td>{m.role === "admin" ? tr("管理员") : tr("成员")}</td>
                <td>
                  {m.person_id !== person.id && (
                    <div className="flex gap-2">
                      <form action={setRoleAction}>
                        <input type="hidden" name="person_id" value={m.person_id} />
                        <input type="hidden" name="role" value={m.role === "admin" ? "member" : "admin"} />
                        <button className="btn btn-sm btn-ghost" type="submit">{m.role === "admin" ? tr("取消管理员") : tr("设为管理员")}</button>
                      </form>
                      <form action={setMutedAction}>
                        <input type="hidden" name="person_id" value={m.person_id} />
                        <input type="hidden" name="muted" value={m.muted ? "0" : "1"} />
                        <button className="btn btn-sm btn-ghost" type="submit">{m.muted ? tr("解除禁言") : tr("禁言")}</button>
                      </form>
                      <form action={removeMemberAction}>
                        <input type="hidden" name="person_id" value={m.person_id} />
                        <ConfirmSubmit className="btn btn-sm btn-danger" label={tr("移出")} question={tr("移出后对方将无法进入本会的社区。")} />
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="font-bold mb-2">{tr("邀请记录")}</h2>
        <table className="grid-table">
          <thead><tr><th>{tr("生成时间")}</th><th>{tr("邀请人")}</th><th>{tr("对象")}</th><th>{tr("已使用")}</th><th>{tr("状态")}</th><th></th></tr></thead>
          <tbody>
            {invitations.map((inv) => {
              const state = invitationState(inv);
              return (
                <tr key={inv.id}>
                  <td className="whitespace-nowrap">{inv.created_at.toLocaleDateString(locale())}</td>
                  <td>{inv.creator ?? "—"}</td>
                  <td>{inv.email ?? inv.note ?? tr("邀请链接")}</td>
                  <td>{inv.used_count} / {inv.max_uses}</td>
                  <td>{tr(STATE_LABEL[state])}</td>
                  <td>{state === "valid" && (
                    <form action={revokeInvitationAction}><input type="hidden" name="id" value={inv.id} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("撤销")} question={tr("撤销后这个链接立即失效。")} /></form>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {invitations.length === 0 && <p className="muted text-sm">{tr("还没有邀请。成员也可以在“我的档案”里生成自己的邀请链接。")}</p>}
      </section>
    </div>
  );
}
