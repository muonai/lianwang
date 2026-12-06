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
      <summary className="cursor-pointer font-semibold">{tr("让你的 AI 助手帮忙填表（选用）")}</summary>
      <div className="grid gap-3 mt-3">
        <p className="muted text-sm">{tr("手头有群通知或海报文字？复制下面的说明，连同那段文字一起交给你常用的 AI 助手，再把它的回复粘贴回来，表单就会自动填好。发布前请检查一遍，尤其是日期和时间。")}</p>
        <div><CopyButton className="btn btn-ghost" text={eventPrompt(tr, { chapterName, zone, today })} label={tr("复制给 AI 的说明")} done={tr("已复制，去粘贴给 AI 吧")} /></div>
        <textarea className="textarea font-mono text-sm" rows={5} aria-label={tr("AI 的回复")} placeholder={tr("把 AI 的回复粘贴到这里")} value={reply} onChange={(e) => { setReply(e.target.value); setState("idle"); }} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-ghost" onClick={fill} disabled={!reply.trim()}>{tr("填入下面的表单")}</button>
          {state === "filled" && <span className="text-sm" role="status">{tr("已填入。请检查后再发布。")}</span>}
          {state === "bad" && <span className="text-sm" role="alert" style={{ color: "#8f2020" }}>{tr("没有在回复里找到可用的内容。请把 AI 给出的代码块完整粘贴进来。")}</span>}
        </div>
      </div>
    </details>
  );
}
