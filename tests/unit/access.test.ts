import { describe, expect, it } from "vitest";
import { ANONYMOUS, can, type Action, type Viewer } from "@/lib/access";

const member: Viewer = { personId: "p", isPlatformAdmin: false, membership: { role: "member", status: "active" }, isActiveMemberAnywhere: true };
const admin: Viewer = { ...member, membership: { role: "admin", status: "active" } };
const elsewhere: Viewer = { personId: "p", isPlatformAdmin: false, membership: null, isActiveMemberAnywhere: true };
const removed: Viewer = { personId: "p", isPlatformAdmin: false, membership: { role: "admin", status: "removed" }, isActiveMemberAnywhere: false };
const platform: Viewer = { personId: "p", isPlatformAdmin: true, membership: null, isActiveMemberAnywhere: false };

const ADMIN_ONLY: Action[] = ["content.edit", "members.manage", "invite.batch", "chapter.export"];

describe("who can do what", () => {
  it("lets anyone read the public site and nothing else", () => {
    expect(can(ANONYMOUS, "site.read")).toBe(true);
    for (const a of ["directory.read", "invite.create", "platform.manage", ...ADMIN_ONLY] as Action[]) expect(can(ANONYMOUS, a)).toBe(false);
  });

  it("lets a member read the directory and invite, but not manage", () => {
    expect(can(member, "directory.read")).toBe(true);
    expect(can(member, "invite.create")).toBe(true);
    for (const a of [...ADMIN_ONLY, "inviters.read", "platform.manage"] as Action[]) expect(can(member, a)).toBe(false);
  });

  it("lets a member of another chapter read the directory but not invite here", () => {
    expect(can(elsewhere, "directory.read")).toBe(true);
    expect(can(elsewhere, "invite.create")).toBe(false);
    for (const a of ADMIN_ONLY) expect(can(elsewhere, a)).toBe(false);
  });

  it("gives a chapter admin the chapter, not the platform", () => {
    for (const a of ADMIN_ONLY) expect(can(admin, a)).toBe(true);
    expect(can(admin, "inviters.read")).toBe(true);
    expect(can(admin, "platform.manage")).toBe(false);
  });

  it("takes everything away from a removed admin", () => {
    for (const a of [...ADMIN_ONLY, "invite.create", "directory.read"] as Action[]) expect(can(removed, a)).toBe(false);
  });

  it("keeps each chapter's community to that chapter's members", () => {
    for (const a of ["community.read", "community.post"] as Action[]) {
      expect(can(member, a)).toBe(true);
      expect(can(admin, a)).toBe(true);
      for (const v of [ANONYMOUS, elsewhere, removed]) expect(can(v, a)).toBe(false);
    }
    expect(can(admin, "community.moderate")).toBe(true);
    expect(can(member, "community.moderate")).toBe(false);
  });

  it("lets a platform admin do anything in any chapter", () => {
    for (const a of [...ADMIN_ONLY, "community.read", "community.post", "community.moderate", "directory.read", "invite.create", "inviters.read", "platform.manage"] as Action[]) {
      expect(can(platform, a)).toBe(true);
    }
  });

  it("does not make a chapter admin a platform admin", () => {
    expect(can(admin, "platform.manage")).toBe(false);
  });
});
