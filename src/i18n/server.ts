import { getSiteLanguage } from "@/lib/language";
import { translator, type Tr } from "./index";

/** The translator for the site being requested. For server actions, route handlers and libraries. */
export async function getTr(): Promise<Tr> {
  const { lang, terms } = await getSiteLanguage();
  return translator(lang, terms);
}
