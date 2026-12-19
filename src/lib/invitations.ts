import { msg } from "@/i18n/core";
import type { Tx } from "./db";
import { hashToken, newToken } from "./crypto";

export const PERSONAL_MAX_USES = 20;
export const PERSONAL_DAYS = 14;
export const EMAIL_INVITE_DAYS = 30;

export type Invitation = {
  id: string;
  chapter_id: string;
  created_by: string | null;
  email: string | null;
  note: string | null;
  grant_role: "member" | "admin";
  max_uses: number;
  used_count: number;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
};

export type InvitationState = "valid" | "revoked" | "expired" | "used_up";

export function invitationState(
  inv: Pick<Invitation, "max_uses" | "used_count" | "expires_at" | "revoked_at">,
  now: Date = new Date(),
): InvitationState {
  if (inv.revoked_at) return "revoked";
  if (inv.expires_at.getTime() <= now.getTime()) return "expired";
  if (inv.used_count >= inv.max_uses) return "used_up";
  return "valid";
}

export const STATE_LABEL: Record<InvitationState, string> = {
  valid: msg("invite.valid"),
  revoked: msg("invite.revoked"),
  expired: msg("invite.expired"),
  used_up: msg("invite.used_up"),
};

/** Creates an invitation and returns the secret token. The token is shown once and never stored. */
export async function createInvitation(
  tx: Tx,
  input: { chapterId: string; createdBy: string; email?: string | null; note?: string | null; role?: "member" | "admin"; maxUses: number; days: number },
): Promise<{ id: string; token: string }> {
  const token = newToken(18);
  const [row] = await tx<{ id: string }[]>`
    insert into invitations (chapter_id, token_hash, created_by, email, note, grant_role, max_uses, expires_at)
    values (${input.chapterId}, ${hashToken(token)}, ${input.createdBy}, ${input.email ?? null}, ${input.note ?? null},
            ${input.role ?? "member"}, ${input.maxUses}, now() + ${`${input.days} days`}::interval)
    returning id`;
  return { id: row.id, token };
}

export async function findInvitation(tx: Tx, token: string): Promise<Invitation | null> {
  const [row] = await tx<Invitation[]>`
    select id, chapter_id, created_by, email, note, grant_role, max_uses, used_count, expires_at, revoked_at, created_at
    from invitations where token_hash = ${hashToken(token)}`;
  return row ?? null;
}

/**
 * Stands in for the secret token in /join/<token> when the person did not come by their link:
 * someone invited by email address who simply signed in. Their verified address is the proof.
 */
export const BY_EMAIL = "invited-by-email";

/** The newest usable invitation addressed to this email in this chapter. Runs inside the chapter's context. */
export async function invitationForEmail(tx: Tx, chapterId: string, email: string): Promise<Invitation | null> {
  const [row] = await tx<Invitation[]>`
    select id, chapter_id, created_by, email, note, grant_role, max_uses, used_count, expires_at, revoked_at, created_at
    from invitations
    where chapter_id = ${chapterId} and lower(email) = lower(${email}) and revoked_at is null and expires_at > now() and used_count < max_uses
    order by created_at desc limit 1`;
  return row ?? null;
}

/** The invitation a join page or action is about: by its token, or for a signed-in email address. */
export function invitationFor(tx: Tx, token: string, chapterId: string, email: string | null | undefined): Promise<Invitation | null> {
  if (token === BY_EMAIL) return email ? invitationForEmail(tx, chapterId, email) : Promise.resolve(null);
  return findInvitation(tx, token);
}

