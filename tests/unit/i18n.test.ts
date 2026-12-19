import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LOCALES, DEFAULT_LANG } from "@/i18n/locales";
import { DEFAULT_TERMS, termsOr, translate, wordsFor, wordsUsedBy, type Lang } from "@/i18n/core";
import { GROUPS } from "@/lib/spaces";
import { entryProblem, isLanguageCode } from "@/i18n/check";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

const source = LOCALES[DEFAULT_LANG].text;
const langs = Object.keys(LOCALES) as (keyof typeof LOCALES)[];

describe("interface text", () => {
  it("every key a screen uses is in the default language's file", () => {
    const known = new Set(Object.keys(source));
    const missing = new Set<string>();
    for (const file of files("src")) {
      if (file.includes("/i18n/")) continue;
      for (const m of readFileSync(file, "utf8").matchAll(/(?:\b(?:tr|msg|say|slug)\(\s*|\)\(\s*)"([a-z_]+\.[a-z0-9_.]+)"/g)) {
        if (!known.has(m[1])) missing.add(`${m[1]} (${file})`);
      }
    }
    expect([...missing]).toEqual([]);
    // Keys built from a code rather than written out.
    for (const key of GROUPS.map((g) => `group.${g}`)) expect(known.has(key), key).toBe(true);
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

  it("every language has the same keys, and every entry passes the standard check against the default", () => {
    for (const lang of langs) {
      const text = LOCALES[lang].text;
      expect(Object.keys(text).sort(), lang).toEqual(Object.keys(source).sort());
      const problems = Object.keys(source).map((k) => [k, entryProblem(source[k], text[k], LOCALES[lang].locale)]).filter(([, p]) => p);
      expect(problems, lang).toEqual([]);
    }
  });

  it("says in one sentence what is wrong with an entry", () => {
    const english = "{0, plural, one {# reply from {1}} other {# replies from {1}}}";
    expect(entryProblem(english, "{0, plural, one {# réponse de {1}} many {# de réponses de {1}} other {# réponses de {1}}}", "fr")).toBeNull();
    expect(entryProblem(english, "{0, plural, other {{1} から {0} 件の返信}}", "ja")).toBeNull();
    expect(entryProblem(english, "{0, plural, =0 {Нет ответов} one {# ответ} few {# ответа} many {# ответов} other {# ответа}}", "ru")).toMatch(/leaves out \{1\}/);
    expect(entryProblem(english, "{0, plural, one {# réponse de {1}}}", "fr")).toMatch(/not valid ICU MessageFormat/);
    expect(entryProblem(english, "{0, plural, few {x {1}} other {y {1}}}", "ja")).toMatch(/plural form "few", which this language does not use \(it uses: other\)/);
    expect(entryProblem("Hello {0}", "Bonjour {0} et {2}", "fr")).toBe("uses {2}, which the English text does not have");
    expect(entryProblem(english, "{0, plural, two {x {1}} other {y {1}}}", "fr")).toMatch(/it uses: one, many, other\)/);
    expect(entryProblem("Invite {members}", "Inviter des {Members}", "fr")).toBeNull();
    expect(entryProblem("Members of this {chapter}", "Membres de l'{chapter}", "fr")).toMatch(/straight apostrophe directly before/);
    expect(entryProblem("Members of this {chapter}", "Membres de l\u2019{chapter}", "fr")).toBeNull();
    expect(entryProblem("It's {0}'s turn", "C'est le tour de {0}", "fr")).toBeNull();
    expect(["fr", "pt-BR", "ja", "zh"].map(isLanguageCode)).toEqual([true, true, true, true]);
    expect(["", "french", "../x", "xx-", "<fr>"].map(isLanguageCode)).toEqual([false, false, false, false, false]);
  });

  it("every text is a whole phrase, never a piece for the code to glue to another", () => {
    for (const lang of langs) {
      const pieces = Object.entries(LOCALES[lang].text).filter(([, v]) => v !== v.trim() || !/[\p{L}\p{N}]/u.test(v)).map(([k]) => k);
      expect(pieces, lang).toEqual([]);
    }
  });

  it("each language has its own default words, and is asked only for the ones it uses", () => {
    expect(wordsFor("en", {}).members).toBe("members");
    expect(wordsFor("zh", {}).member).toBe("成员");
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
    expect(translate("zh", DEFAULT_TERMS, "community.replies", [2])).toBe("2 条回复");
    // A value the screen did not give reads as nothing; a year is not written like an amount.
    expect(translate("en", DEFAULT_TERMS, "community.hello_named_with_one", ["Lena"])).toBe("Hi everyone, I'm Lena ().");
    expect(translate("en", DEFAULT_TERMS, "community.hello_named_with_one", ["Lena", 2008])).toBe("Hi everyone, I'm Lena (2008).");
    const club = termsOr({ zh: { member: "会员", chapter: "分会", community: "会员社区" }, en: { member: "member", members: "members", chapter: "club", chapters: "clubs" } });
    expect(translate("en", club, "common.invite_members")).toBe("Invite members");
    expect(translate("zh", club, "common.chapters")).toBe("各地分会");
    expect(translate("zh", club, "common.community")).toBe("会员社区");
    expect(translate("zh", DEFAULT_TERMS, "common.community")).toBe("社区");
    // A name filled in is never reworded.
    expect(translate("zh", club, "admin.you_have_joined", ["示例大学湾区校友会"])).toContain("示例大学湾区校友会");
    // A key no file has is shown as it is, so a gap is visible rather than blank.
    expect(translate("zh", DEFAULT_TERMS, "nothing.here")).toBe("nothing.here");
  });
});
