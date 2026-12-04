// Interface text in two languages. Chinese is the source: screens call
// tr("中文原文") and the English list is looked up by that text. This file is
// pure, so it is shared by the server and the browser.
import en from "./en";

export type Lang = "zh" | "en";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "zh", label: "中文" },
  { id: "en", label: "English" },
];
export const langOr = (v: unknown, fallback: Lang = "zh"): Lang => (v === "en" || v === "zh" ? v : fallback);

/**
 * What this installation calls its people, its local groups and its community.
 * The defaults are an alumni network's words; any membership organisation can change them.
 */
export type Terms = {
  zh: { member: string; chapter: string; community: string };
  en: { member: string; members: string; chapter: string; chapters: string; community: string };
};
export const DEFAULT_TERMS: Terms = {
  zh: { member: "校友", chapter: "校友会", community: "校友社区" },
  en: { member: "alumnus", members: "alumni", chapter: "chapter", chapters: "chapters", community: "community" },
};

export function termsOr(v: unknown): Terms {
  const o = (v ?? {}) as { zh?: Record<string, unknown>; en?: Record<string, unknown> };
  const pick = <K extends string>(src: Record<string, unknown> | undefined, def: Record<K, string>) =>
    Object.fromEntries(Object.keys(def).map((k) => {
      const s = typeof src?.[k] === "string" ? (src[k] as string).trim().slice(0, 30) : "";
      return [k, s || def[k as K]];
    })) as Record<K, string>;
  return { zh: pick(o.zh, DEFAULT_TERMS.zh), en: pick(o.en, DEFAULT_TERMS.en) };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type Args = readonly (string | number | null | undefined)[];

/** Marks text that is translated later, where it is shown (for lists defined outside any function). */
export const msg = (s: string) => s;

// One file per language other than Chinese, which is the text written in the code.
// To add a language: add its file here, its entry in LANGS, and its locale in localeOf.
const DICTS: Partial<Record<Lang, Record<string, string>>> = { en };

export function translate(lang: Lang, terms: Terms, key: string, args: Args = []): string {
  let s = DICTS[lang]?.[key] ?? key;
  // The installation's words go in first, so that names and numbers filled in afterwards are left exactly as they are.
  if (lang === "en") {
    const w = terms.en;
    s = s.replace(/\{(member|members|chapter|chapters|community|Member|Members|Chapter|Chapters|Community)\}/g, (_, k: string) => {
      const base = w[k.toLowerCase() as keyof typeof w];
      return k[0] === k[0].toUpperCase() ? cap(base) : base;
    });
  } else {
    // Chinese text is written with the default words; swap them if this installation uses others.
    const z = terms.zh, d = DEFAULT_TERMS.zh;
    if (z.community !== d.community || z.chapter !== d.chapter || z.member !== d.member) {
      s = s.split(d.community).join("\u0001").split(d.chapter).join("\u0002").split(d.member).join("\u0003")
        .split("\u0001").join(z.community).split("\u0002").join(z.chapter).split("\u0003").join(z.member);
    }
  }
  return s.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

export const localeOf = (lang: Lang) => (lang === "en" ? "en-US" : "zh-CN");
export type Tr = (key: string, args?: Args) => string;
