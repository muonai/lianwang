import { describe, expect, it } from "vitest";
import { IMAGE_PATH, eventDate, helloDraft, plainText, timeAgo } from "@/lib/community";
import { timeZoneOr, wallClock, zoneOptions } from "@/lib/timezones";
import { DEFAULT_SPACES } from "@/lib/spaces";

describe("community helpers", () => {
  it("says how long ago in plain words", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const ago = (s: number) => timeAgo(new Date(now.getTime() - s * 1000), now);
    expect(ago(5)).toBe("just now");
    expect(ago(5 * 60)).toBe("5 min ago");
    expect(ago(3 * 3600)).toBe("3 h ago");
    expect(ago(2 * 86400)).toBe("2 d ago");
    expect(ago(30 * 86400)).toMatch(/2026/);
  });

  it("drafts a greeting from the profile", () => {
    const required = [{ id: "year", label: {}, kind: "text" as const, required: true }, { id: "major", label: {}, kind: "text" as const, required: true }];
    expect(helloDraft({ name: "Alex Lee", fields: { year: "2008", major: "Computer Science" }, intro_md: "" }, required)).toBe("Hi everyone, I'm Alex Lee (2008 · Computer Science). Glad to be here!");
    expect(helloDraft({ name: "Sam Wu", fields: {}, intro_md: "" }, required)).toBe("Hi everyone, I'm Sam Wu. Glad to be here!");
  });

  it("reduces Markdown to plain words for previews", () => {
    expect(plainText("带上家人。**自带餐垫**，我带水果。\n\n- 周六\n## 地点\n[地图](https://example.com)")).toBe("带上家人。自带餐垫，我带水果。\n\n周六\n地点\n地图");
  });

  it("shows an event as local time at the event, with the zone named", () => {
    const at = new Date("2027-02-06T16:00:00Z");
    expect(eventDate(at, "America/Los_Angeles")).toEqual({ month: "Feb", day: "6", full: "Sat, February 6 at 08:00 Pacific Time" });
    expect(eventDate(at, "America/New_York").full).toBe("Sat, February 6 at 11:00 Eastern Time");
    expect(eventDate(at, "Asia/Shanghai")).toMatchObject({ day: "7", full: "Sun, February 7 at 00:00 China Standard Time" });
    expect(eventDate(at, "Asia/Kolkata").full).toBe("Sat, February 6 at 21:30 India Standard Time");
    expect(wallClock(at, "America/New_York")).toBe("2027-02-06T11:00");
  });

  it("accepts any real time zone, and nothing else", () => {
    expect(timeZoneOr("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(zoneOptions("en-US", ["Asia/Dubai", "Nowhere/Else"]).slice(0, 2)).toEqual([{ id: "Asia/Dubai", label: "Dubai · Gulf Standard Time" }, { id: "UTC", label: "UTC" }]);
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
