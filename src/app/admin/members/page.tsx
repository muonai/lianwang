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
      <h1 className="text-2xl font-bold">{tr("admin.members_invitations")}</h1>
      <Notice error={error} notice={notice} />

      {requests.length > 0 && (
        <section className="card overflow-x-auto" data-testid="join-requests">
          <h2 className="font-bold mb-2">{tr("admin.applications_to_join")}{requests.length}{tr("admin.close_paren")}</h2>
          <p className="muted text-sm mb-3">{tr("admin.these_people_are_already_members_of_another")}</p>
          <table className="grid-table">
            <thead><tr><th>{tr("common.name")}</th><th>{tr("admin.year_major")}</th><th>{tr("admin.member_of")}</th><th></th></tr></thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.person_id}>
                  <td className="font-semibold"><a href={`/directory/${r.person_id}`}>{r.name}</a></td>
                  <td>{[r.admission_year ? tr("common.entered", [r.admission_year]) : null, r.major].filter(Boolean).join(" · ")}</td>
                  <td>{r.chapters.join(tr("common.list_comma"))}</td>
                  <td>
                    <div className="flex gap-2">
                      <form action={decideJoinRequestAction}><input type="hidden" name="person_id" value={r.person_id} /><input type="hidden" name="decision" value="approve" /><button className="btn btn-sm" type="submit">{tr("admin.approve")}</button></form>
                      <form action={decideJoinRequestAction}><input type="hidden" name="person_id" value={r.person_id} /><input type="hidden" name="decision" value="decline" /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("admin.decline")} /></form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <h2 className="font-bold mb-2">{tr("admin.group_invitation_link")}</h2>
        <p className="muted text-sm mb-3">{tr("admin.a_link_for_a_whole_chat_group")}</p>
        {groupLink && (
          <div className="notice notice-ok mb-3">
            <div className="text-sm mb-1">{tr("admin.your_new_group_link_shown_only_once")}</div>
            <code data-testid="group-link" className="block break-all select-all text-sm">{groupLink}</code>
          </div>
        )}
        <form action={createGroupInviteAction} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] items-end">
          <div><label className="label" htmlFor="note">{tr("admin.which_group_is_it_for")}</label><input id="note" name="note" className="input" placeholder={tr("admin.e_g_bay_area_group_1")} maxLength={60} required /></div>
          <div><label className="label" htmlFor="max_uses">{tr("admin.maximum_people")}</label><input id="max_uses" name="max_uses" type="number" className="input" defaultValue={500} min={1} max={2000} /></div>
          <div><label className="label" htmlFor="days">{tr("admin.days_valid")}</label><input id="days" name="days" type="number" className="input" defaultValue={30} min={1} max={90} /></div>
          <button className="btn" type="submit">{tr("admin.create_link")}</button>
        </form>
      </section>

      <section className="card">
        <h2 className="font-bold mb-2">{tr("admin.invite_by_email")}</h2>
        <p className="muted text-sm mb-3">{tr("admin.paste_a_list_in_any_format_one")}</p>
        {preview ? (
          <form action={sendBatchInvitesAction} className="grid gap-3">
            <input type="hidden" name="preview" value={previewId ?? ""} />
            <table className="grid-table" data-testid="invite-preview">
              <thead><tr><th>{tr("common.name")}</th><th>{tr("common.email")}</th></tr></thead>
              <tbody>{preview.map((p) => <tr key={p.email}><td>{p.name || tr("admin.not_recognised")}</td><td>{p.email}</td></tr>)}</tbody>
            </table>
            <div className="flex gap-3">
              <button className="btn" type="submit" disabled={preview.length === 0}>{tr("admin.send")}{preview.length}{tr("admin.invitations")}</button>
              <a className="btn btn-ghost" href="/admin/members">{tr("admin.start_over")}</a>
            </div>
          </form>
        ) : (
          <form action={previewInvitesAction} className="grid gap-3">
            <textarea name="list" className="textarea" aria-label={tr("admin.list_to_invite")} placeholder={tr("admin.alex_lee_alex_example_com_sam_wu")} required />
            <div><button className="btn" type="submit">{tr("admin.preview")}</button></div>
          </form>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="font-bold mb-2">{tr("admin.members")}{members.length}{tr("admin.close_paren")}</h2>
        <table className="grid-table" data-testid="members">
          <thead><tr><th>{tr("common.name")}</th><th>{tr("admin.year_major")}</th><th>{tr("admin.invited_by")}</th><th>{tr("admin.joined")}</th><th>{tr("admin.role")}</th><th></th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.person_id}>
                <td className="font-semibold"><a href={`/directory/${m.person_id}`}>{m.name}</a>{m.muted && <span className="text-xs font-normal ml-2 px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--line)" }} data-testid="muted">{tr("admin.muted")}</span>}</td>
                <td>{[m.admission_year ? tr("common.entered", [m.admission_year]) : null, m.major].filter(Boolean).join(" · ")}</td>
                <td>{m.inviter ?? (m.role === "admin" ? "—" : tr("admin.applied_approved_by_an_admin"))}</td>
                <td className="whitespace-nowrap">{m.joined_at.toLocaleDateString(locale())}</td>
                <td>{m.role === "admin" ? tr("common.admin_2") : tr("common.members")}</td>
                <td>
                  {m.person_id !== person.id && (
                    <div className="flex gap-2">
                      <form action={setRoleAction}>
                        <input type="hidden" name="person_id" value={m.person_id} />
                        <input type="hidden" name="role" value={m.role === "admin" ? "member" : "admin"} />
                        <button className="btn btn-sm btn-ghost" type="submit">{m.role === "admin" ? tr("admin.remove_admin") : tr("admin.make_admin")}</button>
                      </form>
                      <form action={setMutedAction}>
                        <input type="hidden" name="person_id" value={m.person_id} />
                        <input type="hidden" name="muted" value={m.muted ? "0" : "1"} />
                        <button className="btn btn-sm btn-ghost" type="submit">{m.muted ? tr("admin.unmute") : tr("admin.mute")}</button>
                      </form>
                      <form action={removeMemberAction}>
                        <input type="hidden" name="person_id" value={m.person_id} />
                        <ConfirmSubmit className="btn btn-sm btn-danger" label={tr("admin.remove")} question={tr("admin.they_will_no_longer_be_able_to")} />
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
        <h2 className="font-bold mb-2">{tr("admin.invitations_2")}</h2>
        <table className="grid-table">
          <thead><tr><th>{tr("common.created")}</th><th>{tr("admin.invited_by")}</th><th>{tr("admin.target")}</th><th>{tr("common.used")}</th><th>{tr("common.status")}</th><th></th></tr></thead>
          <tbody>
            {invitations.map((inv) => {
              const state = invitationState(inv);
              return (
                <tr key={inv.id}>
                  <td className="whitespace-nowrap">{inv.created_at.toLocaleDateString(locale())}</td>
                  <td>{inv.creator ?? "—"}</td>
                  <td>{inv.email ?? inv.note ?? tr("admin.invitation_link")}</td>
                  <td>{inv.used_count} / {inv.max_uses}</td>
                  <td>{tr(STATE_LABEL[state])}</td>
                  <td>{state === "valid" && (
                    <form action={revokeInvitationAction}><input type="hidden" name="id" value={inv.id} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("common.revoke")} question={tr("common.the_link_stops_working_at_once")} /></form>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {invitations.length === 0 && <p className="muted text-sm">{tr("admin.no_invitations_yet_members_can_also_create")}</p>}
      </section>
    </div>
  );
}
