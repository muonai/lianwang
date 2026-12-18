import { describe, expect, it } from "vitest";
import { cleanProfile } from "@/lib/profile";

describe("profile clean-up", () => {
  it("rejects impossible years and unsafe links", () => {
    const p = cleanProfile({ name: " 张三 ", admission_year: "1800", link_url: "javascript:alert(1)", tags: "湾区，工程师, 湾区" });
    expect(p).toMatchObject({ name: "张三", admission_year: null, link_url: "", tags: ["湾区", "工程师"] });
  });

  it("keeps a plausible WeChat ID and drops anything else", () => {
    expect(cleanProfile({ wechat_id: " zhangsan_08 " }).wechat_id).toBe("zhangsan_08");
    expect(cleanProfile({ wechat_id: "<script>" }).wechat_id).toBe("");
    expect(cleanProfile({}).wechat_id).toBe("");
  });

  it("keeps a tag of several words whole", () => {
    expect(cleanProfile({ tags: "Bay Area, design systems，  running " }).tags).toEqual(["Bay Area", "design systems", "running"]);
  });

  it("accepts a year typed as text", () => {
    expect(cleanProfile({ admission_year: "2008" }).admission_year).toBe(2008);
  });
});
