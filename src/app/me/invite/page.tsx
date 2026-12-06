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
  return { title: (await getTr())("common.invite_members") };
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
        <h1 className="text-xl font-bold mb-2">{tr("me.invite_members_to")}{chapter.name}</h1>
        <Notice error={error} notice={notice} />
        <p className="text-sm mb-4">{tr("me.create_an_invitation_link_and_send_it")}{PERSONAL_MAX_USES}{tr("me.people_and_lasts")}{PERSONAL_DAYS}{tr("me.days_the_record_will_show_that_you")}</p>
        {link && (
          <div className="notice notice-ok mb-4">
            <div className="text-sm mb-1">{tr("me.your_new_invitation_link_shown_only_once")}</div>
            <code data-testid="invite-link" className="block break-all select-all text-sm">{link}</code>
          </div>
        )}
        <form action={createPersonalInviteAction}><button className="btn" type="submit">{tr("me.create_invitation_link")}</button></form>
      </section>
      {invitations.length > 0 && (
        <section className="card overflow-x-auto">
          <h2 className="font-bold mb-2">{tr("me.links_i_created")}</h2>
          <table className="grid-table">
            <thead><tr><th>{tr("common.created")}</th><th>{tr("common.used")}</th><th>{tr("common.status")}</th><th></th></tr></thead>
            <tbody>
              {invitations.map((inv) => {
                const state = invitationState(inv);
                return (
                  <tr key={inv.id}>
                    <td>{inv.created_at.toLocaleDateString(locale())}</td>
                    <td>{inv.used_count} / {inv.max_uses}</td>
                    <td>{tr(STATE_LABEL[state])}</td>
                    <td>{state === "valid" && (
                      <form action={revokeOwnInviteAction}><input type="hidden" name="id" value={inv.id} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("common.revoke")} question={tr("common.the_link_stops_working_at_once")} /></form>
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
