// Turns a pasted list in any shape into names and email addresses.
// Plain rules are enough here, so no AI model is involved.
export type Invitee = { name: string; email: string };

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function parseInviteList(text: string): Invitee[] {
  const seen = new Set<string>();
  const out: Invitee[] = [];
  for (const line of text.split(/[\n;；]+/)) {
    const emails = line.match(EMAIL_RE);
    if (!emails) continue;
    const rest = line.replace(EMAIL_RE, " ").replace(/[<>()（）"'“”,，\t|:：]+/g, " ").replace(/\s+/g, " ").trim();
    emails.forEach((raw, i) => {
      const email = raw.toLowerCase();
      if (seen.has(email)) return;
      seen.add(email);
      out.push({ email, name: i === 0 && emails.length === 1 ? rest.slice(0, 60) : "" });
    });
  }
  return out;
}
