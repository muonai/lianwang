"use client";
import { useMemo, useState } from "react";
import { useTr } from "@/i18n/client";
import { inspectPage, needsReview } from "@/lib/page-html";
import { pagePrompt, type PromptInput } from "@/lib/page-prompt";
import { CopyButton } from "./CopyButton";
import { PageView } from "./PageView";
import { PageFindingsNote } from "./PageFindingsNote";
import { PictureGrid } from "./PictureGrid";
import { PictureUploader } from "./PictureUploader";

/** Up to this many pictures, all of them are offered to the assistant by default. */
const FEW_PICTURES = 12;

type Props = {
  initial: string;
  prompt: Omit<PromptInput, "html" | "pictures">;
  pictures: { url: string; name: string }[];
  ownHosts: string[];
  lang: string;
  uploadTo: string;
};

/**
 * The page's HTML, as its admin pastes it in. The steps around the box are the
 * whole workflow: copy the instructions to an AI assistant, paste what it made,
 * look at the preview, publish. The enclosing form saves the textarea.
 */
export function PageEditor({ initial, prompt, pictures: initialPictures, ownHosts, lang, uploadTo }: Props) {
  const tr = useTr();
  const [html, setHtml] = useState(initial);
  const [pictures, setPictures] = useState(initialPictures);
  // Which pictures the assistant is told about. A short list goes in whole; from a long one,
  // only what the page already uses, plus whatever is uploaded now. The admin can change it.
  const [chosen, setChosen] = useState<Set<string>>(() => {
    const used = (url: string) => initial.includes(url.replace(/^https?:\/\/[^/]+/, ""));
    return new Set(initialPictures.filter((p) => initialPictures.length <= FEW_PICTURES || used(p.url)).map((p) => p.url));
  });
  const toggle = (url: string) => setChosen((old) => { const next = new Set(old); if (!next.delete(url)) next.add(url); return next; });
  const [preview, setPreview] = useState(false);
  const [narrow, setNarrow] = useState(true);
  const origin = prompt.siteUrl.replace(/\/$/, "");
  const findings = useMemo(() => inspectPage(html, ownHosts), [html, ownHosts]);
  // The live lists are filled in by the site; the preview only marks where they go.
  const shown = useMemo(
    () => html.replace(/<site-(events|news)\b[^>]*>(?:\s*<\/site-\1>)?/gi, (_, kind: string) =>
      `<p class="card muted">${kind.toLowerCase() === "events" ? tr("editor.upcoming_events_appear_here") : tr("editor.latest_news_appears_here")}</p>`),
    [html, tr],
  );

  return (
    <div className="grid gap-5">
      <section className="card grid gap-3">
        <h2 className="font-bold">{tr("editor.step_1_give_the_instructions_to_your")}</h2>
        <p className="muted text-sm">{tr("editor.use_the_button_below_to_copy_the")}</p>
        <div><CopyButton text={pagePrompt(tr, { ...prompt, pictures: pictures.filter((p) => chosen.has(p.url)), html })} label={tr("common.copy_instructions_for_ai")} done={tr("common.copied_now_paste_it_to_your_ai")} /></div>
        <details>
          <summary className="cursor-pointer text-sm">{tr("editor.pictures_the_ai_may_use_chosen_of", [chosen.size, pictures.length])}</summary>
          <div className="grid gap-3 mt-2">
            <p className="muted text-sm">{tr("editor.the_addresses_of_ticked_pictures_go_into")} <a href="/admin/pictures" target="_blank" rel="noopener noreferrer">{tr("editor.manage_all_pictures")}</a></p>
            <div className="flex flex-wrap items-center gap-2">
              <PictureUploader uploadTo={uploadTo} onUploaded={(p) => { const url = origin + p.url; setPictures((list) => [{ url, name: p.name }, ...list]); setChosen((old) => new Set(old).add(url)); }} />
              {pictures.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChosen(new Set(pictures.map((p) => p.url)))}>{tr("editor.all")}</button>}
              {pictures.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChosen(new Set())}>{tr("editor.none")}</button>}
            </div>
            <PictureGrid
              pictures={pictures}
              actions={(p) => (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={chosen.has(p.url)} onChange={() => toggle(p.url)} />
                  {tr("editor.offer_to_ai")}
                </label>
              )}
            />
          </div>
        </details>
      </section>

      <section className="card grid gap-3">
        <h2 className="font-bold">{tr("editor.step_2_paste_the_page_your_ai")}</h2>
        <p className="muted text-sm">{tr("editor.replace_everything_below_with_it_you_can")}</p>
        <textarea
          name="html" aria-label={tr("editor.page_content_html")} className="input font-mono text-sm" rows={16} spellCheck={false}
          value={html} onChange={(e) => setHtml(e.target.value)} maxLength={400000}
        />
        <label className="btn btn-ghost btn-sm justify-self-start">
          {tr("editor.choose_a_file")}
          <input type="file" accept=".html,.htm,.txt,.md,text/html,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setHtml(await f.text()); }} />
        </label>
        <PageFindingsNote findings={findings} />
        {needsReview(findings) && (
          <p className="text-sm notice-err" data-testid="script-warning">
            {tr("editor.please_make_sure_you_know_what_these")}
          </p>
        )}
      </section>

      <section className="card grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-bold">{tr("editor.step_3_preview_then_publish_when_you")}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview((v) => !v)}>{preview ? tr("editor.hide_preview") : tr("editor.preview")}</button>
          {preview && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNarrow((v) => !v)}>{narrow ? tr("editor.show_computer_width") : tr("editor.show_phone_width")}</button>}
        </div>
        {preview && (
          <div className="mx-auto w-full border rounded-lg overflow-hidden bg-white" style={{ maxWidth: narrow ? 390 : undefined, borderColor: "var(--line)" }} data-testid="page-preview">
            <PageView html={shown} title={tr("editor.preview")} lang={lang} primaryColor={prompt.primaryColor} accentColor={prompt.accentColor} />
          </div>
        )}
      </section>
    </div>
  );
}
