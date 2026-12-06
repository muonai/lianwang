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
    tr("prompt.please_help_me_turn_some_event_information", [p.chapterName]),
    tr("prompt.output_one_json_code_block_only_the", [TIME_ZONES.map((z) => z.id).join(", ")]),
    tr("prompt.for_reference_today_is_and_our_usual", [p.today, p.zone]),
    tr("prompt.the_event_paste_the_announcement_from_your"),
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
