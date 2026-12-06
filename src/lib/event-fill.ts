// Filling the event form from what a member's own AI assistant wrote. The member
// gives the assistant whatever they have (a chat announcement, a flyer's text); the
// assistant returns one small JSON object; this file reads it. Nothing is saved
// until the member has looked the form over and pressed publish.
// No server-only imports: it runs in the browser.
import type { Tr } from "@/i18n/core";
import { TIME_ZONES } from "./timezones";

export type EventFields = { title: string; starts_at: string; timezone: string; location: string; summary: string; details_md: string; luma_url: string };

export function eventPrompt(tr: Tr, p: { chapterName: string; zone: string; today: string }): string {
  return [
    tr("请帮我把一段活动信息整理成表单要用的格式。我会把你的回复粘贴到 {0} 的“发起活动”表单里。", [p.chapterName]),
    tr("【只输出一个 JSON 代码块】字段如下，不知道的留空字符串，不要编造：\n- title：活动名称，尽量简短\n- start：开始时间，活动所在地的当地时间，格式 YYYY-MM-DDTHH:MM（24 小时制）\n- timezone：活动所在地的时区，只能是这些之一：{0}；拿不准就留空\n- location：地点或地址；线上活动写“线上”\n- summary：一句话介绍，50 字以内\n- details：其余细节，用 Markdown（日程、要带什么、怎么拼车、费用等）\n- signup_url：报名链接，没有就留空", [TIME_ZONES.map((z) => z.id).join("、")]),
    tr("【参考】今天是 {0}，我们默认的时区是 {1}。“下周六”这样的说法请换算成具体日期；如果原文没有写清日期或时间，请先问我，不要猜。", [p.today, p.zone]),
    tr("【活动信息】\n（在这里粘贴群里的通知、海报上的文字，或者直接用几句话说明。）"),
  ].join("\n\n");
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Reads the assistant's reply. Returns null when it holds no usable JSON object. */
export function parseEventFill(reply: string): EventFields | null {
  const from = reply.indexOf("{");
  const to = reply.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(reply.slice(from, to + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const start = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(text(data.start, 40));
  const zone = text(data.timezone, 60);
  const url = text(data.signup_url, 600);
  const fields: EventFields = {
    title: text(data.title, 120),
    starts_at: start ? `${start[1]}T${start[2]}` : "",
    timezone: TIME_ZONES.some((z) => z.id === zone) ? zone : "",
    location: text(data.location, 200),
    summary: text(data.summary, 500),
    details_md: text(data.details, 10000),
    luma_url: /^https?:\/\/[^\s]+$/i.test(url) ? url : "",
  };
  return fields.title || fields.starts_at || fields.details_md ? fields : null;
}
