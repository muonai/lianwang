// Interface text. Screens call tr("area.key"); the text for each language is in
// locales/<language>.json, English included. This file is pure, so it is shared
// by the server and the browser.
//
// In a locale file:
// Every entry is ICU MessageFormat, read by intl-messageformat:
//   {0}, {1}            values filled in by the screen
//   {member} {members} {chapter} {chapters} {community}
//                       this installation's own words; {Chapter} capitalises
//   {0, plural, =0 {No replies} one {# reply} other {# replies}}
//                       forms chosen by a number: =0 for exactly none, then the language's own categories
import { IntlMessageFormat } from "intl-messageformat";
import { DEFAULT_LANG, LOCALES } from "./locales";

/** A language code: one of the built-in files, or one an installation added (src/lib/languages.ts). */
export type Lang = string;
export { DEFAULT_LANG };
type Pack = { label: string; locale: string; text: Record<string, string> };
export type AddedLanguage = { code: string; name: string; entries: Record<string, string> };

const BUILT_IN: Record<string, Pack> = LOCALES;
// Languages this installation added. They are the same for every site, so one list per process is right;
// the server refreshes it from the database, and a page hands the browser the one it needs.
const added = new Map<string, Pack>();
export function setAddedLanguages(list: AddedLanguage[]) {
  added.clear();
  for (const l of list) if (!(l.code in BUILT_IN)) added.set(l.code, { label: l.name, locale: l.code, text: l.entries });
}
const pack = (lang: Lang): Pack => BUILT_IN[lang] ?? added.get(lang) ?? BUILT_IN[DEFAULT_LANG];
export const isBuiltIn = (lang: Lang) => lang in BUILT_IN;

export const langs = (): { id: Lang; label: string }[] => [
  ...Object.entries(BUILT_IN).map(([id, p]) => ({ id, label: p.label })),
  ...[...added].map(([id, p]) => ({ id, label: p.label })),
];
export const langOr = (v: unknown, fallback: Lang = DEFAULT_LANG): Lang => (typeof v === "string" && (v in BUILT_IN || added.has(v)) ? v : fallback);
export const localeOf = (lang: Lang) => pack(lang).locale;
/** A language's own entries: for the download, and for telling what is still untranslated. */
export const entriesOf = (lang: Lang): Record<string, string> => pack(lang).text;

/**
 * What this installation calls its people, its local groups and its community. Each language's
 * file has its own defaults ("term.member" and so on); an installation
 * keeps only the words it changed, per language.
 */
export const WORDS = ["member", "members", "chapter", "chapters", "community"] as const;
export type Word = (typeof WORDS)[number];
export type Terms = Record<Lang, Partial<Record<Word, string>>>;
export const DEFAULT_TERMS: Terms = {};

export function termsOr(v: unknown): Terms {
  const given = (v ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const out: Terms = {};
  // Kept for any language code, known here or not: a language may be added after its words were chosen.
  for (const id of Object.keys(given).filter((k) => /^[A-Za-z-]{2,20}$/.test(k))) {
    for (const w of WORDS) {
      const s = given[id]?.[w];
      if (typeof s === "string" && s.trim()) (out[id] ??= {})[w] = s.trim().slice(0, 30);
    }
  }
  return out;
}

/**
 * The words as one language shows them: the installation's where it set one, the language's own otherwise.
 * A language with no word yet uses the installation's word in the default language, because the text around it
 * is then in the default language too.
 */
export const wordsFor = (lang: Lang, terms: Terms): Record<Word, string> =>
  Object.fromEntries(WORDS.map((w) => [w, terms[lang]?.[w] ?? pack(lang).text[`term.${w}`] ?? terms[DEFAULT_LANG]?.[w] ?? BUILT_IN[DEFAULT_LANG].text[`term.${w}`]])) as Record<Word, string>;

/** The words a language's text really uses. A language with one form for one and many has no use for "members". */
export const wordsUsedBy = (lang: Lang): Word[] => {
  const all = Object.values(pack(lang).text).join("\n");
  return WORDS.filter((w) => all.includes(`{${w}}`) || all.includes(`{${cap(w)}}`));
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type Args = readonly (string | number | null | undefined)[];

/** Marks a key that is translated later, where it is shown (for lists defined outside any function). */
export const msg = (key: string) => key;

const WORD_VALUES = (words: Record<Word, string>) => Object.fromEntries(WORDS.flatMap((w) => [[w, words[w]], [cap(w), cap(words[w])]]));
// A value the screen did not give reads as nothing, never as an error on someone's page.
const NO_VALUES = { 0: "", 1: "", 2: "", 3: "", 4: "", 5: "" };
const compiled = new Map<string, IntlMessageFormat>();

/** Fills one entry, written in ICU MessageFormat, with its values. Throws when the entry is not valid. */
function format(text: string, locale: string, values: Record<string, string | number>): string {
  if (!text.includes("{")) return text;
  const id = `${locale}\n${text}`;
  let message = compiled.get(id);
  // Tags are left alone: some entries are instructions that contain HTML for a person to copy.
  if (!message) compiled.set(id, (message = new IntlMessageFormat(text, locale, undefined, { ignoreTag: true })));
  return String(message.format(values));
}

export function translate(lang: Lang, terms: Terms, key: string, args: Args = []): string {
  const values = { ...NO_VALUES, ...WORD_VALUES(wordsFor(lang, terms)), ...Object.fromEntries(args.map((a, i) => [i, a ?? ""])) };
  const own = pack(lang).text[key];
  if (own !== undefined) {
    try {
      return format(own, pack(lang).locale, values);
    } catch {
      // An entry that does not parse falls back to the default language, like a missing one.
    }
  }
  const fallback = BUILT_IN[DEFAULT_LANG].text[key];
  return fallback === undefined ? key : format(fallback, BUILT_IN[DEFAULT_LANG].locale, values);
}

/** One entry as a proposed language would show it, before that language exists: for the review screen. */
export function previewText(l: AddedLanguage, key: string): string {
  const source = BUILT_IN[DEFAULT_LANG].text;
  const words = Object.fromEntries(WORDS.map((w) => [w, l.entries[`term.${w}`] ?? source[`term.${w}`]])) as Record<Word, string>;
  const values = { ...NO_VALUES, ...WORD_VALUES(words) };
  try {
    return format(l.entries[key] ?? source[key] ?? key, l.code, values);
  } catch {
    return format(source[key] ?? key, BUILT_IN[DEFAULT_LANG].locale, values);
  }
}

export type Tr = (key: string, args?: Args) => string;
