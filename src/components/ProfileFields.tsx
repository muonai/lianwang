import { tr, list, lang } from "@/i18n";
import { fieldLabel, type ProfileField, type ProfileInput } from "@/lib/profile";
import { getProfileFields } from "@/lib/language";

/**
 * The profile form's fields. The name is always required, with whatever this
 * installation requires beside it. Everything optional is folded away, so joining
 * takes a few seconds and nobody feels they must fill in more.
 */
export async function ProfileFields({ value }: { value?: Partial<ProfileInput> }) {
  const v = value ?? {};
  const defs = await getProfileFields();
  const label = (f: ProfileField) => fieldLabel(f, lang(), tr("ui.link"));
  const input = (f: ProfileField) => (
    <div key={f.id}>
      <label className="label" htmlFor={`field_${f.id}`}>{label(f)}</label>
      <input id={`field_${f.id}`} name={`field_${f.id}`} className="input" type={f.kind === "link" ? "url" : "text"} defaultValue={v.fields?.[f.id] ?? ""} required={f.required} maxLength={f.kind === "link" ? 300 : 60} />
    </div>
  );
  const optional = defs.filter((f) => !f.required);
  const filled = [
    ...optional.filter((f) => v.fields?.[f.id]).map(label),
    v.tags?.length ? tr("ui.tags") : null, v.intro_md ? tr("ui.introduction") : null,
  ].filter((x): x is string => Boolean(x));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="name">{tr("common.name")}</label><input id="name" name="name" className="input" defaultValue={v.name} required maxLength={60} autoComplete="name" /></div>
        {defs.filter((f) => f.required).map(input)}
      </div>
      <details className="rounded-lg border px-3 py-2" style={{ borderColor: "var(--line)" }} data-testid="optional-fields">
        <summary className="cursor-pointer text-sm font-semibold" style={{ color: "var(--muted)" }}>
          {tr("ui.more_optional")}{filled.length > 0 && <span className="font-normal"> · {tr("ui.filled_in_list", [list(filled)])}</span>}
        </summary>
        <div className="grid gap-3 mt-3">
          {optional.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{optional.map(input)}</div>}
          <div><label className="label" htmlFor="tags">{tr("ui.tags_separate_with_commas_e_g_bay")}</label><input id="tags" name="tags" className="input" defaultValue={(v.tags ?? []).join(", ")} /></div>
          <div><label className="label" htmlFor="intro_md">{tr("ui.introduction_markdown_supported")}</label><textarea id="intro_md" name="intro_md" className="textarea" defaultValue={v.intro_md} maxLength={2000} /></div>
          <p className="muted text-xs mb-1">{tr("ui.all_optional_shown_only_to_members")}</p>
        </div>
      </details>
    </>
  );
}
