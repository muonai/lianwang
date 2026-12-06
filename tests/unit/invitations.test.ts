import { describe, expect, it } from "vitest";
import { invitationState } from "@/lib/invitations";
import { parseInviteList } from "@/lib/invite-list";

const now = new Date("2026-12-02T00:00:00Z");
const base = { max_uses: 20, used_count: 0, expires_at: new Date("2026-12-10T00:00:00Z"), revoked_at: null };

describe("invitation validity", () => {
  it("is valid until used up, expired or revoked", () => {
    expect(invitationState(base, now)).toBe("valid");
    expect(invitationState({ ...base, used_count: 19 }, now)).toBe("valid");
    expect(invitationState({ ...base, used_count: 20 }, now)).toBe("used_up");
    expect(invitationState({ ...base, expires_at: now }, now)).toBe("expired");
    expect(invitationState({ ...base, revoked_at: new Date("2026-12-01T00:00:00Z") }, now)).toBe("revoked");
  });

  it("reports revoked before anything else", () => {
    expect(invitationState({ ...base, used_count: 20, revoked_at: now }, now)).toBe("revoked");
  });
});

describe("pasted invite lists", () => {
  it("reads names and emails in any shape and drops duplicates", () => {
    const list = parseInviteList(`张三 zhangsan@example.com
      李四 <LiSi@Example.com>
      "王五", wangwu@example.com; zhangsan@example.com
      no email on this line`);
    expect(list).toEqual([
      { name: "张三", email: "zhangsan@example.com" },
      { name: "李四", email: "lisi@example.com" },
      { name: "王五", email: "wangwu@example.com" },
    ]);
  });

  it("returns nothing when there are no addresses", () => {
    expect(parseInviteList("张三\n李四")).toEqual([]);
  });
});
