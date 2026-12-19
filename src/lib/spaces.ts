import { DEFAULT_LANG, DEFAULT_TERMS, msg, translate, type Tr } from "@/i18n/core";
// The spaces every chapter's the community starts with. A space is a row of data, so
// a chapter can gain more posts spaces later without new code.
import type postgres from "postgres";

export type SpaceKind = "page" | "posts" | "events";

export type Audience = "network" | "chapter";

type SpaceSeed = { slug: string; name: string; kind: SpaceKind; group: string; withTitle: boolean; maxAudience: Audience; defaultAudience: Audience; adminsOnly?: boolean; about?: string };

// The space sets the widest audience its posts may have, and the default. A post
// can be narrower than its space, never wider.
export const DEFAULT_SPACES: SpaceSeed[] = [
  { slug: "welcome", name: msg("starter.welcome"), kind: "page", group: "start", withTitle: false, maxAudience: "chapter", defaultAudience: "chapter" },
  { slug: "hello", name: msg("common.say_hello"), kind: "posts", group: "start", withTitle: false, maxAudience: "network", defaultAudience: "network" },
  { slug: "forum", name: msg("common.forum"), kind: "posts", group: "community", withTitle: true, maxAudience: "network", defaultAudience: "network" },
  { slug: "groups", name: msg("common.interest_groups"), kind: "posts", group: "community", withTitle: true, maxAudience: "network", defaultAudience: "network", about: msg("starter.one_post_per_group_what_it_does") },
  { slug: "events", name: msg("common.events"), kind: "events", group: "community", withTitle: false, maxAudience: "network", defaultAudience: "network" },
];

/**
 * What a forum post is about: a short list the installation defines on its network home,
 * so filters stay useful. The code is what is stored and what appears in addresses; the
 * name is content, written once per interface language.
 */
export type ForumLabel = { code: string; name: Record<string, string> };
export const MAX_LABELS = 12;

export function labelsOr(v: unknown): ForumLabel[] {
  if (!Array.isArray(v)) return [];
  const out: ForumLabel[] = [];
  for (const raw of v as Record<string, unknown>[]) {
    const code = typeof raw?.code === "string" ? raw.code : "";
    const name = Object.fromEntries(Object.entries((raw?.name ?? {}) as Record<string, unknown>).map(([k, t]) => [k, typeof t === "string" ? t.trim().slice(0, 30) : ""]).filter(([, t]) => t));
    if (/^[a-z][a-z0-9_]{0,29}$/.test(code) && Object.keys(name).length > 0 && !out.some((l) => l.code === code) && out.length < MAX_LABELS) out.push({ code, name });
  }
  return out;
}

/**
 * The headings spaces are listed under in the community menu. A space stores the code;
 * the word shown is `group.<code>` in the locale files.
 */
export const GROUPS = ["start", "community", "me", "network", "shared"] as const;
export const groupName = (tr: Tr, code: string) => ((GROUPS as readonly string[]).includes(code) ? tr(`group.${code}`) : code);

/** The network home has one space of its own: announcements by platform admins. */
export const NETWORK_SPACES: SpaceSeed[] = [
  { slug: "announcements", name: msg("common.announcements"), kind: "posts", group: "", withTitle: true, maxAudience: "network", defaultAudience: "network", adminsOnly: true },
];

export const AUDIENCE_LABEL: Record<Audience, string> = { network: msg("common.all_chapters"), chapter: msg("common.this_chapter_only") };
export const AUDIENCE_LINE: Record<Audience, string> = {
  network: msg("common.everyone_in_every_chapter_can_see_and"),
  chapter: msg("common.only_members_of_this_chapter_can_see"),
};

const WELCOME = msg("starter.welcome_to_the_community_of_this_space");

const inDefaultLanguage: Tr = (k, a) => translate(DEFAULT_LANG, DEFAULT_TERMS, k, a);

export const welcomeText = (chapterName: string, tr: Tr = inDefaultLanguage) => tr(WELCOME, [chapterName]);

/**
 * Runs inside a transaction whose chapter context is `chapterId` (or as the database owner).
 * Names and the welcome page are written in the chapter's language; a group is stored as its code.
 */
export async function insertDefaultSpaces(tx: postgres.TransactionSql, chapterId: string, chapterName: string, seeds: SpaceSeed[] = DEFAULT_SPACES, tr?: Tr) {
  const say = tr ?? inDefaultLanguage;
  let order = 0;
  for (const s of seeds) {
    await tx`insert into spaces (chapter_id, slug, name, kind, group_label, sort_order, with_title, body_md, max_audience, default_audience, admins_only)
             values (${chapterId}, ${s.slug}, ${say(s.name)}, ${s.kind}, ${s.group}, ${order++}, ${s.withTitle},
                     ${s.kind === "page" ? welcomeText(chapterName, tr) : say(s.about ?? "")}, ${s.maxAudience}, ${s.defaultAudience}, ${s.adminsOnly ?? false})
             on conflict (chapter_id, slug) do nothing`;
  }
}
