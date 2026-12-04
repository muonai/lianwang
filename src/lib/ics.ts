// A calendar file for one event, so "add to calendar" works on any phone.
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

export function eventIcs(e: { id: string; title: string; starts_at: Date; location: string; summary: string }, url: string): Response {
  const end = new Date(e.starts_at.getTime() + 2 * 3600 * 1000);
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//lianwang//ZH", "BEGIN:VEVENT",
    `UID:${e.id}@lianwang`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(e.starts_at)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`, e.location ? `LOCATION:${esc(e.location)}` : "", `DESCRIPTION:${esc(`${e.summary}\n${url}`.trim())}`, `URL:${url}`,
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).join("\r\n");
  return new Response(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="event.ics"`, "Cache-Control": "no-store" },
  });
}

export const mapUrl = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
