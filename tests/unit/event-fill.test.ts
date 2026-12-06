import { describe, expect, it } from "vitest";
import { eventPrompt, parseEventFill } from "@/lib/event-fill";
import { pagePrompt } from "@/lib/page-prompt";
import type { Tr } from "@/i18n/core";

const plain: Tr = (k, a = []) => k.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)] ?? ""));

describe("filling the event form from an assistant's reply", () => {
  it("reads the JSON object out of a chatty reply", () => {
    const reply = '好的，整理如下：\n```json\n{"title": "周六 Mission Peak 爬山", "start": "2027-03-06 08:30", "timezone": "America/Los_Angeles", "location": "Stanford Ave 停车场", "summary": "来回约 10 公里。", "details": "- 带 2 升水\\n- 需要拼车的回复", "signup_url": "https://lu.ma/peak"}\n```\n需要我再调整吗？';
    expect(parseEventFill(reply)).toEqual({
      title: "周六 Mission Peak 爬山", starts_at: "2027-03-06T08:30", timezone: "America/Los_Angeles", location: "Stanford Ave 停车场",
      summary: "来回约 10 公里。", details_md: "- 带 2 升水\n- 需要拼车的回复", luma_url: "https://lu.ma/peak",
    });
  });

  it("drops what it cannot trust and refuses a reply with nothing in it", () => {
    const odd = parseEventFill('{"title": "聚餐", "start": "下周六晚上", "timezone": "Mars/Olympus", "signup_url": "javascript:alert(1)", "location": 7}');
    expect(odd).toMatchObject({ title: "聚餐", starts_at: "", timezone: "", luma_url: "", location: "" });
    expect(parseEventFill("抱歉，我需要更多信息。")).toBeNull();
    expect(parseEventFill('{"title": ""}')).toBeNull();
    expect(parseEventFill("{ not json }")).toBeNull();
    expect(parseEventFill('["a"]')).toBeNull();
  });

  it("tells the assistant the date, the zone, the allowed zones, and not to guess", () => {
    const text = eventPrompt(plain, { chapterName: "示例校友会", zone: "America/New_York", today: "2027年3月1日星期一" });
    for (const part of ["示例校友会", "2027年3月1日星期一", "America/New_York", "America/Los_Angeles", "YYYY-MM-DDTHH:MM", "不要编造", "不要猜"]) expect(text).toContain(part);
  });

  it("asks for a title and a summary when the page is a news item", () => {
    const base = { siteName: "示例校友会", siteUrl: "https://bay.example.org", pageTitle: "新春联欢回顾", pageUrl: "https://bay.example.org/news/1", primaryColor: "#123456", accentColor: "#654321", pictures: [], html: "" };
    expect(pagePrompt(plain, { ...base, news: true })).toContain("这是一篇新闻");
    expect(pagePrompt(plain, base)).not.toContain("这是一篇新闻");
  });
});
