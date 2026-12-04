import { describe, expect, it } from "vitest";
import { IMAGE_PATH, eventDate, helloDraft, plainText, timeAgo } from "@/lib/community";
import { timeZoneOr, wallClock } from "@/lib/timezones";
import { DEFAULT_SPACES } from "@/lib/spaces";

describe("community helpers", () => {
  it("says how long ago in plain words", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const ago = (s: number) => timeAgo(new Date(now.getTime() - s * 1000), now);
    expect(ago(5)).toBe("刚刚");
    expect(ago(5 * 60)).toBe("5分钟前");
    expect(ago(3 * 3600)).toBe("3小时前");
    expect(ago(2 * 86400)).toBe("2天前");
    expect(ago(30 * 86400)).toMatch(/2026/);
  });

  it("drafts a greeting from the profile", () => {
    expect(helloDraft({ name: "张三", admission_year: 2008, major: "计算机", intro_md: "" })).toBe("大家好，我是08级计算机的张三。很高兴加入校友社区，请多关照！");
    expect(helloDraft({ name: "李四", admission_year: null, major: null, intro_md: "" })).toContain("我是李四。");
  });

  it("reduces Markdown to plain words for previews", () => {
    expect(plainText("带上家人。**自带餐垫**，我带水果。\n\n- 周六\n## 地点\n[地图](https://example.com)")).toBe("带上家人。自带餐垫，我带水果。\n\n周六\n地点\n地图");
  });

  it("shows an event as local time at the event, with the zone named", () => {
    const at = new Date("2027-02-06T16:00:00Z");
    expect(eventDate(at, "America/Los_Angeles").full).toBe("2月6日周六 08:00 太平洋时间");
    expect(eventDate(at, "America/New_York").full).toBe("2月6日周六 11:00 东部时间");
    expect(eventDate(at, "Asia/Shanghai")).toMatchObject({ day: "7", full: "2月7日周日 00:00 北京时间" });
    expect(wallClock(at, "America/New_York")).toBe("2027-02-06T11:00");
  });

  it("only accepts time zones from the list", () => {
    expect(timeZoneOr("America/New_York")).toBe("America/New_York");
    expect(timeZoneOr("Mars/Olympus")).toBe("America/Los_Angeles");
    expect(timeZoneOr(undefined, "Asia/Tokyo")).toBe("Asia/Tokyo");
  });

  it("only accepts photos that were uploaded to this site", () => {
    expect(IMAGE_PATH.test("/files/0b9f2f3e-1c1a-4d7e-9a57-3f2f6a1f3c11.jpg")).toBe(true);
    for (const bad of ["https://evil.example/x.jpg", "/files/../secret", "javascript:alert(1)", "/files/abc.jpg"]) expect(IMAGE_PATH.test(bad)).toBe(false);
  });

  it("starts every chapter with a welcome page, posts spaces and events", () => {
    expect(DEFAULT_SPACES.map((s) => [s.slug, s.kind])).toEqual([["welcome", "page"], ["hello", "posts"], ["forum", "posts"], ["groups", "posts"], ["events", "events"]]);
  });
});
