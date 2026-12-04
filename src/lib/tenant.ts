// Hostname -> chapter. Every request is for exactly one chapter (or the network home).
import { cache } from "react";
import { headers } from "next/headers";
import { db } from "./db";
import { cached, invalidate } from "./cache";
import type { Chapter } from "./types";

export function normalizeHost(raw: string | null | undefined): string {
  return (raw ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

export async function chapterForHost(host: string): Promise<Chapter | null> {
  if (!host) return null;
  return cached(`host:${host}`, 60_000, async () => {
    const rows = await db()<Chapter[]>`
      select c.id, c.slug, c.name, c.kind, c.template, c.settings, c.status
      from chapter_hosts h join chapters c on c.id = h.chapter_id
      where h.host = ${host} and c.status = 'active'`;
    return rows[0] ?? null;
  });
}

export function invalidateHosts() {
  invalidate("host:");
  invalidate("chapters:");
}

export const getHost = cache(async (): Promise<string> => {
  // Next.js sets x-forwarded-host to the address the visitor used. When it
  // renders the target of a redirect itself, "host" is its own internal address,
  // so the forwarded value is the one to read. A visitor who forges this header
  // only changes which public site they are shown; it grants nothing.
  const h = await headers();
  return normalizeHost(h.get("x-forwarded-host")?.split(",")[0] ?? h.get("host"));
});

/** The chapter this request is for, or null when the hostname is unknown. */
export const getChapter = cache(async (): Promise<Chapter | null> => chapterForHost(await getHost()));

export async function listChapters(): Promise<(Chapter & { host: string | null })[]> {
  return cached("chapters:all", 60_000, async () => {
    return db()<(Chapter & { host: string | null })[]>`
      select c.id, c.slug, c.name, c.kind, c.template, c.settings, c.status,
             (select h.host from chapter_hosts h where h.chapter_id = c.id
              order by h.is_primary desc, h.host limit 1) as host
      from chapters c where c.status = 'active' order by c.kind desc, c.created_at`;
  });
}

/** Absolute URL on a chapter's own address, for links in emails and across sites. */
export function urlOn(host: string, path = "/"): string {
  const scheme = process.env.BASE_URL_SCHEME ?? "https";
  const port = process.env.PUBLIC_PORT && !["80", "443", ""].includes(process.env.PUBLIC_PORT) ? `:${process.env.PUBLIC_PORT}` : "";
  return `${scheme}://${host}${port}${path}`;
}

/**
 * The address to use for a chapter in links. Several hosts can point at one
 * chapter (local, staging, production); prefer the one that shares a parent
 * domain with the host the visitor is on now.
 */
export async function hostForChapter(chapterId: string, currentHost: string): Promise<string | null> {
  const rows = await cached(`chapters:hosts:${chapterId}`, 60_000, async () =>
    db()<{ host: string; is_primary: boolean }[]>`
      select host, is_primary from chapter_hosts where chapter_id = ${chapterId} order by is_primary desc, host`,
  );
  if (rows.length === 0) return null;
  const parent = currentHost.split(".").slice(-2).join(".");
  const tld = currentHost.split(".").slice(-1)[0];
  const stg = currentHost.startsWith("stg-");
  return (
    rows.find((r) => r.host.endsWith(parent) && r.host.startsWith("stg-") === stg)?.host ??
    rows.find((r) => r.host.endsWith(tld) && r.host.startsWith("stg-") === stg)?.host ??
    rows[0].host
  );
}
