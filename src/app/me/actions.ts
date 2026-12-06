"use server";
import { getTr } from "@/i18n/server";
import { redirect } from "@/lib/action";
import { db, withContext } from "@/lib/db";
import { getContext } from "@/lib/auth";
import { can } from "@/lib/access";
import { createInvitation, PERSONAL_DAYS, PERSONAL_MAX_USES } from "@/lib/invitations";
import { audit } from "@/lib/audit";
import { withQuery } from "@/lib/guard";
import { profileFromForm, profileIncomplete } from "@/lib/profile";
import { getProfileFields } from "@/lib/language";
import { CONNECTION_DAYS, MAX_CONNECTIONS, createConnection } from "@/lib/agent";

export async function updateProfileAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!person) redirect("/signin");
  const p = profileFromForm(form);
  const rules = await getProfileFields();
  if (profileIncomplete(p, rules)) redirect(withQuery("/me", { error: tr("common.fill_in_every_required_field") }));
  // A hidden field is not on the form, so it keeps what it had.
  const year = rules.year === "hidden" ? db()`admission_year` : p.admission_year;
  const major = rules.major === "hidden" ? db()`major` : p.major || null;
  await db()`update persons set name = ${p.name}, admission_year = ${year}, major = ${major},
             link_url = ${p.link_url || null}, wechat_id = ${p.wechat_id || null}, notify_replies = ${form.get("notify_replies") === "on"}, tags = ${p.tags}, intro_md = ${p.intro_md}, updated_at = now()
             where id = ${person.id}`;
  redirect(withQuery("/me", { notice: tr("me.profile_saved") }));
}

export async function createPersonalInviteAction() {
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person || !can(ctx.viewer, "invite.create")) redirect("/me");
  const { token } = await withContext({ chapterId: ctx.chapter.id, personId: person.id }, async (tx) => {
    const inv = await createInvitation(tx, { chapterId: ctx.chapter.id, createdBy: person.id, maxUses: PERSONAL_MAX_USES, days: PERSONAL_DAYS });
    await audit(tx, { chapterId: ctx.chapter.id, actorId: person.id, actorKind: "member", action: "invitation.created", target: inv.id });
    return inv;
  });
  redirect(withQuery("/me/invite", { token }));
}

export async function revokeOwnInviteAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect("/signin");
  const id = String(form.get("id") ?? "");
  await withContext({ chapterId: ctx.chapter.id, personId: person.id }, async (tx) => {
    await tx`update invitations set revoked_at = now()
             where chapter_id = ${ctx.chapter.id} and id = ${id} and created_by = ${person.id} and revoked_at is null`;
  });
  redirect(withQuery("/me/invite", { notice: tr("me.invitation_link_revoked") }));
}

// ---------- connecting an AI agent ----------

/** Makes a connection for the person's own agent. The key is shown once, on the next page. */
export async function createAgentConnectionAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect("/signin?next=/me/agents");
  if (ctx.chapter.kind !== "chapter" || ctx.viewer.membership?.status !== "active") redirect("/me");
  const name = String(form.get("name") ?? "").trim().slice(0, 60) || tr("me.my_ai_assistant");
  const key = await withContext({ chapterId: ctx.chapter.id, personId: person.id }, async (tx) => {
    const [{ n }] = await tx<{ n: number }[]>`
      select count(*)::int as n from agent_connections where chapter_id = ${ctx.chapter.id} and person_id = ${person.id} and revoked_at is null and expires_at > now()`;
    if (n >= MAX_CONNECTIONS) return null;
    const made = await createConnection(tx, { chapterId: ctx.chapter.id, personId: person.id, name, canPrepare: form.get("can_prepare") === "on" });
    await audit(tx, { chapterId: ctx.chapter.id, actorId: person.id, actorKind: "member", action: "agent.connected", target: name });
    return made;
  });
  if (!key) redirect(withQuery("/me/agents", { error: tr("me.you_can_keep_at_most_connections_at", [MAX_CONNECTIONS]) }));
  redirect(withQuery("/me/agents", { key }));
}

/** Gives a connection another seven days, counted from now. It can never run longer than that. */
export async function renewAgentConnectionAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect("/signin?next=/me/agents");
  await withContext({ chapterId: ctx.chapter.id, personId: person.id }, (tx) =>
    tx`update agent_connections set expires_at = now() + ${`${CONNECTION_DAYS} days`}::interval
       where chapter_id = ${ctx.chapter.id} and person_id = ${person.id} and id = ${String(form.get("id") ?? "")} and revoked_at is null`,
  );
  redirect(withQuery("/me/agents", { notice: tr("me.renewed_for_days", [CONNECTION_DAYS]) }));
}

export async function endAgentConnectionAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect("/signin?next=/me/agents");
  await withContext({ chapterId: ctx.chapter.id, personId: person.id }, async (tx) => {
    const [row] = await tx<{ name: string }[]>`update agent_connections set revoked_at = now()
       where chapter_id = ${ctx.chapter.id} and person_id = ${person.id} and id = ${String(form.get("id") ?? "")} and revoked_at is null returning name`;
    if (row) await audit(tx, { chapterId: ctx.chapter.id, actorId: person.id, actorKind: "member", action: "agent.ended", target: row.name });
  });
  redirect(withQuery("/me/agents", { notice: tr("me.connection_ended_that_assistant_can_no") }));
}
