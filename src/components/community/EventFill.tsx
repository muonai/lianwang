"use client";
import { useState } from "react";
import { useLocale, useTr } from "@/i18n/client";
import { eventPrompt, parseEventFill } from "@/lib/event-fill";
import { CopyButton } from "@/components/CopyButton";

/**
 * An optional shortcut above the event form: hand instructions to your own AI
 * assistant, paste its reply here, and the form below fills in. Nothing is sent
 * or saved by this; the member checks the form and publishes as usual.
 */
export function EventFill({ chapterName, zone }: { chapterName: string; zone: string }) {
  const tr = useTr();
  const locale = useLocale();
  const [reply, setReply] = useState("");
  const [state, setState] = useState<"idle" | "filled" | "bad">("idle");
  const today = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: zone }).format(new Date());

  function fill() {
    const fields = parseEventFill(reply);
    const form = document.querySelector<HTMLFormElement>('form[data-testid="event-form"]');
    if (!fields || !form) return setState("bad");
    for (const [name, value] of Object.entries(fields)) {
      const input = form.elements.namedItem(name);
      if (value && (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement)) input.value = value;
    }
    setState("filled");
  }

  return (
    <details className="card" data-testid="event-fill">
      <summary className="cursor-pointer font-semibold">{tr("community.let_your_ai_assistant_fill_in_the")}</summary>
      <div className="grid gap-3 mt-3">
        <p className="muted text-sm">{tr("community.have_a_chat_announcement_or_the_text")}</p>
        <div><CopyButton className="btn btn-ghost" text={eventPrompt(tr, { chapterName, zone, today })} label={tr("common.copy_instructions_for_ai")} done={tr("common.copied_now_paste_it_to_your_ai")} /></div>
        <textarea className="textarea font-mono text-sm" rows={5} aria-label={tr("community.the_ai_s_reply")} placeholder={tr("community.paste_the_ai_s_reply_here")} value={reply} onChange={(e) => { setReply(e.target.value); setState("idle"); }} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-ghost" onClick={fill} disabled={!reply.trim()}>{tr("community.fill_in_the_form_below")}</button>
          {state === "filled" && <span className="text-sm" role="status">{tr("community.filled_in_please_check_it_before_publishing")}</span>}
          {state === "bad" && <span className="text-sm" role="alert" style={{ color: "#8f2020" }}>{tr("community.nothing_usable_was_found_in_the_reply")}</span>}
        </div>
      </div>
    </details>
  );
}
