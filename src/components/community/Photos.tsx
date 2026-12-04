"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { useTr } from "@/i18n/client";

/**
 * A post's photos. One photo is shown whole, never cropped, so a QR code or a
 * tall screenshot stays usable. Several are a grid of squares. Tapping one opens
 * it full screen, where a swipe or the arrows move between them.
 */
export function Photos({ images }: { images: string[] }) {
  const tr = useTr();
  const [at, setAt] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const touchX = useRef(0);
  const n = images.length;
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (at !== null && !d.open) d.showModal();
    if (at === null && d.open) d.close();
  }, [at]);
  if (n === 0) return null;
  const step = (by: number) => setAt((i) => (i === null ? i : (i + by + n) % n));
  return (
    <>
      <div className={`photo-grid n${Math.min(n, 4)} mt-3`}>
        {images.map((src, i) => (
          <button type="button" key={src} aria-label={tr("查看照片 {0}", [i + 1])} onClick={() => setAt(i)}>
            <img src={src} alt={tr("帖子照片")} loading="lazy" />
          </button>
        ))}
      </div>
      <dialog
        ref={dialog} className="photo-viewer" aria-label={tr("帖子照片")}
        onClose={() => setAt(null)} onClick={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); }}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touchX.current; if (n > 1 && Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); }}
      >
        {at !== null && (
          <>
            <img src={images[at]} alt={tr("帖子照片")} />
            <button type="button" className="close" aria-label={tr("关闭")}>×</button>
            {n > 1 && (
              <>
                <button type="button" className="prev" aria-label={tr("上一张")} onClick={(e) => { e.stopPropagation(); step(-1); }}>‹</button>
                <button type="button" className="next" aria-label={tr("下一张")} onClick={(e) => { e.stopPropagation(); step(1); }}>›</button>
                <span className="count">{at + 1} / {n}</span>
              </>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
