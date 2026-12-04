import { tr } from "@/i18n";
import type { ProfileInput } from "@/lib/profile";
import { getProfileFields } from "@/lib/language";

/**
 * The profile form's fields. The name is always required. Admission year and
 * major are required for an alumni network, and each can be made optional or
 * hidden for another kind of organisation. Everything optional is folded away,
 * so joining takes a few seconds and nobody feels they must fill in more.
 */
export async function ProfileFields({ value }: { value?: Partial<ProfileInput> }) {
  const v = value ?? {};
  const rules = await getProfileFields();
  const year = (required: boolean) => (
    <div><label className="label" htmlFor="admission_year">{tr("入学年份")}</label><input id="admission_year" name="admission_year" className="input" inputMode="numeric" pattern="(19|20)[0-9]{2}" placeholder={tr("例如 2008")} defaultValue={v.admission_year ?? ""} required={required} /></div>
  );
  const major = (required: boolean) => (
    <div><label className="label" htmlFor="major">{tr("专业")}</label><input id="major" name="major" className="input" defaultValue={v.major} required={required} maxLength={60} /></div>
  );
  const filled = [
    rules.year === "optional" && v.admission_year ? tr("入学年份") : null, rules.major === "optional" && v.major ? tr("专业") : null,
    v.tags?.length ? tr("标签") : null, v.intro_md ? tr("自我介绍") : null, v.link_url ? tr("链接") : null, v.wechat_id ? tr("微信号") : null,
  ].filter(Boolean).join(tr("、"));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="name">{tr("姓名")}</label><input id="name" name="name" className="input" defaultValue={v.name} required maxLength={60} autoComplete="name" /></div>
        {rules.year === "required" && year(true)}
      </div>
      {rules.major === "required" && major(true)}
      <details className="rounded-lg border px-3 py-2" style={{ borderColor: "var(--line)" }} data-testid="optional-fields">
        <summary className="cursor-pointer text-sm font-semibold" style={{ color: "var(--muted)" }}>
          {tr("更多信息（选填）")}{filled && <span className="font-normal">{tr(" · 已填写")}{filled}</span>}
        </summary>
        <div className="grid gap-3 mt-3">
          {(rules.year === "optional" || rules.major === "optional") && (
            <div className="grid gap-3 sm:grid-cols-2">
              {rules.year === "optional" && year(false)}
              {rules.major === "optional" && major(false)}
            </div>
          )}
          <div><label className="label" htmlFor="tags">{tr("标签（用逗号分隔，例如：湾区，工程师）")}</label><input id="tags" name="tags" className="input" defaultValue={(v.tags ?? []).join(tr("，"))} /></div>
          <div><label className="label" htmlFor="intro_md">{tr("自我介绍（支持 Markdown）")}</label><textarea id="intro_md" name="intro_md" className="textarea" defaultValue={v.intro_md} maxLength={2000} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="link_url">{tr("LinkedIn 或个人主页")}</label><input id="link_url" name="link_url" type="url" className="input" defaultValue={v.link_url ?? ""} maxLength={300} /></div>
            <div><label className="label" htmlFor="wechat_id">{tr("微信号")}</label><input id="wechat_id" name="wechat_id" className="input" defaultValue={v.wechat_id ?? ""} maxLength={40} pattern="[A-Za-z0-9_\-]{3,40}" /></div>
          </div>
          <p className="muted text-xs mb-1">{tr("都可以不填。链接和微信号是其他校友联系您的途径，只对各地校友会的成员显示。平台没有站内私信，也不会向任何人显示您的邮箱。")}</p>
        </div>
      </details>
    </>
  );
}
