import { tr, list } from "@/i18n";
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
    <div><label className="label" htmlFor="admission_year">{tr("common.year_of_admission")}</label><input id="admission_year" name="admission_year" className="input" inputMode="numeric" pattern="(19|20)[0-9]{2}" placeholder={tr("ui.e_g_2008")} defaultValue={v.admission_year ?? ""} required={required} /></div>
  );
  const major = (required: boolean) => (
    <div><label className="label" htmlFor="major">{tr("common.major")}</label><input id="major" name="major" className="input" defaultValue={v.major} required={required} maxLength={60} /></div>
  );
  const filled = [
    rules.year === "optional" && v.admission_year ? tr("common.year_of_admission") : null, rules.major === "optional" && v.major ? tr("common.major") : null,
    v.tags?.length ? tr("ui.tags") : null, v.intro_md ? tr("ui.introduction") : null, v.link_url ? tr("ui.link") : null, v.wechat_id ? tr("ui.wechat_id") : null,
  ].filter((x): x is string => Boolean(x));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="name">{tr("common.name")}</label><input id="name" name="name" className="input" defaultValue={v.name} required maxLength={60} autoComplete="name" /></div>
        {rules.year === "required" && year(true)}
      </div>
      {rules.major === "required" && major(true)}
      <details className="rounded-lg border px-3 py-2" style={{ borderColor: "var(--line)" }} data-testid="optional-fields">
        <summary className="cursor-pointer text-sm font-semibold" style={{ color: "var(--muted)" }}>
          {tr("ui.more_optional")}{filled.length > 0 && <span className="font-normal"> · {tr("ui.filled_in_list", [list(filled)])}</span>}
        </summary>
        <div className="grid gap-3 mt-3">
          {(rules.year === "optional" || rules.major === "optional") && (
            <div className="grid gap-3 sm:grid-cols-2">
              {rules.year === "optional" && year(false)}
              {rules.major === "optional" && major(false)}
            </div>
          )}
          <div><label className="label" htmlFor="tags">{tr("ui.tags_separate_with_commas_e_g_bay")}</label><input id="tags" name="tags" className="input" defaultValue={(v.tags ?? []).join(", ")} /></div>
          <div><label className="label" htmlFor="intro_md">{tr("ui.introduction_markdown_supported")}</label><textarea id="intro_md" name="intro_md" className="textarea" defaultValue={v.intro_md} maxLength={2000} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="link_url">{tr("ui.linkedin_or_personal_site")}</label><input id="link_url" name="link_url" type="url" className="input" defaultValue={v.link_url ?? ""} maxLength={300} /></div>
            <div><label className="label" htmlFor="wechat_id">{tr("ui.wechat_id")}</label><input id="wechat_id" name="wechat_id" className="input" defaultValue={v.wechat_id ?? ""} maxLength={40} pattern="[A-Za-z0-9_\-]{3,40}" /></div>
          </div>
          <p className="muted text-xs mb-1">{tr("ui.all_optional_the_link_and_wechat_id")}</p>
        </div>
      </details>
    </>
  );
}
