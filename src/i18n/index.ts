// Server side of the interface text.
//
// While a page renders, tr() is synchronous: the language and wording of the
// site being shown are set for the request as soon as its context is loaded
// (see getContext in lib/auth.ts), which the root layout always does first.
// Server actions, route handlers and libraries they call use `await getTr()`.
import { cache } from "react";
import { DEFAULT_LANG, DEFAULT_TERMS, localeOf, translate, type Args, type Lang, type Terms, type Tr } from "./core";

export { msg, langs, isBuiltIn, WORDS, langOr, termsOr, wordsFor, wordsUsedBy, DEFAULT_LANG, DEFAULT_TERMS, type Lang, type Terms, type Tr, type Word } from "./core";

const fresh = (): { lang: Lang; terms: Terms; zone: string } => ({ lang: DEFAULT_LANG, terms: DEFAULT_TERMS, zone: "UTC" });
// Outside a server render (unit tests, scripts) there is no request, so the default language applies.
const current = typeof cache === "function" ? cache(fresh) : fresh;

export function setLanguage(lang: Lang, terms: Terms, zone: string) {
  const c = current();
  c.zone = zone;
  c.lang = lang;
  c.terms = terms;
}

export const tr: Tr = (key: string, args?: Args) => translate(current().lang, current().terms, key, args);
export const lang = (): Lang => current().lang;
export const locale = (): string => localeOf(current().lang);
/** The time zone of the site being shown, for dates that belong to the site rather than to an event. */
export const timeZone = (): string => current().zone;
/** Several names as one piece of text, joined the way the language does it: "A, B, C" or "A、B、C". */
export const list = (items: string[]): string => new Intl.ListFormat(locale(), { style: "narrow", type: "conjunction" }).format(items);
export { rich } from "./rich";
export const translator = (l: Lang, terms: Terms): Tr => (key, args) => translate(l, terms, key, args);
