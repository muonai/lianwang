export type ChapterSettings = {
  tagline?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  contactEmail?: string;
  /** The chapter's own time zone: the default for its events. */
  timezone?: string;
  footerText?: string;
  /** A language code from src/i18n/locales. A chapter's own choice; on the network home, the default for the installation. */
  language?: string;
  /** Network home only: what this installation calls a member, a chapter and the community. */
  terms?: unknown;
  /** Network home only: the profile fields this installation defined (src/lib/profile.ts). */
  profileFields?: unknown;
  /** Network home only: the forum labels this installation defined (src/lib/spaces.ts). */
  forumLabels?: unknown;
  /** The network home's introduction paragraph. */
  intro?: string;
};

export type Chapter = {
  id: string;
  slug: string;
  name: string;
  /** network: the network home. chapter: a site and a community. site: public pages only. */
  kind: "network" | "chapter" | "site";
  template: "quick" | "standard" | "full";
  settings: ChapterSettings;
  status: "active" | "archived";
};

export type Role = "member" | "admin";

export type Person = {
  id: string;
  email: string;
  name: string;
  fields: Record<string, string>;
  notify_replies: boolean;
  /** Chapters this person turned off in the global community. Empty means all are shown. */
  hidden_chapters: string[];
  tags: string[];
  intro_md: string;
};

export type Membership = {
  id: string;
  chapter_id: string;
  person_id: string;
  role: Role;
  status: "active" | "pending" | "removed";
  invited_by: string | null;
  joined_at: Date;
};

export type PageRow = {
  id: string;
  chapter_id: string;
  slug: string;
  title: string;
  html: string;
  status: "draft" | "published";
  show_in_nav: boolean;
  nav_order: number;
  updated_at: Date;
};

export type PostRow = {
  id: string;
  title: string;
  summary: string;
  cover_url: string | null;
  external_url: string | null;
  body_md: string;
  /** The body as HTML, shown in a sandboxed frame. Empty on older items, which have body_md. */
  html: string;
  /** In lists: whether the item has a body of its own to open. */
  has_body?: boolean;
  published_at: Date;
};

export type EventRow = {
  id: string;
  title: string;
  starts_at: Date;
  location: string;
  luma_url: string | null;
  summary: string;
  timezone: string;
};
