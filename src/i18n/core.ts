// Interface text. Screens call tr("area.key"); the text for each language is in
// locales/<language>.json, English included. This file is pure, so it is shared
// by the server and the browser.
//
// In a locale file:
//   {0}, {1}            values filled in by the screen
//   {member} {members} {chapter} {chapters} {community}
//                       this installation's own words; {Chapter} capitalises
//   "key#one", "key#other"
//                       plural forms, chosen by the first value when it is a number
import { DEFAULT_LANG, LOCALES } from "./locales";

export type Lang = keyof typeof LOCALES;
export { DEFAULT_LANG };
export const LANGS = (Object.keys(LOCALES) as Lang[]).map((id) => ({ id, label: LOCALES[id].label }));
export const langOr = (v: unknown, fallback: Lang = DEFAULT_LANG): Lang => (typeof v === "string" && v in LOCALES ? (v as Lang) : fallback);
export const localeOf = (lang: Lang) => LOCALES[lang].locale;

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

type Words = Terms["en"];
// Chinese has one form for one and many. A language without words of its own uses the English ones.
const wordsFor = (lang: Lang, terms: Terms): Words =>
  lang === "zh" ? { member: terms.zh.member, members: terms.zh.member, chapter: terms.zh.chapter, chapters: terms.zh.chapter, community: terms.zh.community } : terms.en;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type Args = readonly (string | number | null | undefined)[];

/** Marks a key that is translated later, where it is shown (for lists defined outside any function). */
export const msg = (key: string) => key;

function lookup(lang: Lang, key: string, args: Args): string {
  const text = LOCALES[lang].text;
  const fallback = LOCALES[DEFAULT_LANG].text;
  if (typeof args[0] === "number") {
    const form = `${key}#${new Intl.PluralRules(LOCALES[lang].locale).select(args[0])}`;
    const plural = text[form] ?? text[`${key}#other`] ?? fallback[form] ?? fallback[`${key}#other`];
    if (plural !== undefined) return plural;
  }
  return text[key] ?? fallback[key] ?? key;
}

export function translate(lang: Lang, terms: Terms, key: string, args: Args = []): string {
  const words = wordsFor(lang, terms);
  // The installation's words go in first, so that names and numbers filled in afterwards are left exactly as they are.
  return lookup(lang, key, args)
    .replace(/\{(member|members|chapter|chapters|community|Member|Members|Chapter|Chapters|Community)\}/g, (_, k: string) => {
      const base = words[k.toLowerCase() as keyof Words];
      return k[0] === k[0].toUpperCase() ? cap(base) : base;
    })
    .replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

export type Tr = (key: string, args?: Args) => string;
