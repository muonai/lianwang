import { tr, rich } from "@/i18n";
import { getTr } from "@/i18n/server";
import { redirect } from "next/navigation";
import { requireSite, safeNext } from "@/lib/guard";
import { Notice, flash } from "@/components/Notice";
import { HowToJoin } from "@/components/HowToJoin";
import { withContext } from "@/lib/db";
import { BY_EMAIL, invitationForEmail } from "@/lib/invitations";
import { sendCodeAction, verifyCodeAction } from "./actions";

export async function generateMetadata() {
  return { title: (await getTr())("common.sign_in") };
}

export default async function SignIn({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireSite();
  const next = safeNext(sp.next, "/community");
  if (ctx.session?.person) redirect(next);
  // Signed in, no profile yet, and invited here by email address: the invitation is the next step, not this page.
  if (ctx.session && !sp.step) {
    const { chapter, session } = ctx;
    if (await withContext({ chapterId: chapter.id }, (tx) => invitationForEmail(tx, chapter.id, session.email))) redirect(`/join/${BY_EMAIL}`);
  }
  const { error, notice } = flash(sp);
  const codeStep = sp.step === "code" && sp.email;

  return (
    <div className="mx-auto max-w-md card">
      <h1 className="text-xl font-bold mb-1">{tr("common.sign_in")}</h1>
      <p className="muted text-sm mb-4">{tr("signin.we_will_email_you_a_six_digit")}</p>
      <Notice error={error} notice={notice} />
      {ctx.session && !ctx.session.person && !codeStep && (
        <div className="notice notice-err mb-4">
          {tr("signin.email_has_no_profile", [ctx.session.email])}{" "}<HowToJoin chapter={ctx.chapter} />
        </div>
      )}
      {codeStep ? (
        <form action={verifyCodeAction} className="grid gap-3">
          <input type="hidden" name="next" value={next} />
          <input type="hidden" name="email" value={sp.email} />
          <p className="text-sm">{rich(tr, "common.we_sent_a_code_to_email", [<strong>{sp.email}</strong>])}</p>
          <div>
            <label className="label" htmlFor="code">{tr("common.code")}</label>
            <input id="code" name="code" className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus />
          </div>
          <button className="btn" type="submit">{tr("common.sign_in")}</button>
          <a className="text-sm" href={`/signin?next=${encodeURIComponent(next)}`}>{tr("signin.use_a_different_email")}</a>
        </form>
      ) : (
        <form action={sendCodeAction} className="grid gap-3">
          <input type="hidden" name="next" value={next} />
          <div>
            <label className="label" htmlFor="email">{tr("common.email")}</label>
            <input id="email" name="email" type="email" className="input" autoComplete="email" required autoFocus />
          </div>
          <button className="btn" type="submit">{tr("common.send_code")}</button>
        </form>
      )}
    </div>
  );
}
