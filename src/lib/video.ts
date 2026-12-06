// Videos are not uploaded here. A link to one, pasted on a line of its own, is
// played in place. Only these players are ever embedded; any other link stays a link.

/** The player address for a video link, or null when the link is not a video we embed. */
export function videoEmbedUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const first = url.pathname.split("/").filter(Boolean);
  if (host === "youtube.com" || host === "youtu.be") {
    const id = host === "youtu.be" ? first[0] : first[0] === "watch" ? url.searchParams.get("v") : ["shorts", "live", "embed"].includes(first[0]) ? first[1] : null;
    // youtube-nocookie is YouTube's own player that sets no cookies until the video is played.
    return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "bilibili.com" && first[0] === "video" && /^BV[0-9A-Za-z]{10}$/.test(first[1] ?? "")) {
    return `https://player.bilibili.com/player.html?bvid=${first[1]}&autoplay=0`;
  }
  if (host === "vimeo.com" && /^\d+$/.test(first[0] ?? "")) return `https://player.vimeo.com/video/${first[0]}`;
  return null;
}

/**
 * Makes pasted web addresses into links. People paste a bare address, which
 * Markdown alone leaves as plain text. Addresses already written as Markdown
 * links, and Chinese punctuation right after an address, are left alone.
 */
export function linkBareUrls(markdown: string): string {
  return markdown.replace(/(^|[^\](<"'`=])(https?:\/\/[^\s<>"'`，。；、！？）】》]+)/g, (_, before: string, url: string) => {
    const tail = url.match(/[.,;:!?)]+$/)?.[0] ?? ""; // sentence punctuation is not part of the address
    return `${before}<${url.slice(0, url.length - tail.length)}>${tail}`;
  });
}
