// The pages a new chapter starts with. Like every page they are plain HTML,
// which its admins then replace with their own.
import { DEFAULT_LANG, DEFAULT_TERMS, translate, type Tr } from "@/i18n/core";
import { escapeHtml as e } from "./page-html";

export type StarterPage = { slug: string; title: string; show_in_nav: boolean; html: string };
export type SiteInfo = { name: string; tagline?: string; about?: string };

const plain: Tr = (k, a) => translate(DEFAULT_LANG, DEFAULT_TERMS, k, a);

export function templatePages(template: "quick" | "standard" | "full", info: SiteInfo, tr: Tr = plain): { tagline: string; pages: StarterPage[] } {
  const tagline = info.tagline?.trim() || tr("starter.connect_support_each_other_give_back");
  const about = info.about?.trim() || tr("starter.brings_together_members_who_live_and_work", [info.name]);
  // Page addresses follow the language too: lower case, no spaces.
  const slug = (k: string) => tr(k).toLowerCase().replace(/\s+/g, "-");
  const section = (heading: string, body: string) => `<section>\n  <h2>${e(heading)}</h2>\n  ${body}\n</section>`;
  const banner = `<section class="banner">\n  <h1>${e(info.name)}</h1>\n  <p class="lead">${e(tagline)}</p>\n</section>`;
  const aboutUs = section(tr("starter.about_us"), `<p>${e(about)}</p>`);
  const leaders = section(tr("starter.council"), `<p class="muted">${e(tr("starter.to_be_added"))}</p>`);
  const events = section(tr("common.upcoming_events"), `<site-events limit="5"></site-events>`);
  const join = section(tr("starter.join_our_wechat_groups"), `<p class="muted">${e(tr("starter.wechat_group_qr_codes_to_be_added"))}</p>`);
  const donate = section(tr("starter.support_us"), `<p>${e(tr("starter.our_activities_are_funded_mostly_by"))}</p>`);

  if (template === "quick") {
    return { tagline, pages: [{ slug: "", title: tr("starter.home"), show_in_nav: true, html: [banner, aboutUs, leaders, events, join, donate].join("\n\n") }] };
  }
  return {
    tagline,
    pages: [
      { slug: "", title: tr("starter.about"), show_in_nav: true, html: [banner, aboutUs, section(tr("starter.latest_news"), `<site-news limit="5"></site-news>`), events].join("\n\n") },
      { slug: slug("starter.council_2"), title: tr("starter.council_2"), show_in_nav: true, html: leaders },
      { slug: slug("starter.join_us"), title: tr("starter.join_us"), show_in_nav: true, html: join },
      { slug: slug("starter.donate"), title: tr("starter.donate"), show_in_nav: true, html: donate },
    ],
  };
}
