"use client";
import { useLocale, useTr } from "@/i18n/client";
import { useEffect, useState } from "react";

/**
 * For someone in a different time zone from the event: the same moment in their
 * own time. Shows nothing when their clock already matches the event's.
 */
export function LocalTime({ iso, zone }: { iso: string; zone: string }) {
  const tr = useTr();
  const locale = useLocale();
  const [text, setText] = useState("");
  useEffect(() => {
    const d = new Date(iso);
    const fmt = (timeZone?: string) => new Intl.DateTimeFormat(locale, { timeZone, month: "long", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
    const mine = fmt();
    setText(mine === fmt(zone) ? "" : mine);
  }, [iso, zone, locale]);
  return text ? <span data-testid="local-time">{tr("ui.your_local_time_is", [text])}</span> : null;
}
