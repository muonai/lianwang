// The page a new chapter starts with. Like every page it is plain HTML, which its
// admins then replace with their own. It says nothing about what kind of group this is.
import { DEFAULT_LANG, DEFAULT_TERMS, translate, type Tr } from "@/i18n/core";
import { escapeHtml as e } from "./page-html";

export type StarterPage = { slug: string; title: string; show_in_nav: boolean; html: string };
export type SiteInfo = { name: string; tagline?: string; about?: string };

const plain: Tr = (k, a) => translate(DEFAULT_LANG, DEFAULT_TERMS, k, a);

export function templatePages(info: SiteInfo, tr: Tr = plain): { pages: StarterPage[] } {
  const about = info.about?.trim() || tr("starter.brings_together_members_who_live_and_work", [info.name]);
  const section = (heading: string, body: string) => `<section>\n  <h2>${e(heading)}</h2>\n  ${body}\n</section>`;
  const tagline = info.tagline?.trim() ? `\n  <p class="lead">${e(info.tagline.trim())}</p>` : "";
  const banner = `<section class="banner">\n  <h1>${e(info.name)}</h1>${tagline}\n</section>`;
  const html = [
    banner,
    section(tr("starter.about_us"), `<p>${e(about)}</p>`),
    section(tr("starter.latest_news"), `<site-news limit="5"></site-news>`),
    section(tr("common.upcoming_events"), `<site-events limit="5"></site-events>`),
  ].join("\n\n");
  return { pages: [{ slug: "", title: tr("starter.home"), show_in_nav: true, html }] };
}
