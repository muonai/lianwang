import { describe, expect, it } from "vitest";
import { frameDocument, inspectPage, needsReview, splitPage } from "@/lib/page-html";
import { pagePrompt, reviewPrompt } from "@/lib/page-prompt";
import { templatePages } from "@/lib/templates";
import { slugSchema } from "@/lib/slugs";
import { DEFAULT_TERMS, translate, type Tr } from "@/i18n/core";

const plain: Tr = (k, a) => translate("zh", DEFAULT_TERMS, k, a);

describe("pages as HTML", () => {
  it("reports scripts, outside content, outside pictures and forms; plain pages are clean", () => {
    const clean = inspectPage('<section class="center"><h2>你好</h2><img src="/files/a.png"><a href="https://example.org/x">链接</a></section>');
    expect(clean).toEqual({ scripts: 0, loads: [], outsidePictures: 0, forms: 0 });
    expect(needsReview(clean)).toBe(false);

    const busy = inspectPage(`
      <script src="https://cdn.example.net/widget.js"></script><script>go()</script>
      <button onclick="go()">x</button><a href="javascript:go()">y</a>
      <iframe src="//calendar.example.com/embed"></iframe>
      <style>@import "https://fonts.example.com/a.css"; .x { background: url(https://img.example.com/b.png) }</style>
      <img src="https://old.example.org/logo.png"><img src="https://bay.example.org/files/own.png">
      <form action="https://forms.example.com/f"></form>`, ["bay.example.org"]);
    expect(busy.scripts).toBe(4);
    expect(busy.loads).toEqual(["calendar.example.com", "cdn.example.net", "fonts.example.com", "img.example.com"]);
    expect(busy.outsidePictures).toBe(1); // the site's own address does not count
    expect(busy.forms).toBe(1);
    expect(needsReview(busy)).toBe(true);
  });

  it("wraps a page with the site's styles and colours, and opens its links in the whole window", () => {
    const doc = frameDocument("<p>正文</p><script>x()</script>", { lang: "zh", primaryColor: "#123456", accentColor: "red; } body { display:none" });
    expect(doc).toContain('<base target="_top">');
    expect(doc).toContain("--brand: #123456");
    expect(doc).toContain("--accent: #b8503c"); // a colour that is not a colour falls back
    expect(doc).toContain("<p>正文</p><script>x()</script>"); // the page itself is not altered
  });

  it("shows an embedded website in a frame of its own, between the parts of the page", () => {
    expect(splitPage("<p>只有正文</p>")).toEqual([{ html: "<p>只有正文</p>" }]);
    const parts = splitPage(`<style>.x{color:red}</style><p class="x">上</p>
<site-embed src="https://calendar.example.com/embed?a=1&amp;b=2" height="5000"></site-embed>
<p class="x">下</p><site-embed src="javascript:alert(1)"></site-embed><site-embed src="http://plain.example.com/"></site-embed>`);
    expect(parts).toHaveLength(3);
    expect(parts[1]).toEqual({ embed: "https://calendar.example.com/embed?a=1&b=2", height: 2000 }); // https only, height kept sensible
    // Both parts of the page carry its styles, since each is a frame of its own.
    for (const i of [0, 2]) expect((parts[i] as { html: string }).html).toContain(".x{color:red}");
    expect(inspectPage('<site-embed src="https://calendar.example.com/embed"></site-embed>').loads).toEqual(["calendar.example.com"]);
  });

  it("starts a new chapter with pages that ask for the live lists", () => {
    const quick = templatePages("quick", { name: "测试 <校友会>" });
    const standard = templatePages("standard", { name: "测试校友会" });
    expect(quick.pages).toHaveLength(1);
    expect(quick.pages[0].html).toContain("测试 &lt;校友会&gt;");
    expect(quick.pages[0].html).toContain("<site-events");
    // With no language given, starter pages are written in the default language, addresses included.
    expect(standard.pages.map((p) => p.slug)).toEqual(["", "council", "join-us", "donate"]);
    expect(templatePages("standard", { name: "测试校友会" }, plain).pages.map((p) => p.slug)).toEqual(["", "理事会成员", "加入我们", "捐助校友会"]);
    expect(standard.pages[0].html).toContain("<site-news");
    for (const p of [...quick.pages, ...standard.pages]) expect(needsReview(inspectPage(p.html))).toBe(false);
  });

  it("gives the assistant the page, the pictures, the styles and a request to explain risks", () => {
    const text = pagePrompt(plain, {
      siteName: "示例校友会", siteUrl: "https://bay.example.org", pageTitle: "简介", pageUrl: "https://bay.example.org/",
      primaryColor: "#123456", accentColor: "#654321", pictures: [{ url: "https://bay.example.org/files/a.png", name: "logo.png" }], html: "<p>现在的内容</p>",
    });
    for (const part of ["示例校友会", "<p>现在的内容</p>", "https://bay.example.org/files/a.png", "--brand: #123456", ".columns-2", "<site-events", "风险提醒", "我的要求"]) expect(text).toContain(part);
    const review = reviewPrompt(plain, { siteName: "示例校友会", pageTitle: "简介", pageUrl: "https://bay.example.org/", findings: { scripts: 2, loads: ["cdn.example.net"], outsidePictures: 0, forms: 0 }, html: "<script>x()</script>" });
    for (const part of ["脚本 2 处", "cdn.example.net", "<script>x()</script>", "沙盒"]) expect(review).toContain(part);
  });

  it("accepts page addresses in any language and refuses odd ones", () => {
    expect(slugSchema.safeParse("加入我们").success).toBe(true);
    expect(slugSchema.safeParse("a b").success).toBe(false);
    expect(slugSchema.safeParse("../x").success).toBe(false);
  });
});
