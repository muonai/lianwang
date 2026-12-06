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
 * What this installation calls its people, its local groups and its community. Each language's
 * file has its own defaults ("term.member" and so on: an alumni network's words); an installation
 * keeps only the words it changed, per language.
 */
export const WORDS = ["member", "members", "chapter", "chapters", "community"] as const;
export type Word = (typeof WORDS)[number];
export type Terms = Partial<Record<Lang, Partial<Record<Word, string>>>>;
export const DEFAULT_TERMS: Terms = {};

export function termsOr(v: unknown): Terms {
  const given = (v ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const out: Terms = {};
  for (const { id } of LANGS) {
    for (const w of WORDS) {
      const s = given[id]?.[w];
      if (typeof s === "string" && s.trim()) (out[id] ??= {})[w] = s.trim().slice(0, 30);
    }
  }
  return out;
}

/** The words as one language shows them: the installation's where it set one, the language's own otherwise. */
export const wordsFor = (lang: Lang, terms: Terms): Record<Word, string> =>
  Object.fromEntries(WORDS.map((w) => [w, terms[lang]?.[w] ?? LOCALES[lang].text[`term.${w}`] ?? LOCALES[DEFAULT_LANG].text[`term.${w}`]])) as Record<Word, string>;

/** The words a language's text really uses. A language with one form for one and many has no use for "members". */
export const wordsUsedBy = (lang: Lang): Word[] => {
  const all = Object.values(LOCALES[lang].text).join("\n");
  return WORDS.filter((w) => all.includes(`{${w}}`) || all.includes(`{${cap(w)}}`));
};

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
      const base = words[k.toLowerCase() as Word];
      return k[0] === k[0].toUpperCase() ? cap(base) : base;
    })
    .replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

export type Tr = (key: string, args?: Args) => string;
