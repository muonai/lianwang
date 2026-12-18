import { describe, expect, it } from "vitest";
import { DEFAULT_FIELDS, cleanProfile, detailLine, fieldLabel, fieldsOr, profileIncomplete, type ProfileField } from "@/lib/profile";

const COMPANY: ProfileField[] = [
  { id: "title", label: { en: "Job title", zh: "职位" }, kind: "text", required: true },
  { id: "team", label: { en: "Team" }, kind: "text", required: false },
  { id: "site", label: { en: "Personal site" }, kind: "link", required: false },
];

describe("profile clean-up", () => {
  it("keeps only the fields this installation defined, and only safe links", () => {
    const p = cleanProfile({ name: " 张三 ", tags: "湾区，工程师, 湾区", fields: { title: " Designer ", team: "", site: "javascript:alert(1)", major: "left over" } }, COMPANY);
    expect(p).toEqual({ name: "张三", tags: ["湾区", "工程师"], intro_md: "", fields: { title: "Designer" } });
    expect(cleanProfile({ fields: { site: "https://example.com/me" } }, COMPANY).fields).toEqual({ site: "https://example.com/me" });
  });

  it("keeps a tag of several words whole", () => {
    expect(cleanProfile({ tags: "Bay Area, design systems，  running " }, []).tags).toEqual(["Bay Area", "design systems", "running"]);
  });

  it("asks for the name and whatever the installation requires, nothing else", () => {
    expect(profileIncomplete(cleanProfile({ name: "Lena" }, COMPANY), COMPANY)).toBe(true);
    expect(profileIncomplete(cleanProfile({ name: "Lena", fields: { title: "Designer" } }, COMPANY), COMPANY)).toBe(false);
    expect(profileIncomplete(cleanProfile({ name: "Lena" }, DEFAULT_FIELDS), DEFAULT_FIELDS)).toBe(false);
  });

  it("shows the required short fields under a name, in the installation's order", () => {
    expect(detailLine({ team: "Payments", title: "Designer", site: "https://example.com" }, COMPANY)).toBe("Designer");
    expect(detailLine({ year: "2008", major: "Computer Science" }, [
      { id: "year", label: {}, kind: "text", required: true }, { id: "major", label: {}, kind: "text", required: true },
    ])).toBe("2008 · Computer Science");
  });

  it("a new installation has one optional link; a malformed list falls back to it; at most six fields are kept", () => {
    expect(fieldsOr(undefined)).toEqual(DEFAULT_FIELDS);
    expect(fieldsOr({ year: "required" })).toEqual(DEFAULT_FIELDS);
    expect(fieldsOr([{ id: "Bad Id" }, { id: "title", label: { en: " Job title " }, kind: "weird", required: "yes" }])).toEqual([{ id: "title", label: { en: "Job title" }, kind: "text", required: false }]);
    expect(fieldsOr(Array.from({ length: 9 }, (_, i) => ({ id: `f${i}`, label: { en: "x" } })))).toHaveLength(6);
    expect(fieldLabel(COMPANY[1], "zh", "Link")).toBe("Team");
    expect(fieldLabel(DEFAULT_FIELDS[0], "en", "Link")).toBe("Link");
  });
});
