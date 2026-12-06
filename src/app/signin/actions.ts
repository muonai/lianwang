"use server";
import { getTr } from "@/i18n/server";
import { redirect } from "@/lib/action";
import { requestCode, verifyCode, signOut, normalizeEmail } from "@/lib/auth";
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
  redirect(next);
}

export async function signOutAction() {
  await signOut();
  redirect("/");
}
