import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LOCALES, DEFAULT_LANG } from "@/i18n/locales";
import { DEFAULT_TERMS, termsOr, translate, wordsFor, wordsUsedBy, type Lang } from "@/i18n/core";
import { GROUPS, TOPIC_LABELS, labelKey } from "@/lib/spaces";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

const source = LOCALES[DEFAULT_LANG].text;
const base = (key: string) => key.split("#")[0];
const langs = Object.keys(LOCALES) as Lang[];

describe("interface text", () => {
  it("every key a screen uses is in the default language's file", () => {
    const known = new Set(Object.keys(source).map(base));
    const missing = new Set<string>();
    for (const file of files("src")) {
      if (file.includes("/i18n/")) continue;
      for (const m of readFileSync(file, "utf8").matchAll(/(?:\b(?:tr|msg|say|slug)\(\s*|\)\(\s*)"([a-z_]+\.[a-z0-9_.]+)"/g)) {
        if (!known.has(m[1])) missing.add(`${m[1]} (${file})`);
      }
    }
    expect([...missing]).toEqual([]);
    // Keys built from a code rather than written out.
    for (const key of [...TOPIC_LABELS.map(labelKey), ...GROUPS.map((g) => `group.${g}`)]) expect(known.has(key), key).toBe(true);
  });

  it("no screen text is written in the code itself", () => {
    const stray: string[] = [];
    for (const file of files("src")) {
      if (file.includes("/i18n/")) continue;
      for (const m of readFileSync(file, "utf8").matchAll(/(?:\b(?:tr|msg|say|slug)\(\s*)("(?:[^"\\]|\\.)*")/g)) {
        if (/[A-Za-z\u4e00-\u9fff]/.test(m[1]) && !/^"[a-z_]+\.[a-z0-9_.#]+"$/.test(m[1])) stray.push(`${m[1]} (${file})`);
      }
    }
    expect(stray).toEqual([]);
  });

  it("every language has the same keys and the same numbered values as the default", () => {
    const slots = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join();
    for (const lang of langs) {
      const text = LOCALES[lang].text;
      // Plural forms differ between languages, so compare keys without them.
      expect([...new Set(Object.keys(text).map(base))].sort(), lang).toEqual([...new Set(Object.keys(source).map(base))].sort());
      const other = (key: string) => text[key] ?? text[`${base(key)}#other`];
      expect(Object.keys(source).filter((k) => other(k) !== undefined && slots(other(k)) !== slots(source[k])), lang).toEqual([]);
      // A plural key always has the general form.
      for (const key of Object.keys(text).filter((k) => k.includes("#"))) expect(text[`${base(key)}#other`], `${lang} ${key}`).toBeDefined();
    }
  });

  it("every text is a whole phrase, never a piece for the code to glue to another", () => {
    for (const lang of langs) {
      const pieces = Object.entries(LOCALES[lang].text).filter(([, v]) => v !== v.trim() || !/[\p{L}\p{N}]/u.test(v)).map(([k]) => k);
      expect(pieces, lang).toEqual([]);
    }
  });

  it("each language has its own default words, and is asked only for the ones it uses", () => {
    expect(wordsFor("en", {}).members).toBe("alumni");
    expect(wordsFor("zh", {}).member).toBe("校友");
    expect(wordsFor("en", termsOr({ en: { chapter: "club" } }))).toMatchObject({ chapter: "club", chapters: "chapters" });
    expect(wordsUsedBy("en")).toEqual(["member", "members", "chapter", "chapters", "community"]);
    expect(wordsUsedBy("zh")).toEqual(["member", "chapter", "community"]);
  });

  it("fills in values, plural forms and the installation's own words, in any language", () => {
    expect(translate("zh", DEFAULT_TERMS, "admin.added_the_space", ["求职"])).toBe("已添加版块“求职”。");
    expect(translate("en", DEFAULT_TERMS, "common.chapters")).toBe("Chapters");
    expect(translate("en", DEFAULT_TERMS, "editor.pictures_kept_elsewhere", [1])).toContain("1 picture is kept");
    expect(translate("en", DEFAULT_TERMS, "editor.pictures_kept_elsewhere", [3])).toContain("3 pictures are kept");
    expect(translate("zh", DEFAULT_TERMS, "editor.pictures_kept_elsewhere", [3])).toContain("3 张图片");
    expect(translate("en", DEFAULT_TERMS, "community.replies", [1])).toBe("1 reply");
    expect(translate("en", DEFAULT_TERMS, "community.replies", [2])).toBe("2 replies");
    const club = termsOr({ zh: { member: "会员", chapter: "分会", community: "会员社区" }, en: { member: "member", members: "members", chapter: "club", chapters: "clubs" } });
    expect(translate("en", club, "common.invite_members")).toBe("Invite members");
    expect(translate("zh", club, "common.chapters")).toBe("各地分会");
    expect(translate("zh", club, "common.community")).toBe("会员社区");
    expect(translate("zh", DEFAULT_TERMS, "common.community")).toBe("校友社区");
    // A name filled in is never reworded.
    expect(translate("zh", club, "admin.you_have_joined", ["示例大学湾区校友会"])).toContain("示例大学湾区校友会");
    // A key no file has is shown as it is, so a gap is visible rather than blank.
    expect(translate("zh", DEFAULT_TERMS, "nothing.here")).toBe("nothing.here");
  });
});
