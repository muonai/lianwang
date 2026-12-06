"use client";
import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LANG, DEFAULT_TERMS, localeOf, translate, type Lang, type Terms, type Tr } from "./core";

const Ctx = createContext<{ lang: Lang; terms: Terms }>({ lang: DEFAULT_LANG, terms: DEFAULT_TERMS });

/** Gives interactive components the site's language and wording. Set once in the root layout. */
export function I18nProvider({ lang, terms, children }: { lang: Lang; terms: Terms; children: ReactNode }) {
  return <Ctx.Provider value={{ lang, terms }}>{children}</Ctx.Provider>;
}

export function useTr(): Tr {
  const { lang, terms } = useContext(Ctx);
  return (key, args) => translate(lang, terms, key, args);
}

export const useLocale = () => localeOf(useContext(Ctx).lang);
