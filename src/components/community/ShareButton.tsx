"use client";
import { useTr } from "@/i18n/client";
import { useState } from "react";
import { Icon } from "@/components/ui";

/** Copies the title and link, ready to paste wherever the group talks. */
export function ShareButton({ title, path, url }: { title: string; path: string; url?: string }) {
  const tr = useTr();
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const text = () => `${title}\n${url ?? window.location.origin + path}`;
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text());
            setState("copied");
            setTimeout(() => setState("idle"), 2500);
          } catch {
            setState("manual");
          }
        }}
      >
        <Icon name="share" size={16} />
        {state === "copied" ? tr("community.copied_paste_it_where_your_group_talks") : tr("community.share")}
      </button>
      {state === "manual" && <input readOnly className="input !py-1 text-sm" value={typeof window === "undefined" ? "" : text().replace("\n", " ")} onFocus={(e) => e.target.select()} aria-label={tr("community.link_to_share")} />}
    </>
  );
}
