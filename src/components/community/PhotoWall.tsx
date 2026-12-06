"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { useTr } from "@/i18n/client";

export type WallPhoto = { src: string; href: string; title: string; by: string; when: string };

/**
 * Every photo members posted, as one grid. A tap opens the photo full screen with
 * what it belongs to and a link to that post; a swipe or the arrows move on.
 * For admins, `addToLibrary` offers the photo on show for use on the site's pages.
 */
export function PhotoWall({ photos, addToLibrary }: { photos: WallPhoto[]; addToLibrary?: (form: FormData) => Promise<void> }) {
  const tr = useTr();
  const [at, setAt] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const touchX = useRef(0);
  const n = photos.length;
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (at !== null && !d.open) d.showModal();
    if (at === null && d.open) d.close();
  }, [at]);
  const step = (by: number) => setAt((i) => (i === null ? i : (i + by + n) % n));
  const shown = at === null ? null : photos[at];
  return (
    <>
      <div className="photo-wall" data-testid="photo-wall">
        {photos.map((p, i) => (
          <button type="button" key={p.src} aria-label={tr("community.view_photo", [p.title || p.by])} onClick={() => setAt(i)}>
            <img src={p.src} alt={p.title || tr("community.photo_posted_by", [p.by])} loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
      <dialog
        ref={dialog} className="photo-viewer" aria-label={tr("community.photos")}
        onClose={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); }}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touchX.current; if (n > 1 && Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); }}
      >
        {shown && (
          <>
            <img src={shown.src} alt={shown.title || tr("community.photo_posted_by", [shown.by])} onClick={() => setAt(null)} />
            <button type="button" className="close" aria-label={tr("community.close")} onClick={() => setAt(null)}>×</button>
            {n > 1 && (
              <>
                <button type="button" className="prev" aria-label={tr("community.previous")} onClick={() => step(-1)}>‹</button>
                <button type="button" className="next" aria-label={tr("community.next")} onClick={() => step(1)}>›</button>
              </>
            )}
            <div className="caption" data-testid="photo-caption">
              <div>{shown.title ? <strong>{shown.title}</strong> : null} <span>{shown.by} · {shown.when}</span></div>
              <div className="flex flex-wrap gap-3 items-center">
                <a href={shown.href}>{tr("community.open_the_post")}</a>
                {addToLibrary && (
                  <form action={addToLibrary}>
                    <input type="hidden" name="src" value={shown.src} />
                    <button type="submit">{tr("community.use_on_site_pages")}</button>
                  </form>
                )}
              </div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
