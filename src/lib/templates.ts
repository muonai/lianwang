// Templates are presets of the same settings every chapter has. A small
// chapter starts from "quick" and can turn on more at any time.
import { blocksSchema, type Block } from "./blocks";
import type { Tr } from "@/i18n/core";

export type DraftPage = { slug: string; title: string; show_in_nav: boolean; blocks: Block[] };
export type SiteDraft = { tagline: string; pages: DraftPage[] };

export type SiteInfo = {
  name: string;
  tagline?: string;
  about?: string;
  leaders?: { name: string; title: string }[];
  donateMarkdown?: string;
  donateUrl?: string;
  lumaUrl?: string;
};

const b = (blocks: unknown[]): Block[] => blocksSchema.parse(blocks);

export function templatePages(template: "quick" | "standard" | "full", info: SiteInfo, tr: Tr = (k, a = []) => k.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)] ?? ""))): SiteDraft {
  const tagline = info.tagline?.trim() || tr("联谊互助，回馈母校");
  const about = info.about?.trim() || tr("{0}由在本地区工作和生活的校友组成，欢迎各位校友加入。", [info.name]);
  // Page addresses follow the language too: lower case, no spaces.
  const slug = (k: string) => tr(k).toLowerCase().replace(/\s+/g, "-");
  const people = (info.leaders ?? []).map((p) => ({ name: p.name, title: p.title, year: "", link: "" }));
  const donate = {
    type: "donate",
    heading: tr("支持校友会"),
    markdown: info.donateMarkdown?.trim() || tr("校友会的活动经费主要来自校友捐助，感谢您的支持。"),
    buttonLabel: info.donateUrl ? tr("前往捐助") : "",
    buttonUrl: info.donateUrl ?? "",
  };
  const eventLinks = info.lumaUrl
    ? [{ type: "links", heading: tr("活动报名"), items: [{ label: tr("在 Luma 查看全部活动"), url: info.lumaUrl }] }]
    : [];

  if (template === "quick") {
    return {
      tagline,
      pages: [
        {
          slug: "",
          title: tr("首页"),
          show_in_nav: true,
          blocks: b([
            { type: "hero", title: info.name, subtitle: tagline, image: "" },
            { type: "text", heading: tr("关于我们"), markdown: about },
            { type: "leaders", heading: tr("理事会"), people },
            { type: "events", heading: tr("近期活动"), limit: 5 },
            ...eventLinks,
            { type: "wechat", heading: tr("加入微信群"), groups: [] },
            donate,
          ]),
        },
      ],
    };
  }
  return {
    tagline,
    pages: [
      {
        slug: "",
        title: tr("简介"),
        show_in_nav: true,
        blocks: b([
          { type: "hero", title: info.name, subtitle: tagline, image: "" },
          { type: "text", heading: tr("关于我们"), markdown: about },
          { type: "posts", heading: tr("最新消息"), limit: 5 },
          { type: "events", heading: tr("近期活动"), limit: 5 },
          ...eventLinks,
        ]),
      },
      { slug: slug("理事会成员"), title: tr("理事会成员"), show_in_nav: true, blocks: b([{ type: "leaders", heading: tr("理事会"), people }]) },
      { slug: slug("加入我们"), title: tr("加入我们"), show_in_nav: true, blocks: b([{ type: "wechat", heading: tr("加入微信群"), groups: [] }]) },
      { slug: slug("捐助校友会"), title: tr("捐助校友会"), show_in_nav: true, blocks: b([donate]) },
    ],
  };
}
