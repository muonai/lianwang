// Languages an installation added beside the built-in ones. A language is data: its code,
// its own name and its entries. Entries are checked one by one with the standard parser
// (src/i18n/check.ts); an entry that is missing or refused is shown in English.
import { db } from "./db";
import { cached, invalidate } from "./cache";
import { DEFAULT_LANG, entriesOf, isBuiltIn, setAddedLanguages, type AddedLanguage } from "@/i18n/core";
import { entryProblem, isLanguageCode } from "@/i18n/check";

export type LanguageRow = AddedLanguage & { added_by: string | null };

/** Reads the added languages (cached for a minute) and makes them known to the text system. */
export async function loadLanguages(): Promise<LanguageRow[]> {
  const rows = await cached("languages", 60_000, async () => [...(await db()<LanguageRow[]>`select code, name, entries, added_by from languages order by code`)]);
  setAddedLanguages(rows);
  return rows;
}

export function invalidateLanguages() {
  invalidate("languages");
}

export type Review = {
  /** Why the code itself cannot be used, if it cannot. */
  codeProblem: "built_in" | "not_a_language" | null;
  /** Entries that passed, ready to save. */
  valid: Record<string, string>;
  problems: { key: string; problem: string }[];
  /** Keys in the file that the interface does not have; ignored. */
  unknown: number;
  total: number;
};

const english = () => entriesOf(DEFAULT_LANG);

/** Checks a proposed language, entry by entry, against the English text. */
export function reviewLanguage(code: string, entries: unknown): Review {
  const source = english();
  const given = entries && typeof entries === "object" && !Array.isArray(entries) ? (entries as Record<string, unknown>) : {};
  const codeProblem = isBuiltIn(code) ? "built_in" : isLanguageCode(code) ? null : "not_a_language";
  const review: Review = { codeProblem, valid: {}, problems: [], unknown: 0, total: Object.keys(source).length };
  for (const [key, value] of Object.entries(given)) {
    if (!(key in source)) review.unknown++;
    else if (typeof value !== "string" || !value.trim()) continue;
    else if (value.length > 20_000) review.problems.push({ key, problem: "is too long" });
    else {
      const problem = codeProblem ? null : entryProblem(source[key], value, code);
      if (problem) review.problems.push({ key, problem });
      else review.valid[key] = value;
    }
  }
  return review;
}

/** What a language still lacks: the English text of every entry it has no translation for. */
export function missingEntries(code: string): Record<string, string> {
  const own = isBuiltIn(code) || entriesOf(code) !== english() ? entriesOf(code) : {};
  return Object.fromEntries(Object.entries(english()).filter(([key]) => own[key] === undefined));
}

/** Parses pasted text as a language file. Null when it is not a JSON object. */
export function parseEntries(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
