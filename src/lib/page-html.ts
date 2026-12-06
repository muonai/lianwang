// A public page is whatever HTML its admin pasted in: markup, styles and scripts.
// It is never trusted. The site shows it inside a sandboxed frame (PageFrame), so
// its scripts run without the visitor's sign-in and cannot reach the site itself.
// Nothing here cleans the HTML; the frame is the boundary.
//
// This file has no server-only imports: the editor's preview uses it in the browser.

/** The styles every page starts with. Also given to the admin's AI assistant, so its preview matches. */
export const PAGE_CSS = `
:root { --brand: #1f5a2e; --accent: #b8503c; --ink: #1f2328; --muted: #5f6670; --line: #e2dfd8; --card: #ffffff; }
* { box-sizing: border-box; }
html { font: 16px/1.7 -apple-system, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif; color: var(--ink); }
body { margin: 0; overflow-wrap: break-word; }
img, video, iframe { max-width: 100%; }
img { height: auto; }
h1, h2, h3 { color: var(--brand); line-height: 1.3; margin: 1.6em 0 0.6em; }
h1 { font-size: 1.9rem; } h2 { font-size: 1.4rem; } h3 { font-size: 1.15rem; }
body > :first-child, section > :first-child { margin-top: 0; }
p { margin: 0.8em 0; }
a { color: var(--brand); }
section { margin: 2.5rem 0; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--line); }
.center { text-align: center; }
.center img { display: block; margin-left: auto; margin-right: auto; }
.narrow { max-width: 46rem; margin-left: auto; margin-right: auto; }
.lead { font-size: 1.15rem; }
.muted { color: var(--muted); }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 0.75rem; padding: 1rem; }
.banner { background: var(--brand); color: #fff; border-radius: 0.75rem; padding: 2.5rem 1.5rem; }
.banner h1, .banner h2, .banner a { color: #fff; margin-top: 0; }
.button { display: inline-block; background: var(--brand); color: #fff; padding: 0.55rem 1.1rem; border-radius: 0.5rem; text-decoration: none; font-weight: 600; }
.photo { display: block; margin: 0 auto; width: auto; max-height: 28rem; border-radius: 0.5rem; }
.columns-2, .columns-3, .people, .gallery, .list { display: grid; gap: 1rem; list-style: none; padding: 0; margin: 1rem 0; }
.people { grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); }
.people > * { text-align: center; }
.gallery { grid-template-columns: repeat(2, 1fr); }
.gallery img { width: 100%; height: 11rem; object-fit: cover; border-radius: 0.5rem; }
@media (min-width: 640px) {
  .columns-2 { grid-template-columns: repeat(2, 1fr); }
  .columns-3, .gallery { grid-template-columns: repeat(3, 1fr); }
}
`.trim();

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const colour = (v: string | undefined, fallback: string) => (v && /^#[0-9a-f]{3,8}$/i.test(v) ? v : fallback);

// Tells the page outside how tall the content is, so the frame has no scroll bar of its own.
const REPORT_HEIGHT = `(function(){function s(){parent.postMessage({lianwangHeight:Math.ceil(document.documentElement.getBoundingClientRect().height)},"*")}
new ResizeObserver(s).observe(document.documentElement);addEventListener("load",s);[0,300,1000,3000].forEach(function(t){setTimeout(s,t)})})()`;

/** The whole document shown inside the frame: the site's base styles, then the admin's HTML as it is. */
export function frameDocument(html: string, site: { lang: string; primaryColor?: string; accentColor?: string }): string {
  return `<!doctype html><html lang="${escapeHtml(site.lang)}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><base target="_top">
<style>${PAGE_CSS}\n:root { --brand: ${colour(site.primaryColor, "#1f5a2e")}; --accent: ${colour(site.accentColor, "#b8503c")}; }</style>
</head><body>
${html}
<script>${REPORT_HEIGHT}</script></body></html>`;
}

/**
 * Another website shown inside a page: a calendar, a map, a form, a video player.
 * Frames written inside the page itself are sealed along with it and mostly do not
 * work, so a page asks for one with <site-embed src="https://..." height="600"></site-embed>
 * and the site shows it as a frame of its own, between the parts of the page. That
 * frame belongs to the other website, which can no more reach this site than any
 * website can.
 */
export type PagePart = { html: string } | { embed: string; height: number };

const EMBED = /<site-embed\b([^>]*)>(?:\s*<\/site-embed>)?/gi;

export function splitPage(html: string): PagePart[] {
  const marks = [...html.matchAll(EMBED)];
  if (marks.length === 0) return [{ html }];
  // Each part is a frame of its own, so every part gets the page's styles.
  const styles = (html.match(/<style\b[\s\S]*?<\/style>|<link\b[^>]*rel\s*=\s*["']?stylesheet[^>]*>/gi) ?? []).join("\n");
  const parts: PagePart[] = [];
  let at = 0;
  const text = (to: number) => {
    const piece = html.slice(at, to);
    if (piece.replace(/<\/?[a-z][^>]*>/gi, "").trim() || /<(img|script|svg|video|canvas|hr)\b/i.test(piece)) parts.push({ html: `${styles}\n${piece}` });
  };
  for (const m of marks) {
    text(m.index);
    const src = /\ssrc\s*=\s*["']?([^"'\s>]+)/i.exec(m[1])?.[1] ?? "";
    const height = Number(/\sheight\s*=\s*["']?(\d+)/i.exec(m[1])?.[1]) || 600;
    if (/^https:\/\//i.test(src)) parts.push({ embed: src.replace(/&amp;/g, "&"), height: Math.min(Math.max(height, 100), 2000) });
    at = m.index + m[0].length;
  }
  text(html.length);
  return parts;
}

/** What a page brings with it. Shown to its admin, written to the audit log, and summarised for platform admins. */
export type PageFindings = {
  /** Script tags, inline event handlers and javascript: links. */
  scripts: number;
  /** Other websites the page loads scripts, frames, styles or media from. */
  loads: string[];
  /** Pictures kept on another website, which can disappear. */
  outsidePictures: number;
  forms: number;
};

const hostOf = (url: string) => url.replace(/^(https?:)?\/\//i, "").split(/[/?#:"'\s)]/)[0].toLowerCase();

/** Reads the HTML and reports; it changes nothing and is not a safety check. `ownHosts` are this installation's addresses. */
export function inspectPage(html: string, ownHosts: string[] = []): PageFindings {
  const own = new Set(ownHosts.map((h) => h.toLowerCase().replace(/:\d+$/, "")));
  const outside = (url: string) => /^(https?:)?\/\//i.test(url) && !own.has(hostOf(url));
  const count = (re: RegExp) => (html.match(re) ?? []).length;
  const loads = new Set<string>();
  for (const m of html.matchAll(/<(script|iframe|site-embed|link|embed|object|source|video|audio|track)\b[^>]*?\s(?:src|href|data)\s*=\s*["']?([^"'\s>]+)/gi)) {
    if (outside(m[2])) loads.add(hostOf(m[2]));
  }
  for (const m of html.matchAll(/(?:@import\s+|url\(\s*)["']?((?:https?:)?\/\/[^"'\s)]+)/gi)) if (outside(m[1])) loads.add(hostOf(m[1]));
  let outsidePictures = 0;
  for (const m of html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']?([^"'\s>]+)/gi)) if (outside(m[1])) outsidePictures++;
  return {
    scripts: count(/<script\b/gi) + count(/<[a-z][^>]*\son[a-z]+\s*=/gi) + count(/(?:href|src)\s*=\s*["']?\s*javascript:/gi),
    loads: [...loads].sort(),
    outsidePictures,
    forms: count(/<form\b/gi),
  };
}

/** Whether a page needs a platform admin's attention: it runs code, or pulls code or frames from elsewhere. */
export const needsReview = (f: PageFindings) => f.scripts > 0 || f.loads.length > 0;
