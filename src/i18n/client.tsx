"use client";
import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LANG, DEFAULT_TERMS, localeOf, setAddedLanguages, translate, type AddedLanguage, type Lang, type Terms, type Tr } from "./core";

const Ctx = createContext<{ lang: Lang; terms: Terms }>({ lang: DEFAULT_LANG, terms: DEFAULT_TERMS });

/** Gives interactive components the site's language and wording. Set once in the root layout. */
export function I18nProvider({ lang, terms, added, children }: { lang: Lang; terms: Terms; added?: AddedLanguage; children: ReactNode }) {
  // A language the installation added is not part of the app's script, so the page brings it along.
  if (added) setAddedLanguages([added]);
  return <Ctx.Provider value={{ lang, terms }}>{children}</Ctx.Provider>;
}

export function useTr(): Tr {
  const { lang, terms } = useContext(Ctx);
  return (key, args) => translate(lang, terms, key, args);
}

export const useLocale = () => localeOf(useContext(Ctx).lang);
