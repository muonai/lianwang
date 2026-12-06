// Sends email. Locally (EMAIL_DRIVER=dev) messages are appended to
// .data/outbox.jsonl and printed, so nothing outside the laptop is needed.
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export type Email = { to: string; subject: string; text: string };

export async function sendEmail(msg: Email): Promise<void> {
  const driver = process.env.EMAIL_DRIVER ?? "dev";
  if (driver === "dev") {
    const dir = join(process.cwd(), ".data");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "outbox.jsonl"), JSON.stringify({ ...msg, at: new Date().toISOString() }) + "\n");
    console.log(`[email] to=${msg.to} subject=${msg.subject}\n${msg.text}\n`);
    return;
  }
  if (driver === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text }),
    });
    if (!res.ok) throw new Error(`email send failed: ${res.status} ${await res.text()}`);
    return;
  }
  throw new Error(`unknown EMAIL_DRIVER: ${driver}`);
}
