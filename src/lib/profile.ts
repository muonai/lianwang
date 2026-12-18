// A member's profile: a name, tags and an introduction for everyone, plus the
// fields this installation defined on its network home (docs/design.md, Profile fields).

export type FieldKind = "text" | "link";
export type ProfileField = { id: string; label: Record<string, string>; kind: FieldKind; required: boolean };
export type FieldValues = Record<string, string>;
export type ProfileInput = { name: string; tags: string[]; intro_md: string; fields: FieldValues };

export const MAX_FIELDS = 6;
/** A new installation asks for a name and offers one optional link. Its label comes from the locale files. */
export const DEFAULT_FIELDS: ProfileField[] = [{ id: "link", label: {}, kind: "link", required: false }];

const ID = /^[a-z][a-z0-9_]{0,29}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The installation's field list as stored, or the default when it has none or it is malformed. */
export function fieldsOr(v: unknown): ProfileField[] {
  if (!Array.isArray(v)) return DEFAULT_FIELDS;
  const seen = new Set<string>();
  const out: ProfileField[] = [];
  for (const raw of v as Record<string, unknown>[]) {
    const id = str(raw?.id, 30);
    if (!ID.test(id) || seen.has(id) || out.length >= MAX_FIELDS) continue;
    seen.add(id);
    const label = Object.fromEntries(Object.entries((raw.label ?? {}) as Record<string, unknown>).map(([k, t]) => [k, str(t, 40)]).filter(([, t]) => t));
    out.push({ id, label, kind: raw.kind === "link" ? "link" : "text", required: raw.required === true });
  }
  return out;
}

/** The field's label in a language, falling back to any language it has one in. */
export function fieldLabel(f: ProfileField, lang: string, fallback: string): string {
  return f.label[lang] || Object.values(f.label)[0] || fallback;
}

export function cleanFields(raw: Record<string, unknown>, defs: ProfileField[]): FieldValues {
  const out: FieldValues = {};
  for (const f of defs) {
    const v = f.kind === "link" ? str(raw[f.id], 300) : str(raw[f.id], 60);
    if (v && (f.kind === "text" || /^https?:\/\/[^\s]+$/i.test(v))) out[f.id] = v;
  }
  return out;
}

/** Clamps whatever a person typed into what the database accepts. */
export function cleanProfile(raw: { name?: unknown; tags?: unknown; intro_md?: unknown; fields?: Record<string, unknown> }, defs: ProfileField[]): ProfileInput {
  // Tags are split on commas only, so "Bay Area" stays one tag.
  const tagList = Array.isArray(raw.tags) ? raw.tags : String(raw.tags ?? "").split(/[,，、]+/);
  return {
    name: str(raw.name, 60),
    tags: [...new Set(tagList.map((t) => str(t, 20)).filter(Boolean))].slice(0, 8),
    intro_md: str(raw.intro_md, 2000),
    fields: cleanFields(raw.fields ?? {}, defs),
  };
}

export function profileFromForm(form: FormData, defs: ProfileField[]): ProfileInput {
  return cleanProfile({
    name: form.get("name"), tags: form.get("tags"), intro_md: form.get("intro_md"),
    fields: Object.fromEntries(defs.map((f) => [f.id, form.get(`field_${f.id}`)])),
  }, defs);
}

/** True when the name or a field this installation requires is empty. */
export function profileIncomplete(p: ProfileInput, defs: ProfileField[]): boolean {
  return !p.name || defs.some((f) => f.required && !p.fields[f.id]);
}

/** What this installation requires of everyone, as the line under a person's name: "2008 · Computer Science". */
export function detailLine(values: FieldValues | null | undefined, defs: ProfileField[]): string {
  return defs.filter((f) => f.kind === "text" && f.required && values?.[f.id]).map((f) => values![f.id]).join(" · ");
}
