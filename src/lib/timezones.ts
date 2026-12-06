import { msg } from "@/i18n/core";
// Time zones a chapter or an event can be in. A short list people recognise,
// not the full database. An event's time is always shown as local time at the
// event, with the zone named, because that is the time people will turn up at.
export const TIME_ZONES = [
  { id: "America/Los_Angeles", label: msg("time.pacific_time_san_francisco_los_angeles"), short: msg("time.pacific_time") },
  { id: "America/Denver", label: msg("time.mountain_time_denver_salt_lake_city"), short: msg("time.mountain_time") },
  { id: "America/Chicago", label: msg("time.central_time_chicago_houston_dallas"), short: msg("time.central_time") },
  { id: "America/New_York", label: msg("time.eastern_time_new_york_boston_washington"), short: msg("time.eastern_time") },
  { id: "Pacific/Honolulu", label: msg("time.hawaii_time"), short: msg("time.hawaii_time") },
  { id: "Europe/London", label: msg("time.london_time"), short: msg("time.london_time") },
  { id: "Europe/Paris", label: msg("time.central_european_time_paris_berlin_amsterdam"), short: msg("time.central_european_time") },
  { id: "Asia/Shanghai", label: msg("time.beijing_time"), short: msg("time.beijing_time") },
  { id: "Asia/Tokyo", label: msg("time.tokyo_time"), short: msg("time.tokyo_time") },
  { id: "Asia/Singapore", label: msg("time.singapore_time"), short: msg("time.singapore_time") },
  { id: "Australia/Sydney", label: msg("time.sydney_time"), short: msg("time.sydney_time") },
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
