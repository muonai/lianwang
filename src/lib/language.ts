// Which language and wording the site being requested uses. A chapter chooses
// its own language; the network home's setting is the installation default.
// The installation's wording (what a member and a chapter are called) is set once, on the network home.
import { cache } from "react";
import { getChapter, listChapters } from "./tenant";
import { langOr, setLanguage, termsOr, type Lang, type Terms } from "@/i18n";
import { timeZoneOr } from "./timezones";

export const getSiteLanguage = cache(async (): Promise<{ lang: Lang; terms: Terms }> => {
  const chapter = await getChapter();
  const network = (await listChapters()).find((c) => c.kind === "network");
  const lang = langOr(chapter?.settings.language, langOr(network?.settings.language));
  const terms = termsOr(network?.settings.terms);
  setLanguage(lang, terms, timeZoneOr(chapter?.settings.timezone, timeZoneOr(network?.settings.timezone))); // lets tr() be synchronous for the rest of this page render
  return { lang, terms };
});

export type FieldMode = "required" | "optional" | "hidden";
const modeOr = (v: unknown, d: FieldMode): FieldMode => (v === "required" || v === "optional" || v === "hidden" ? v : d);

/**
 * Whether the two profile fields beyond the name are asked for. An alumni
 * network requires both; another kind of organisation can make them optional or hide them.
 */
export const getProfileFields = cache(async (): Promise<{ year: FieldMode; major: FieldMode }> => {
  const network = (await listChapters()).find((c) => c.kind === "network");
  const f = network?.settings.profileFields;
  return { year: modeOr(f?.year, "required"), major: modeOr(f?.major, "required") };
});
