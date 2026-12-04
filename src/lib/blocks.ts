import { msg } from "@/i18n/core";
// A page is an ordered list of typed blocks. Each block has a fixed set of
// fields, so an agent can draft a whole site as one validated document and an
// organizer can correct any field in a simple editor. No free-form layout.
import { z } from "zod";

const text = (max: number) => z.string().trim().max(max).default("");
/** Links and images: http(s) or a path on this site. Anything else (javascript:, data:) is dropped. */
const link = z
  .string()
  .trim()
  .max(600)
  .default("")
  .transform((v) => (/^(https?:\/\/|\/)[^\s]*$/i.test(v) ? v : ""));

export type FieldKind = "text" | "textarea" | "markdown" | "url" | "image" | "number" | "list";
export type Field = { key: string; label: string; kind: FieldKind; itemLabel?: string; fields?: Field[] };

const hero = z.object({ type: z.literal("hero"), title: text(120), subtitle: text(300), image: link });
const textBlock = z.object({ type: z.literal("text"), heading: text(120), markdown: text(20000) });
const image = z.object({ type: z.literal("image"), src: link, alt: text(200), caption: text(200) });
const leaders = z.object({
  type: z.literal("leaders"),
  heading: text(120),
  people: z.array(z.object({ name: text(60), title: text(60), year: text(20), link })).max(200).default([]),
});
const events = z.object({ type: z.literal("events"), heading: text(120), limit: z.coerce.number().int().min(1).max(50).default(5) });
const posts = z.object({ type: z.literal("posts"), heading: text(120), limit: z.coerce.number().int().min(1).max(50).default(5) });
const wechat = z.object({
  type: z.literal("wechat"),
  heading: text(120),
  groups: z.array(z.object({ name: text(60), description: text(300), qr: link })).max(30).default([]),
});
const donate = z.object({ type: z.literal("donate"), heading: text(120), markdown: text(5000), buttonLabel: text(40), buttonUrl: link });
const links = z.object({
  type: z.literal("links"),
  heading: text(120),
  items: z.array(z.object({ label: text(80), url: link })).max(50).default([]),
});
const gallery = z.object({
  type: z.literal("gallery"),
  heading: text(120),
  images: z.array(z.object({ src: link, alt: text(200) })).max(24).default([]),
});

export const blockSchema = z.discriminatedUnion("type", [hero, textBlock, image, leaders, events, posts, wechat, donate, links, gallery]);
export const blocksSchema = z.array(blockSchema).max(40);
export type Block = z.infer<typeof blockSchema>;
export type BlockType = Block["type"];

export const BLOCK_DEFS: Record<BlockType, { label: string; hint: string; fields: Field[] }> = {
  hero: {
    label: msg("横幅"),
    hint: msg("页面顶部的大标题"),
    fields: [
      { key: "title", label: msg("标题"), kind: "text" },
      { key: "subtitle", label: msg("副标题"), kind: "textarea" },
      { key: "image", label: msg("图片"), kind: "image" },
    ],
  },
  text: {
    label: msg("文字"),
    hint: msg("一段文字，支持 Markdown"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      { key: "markdown", label: msg("正文"), kind: "markdown" },
    ],
  },
  image: {
    label: msg("图片"),
    hint: msg("一张图片"),
    fields: [
      { key: "src", label: msg("图片"), kind: "image" },
      { key: "alt", label: msg("图片说明（无障碍）"), kind: "text" },
      { key: "caption", label: msg("图注"), kind: "text" },
    ],
  },
  leaders: {
    label: msg("成员名单"),
    hint: msg("理事会、董事会等"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      {
        key: "people",
        label: msg("成员"),
        kind: "list",
        itemLabel: msg("成员"),
        fields: [
          { key: "name", label: msg("姓名"), kind: "text" },
          { key: "title", label: msg("职务"), kind: "text" },
          { key: "year", label: msg("年级"), kind: "text" },
          { key: "link", label: msg("链接"), kind: "url" },
        ],
      },
    ],
  },
  events: {
    label: msg("活动列表"),
    hint: msg("自动显示最近的活动"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      { key: "limit", label: msg("显示条数"), kind: "number" },
    ],
  },
  posts: {
    label: msg("新闻列表"),
    hint: msg("自动显示最近的新闻"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      { key: "limit", label: msg("显示条数"), kind: "number" },
    ],
  },
  wechat: {
    label: msg("微信群"),
    hint: msg("群名称和二维码"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      {
        key: "groups",
        label: msg("微信群"),
        kind: "list",
        itemLabel: msg("群"),
        fields: [
          { key: "name", label: msg("群名称"), kind: "text" },
          { key: "description", label: msg("说明"), kind: "text" },
          { key: "qr", label: msg("二维码图片"), kind: "image" },
        ],
      },
    ],
  },
  donate: {
    label: msg("捐助"),
    hint: msg("捐助说明和按钮"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      { key: "markdown", label: msg("说明"), kind: "markdown" },
      { key: "buttonLabel", label: msg("按钮文字"), kind: "text" },
      { key: "buttonUrl", label: msg("按钮链接"), kind: "url" },
    ],
  },
  links: {
    label: msg("链接列表"),
    hint: msg("一组外部链接"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      {
        key: "items",
        label: msg("链接"),
        kind: "list",
        itemLabel: msg("链接"),
        fields: [
          { key: "label", label: msg("名称"), kind: "text" },
          { key: "url", label: msg("网址"), kind: "url" },
        ],
      },
    ],
  },
  gallery: {
    label: msg("照片"),
    hint: msg("一排照片"),
    fields: [
      { key: "heading", label: msg("小标题"), kind: "text" },
      {
        key: "images",
        label: msg("照片"),
        kind: "list",
        itemLabel: msg("照片"),
        fields: [
          { key: "src", label: msg("图片"), kind: "image" },
          { key: "alt", label: msg("图片说明"), kind: "text" },
        ],
      },
    ],
  },
};

export function emptyBlock(type: BlockType): Block {
  return blockSchema.parse({ type });
}

/** Blocks as stored may predate a schema change; drop what no longer validates instead of failing the page. */
export function parseBlocks(input: unknown): Block[] {
  if (!Array.isArray(input)) return [];
  const out: Block[] = [];
  for (const item of input) {
    const r = blockSchema.safeParse(item);
    if (r.success) out.push(r.data);
  }
  return out;
}

export const slugSchema = z
  .string()
  .trim()
  .max(80)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u, msg("网址只能包含文字、数字、连字符和下划线"));

/** Paths taken by the app itself; a page cannot use them. */
export const RESERVED_SLUGS = new Set([
  "admin", "platform", "signin", "signout", "join", "me", "directory", "news", "events", "community", "files", "api", "seed", "_next",
]);
