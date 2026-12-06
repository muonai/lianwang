// Every language the interface comes in. To add one: copy en.json to <code>.json,
// translate the values, and add a line here. `npm run check` fails until the new file
// has exactly the keys of en.json.
import en from "./en.json";
import zh from "./zh.json";

export const LOCALES = {
  en: { label: "English", locale: "en-US", text: en as Record<string, string> },
  zh: { label: "中文", locale: "zh-CN", text: zh as Record<string, string> },
} as const;

/** The language of a new installation, and the one a missing translation falls back to. */
export const DEFAULT_LANG = "en";
