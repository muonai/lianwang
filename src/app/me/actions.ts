"use server";
import { getTr } from "@/i18n/server";
import { redirect } from "next/navigation";
import { db, withContext } from "@/lib/db";
import { getContext } from "@/lib/auth";
import { can } from "@/lib/access";
import { createInvitation, PERSONAL_DAYS, PERSONAL_MAX_USES } from "@/lib/invitations";
import { audit } from "@/lib/audit";
import { withQuery } from "@/lib/guard";
import { profileFromForm, profileIncomplete } from "@/lib/profile";
import { getProfileFields } from "@/lib/language";

export async function updateProfileAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!person) redirect("/signin");
  const p = profileFromForm(form);
  const rules = await getProfileFields();
  if (profileIncomplete(p, rules)) redirect(withQuery("/me", { error: tr("请填写所有必填项。") }));
  // A hidden field is not on the form, so it keeps what it had.
  const year = rules.year === "hidden" ? db()`admission_year` : p.admission_year;
  const major = rules.major === "hidden" ? db()`major` : p.major || null;
  await db()`update persons set name = ${p.name}, admission_year = ${year}, major = ${major},
             link_url = ${p.link_url || null}, wechat_id = ${p.wechat_id || null}, notify_replies = ${form.get("notify_replies") === "on"}, tags = ${p.tags}, intro_md = ${p.intro_md}, updated_at = now()
             where id = ${person.id}`;
  redirect(withQuery("/me", { notice: tr("档案已保存。") }));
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
  redirect(withQuery("/me/invite", { notice: tr("邀请链接已撤销。") }));
}
