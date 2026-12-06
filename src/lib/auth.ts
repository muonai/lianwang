import { getTr } from "@/i18n/server";
// Sign-in by a six-digit code sent to email. No passwords.
// A session is a verified email address. It gains a person once that email has
// a profile, which happens when an invitation is accepted.
import { cache } from "react";
import { cookies } from "next/headers";
import { db, withContext } from "./db";
import { hashToken, newCode, newToken, safeEqual } from "./crypto";
import { sendEmail } from "./email";
import { getChapter } from "./tenant";
import { getSiteLanguage } from "./language";
import { ANONYMOUS, type Viewer } from "./access";
import type { Chapter, Person, Role } from "./types";

const COOKIE = "__session";
// Signed in for 90 days, renewed whenever the person visits (the cookie is renewed in src/proxy.ts).
const SESSION_DAYS = 90;
export const CODE_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 5;

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254 ? email : null;
}

export async function requestCode(rawEmail: string, siteName: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const tr = await getTr();
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, error: tr("signin.enter_a_valid_email_address") };
  const sql = db();
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from verifications where email = ${email} and created_at > now() - interval '1 hour'`;
  if (n >= MAX_CODES_PER_HOUR) return { ok: false, error: tr("signin.too_many_codes_requested_try_again_in") };
  const code = newCode();
  await sql`insert into verifications (email, code_hash, expires_at)
            values (${email}, ${hashToken(`${email}:${code}`)}, now() + ${`${CODE_MINUTES} minutes`}::interval)`;
  await sendEmail({
    to: email,
    subject: tr("signin.sign_in_code", [siteName, code]),
    text: tr("signin.your_code_is_it_is_valid_for", [code, CODE_MINUTES]),
  });
  return { ok: true };
}

export async function verifyCode(rawEmail: string, rawCode: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const tr = await getTr();
  const email = normalizeEmail(rawEmail);
  const code = rawCode.replace(/\D/g, "");
  if (!email || code.length !== 6) return { ok: false, error: tr("signin.that_code_is_not_right") };
  const sql = db();
  const [v] = await sql<{ id: string; code_hash: string; attempts: number }[]>`
    select id, code_hash, attempts from verifications
    where email = ${email} and consumed_at is null and expires_at > now()
    order by created_at desc limit 1`;
  if (!v) return { ok: false, error: tr("signin.that_code_has_expired_request_a_new") };
  if (v.attempts >= MAX_ATTEMPTS) return { ok: false, error: tr("signin.too_many_attempts_request_a_new_code") };
  if (!safeEqual(v.code_hash, hashToken(`${email}:${code}`))) {
    await sql`update verifications set attempts = attempts + 1 where id = ${v.id}`;
    return { ok: false, error: tr("signin.that_code_is_not_right") };
  }
  await sql`update verifications set consumed_at = now() where id = ${v.id}`;
  const [person] = await sql<{ id: string }[]>`select id from persons where email = ${email}`;
  const token = newToken(32);
  await sql`insert into sessions (token_hash, email, person_id, expires_at)
            values (${hashToken(token)}, ${email}, ${person?.id ?? null}, now() + ${`${SESSION_DAYS} days`}::interval)`;
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.BASE_URL_SCHEME === "https",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  });
  return { ok: true };
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db()`delete from sessions where token_hash = ${hashToken(token)}`;
  jar.set(COOKIE, "", { path: "/", maxAge: 0, ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}) });
}

export type Session = { id: string; email: string; person: Person | null };

export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const sql = db();
  const [s] = await sql<{ id: string; email: string; person_id: string | null; stale: boolean }[]>`
    select id, email, person_id, expires_at < now() + ${`${SESSION_DAYS - 1} days`}::interval as stale
    from sessions where token_hash = ${hashToken(token)} and expires_at > now()`;
  if (!s) return null;
  // At most one write a day per session.
  if (s.stale) await sql`update sessions set expires_at = now() + ${`${SESSION_DAYS} days`}::interval where id = ${s.id}`;
  let personId = s.person_id;
  if (!personId) {
    // The email may have gained a profile since this session was created.
    const [p] = await sql<{ id: string }[]>`select id from persons where email = ${s.email}`;
    if (p) {
      personId = p.id;
      await sql`update sessions set person_id = ${p.id} where id = ${s.id}`;
    }
  }
  if (!personId) return { id: s.id, email: s.email, person: null };
  const [person] = await sql<Person[]>`
    select id, email, name, admission_year, major, link_url, wechat_id, notify_replies, hidden_chapters, tags, intro_md from persons where id = ${personId}`;
  return { id: s.id, email: s.email, person: person ?? null };
});

export type RequestContext = {
  chapter: Chapter;
  session: Session | null;
  viewer: Viewer;
  /** Chapters the signed-in person belongs to. */
  memberships: { chapter_id: string; role: Role; status: "active" | "pending" | "removed" }[];
};

/** Everything a page needs to know about who is asking and for which chapter. */
export const getContext = cache(async (): Promise<RequestContext | null> => {
  const chapter = await getChapter();
  await getSiteLanguage(); // sets the language for everything rendered after this
  if (!chapter) return null;
  const session = await getSession();
  const person = session?.person ?? null;
  if (!person) return { chapter, session, viewer: ANONYMOUS, memberships: [] };
  const memberships = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<{ chapter_id: string; role: Role; status: "active" | "pending" | "removed"; muted: boolean }[]>`
      select chapter_id, role, status, muted_at is not null as muted from memberships where person_id = ${person.id}`,
  );
  const [admin] = await db()`select 1 from platform_admins where person_id = ${person.id}`;
  const here = memberships.find((m) => m.chapter_id === chapter.id) ?? null;
  const viewer: Viewer = {
    personId: person.id,
    isPlatformAdmin: Boolean(admin),
    membership: here ? { role: here.role, status: here.status, muted: here.muted } : null,
    isActiveMemberAnywhere: memberships.some((m) => m.status === "active"),
  };
  return { chapter, session, viewer, memberships: [...memberships] };
});
