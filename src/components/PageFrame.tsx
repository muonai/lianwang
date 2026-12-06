"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Shows a page's HTML in a sandboxed frame. Without "allow-same-origin" the page
 * and its scripts are a stranger to this site: no sign-in cookie, no way to call
 * the site as the visitor, no access to anything outside the frame.
 */
export function PageFrame({ doc, title }: { doc: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(480);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const h = (e.data as { lianwangHeight?: unknown } | null)?.lianwangHeight;
      if (e.source === ref.current?.contentWindow && typeof h === "number") setHeight(Math.min(Math.max(h, 40), 40000));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return (
    <iframe
      ref={ref}
      title={title}
      data-testid="page-frame"
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-top-navigation-by-user-activation"
      srcDoc={doc}
      style={{ display: "block", width: "100%", height, border: 0 }}
    />
  );
}
