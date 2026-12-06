// The one place that decides who may do what. Pure functions, no I/O.
// The database's row-level rules back these up; they do not replace them.
import type { Role } from "./types";

export type Viewer = {
  personId: string | null;
  isPlatformAdmin: boolean;
  /** Membership in the chapter this request is for, if any. */
  membership: { role: Role; status: "active" | "pending" | "removed"; muted?: boolean } | null;
  /** True when the person is an active member of at least one chapter. */
  isActiveMemberAnywhere: boolean;
};

export type Action =
  | "site.read"
  | "directory.read"
  | "profile.editOwn"
  | "invite.create"
  | "invite.batch"
  | "inviters.read"
  | "content.edit"
  | "members.manage"
  | "chapter.export"
  | "community.read"
  | "community.post"
  | "community.moderate"
  | "platform.manage";

export const ANONYMOUS: Viewer = {
  personId: null,
  isPlatformAdmin: false,
  membership: null,
  isActiveMemberAnywhere: false,
};

export function isActiveMember(v: Viewer): boolean {
  return v.membership?.status === "active";
}

export function isChapterAdmin(v: Viewer): boolean {
  return isActiveMember(v) && v.membership!.role === "admin";
}

export function can(v: Viewer, action: Action): boolean {
  // Platform admins can do anything in any chapter, so they can see what a member
  // sees when something needs fixing. What they change is logged as "platform".
  if (v.isPlatformAdmin) return true;
  switch (action) {
    case "site.read":
      return true;
    case "directory.read":
      return v.personId !== null && v.isActiveMemberAnywhere;
    case "profile.editOwn":
      return v.personId !== null;
    case "invite.create":
    case "community.read":
    case "community.post":
      // Each chapter's community belongs to that chapter's members.
      return isActiveMember(v);
    case "invite.batch":
    case "content.edit":
    case "members.manage":
    case "chapter.export":
    case "community.moderate":
      return isChapterAdmin(v);
    case "inviters.read":
      return isChapterAdmin(v);
    case "platform.manage":
      return v.isPlatformAdmin;
  }
}
