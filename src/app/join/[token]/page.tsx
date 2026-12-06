import { tr } from "@/i18n";
import { getTr } from "@/i18n/server";
import { withContext } from "@/lib/db";
import { requireSite } from "@/lib/guard";
import { findInvitation, invitationState, STATE_LABEL } from "@/lib/invitations";
import { Notice, flash } from "@/components/Notice";
import { ProfileFields } from "@/components/ProfileFields";
import { joinConfirmAction, joinSendCodeAction, joinVerifyCodeAction } from "./actions";

export async function generateMetadata() {
  return { title: (await getTr())("join.join_2"), robots: { index: false } };
}

type Props = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function Join({ params, searchParams }: Props) {
  const { token } = await params;
  const sp = await searchParams;
  const { chapter, session } = await requireSite();
  const { error, notice } = flash(sp);

  const data = await withContext({ chapterId: chapter.id, personId: session?.person?.id }, async (tx) => {
    const inv = /^[A-Za-z0-9_-]{10,80}$/.test(token) ? await findInvitation(tx, token) : null;
    if (!inv) return null;
    const [inviter] = inv.created_by ? await tx<{ name: string }[]>`select name from persons where id = ${inv.created_by}` : [];
    const [member] = session?.person
      ? await tx<{ status: string }[]>`select status from memberships where chapter_id = ${chapter.id} and person_id = ${session.person.id}`
      : [];
    return { inv, inviter: inviter?.name ?? null, memberStatus: member?.status ?? null };
  });

  const state = data ? invitationState(data.inv) : null;
  const shell = (body: React.ReactNode) => (
    <div className="mx-auto max-w-lg card">
      <h1 className="text-xl font-bold mb-1">{tr("join.join")}{chapter.name}</h1>
      {data?.inviter && <p className="muted text-sm mb-4">{data.inviter}{tr("join.invited_you_to_join")}</p>}
      <Notice error={error} notice={notice} />
      {body}
    </div>
  );

  if (!data || state !== "valid") {
    return shell(<p>{tr("join.this_invitation_link_is")}{state ? tr(STATE_LABEL[state]) : tr("join.invalid")}{tr("join.ask_the_person_who_invited_you_for")}</p>);
  }
  if (data.memberStatus === "active") {
    return shell(<p>{tr("join.you_are_already_a_member_of_this")}<a href="/community">{tr("join.open_the_community")}</a></p>);
  }

  // 1. Not signed in: verify an email address first.
  if (!session) {
    return shell(
      sp.step === "code" && sp.email ? (
        <form action={joinVerifyCodeAction} className="grid gap-3">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="email" value={sp.email} />
          <p className="text-sm">{tr("common.we_sent_a_code_to")}<strong>{sp.email}</strong>{tr("common.period")}</p>
          <div>
            <label className="label" htmlFor="code">{tr("common.code")}</label>
            <input id="code" name="code" className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus />
          </div>
          <button className="btn" type="submit">{tr("join.next")}</button>
        </form>
      ) : (
        <form action={joinSendCodeAction} className="grid gap-3">
          <input type="hidden" name="token" value={token} />
          <p className="text-sm">{tr("join.first_confirm_your_email_you_will_sign")}</p>
          <div>
            <label className="label" htmlFor="email">{tr("common.email")}</label>
            <input id="email" name="email" type="email" className="input" autoComplete="email" defaultValue={data.inv.email ?? ""} required autoFocus />
          </div>
          <button className="btn" type="submit">{tr("common.send_code")}</button>
        </form>
      ),
    );
  }

  // An emailed invitation belongs to one address. Say so before asking for anything else.
  if (data.inv.email && data.inv.email.toLowerCase() !== session.email.toLowerCase()) {
    return shell(<p role="alert">{tr("join.this_invitation_is_only_for")}{data.inv.email}{tr("join.you_are_signed_in_as")}{session.email}{tr("common.period")}</p>);
  }

  // 2. Already has a profile (member of another chapter): one tap to join this one.
  if (session.person) {
    return shell(
      <form action={joinConfirmAction} className="grid gap-3">
        <input type="hidden" name="token" value={token} />
        <p>{tr("join.hello")}{session.person.name}{tr("join.confirm_to_join")}{chapter.name}{tr("join.your_profile_stays_the_same")}</p>
        <button className="btn" type="submit">{tr("join.confirm")}</button>
      </form>,
    );
  }

  // 3. Verified email, no profile yet: three required fields, the rest optional and folded away.
  return shell(
    <form action={joinConfirmAction} className="grid gap-3" data-testid="profile-card">
      <input type="hidden" name="token" value={token} />
      <p className="text-sm">{tr("join.a_few_details_and_you_are_in")}</p>
      <ProfileFields />
      <p className="muted text-xs">{tr("join.your_profile_is_visible_to_members_of")}</p>
      <button className="btn" type="submit">{tr("join.join")}</button>
    </form>,
  );
}
