import { msg } from "@/i18n/core";
// Time zones a chapter or an event can be in. A short list people recognise,
// not the full database. An event's time is always shown as local time at the
// event, with the zone named, because that is the time people will turn up at.
export const TIME_ZONES = [
  { id: "America/Los_Angeles", label: msg("太平洋时间（旧金山、洛杉矶、西雅图、温哥华）"), short: msg("太平洋时间") },
  { id: "America/Denver", label: msg("山地时间（丹佛、盐湖城）"), short: msg("山地时间") },
  { id: "America/Chicago", label: msg("中部时间（芝加哥、休斯敦、达拉斯）"), short: msg("中部时间") },
  { id: "America/New_York", label: msg("东部时间（纽约、波士顿、华盛顿、多伦多）"), short: msg("东部时间") },
  { id: "Pacific/Honolulu", label: msg("夏威夷时间"), short: msg("夏威夷时间") },
  { id: "Europe/London", label: msg("伦敦时间"), short: msg("伦敦时间") },
  { id: "Europe/Paris", label: msg("中欧时间（巴黎、柏林、阿姆斯特丹）"), short: msg("中欧时间") },
  { id: "Asia/Shanghai", label: msg("北京时间"), short: msg("北京时间") },
  { id: "Asia/Tokyo", label: msg("东京时间"), short: msg("东京时间") },
  { id: "Asia/Singapore", label: msg("新加坡时间"), short: msg("新加坡时间") },
  { id: "Australia/Sydney", label: msg("悉尼时间"), short: msg("悉尼时间") },
] as const;

export const DEFAULT_TIME_ZONE = "America/Los_Angeles";

export function timeZoneOr(value: unknown, fallback: string = DEFAULT_TIME_ZONE): string {
  return TIME_ZONES.some((z) => z.id === value) ? (value as string) : fallback;
}

/** The zone's short name as a translation key. */
export const zoneName = (id: string) => TIME_ZONES.find((z) => z.id === id)?.short ?? id;

/** Wall-clock time in a zone, in the shape a datetime-local input wants. */
export function wallClock(d: Date, zone: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "short" }).format(d).replace(" ", "T");
}
