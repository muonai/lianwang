"use server";
import { getTr } from "@/i18n/server";
import { redirect } from "@/lib/action";
import { db, withContext } from "@/lib/db";
import { getContext, requestCode, verifyCode, normalizeEmail } from "@/lib/auth";
import { findInvitation, invitationState } from "@/lib/invitations";
import { audit } from "@/lib/audit";
import { withQuery } from "@/lib/guard";
import { profileFromForm, profileIncomplete } from "@/lib/profile";
import { getProfileFields } from "@/lib/language";

function tokenOf(form: FormData): string {
  const token = String(form.get("token") ?? "");
  if (!/^[A-Za-z0-9_-]{10,80}$/.test(token)) redirect("/");
  return token;
}

export async function joinSendCodeAction(form: FormData) {
  const tr = await getTr();
  const token = tokenOf(form);
  const base = `/join/${token}`;
  const ctx = await getContext();
  const email = String(form.get("email") ?? "");
  const r = await requestCode(email, ctx?.chapter.name ?? tr("common.chapter"));
  if (!r.ok) redirect(withQuery(base, { error: r.error }));
  redirect(withQuery(base, { email: normalizeEmail(email) ?? "", step: "code" }));
}

export async function joinVerifyCodeAction(form: FormData) {
  const token = tokenOf(form);
  const base = `/join/${token}`;
  const email = String(form.get("email") ?? "");
  const r = await verifyCode(email, String(form.get("code") ?? ""));
  if (!r.ok) redirect(withQuery(base, { email, step: "code", error: r.error }));
  redirect(base);
}

/** The person submits the short profile form. Person, membership and inviter are saved together. */
export async function joinConfirmAction(form: FormData) {
  const tr = await getTr();
  const token = tokenOf(form);
  const base = `/join/${token}`;
  const ctx = await getContext();
  if (!ctx?.session) redirect(base);
  const { chapter, session } = ctx;
  const existing = session.person;
  const profile = profileFromForm(form);
  if (!existing && profileIncomplete(profile, await getProfileFields())) {
    redirect(withQuery(base, { error: tr("common.fill_in_every_required_field") }));
  }

  const result = await withContext({ chapterId: chapter.id, personId: existing?.id }, async (tx) => {
    const inv = await findInvitation(tx, token);
    if (!inv || invitationState(inv) !== "valid") return { error: tr("join.this_invitation_link_no_longer_works") };
    if (inv.email && inv.email.toLowerCase() !== session.email.toLowerCase()) return { error: tr("join.this_invitation_is_only_for_2", [inv.email]) };

    let personId = existing?.id;
    if (!personId) {
      const [p] = await tx<{ id: string }[]>`
        insert into persons (email, name, admission_year, major, link_url, wechat_id, tags, intro_md)
        values (${session.email}, ${profile.name}, ${profile.admission_year}, ${profile.major || null},
                ${profile.link_url || null}, ${profile.wechat_id || null}, ${profile.tags}, ${profile.intro_md})
        on conflict (email) do update set updated_at = now() returning id`;
      personId = p.id;
    }
    const [prior] = await tx<{ status: string }[]>`
      select status from memberships where chapter_id = ${chapter.id} and person_id = ${personId}`;
    if (prior?.status === "active") return { personId, already: true };
    if (prior?.status === "removed") return { error: tr("join.you_were_removed_from_this_chapter_contact") };
    const pending = prior?.status === "pending"; // they applied, and a member has now invited them

    const [used] = await tx`
      update invitations set used_count = used_count + 1
      where id = ${inv.id} and used_count < max_uses and revoked_at is null and expires_at > now() returning id`;
    if (!used) return { error: tr("join.this_invitation_link_no_longer_works") };
    if (pending) {
      await tx`update memberships set status = 'active', role = ${inv.grant_role}, invited_by = ${inv.created_by}, invitation_id = ${inv.id}, joined_at = now()
               where chapter_id = ${chapter.id} and person_id = ${personId}`;
    } else {
      await tx`insert into memberships (chapter_id, person_id, role, invited_by, invitation_id)
               values (${chapter.id}, ${personId}, ${inv.grant_role}, ${inv.created_by}, ${inv.id})`;
    }
    await audit(tx, { chapterId: chapter.id, actorId: personId, actorKind: "member", action: "member.joined", target: personId, detail: { invitation: inv.id } });
    return { personId };
  });

  if ("error" in result) redirect(withQuery(base, { error: result.error }));
  await db()`update sessions set person_id = ${result.personId!} where id = ${session.id}`;
  if (result.already) redirect(withQuery("/community", { notice: tr("join.you_are_already_a_member_of_this") }));
  // New members land in Say hello with a greeting drafted from their profile, ready to edit and post.
  redirect(withQuery("/community/s/hello", { compose: "hello", notice: tr("join.welcome_to_say_hello_to_everyone", [chapter.name]) }));
}
