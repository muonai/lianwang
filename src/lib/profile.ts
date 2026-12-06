// The member profile: three required fields, everything else optional.
export type ProfileInput = {
  name: string;
  admission_year: number | null;
  major: string;
  link_url: string;
  wechat_id: string;
  tags: string[];
  intro_md: string;
};

/** Clamps whatever a person typed into what the database accepts. */
export function cleanProfile(raw: Partial<Record<keyof ProfileInput, unknown>>): ProfileInput {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const yearNum = typeof raw.admission_year === "number" ? raw.admission_year : Number(String(raw.admission_year ?? "").trim());
  const year = Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= new Date().getFullYear() ? yearNum : null;
  const link = str(raw.link_url, 300);
  const wechat = str(raw.wechat_id, 40);
  const tagList = Array.isArray(raw.tags) ? raw.tags : String(raw.tags ?? "").split(/[,，、\s]+/);
  return {
    name: str(raw.name, 60),
    admission_year: year,
    major: str(raw.major, 60),
    link_url: /^https?:\/\/[^\s]+$/i.test(link) ? link : "",
    wechat_id: /^[A-Za-z0-9_-]{3,40}$/.test(wechat) ? wechat : "",
    tags: [...new Set(tagList.map((t) => str(t, 20)).filter(Boolean))].slice(0, 8),
    intro_md: str(raw.intro_md, 2000),
  };
}

export function profileFromForm(form: FormData): ProfileInput {
  return cleanProfile({
    name: form.get("name"), admission_year: form.get("admission_year"), major: form.get("major"),
    link_url: form.get("link_url"), wechat_id: form.get("wechat_id"), tags: form.get("tags"), intro_md: form.get("intro_md"),
  });
}

/** True when a field this installation requires is empty. */
export function profileIncomplete(p: ProfileInput, rules: { year: string; major: string }): boolean {
  return !p.name || (rules.year === "required" && !p.admission_year) || (rules.major === "required" && !p.major);
}
