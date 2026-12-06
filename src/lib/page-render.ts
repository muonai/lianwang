// Fills in the two live lists a page can ask for, before the page goes into its frame:
//   <site-events limit="3"></site-events>   upcoming public events
//   <site-news limit="3"></site-news>       latest news
import { tr, locale } from "@/i18n";
import { listEvents, listPosts } from "./site";
import { eventDate } from "./community";
import { escapeHtml as e } from "./page-html";

const PLACEHOLDER = /<site-(events|news)\b([^>]*)>(?:\s*<\/site-\1>)?/gi;

export const hasPlaceholder = (html: string, kind: "events" | "news") => new RegExp(`<site-${kind}\\b`, "i").test(html);

async function eventsHtml(chapterId: string, limit: number): Promise<string> {
  const events = await listEvents(chapterId, limit);
  if (events.length === 0) return `<p class="muted">${e(tr("site.no_events_yet"))}</p>`;
  return `<ul class="list" data-testid="site-events">${events.map((ev) => `<li class="card">
<a href="/events/${ev.id}"><strong>${e(ev.title)}</strong></a>
<div class="muted">${e(eventDate(ev.starts_at, ev.timezone).full)}${ev.location ? ` · ${e(ev.location)}` : ""}</div>
${ev.summary ? `<div>${e(ev.summary)}</div>` : ""}
${ev.luma_url ? `<p><a class="button" href="${e(ev.luma_url)}" target="_blank" rel="noopener noreferrer">${e(tr("site.register"))}</a></p>` : ""}</li>`).join("")}</ul>`;
}

/** A news item opens on this site. Only one with no body of its own goes straight to where it was first published. */
const link = (p: { id: string; external_url: string | null; has_body?: boolean }) => (p.external_url && !p.has_body ? p.external_url : `/news/${p.id}`);

async function newsHtml(chapterId: string, limit: number): Promise<string> {
  const posts = await listPosts(chapterId, limit);
  if (posts.length === 0) return `<p class="muted">${e(tr("site.no_news_yet"))}</p>`;
  const date = new Intl.DateTimeFormat(locale(), { dateStyle: "long", timeZone: "America/Los_Angeles" });
  return `<ul class="list" data-testid="site-news">${posts.map((p) => `<li class="card">
<a href="${e(link(p))}"${link(p).startsWith("/") ? "" : ' target="_blank" rel="noopener noreferrer"'}><strong>${e(p.title)}</strong></a>
<div class="muted">${e(date.format(p.published_at))}</div>
${p.summary ? `<div>${e(p.summary)}</div>` : ""}</li>`).join("")}</ul>`;
}

export async function fillPlaceholders(html: string, chapterId: string): Promise<string> {
  const found = [...html.matchAll(PLACEHOLDER)];
  if (found.length === 0) return html;
  const filled = await Promise.all(found.map((m) => {
    const limit = Math.min(Math.max(Number(/limit\s*=\s*["']?(\d+)/i.exec(m[2])?.[1]) || 5, 1), 50);
    return m[1].toLowerCase() === "events" ? eventsHtml(chapterId, limit) : newsHtml(chapterId, limit);
  }));
  let i = 0;
  return html.replace(PLACEHOLDER, () => filled[i++]);
}
