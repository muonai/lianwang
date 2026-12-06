"use client";
import { useMemo } from "react";
import { frameDocument, splitPage } from "@/lib/page-html";
import { PageFrame } from "./PageFrame";

/**
 * A page as visitors see it: the admin's HTML in sealed frames, and any website
 * it embeds (a calendar, a map, a video) in an ordinary frame of that website's own.
 */
export function PageView({ html, title, lang, primaryColor, accentColor }: { html: string; title: string; lang: string; primaryColor?: string; accentColor?: string }) {
  const parts = useMemo(() => splitPage(html), [html]);
  return (
    <div className="grid gap-4">
      {parts.map((part, i) =>
        "embed" in part ? (
          <iframe
            key={i}
            src={part.embed}
            title={title}
            data-testid="page-embed"
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="fullscreen; picture-in-picture"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation"
            style={{ display: "block", width: "100%", height: part.height, border: 0 }}
          />
        ) : (
          <PageFrame key={i} doc={frameDocument(part.html, { lang, primaryColor, accentColor })} title={title} />
        ),
      )}
    </div>
  );
}
