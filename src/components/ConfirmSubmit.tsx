"use client";
import { useState } from "react";
import { useTr } from "@/i18n/client";

/**
 * The submit button of a form that deletes or removes something. The first tap
 * only asks; the form is sent on the second. Done in the page itself, because
 * in-app browsers such as WeChat's do not reliably show a browser dialog.
 */
export function ConfirmSubmit({ label, className, question }: { label: string; className?: string; question?: string }) {
  const tr = useTr();
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2" role="group">
      <span className="text-sm" style={{ color: "#a12a2a" }}>{question ?? tr("ui.are_you_sure_this_cannot_be_undone")}</span>
      <button type="submit" className={className} style={{ color: "#a12a2a", fontWeight: 700 }}>{tr("ui.yes", [label])}</button>
      <button type="button" className={className} onClick={() => setAsking(false)}>{tr("common.cancel")}</button>
    </span>
  );
}
