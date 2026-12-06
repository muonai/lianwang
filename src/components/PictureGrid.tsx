/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";

export type Picture = { url: string; name: string };

/** Pictures as thumbnails. A tap opens the picture itself; `actions` adds buttons under each one. */
export function PictureGrid({ pictures, actions }: { pictures: Picture[]; actions?: (p: Picture) => ReactNode }) {
  return (
    <ul className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" data-testid="pictures">
      {pictures.map((p) => (
        <li key={p.url} className="grid gap-1 content-start">
          <a href={p.url} target="_blank" rel="noopener noreferrer" className="block rounded-lg border overflow-hidden bg-white" style={{ borderColor: "var(--line)" }}>
            <img src={p.url} alt={p.name} loading="lazy" className="w-full h-28 object-contain" />
          </a>
          <div className="text-xs muted truncate" title={p.name}>{p.name}</div>
          {actions?.(p)}
        </li>
      ))}
    </ul>
  );
}
