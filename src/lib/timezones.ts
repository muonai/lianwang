// Time zones a chapter or an event can be in: any zone the language runtime knows.
// An event's time is always shown as local time at the event, with the zone named,
// because that is the time people will turn up at.

const ALL: string[] = ["UTC", ...Intl.supportedValuesOf("timeZone")];

// The fallback for a chapter that never chose a zone. Every chapter created from the console has one.
export const DEFAULT_TIME_ZONE = "America/Los_Angeles";

/** Any name the runtime can keep time in, including older names the list above leaves out ("Asia/Kolkata" beside "Asia/Calcutta"). */
export function isTimeZone(v: unknown): v is string {
  if (typeof v !== "string" || !/^[A-Za-z][A-Za-z0-9_+\-/]{1,60}$/.test(v)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: v });
    return true;
  } catch {
    return false;
  }
}

export function timeZoneOr(value: unknown, fallback: string = DEFAULT_TIME_ZONE): string {
  return isTimeZone(value) ? value : fallback;
}

/** The zone's everyday name in a language: "Pacific Time", "印度时间". The language itself supplies it. */
export function zoneName(id: string, locale: string): string {
  if (id === "UTC") return "UTC";
  return new Intl.DateTimeFormat(locale, { timeZone: id, timeZoneName: "longGeneric" }).formatToParts(new Date(0)).find((p) => p.type === "timeZoneName")?.value ?? id;
}

/** Every zone for a picker, the ones given first: "Los Angeles · Pacific Time". */
export function zoneOptions(locale: string, first: string[] = []): { id: string; label: string }[] {
  const lead = [...new Set(first.filter(isTimeZone))];
  return [...lead, ...ALL.filter((z) => !lead.includes(z))].map((id) => ({ id, label: id === "UTC" ? "UTC" : `${id.split("/").pop()!.replace(/_/g, " ")} · ${zoneName(id, locale)}` }));
}

/** Wall-clock time in a zone, in the shape a datetime-local input wants. */
export function wallClock(d: Date, zone: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "short" }).format(d).replace(" ", "T");
}
