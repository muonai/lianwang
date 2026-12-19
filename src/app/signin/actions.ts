"use server";
import { getTr } from "@/i18n/server";
import { redirect } from "@/lib/action";
import { getContext, requestCode, verifyCode, signOut, normalizeEmail } from "@/lib/auth";
import { withContext } from "@/lib/db";
import { BY_EMAIL, invitationForEmail } from "@/lib/invitations";
import { getChapter } from "@/lib/tenant";
import { safeNext, withQuery } from "@/lib/guard";

export async function sendCodeAction(form: FormData) {
  const tr = await getTr();
  const next = safeNext(String(form.get("next") ?? ""), "/community");
  const email = String(form.get("email") ?? "");
  const chapter = await getChapter();
  const r = await requestCode(email, chapter?.name ?? tr("common.chapter"));
  if (!r.ok) redirect(withQuery("/signin", { next, error: r.error }));
  redirect(withQuery("/signin", { next, email: normalizeEmail(email) ?? "", step: "code" }));
}

export async function verifyCodeAction(form: FormData) {
  const next = safeNext(String(form.get("next") ?? ""), "/community");
  const email = String(form.get("email") ?? "");
  const r = await verifyCode(email, String(form.get("code") ?? ""));
  if (!r.ok) redirect(withQuery("/signin", { next, email, step: "code", error: r.error }));
  redirect(await afterSignIn(next));
}

/**
 * Where a person goes once their address is verified. Someone with a profile goes where they were
 * heading. Someone without one goes to the invitation addressed to them, if this site has one
 * (a chapter's first admin, or anyone invited by email, who signed in without opening their
 * link); otherwise back to the sign-in page, which says that the address has no profile and how to join.
 */
async function afterSignIn(next: string): Promise<string> {
  const ctx = await getContext();
  if (!ctx?.session || ctx.session.person) return next;
  const { chapter, session } = ctx;
  const invited = await withContext({ chapterId: chapter.id }, (tx) => invitationForEmail(tx, chapter.id, session.email));
  return invited ? `/join/${BY_EMAIL}` : "/signin";
}

export async function signOutAction() {
  await signOut();
  redirect("/");
}
