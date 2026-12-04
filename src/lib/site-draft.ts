// Drafts a chapter site from a short description, or from the address of the
// chapter's current site. Plain rules pick out the facts; the page layout comes
// from the template, so the result always fits the block format. No AI model.
import { fetchPageText } from "./fetch-page";
import { templatePages, type SiteDraft, type SiteInfo } from "./templates";
import type { Tr } from "@/i18n/core";

const URL_RE = /https?:\/\/[^\s<>"'，。；、）)]+/gi;

export function siteFacts(description: string): Omit<SiteInfo, "name"> {
  const lines = description.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const leaders = [...description.matchAll(/(会长|副会长|秘书长|理事长|理事|财务|董事长|董事)[:：\s]*([\p{Script=Han}]{2,4})/gu)].map((m) => ({ title: m[1], name: m[2] }));
  const urls = [...description.matchAll(URL_RE)].map((m) => m[0]);
  return {
    tagline: description.match(/(?:宗旨|口号|校训)(?:是|为|[:：])\s*([^。\n]{4,40})/)?.[1]?.trim() ?? "",
    about: lines.filter((l) => !/^https?:\/\//.test(l)).slice(0, 3).join("\n\n"),
    leaders,
    donateMarkdown: lines.filter((l) => /捐|Zelle|Venmo|PayPal|支票/i.test(l)).join("\n\n"),
    donateUrl: urls.find((u) => /donat|give|zeffy|paypal/i.test(u)) ?? "",
    lumaUrl: urls.find((u) => /lu\.ma|luma\.com/i.test(u)) ?? "",
  };
}

export async function draftSite(input: { name: string; description: string; template: "quick" | "standard" | "full" }, tr?: Tr): Promise<SiteDraft> {
  const url = input.description.match(URL_RE)?.[0];
  // A bare link to the current site: read that page and draft from its text.
  const page = url && input.description.trim().length < 400 ? await fetchPageText(url) : null;
  const material = page ? `${input.description}\n\n${page}` : input.description;
  return templatePages(input.template, { name: input.name, ...siteFacts(material) }, tr);
}
