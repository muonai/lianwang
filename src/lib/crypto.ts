import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return s;
}

/** One-way hash for tokens and codes we store. Keyed, so a database leak alone is not enough. */
export function hashToken(value: string): string {
  return createHash("sha256").update(secret()).update(":").update(value).digest("hex");
}

export function newToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}

export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
