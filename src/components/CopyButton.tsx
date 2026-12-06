"use client";
import { useState } from "react";

/** Copies a prepared text. Falls back to showing it for manual copying where the clipboard is not available. */
export function CopyButton({ text, label, done, className = "btn" }: { text: string; label: string; done: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  return (
    <span className="grid gap-2">
      <button
        type="button"
        className={className}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setState("copied");
          } catch {
            setState("manual");
          }
        }}
      >
        {state === "copied" ? done : label}
      </button>
      {state === "manual" && <textarea className="input font-mono text-xs" rows={8} readOnly value={text} onFocus={(e) => e.currentTarget.select()} />}
    </span>
  );
}
