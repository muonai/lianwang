import ReactMarkdown from "react-markdown";
import { linkBareUrls, videoEmbedUrl } from "@/lib/video";

/**
 * Renders member- and organizer-written Markdown. Raw HTML is not rendered.
 * A pasted address becomes a link, and a pasted YouTube, Bilibili or Vimeo
 * address becomes a player.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        components={{
          a: ({ href, children }) => {
            // Only a bare address is played in place; a link the writer gave words to stays a link.
            const player = href && children === href ? videoEmbedUrl(href) : null;
            if (player) {
              return (
                <span className="video">
                  <iframe
                    src={player} title={href} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
                    allow="fullscreen; picture-in-picture; encrypted-media" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                  />
                </span>
              );
            }
            return (
              <a href={href} target="_blank" rel="noopener noreferrer nofollow">
                {children}
              </a>
            );
          },
          img: () => null,
        }}
      >
        {linkBareUrls(children)}
      </ReactMarkdown>
    </div>
  );
}
