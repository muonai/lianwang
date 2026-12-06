// The pages a new chapter starts with. Like every page they are plain HTML,
// which its admins then replace with their own.
import type { Tr } from "@/i18n/core";
import { escapeHtml as e } from "./page-html";

export type StarterPage = { slug: string; title: string; show_in_nav: boolean; html: string };
export type SiteInfo = { name: string; tagline?: string; about?: string };

const plain: Tr = (k, a = []) => k.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)] ?? ""));

export function templatePages(template: "quick" | "standard" | "full", info: SiteInfo, tr: Tr = plain): { tagline: string; pages: StarterPage[] } {
  const tagline = info.tagline?.trim() || tr("联谊互助，回馈母校");
  const about = info.about?.trim() || tr("{0}由在本地区工作和生活的校友组成，欢迎各位校友加入。", [info.name]);
  // Page addresses follow the language too: lower case, no spaces.
  const slug = (k: string) => tr(k).toLowerCase().replace(/\s+/g, "-");
  const section = (heading: string, body: string) => `<section>\n  <h2>${e(heading)}</h2>\n  ${body}\n</section>`;
  const banner = `<section class="banner">\n  <h1>${e(info.name)}</h1>\n  <p class="lead">${e(tagline)}</p>\n</section>`;
  const aboutUs = section(tr("关于我们"), `<p>${e(about)}</p>`);
  const leaders = section(tr("理事会"), `<p class="muted">${e(tr("名单待补充。"))}</p>`);
  const events = section(tr("近期活动"), `<site-events limit="5"></site-events>`);
  const join = section(tr("加入微信群"), `<p class="muted">${e(tr("微信群二维码待补充，请联系校友会理事。"))}</p>`);
  const donate = section(tr("支持校友会"), `<p>${e(tr("校友会的活动经费主要来自校友捐助，感谢您的支持。"))}</p>`);

  if (template === "quick") {
    return { tagline, pages: [{ slug: "", title: tr("首页"), show_in_nav: true, html: [banner, aboutUs, leaders, events, join, donate].join("\n\n") }] };
  }
  return {
    tagline,
    pages: [
      { slug: "", title: tr("简介"), show_in_nav: true, html: [banner, aboutUs, section(tr("最新消息"), `<site-news limit="5"></site-news>`), events].join("\n\n") },
      { slug: slug("理事会成员"), title: tr("理事会成员"), show_in_nav: true, html: leaders },
      { slug: slug("加入我们"), title: tr("加入我们"), show_in_nav: true, html: join },
      { slug: slug("捐助校友会"), title: tr("捐助校友会"), show_in_nav: true, html: donate },
    ],
  };
}
