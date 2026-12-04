import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import en from "@/i18n/en";
import { DEFAULT_TERMS, termsOr, translate } from "@/i18n/core";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

describe("interface text", () => {
  it("has English for every piece of Chinese text a screen can show", () => {
    const missing = new Set<string>();
    for (const file of files("src")) {
      if (file.includes("/i18n/")) continue;
      for (const m of readFileSync(file, "utf8").matchAll(/\b(?:tr|msg|say|slug)\(\s*("(?:[^"\\]|\\.)*")/g)) {
        const key = JSON.parse(m[1]) as string;
        if (/[　-〿一-鿿＀-￯]/.test(key) && !(key in en)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("keeps the same numbered values in both languages", () => {
    const slots = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join();
    expect(Object.entries(en).filter(([zh, e]) => slots(zh) !== slots(e)).map(([zh]) => zh)).toEqual([]);
  });

  it("fills in values and the installation's own words", () => {
    expect(translate("zh", DEFAULT_TERMS, "已添加版块“{0}”。", ["求职"])).toBe("已添加版块“求职”。");
    expect(translate("en", DEFAULT_TERMS, "各地校友会")).toBe("Chapters");
    const club = termsOr({ zh: { member: "会员", chapter: "分会", community: "会员社区" }, en: { member: "member", members: "members", chapter: "club", chapters: "clubs" } });
    expect(translate("en", club, "邀请校友")).toBe("Invite members");
    expect(translate("zh", club, "各地校友会")).toBe("各地分会");
    expect(translate("zh", club, "校友社区")).toBe("会员社区");
    // A name filled in is never reworded.
    expect(translate("zh", club, "您已加入{0}", ["示例大学湾区校友会"])).toBe("您已加入示例大学湾区校友会");
  });
});
