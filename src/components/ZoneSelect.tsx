import { locale } from "@/i18n";
import { listChapters } from "@/lib/tenant";
import { zoneOptions } from "@/lib/timezones";

/** A time zone picker: the zones this installation's chapters are in come first, then every zone. */
export async function ZoneSelect({ defaultValue, id = "timezone" }: { defaultValue: string; id?: string }) {
  const inUse = (await listChapters()).map((c) => c.settings.timezone).filter((z): z is string => Boolean(z));
  return (
    <select id={id} name="timezone" className="select" defaultValue={defaultValue}>
      {zoneOptions(locale(), [defaultValue, ...inUse]).map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}
    </select>
  );
}
