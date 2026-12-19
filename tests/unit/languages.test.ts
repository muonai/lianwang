import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { DEFAULT_TERMS, langOr, langs, previewText, setAddedLanguages, translate } from "@/i18n/core";
import { missingEntries, parseEntries, reviewLanguage } from "@/lib/languages";

const total = Object.keys(LOCALES.en.text).length;

describe("a language an installation adds", () => {
  it("is checked entry by entry: what passes is kept, the rest is named with its reason", () => {
    const review = reviewLanguage("fr", {
      "common.sign_in": "Se connecter",
      "community.replies": "{0, plural, =0 {Aucune réponse} one {# réponse} many {# de réponses} other {# réponses}}",
      "community.hello_named_with_one": "Bonjour à tous, je suis {0}.",
      "common.forum": "   ",
      "not.a.key": "x",
    });
    expect(review.codeProblem).toBeNull();
    expect(Object.keys(review.valid).sort()).toEqual(["common.sign_in", "community.replies"]);
    expect(review.problems).toEqual([{ key: "community.hello_named_with_one", problem: "leaves out {1}, which the English text has" }]);
    expect([review.unknown, review.total]).toEqual([1, total]);
  });

  it("refuses a code that is not a language, or one the platform already comes in", () => {
    expect(reviewLanguage("klingon!", { "common.sign_in": "x" }).codeProblem).toBe("not_a_language");
    expect(reviewLanguage("zh", { "common.sign_in": "x" }).codeProblem).toBe("built_in");
    expect(parseEntries("[1, 2]")).toBeNull();
    expect(parseEntries("not json")).toBeNull();
  });

  it("works for any language: its own plural rules, and English wherever it has no entry yet", () => {
    setAddedLanguages([
      { code: "ja", name: "日本語", entries: { "common.sign_in": "ログイン", "community.replies": "{0, plural, other {返信 # 件}}", "term.member": "メンバー" } },
      { code: "ru", name: "Русский", entries: { "community.replies": "{0, plural, one {# ответ} few {# ответа} many {# ответов} other {# ответа}}" } },
    ]);
    expect(langs().map((l) => l.id)).toEqual(["en", "zh", "ja", "ru"]);
    expect(langOr("ja")).toBe("ja");
    expect(translate("ja", DEFAULT_TERMS, "common.sign_in")).toBe("ログイン");
    expect(translate("ja", DEFAULT_TERMS, "community.replies", [3])).toBe("返信 3 件");
    expect([1, 3, 5, 21].map((n) => translate("ru", DEFAULT_TERMS, "community.replies", [n]))).toEqual(["1 ответ", "3 ответа", "5 ответов", "21 ответ"]);
    expect(translate("ja", DEFAULT_TERMS, "common.forum")).toBe(translate("en", DEFAULT_TERMS, "common.forum"));
    expect(Object.keys(missingEntries("ja")).length).toBe(total - 3);
    expect(previewText({ code: "fr", name: "Français", entries: { "common.sign_in": "Se connecter" } }, "common.sign_in")).toBe("Se connecter");
    setAddedLanguages([]);
    expect(langOr("ja")).toBe("en");
  });
});
