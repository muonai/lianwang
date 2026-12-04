import { tr } from "@/i18n";
import { getTr } from "@/i18n/server";
import { withContext } from "@/lib/db";
import { requireSite } from "@/lib/guard";
import { findInvitation, invitationState, STATE_LABEL } from "@/lib/invitations";
import { Notice, flash } from "@/components/Notice";
import { ProfileFields } from "@/components/ProfileFields";
import { joinConfirmAction, joinSendCodeAction, joinVerifyCodeAction } from "./actions";

export async function generateMetadata() {
  return { title: (await getTr())("加入校友会"), robots: { index: false } };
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
      <h1 className="text-xl font-bold mb-1">{tr("加入")}{chapter.name}</h1>
      {data?.inviter && <p className="muted text-sm mb-4">{data.inviter}{tr(" 邀请您加入。")}</p>}
      <Notice error={error} notice={notice} />
      {body}
    </div>
  );

  if (!data || state !== "valid") {
    return shell(<p>{tr("这个邀请链接")}{state ? tr(STATE_LABEL[state]) : tr("无效")}{tr("。请向邀请您的校友索取新的链接。")}</p>);
  }
  if (data.memberStatus === "active") {
    return shell(<p>{tr("您已经是本校友会成员。")}<a href="/community">{tr("进入校友社区")}</a></p>);
  }

  // 1. Not signed in: verify an email address first.
  if (!session) {
    return shell(
      sp.step === "code" && sp.email ? (
        <form action={joinVerifyCodeAction} className="grid gap-3">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="email" value={sp.email} />
          <p className="text-sm">{tr("验证码已发送到 ")}<strong>{sp.email}</strong>{tr("。")}</p>
          <div>
            <label className="label" htmlFor="code">{tr("验证码")}</label>
            <input id="code" name="code" className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus />
          </div>
          <button className="btn" type="submit">{tr("下一步")}</button>
        </form>
      ) : (
        <form action={joinSendCodeAction} className="grid gap-3">
          <input type="hidden" name="token" value={token} />
          <p className="text-sm">{tr("先验证您的邮箱。以后用这个邮箱登录，邮箱不会展示给其他校友。")}</p>
          <div>
            <label className="label" htmlFor="email">{tr("邮箱")}</label>
            <input id="email" name="email" type="email" className="input" autoComplete="email" defaultValue={data.inv.email ?? ""} required autoFocus />
          </div>
          <button className="btn" type="submit">{tr("发送验证码")}</button>
        </form>
      ),
    );
  }

  // An emailed invitation belongs to one address. Say so before asking for anything else.
  if (data.inv.email && data.inv.email.toLowerCase() !== session.email.toLowerCase()) {
    return shell(<p role="alert">{tr("此邀请仅限 ")}{data.inv.email}{tr(" 使用。您当前登录的邮箱是 ")}{session.email}{tr("。")}</p>);
  }

  // 2. Already has a profile (member of another chapter): one tap to join this one.
  if (session.person) {
    return shell(
      <form action={joinConfirmAction} className="grid gap-3">
        <input type="hidden" name="token" value={token} />
        <p>{tr("您好，")}{session.person.name}{tr("。确认后即加入")}{chapter.name}{tr("，您的档案保持不变。")}</p>
        <button className="btn" type="submit">{tr("确认加入")}</button>
      </form>,
    );
  }

  // 3. Verified email, no profile yet: three required fields, the rest optional and folded away.
  return shell(
    <form action={joinConfirmAction} className="grid gap-3" data-testid="profile-card">
      <input type="hidden" name="token" value={token} />
      <p className="text-sm">{tr("只需要三项信息就能加入。")}</p>
      <ProfileFields />
      <p className="muted text-xs">{tr("档案对各地校友会的成员可见，不会出现在公开网页上。")}</p>
      <button className="btn" type="submit">{tr("加入")}</button>
    </form>,
  );
}
