import { msg, type Tr } from "@/i18n/core";
// The spaces every chapter's 校友社区 starts with. A space is a row of data, so
// a chapter can gain more posts spaces later without new code.
import type postgres from "postgres";

export type SpaceKind = "page" | "posts" | "events";

export type Audience = "network" | "chapter";

type SpaceSeed = { slug: string; name: string; kind: SpaceKind; group: string; withTitle: boolean; maxAudience: Audience; defaultAudience: Audience; adminsOnly?: boolean; about?: string };

// The space sets the widest audience its posts may have, and the default. A post
// can be narrower than its space, never wider.
export const DEFAULT_SPACES: SpaceSeed[] = [
  { slug: "welcome", name: msg("欢迎"), kind: "page", group: msg("开始"), withTitle: false, maxAudience: "chapter", defaultAudience: "chapter" },
  { slug: "hello", name: msg("打个招呼"), kind: "posts", group: msg("开始"), withTitle: false, maxAudience: "network", defaultAudience: "network" },
  { slug: "forum", name: msg("论坛"), kind: "posts", group: msg("社区"), withTitle: true, maxAudience: "network", defaultAudience: "network" },
  { slug: "groups", name: msg("兴趣小组"), kind: "posts", group: msg("社区"), withTitle: true, maxAudience: "network", defaultAudience: "network", about: msg("每个帖子介绍一个小组：做什么、谁在组织、怎么加入。日常交流可以放在微信群，把群二维码贴在帖子里。") },
  { slug: "events", name: msg("活动"), kind: "events", group: msg("社区"), withTitle: false, maxAudience: "network", defaultAudience: "network" },
];

/** What a forum post is about. A short fixed list, so filters stay useful. */
export const TOPIC_LABELS = [msg("分享"), msg("求助"), msg("租房"), msg("求职内推"), msg("二手"), msg("创业合作")] as const;
export const isLabel = (v: unknown): v is (typeof TOPIC_LABELS)[number] => TOPIC_LABELS.includes(v as never);

/** The network home has one space of its own: announcements by platform admins. */
export const NETWORK_SPACES: SpaceSeed[] = [
  { slug: "announcements", name: msg("公告"), kind: "posts", group: "", withTitle: true, maxAudience: "network", defaultAudience: "network", adminsOnly: true },
];

export const AUDIENCE_LABEL: Record<Audience, string> = { network: msg("全部校友会"), chapter: msg("仅本会") };
export const AUDIENCE_LINE: Record<Audience, string> = {
  network: msg("各地校友都能看到和回复"),
  chapter: msg("仅本会成员能看到和回复"),
};

const WELCOME = msg("欢迎来到{0}的校友社区！\n\n这里只对本会校友开放，是大家互相认识、分享身边新鲜事、约活动的地方。\n\n**从这里开始**\n\n- 到「打个招呼」介绍一下自己\n- 在「论坛」看看大家在聊什么，也说说你身边发生的事\n- 在「活动」看看近期的聚会，点一下「我会去」\n\n**社区约定**\n\n- 实名交流，互相尊重\n- 不发广告，不转发未经核实的消息\n- 校友的个人信息只在社区内使用，请勿外传");

export const welcomeText = (chapterName: string, tr: Tr = (k, args = []) => k.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""))) => tr(WELCOME, [chapterName]);

/**
 * Runs inside a transaction whose chapter context is `chapterId` (or as the database owner).
 * Names and the welcome page are written in the chapter's language; group labels stay as keys.
 */
export async function insertDefaultSpaces(tx: postgres.TransactionSql, chapterId: string, chapterName: string, seeds: SpaceSeed[] = DEFAULT_SPACES, tr?: Tr) {
  const say = tr ?? ((k: string) => k);
  let order = 0;
  for (const s of seeds) {
    await tx`insert into spaces (chapter_id, slug, name, kind, group_label, sort_order, with_title, body_md, max_audience, default_audience, admins_only)
             values (${chapterId}, ${s.slug}, ${say(s.name)}, ${s.kind}, ${s.group}, ${order++}, ${s.withTitle},
                     ${s.kind === "page" ? welcomeText(chapterName, tr) : say(s.about ?? "")}, ${s.maxAudience}, ${s.defaultAudience}, ${s.adminsOnly ?? false})
             on conflict (chapter_id, slug) do nothing`;
  }
}
