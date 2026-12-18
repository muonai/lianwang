import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

export const PORT = Number(process.env.E2E_PORT ?? 3100);
export const site = (name: "bay" | "med" | "global" | string, path = "/") => `http://${name}.localhost:${PORT}${path}`;

type Mail = { to: string; subject: string; text: string; at: string };

export function outbox(): Mail[] {
  const file = join(process.cwd(), ".data", "outbox.jsonl");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Mail);
}

/** The newest message to `to` among those written after the first `skip` messages. */
export function lastMail(to: string, skip: number): Mail | undefined {
  return outbox().slice(skip).filter((m) => m.to === to).at(-1);
}

/** How many messages exist now. Take this before an action, then read what the action sent. */
export const mark = () => outbox().length;

/** Waits for the sign-in code emailed to `email` after the mark and returns it. */
export async function codeFor(email: string, skip: number): Promise<string> {
  let code = "";
  await expect.poll(() => (code = lastMail(email, skip)?.subject.match(/\d{6}/)?.[0] ?? ""), { timeout: 10_000 }).toMatch(/^\d{6}$/);
  return code;
}

/** Types an email, reads the code from the local outbox, and submits it. Works on /signin and /join pages. */
export async function verifyEmail(page: Page, email: string) {
  const skip = mark();
  await page.getByLabel("邮箱").fill(email);
  await page.getByRole("button", { name: "发送验证码" }).click();
  await page.getByLabel("验证码").fill(await codeFor(email, skip));
  await page.getByLabel("验证码").press("Enter");
}

const contexts = new Map<string, BrowserContext>();

/** A signed-in browser context for (person, site). Cookies are per site locally, so each pair signs in once. */
export async function signedIn(browser: Browser, name: string, email: string): Promise<Page> {
  const key = `${name}:${email}`;
  let ctx = contexts.get(key);
  if (!ctx) {
    ctx = await browser.newContext({ locale: "zh-CN" });
    contexts.set(key, ctx);
    const page = await ctx.newPage();
    await page.goto(site(name, "/signin"));
    await verifyEmail(page, email);
    await expect(page).toHaveURL(new RegExp(`:${PORT}/community(\\?|$)`));
    return page;
  }
  return ctx.newPage();
}
