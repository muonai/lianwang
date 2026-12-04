import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getContext, type RequestContext } from "./auth";
import { can, type Action } from "./access";

/** The request context, or a 404 when the hostname is not a known site. */
export async function requireSite(): Promise<RequestContext> {
  const ctx = await getContext();
  if (!ctx) notFound();
  return ctx;
}

/** Requires a signed-in person with a profile; sends others to sign in. */
export async function requirePerson(next: string) {
  const ctx = await requireSite();
  const person = ctx.session?.person;
  if (!person) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return { ...ctx, person };
}

/** Requires permission for an action. Signed-out visitors go to sign in; others get a 404. */
export async function requireCan(action: Action, next: string) {
  const ctx = await requirePerson(next);
  if (!can(ctx.viewer, action)) notFound();
  return ctx;
}

/** The path and query the visitor asked for (set by src/proxy.ts), safe to use as a return address. */
export async function currentPath(fallback = "/"): Promise<string> {
  return safeNext((await headers()).get("x-pathname"), fallback);
}

export function withQuery(path: string, params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}${path.includes("?") ? "&" : "?"}${s}` : path;
}

/** Only allow redirects back to a path on this site. */
export function safeNext(raw: string | undefined | null, fallback = "/"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  return raw;
}
