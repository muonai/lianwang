// Whether one entry of a language is acceptable: it parses as ICU MessageFormat, uses exactly
// the numbered values its English entry uses, and its plural forms are ones the language has.
// The parser does the work; nothing here is a rule of our own.
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import { WORDS } from "./core";

type Shape = { values: string[]; plurals: string[] };
const WORD_NAMES = new Set<string>(WORDS);

function shape(text: string): Shape {
  const values = new Set<string>();
  const plurals = new Set<string>();
  const walk = (elements: MessageFormatElement[]) => {
    for (const e of elements) {
      if (e.type === TYPE.literal || e.type === TYPE.pound) continue;
      if ("value" in e && typeof e.value === "string") values.add(e.value);
      if (e.type === TYPE.plural || e.type === TYPE.select) {
        for (const [form, option] of Object.entries(e.options)) {
          if (e.type === TYPE.plural) plurals.add(form);
          walk(option.value);
        }
      }
    }
  };
  walk(parse(text, { ignoreTag: true }));
  return { values: [...values].sort(), plurals: [...plurals] };
}

/** Whether the runtime knows this language code ("fr", "pt-BR", "ja"). */
export function isLanguageCode(code: string): boolean {
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/.test(code)) return false;
  try {
    return Intl.PluralRules.supportedLocalesOf(code).length > 0;
  } catch {
    return false;
  }
}

/** Null when the entry is fine, or one sentence saying what is wrong with it. */
export function entryProblem(english: string, candidate: string, locale: string): string | null {
  // In MessageFormat a straight apostrophe before a brace starts quoted text, so "l'{chapter}" would show
  // the braces and hide the value. It parses, which is why it is checked here and not left to the parser.
  if (/'[{}]/.test(candidate) && !/'[{}]/.test(english)) {
    return "has a straight apostrophe directly before { or }, which hides the value after it; write the typographic apostrophe \u2019 there, or double it";
  }
  let mine: Shape;
  try {
    mine = shape(candidate);
  } catch (e) {
    return `is not valid ICU MessageFormat (${e instanceof Error ? e.message : "unknown error"})`;
  }
  const theirs = shape(english);
  // The installation's words ({member}, {Chapters} ...) may be used anywhere: each language needs them in different places.
  const isWord = (name: string) => WORD_NAMES.has(name.toLowerCase());
  const extra = mine.values.filter((v) => !isWord(v) && !theirs.values.includes(v));
  if (extra.length) return `uses {${extra[0]}}, which the English text does not have`;
  const missing = theirs.values.filter((v) => !isWord(v) && !mine.values.includes(v));
  if (missing.length) return `leaves out {${missing[0]}}, which the English text has`;
  // Listed in the standard order, whatever order this runtime reports them in.
  const has = new Set<string>(new Intl.PluralRules(locale).resolvedOptions().pluralCategories);
  const categories = ["zero", "one", "two", "few", "many", "other"].filter((c) => has.has(c));
  const unknown = mine.plurals.filter((f) => !f.startsWith("=") && !categories.includes(f));
  if (unknown.length) return `has the plural form "${unknown[0]}", which this language does not use (it uses: ${categories.join(", ")})`;
  return null;
}
