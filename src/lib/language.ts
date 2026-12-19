// Which language and wording the site being requested uses. A chapter chooses
// its own language; the network home's setting is the installation default.
// The installation's wording (what a member and a chapter are called) is set once, on the network home.
import { cache } from "react";
import { getChapter, listChapters } from "./tenant";
import { langOr, langs, setLanguage, termsOr, type Lang, type Terms } from "@/i18n";
import type { AddedLanguage } from "@/i18n/core";
import { timeZoneOr } from "./timezones";
import { fieldsOr, type ProfileField } from "./profile";
import { labelsOr } from "./spaces";
import { loadLanguages } from "./languages";

export const getSiteLanguage = cache(async (): Promise<{ lang: Lang; terms: Terms; added?: AddedLanguage }> => {
  const chapter = await getChapter();
  const network = (await listChapters()).find((c) => c.kind === "network");
  // Before the language is chosen: a site may use one the installation added.
  const added = await loadLanguages();
  const lang = langOr(chapter?.settings.language, langOr(network?.settings.language));
  const terms = termsOr(network?.settings.terms);
  setLanguage(lang, terms, timeZoneOr(chapter?.settings.timezone, timeZoneOr(network?.settings.timezone))); // lets tr() be synchronous for the rest of this page render
  return { lang, terms, added: added.find((l) => l.code === lang) };
});

/** The profile fields this installation defined, beyond the name, tags and introduction everyone has. */
export const getProfileFields = cache(async (): Promise<ProfileField[]> => {
  const network = (await listChapters()).find((c) => c.kind === "network");
  return fieldsOr(network?.settings.profileFields);
});

/** The installation's forum labels, each with its name in the language of the site being requested. */
export const getForumLabels = cache(async (): Promise<{ code: string; name: string }[]> => {
  const network = (await listChapters()).find((c) => c.kind === "network");
  const { lang } = await getSiteLanguage();
  return labelsOr(network?.settings.forumLabels).map((l) => ({ code: l.code, name: l.name[lang] || Object.values(l.name)[0] }));
});

/**
 * The languages this installation's sites use. Its own names (the words for a member and a
 * chapter, profile field labels, forum labels) are asked for in these only: an installation
 * with one language sees one box per name, however many languages the platform knows.
 */
export const languagesInUse = cache(async (): Promise<{ id: Lang; label: string }[]> => {
  await loadLanguages();
  const sites = await listChapters();
  const fallback = langOr(sites.find((c) => c.kind === "network")?.settings.language);
  const used = new Set(sites.map((c) => langOr(c.settings.language, fallback)));
  return langs().filter((l) => used.has(l.id));
});

