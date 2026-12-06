"use client";
import { useTr } from "@/i18n/client";
import type { PageFindings } from "@/lib/page-html";

/** Says in plain words what a page brings with it: scripts, content from other websites, pictures kept elsewhere. */
export function PageFindingsNote({ findings: f }: { findings: PageFindings }) {
  const tr = useTr();
  const lines = [
    f.scripts > 0 && tr("editor.this_page_contains_scripts", [f.scripts]),
    f.loads.length > 0 && tr("editor.it_loads_content_from", [f.loads.join(", ")]),
    f.forms > 0 && tr("editor.it_contains_forms_what_people_fill_in", [f.forms]),
    f.outsidePictures > 0 && tr("editor.pictures_kept_elsewhere", [f.outsidePictures]),
  ].filter(Boolean) as string[];
  if (lines.length === 0) return <p className="muted text-sm" data-testid="page-findings">{tr("editor.this_page_has_no_scripts_and_loads")}</p>;
  return <ul className="text-sm grid gap-1" data-testid="page-findings">{lines.map((l) => <li key={l}>{l}</li>)}</ul>;
}
