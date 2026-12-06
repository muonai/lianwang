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
      `<p class="card muted">${kind.toLowerCase() === "events" ? tr("（这里会显示近期活动）") : tr("（这里会显示最新消息）")}</p>`),
    [html, tr],
  );

  return (
    <div className="grid gap-5">
      <section className="card grid gap-3">
        <h2 className="font-bold">{tr("第一步：把说明交给你的 AI 助手")}</h2>
        <p className="muted text-sm">{tr("点下面的按钮复制一份说明，粘贴到你常用的 AI 助手（ChatGPT、Claude、豆包、Kimi 等），在最后写上你的要求，或者贴上参考网页的链接。说明里已经带上了这个页面现在的内容和本站的样式。")}</p>
        <div><CopyButton text={pagePrompt(tr, { ...prompt, pictures: pictures.filter((p) => chosen.has(p.url)), html })} label={tr("复制给 AI 的说明")} done={tr("已复制，去粘贴给 AI 吧")} /></div>
        <details>
          <summary className="cursor-pointer text-sm">{tr("告诉 AI 可以用哪些图片（已选 {0} 张，共 {1} 张）", [chosen.size, pictures.length])}</summary>
          <div className="grid gap-3 mt-2">
            <p className="muted text-sm">{tr("勾选的图片，地址会写进给 AI 的说明里。新上传的会自动勾上；图片多的时候，默认只勾这个页面已经用到的。")} <a href="/admin/pictures" target="_blank" rel="noopener noreferrer">{tr("管理全部图片")}</a></p>
            <div className="flex flex-wrap items-center gap-2">
              <PictureUploader uploadTo={uploadTo} onUploaded={(p) => { const url = origin + p.url; setPictures((list) => [{ url, name: p.name }, ...list]); setChosen((old) => new Set(old).add(url)); }} />
              {pictures.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChosen(new Set(pictures.map((p) => p.url)))}>{tr("全选")}</button>}
              {pictures.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChosen(new Set())}>{tr("全不选")}</button>}
            </div>
            <PictureGrid
              pictures={pictures}
              actions={(p) => (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={chosen.has(p.url)} onChange={() => toggle(p.url)} />
                  {tr("给 AI 用")}
                </label>
              )}
            />
          </div>
        </details>
      </section>

      <section className="card grid gap-3">
        <h2 className="font-bold">{tr("第二步：把 AI 给你的页面粘贴到这里")}</h2>
        <p className="muted text-sm">{tr("整段替换下面的内容。也可以选择 AI 给你的 .html 文件。小改动（比如改一个名字）可以直接在这里改。")}</p>
        <textarea
          name="html" aria-label={tr("页面内容（HTML）")} className="input font-mono text-sm" rows={16} spellCheck={false}
          value={html} onChange={(e) => setHtml(e.target.value)} maxLength={400000}
        />
        <label className="btn btn-ghost btn-sm justify-self-start">
          {tr("选择文件")}
          <input type="file" accept=".html,.htm,.txt,.md,text/html,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setHtml(await f.text()); }} />
        </label>
        <PageFindingsNote findings={findings} />
        {needsReview(findings) && (
          <p className="text-sm notice-err" data-testid="script-warning">
            {tr("请确认你清楚这些脚本和外部内容是做什么的。它们会在每位访客的浏览器里运行；如果不确定，请让 AI 助手解释，或者去掉。发布后平台管理员会收到通知。")}
          </p>
        )}
      </section>

      <section className="card grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-bold">{tr("第三步：预览，满意后发布")}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview((v) => !v)}>{preview ? tr("收起预览") : tr("预览")}</button>
          {preview && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNarrow((v) => !v)}>{narrow ? tr("看电脑宽度") : tr("看手机宽度")}</button>}
        </div>
        {preview && (
          <div className="mx-auto w-full border rounded-lg overflow-hidden bg-white" style={{ maxWidth: narrow ? 390 : undefined, borderColor: "var(--line)" }} data-testid="page-preview">
            <PageView html={shown} title={tr("预览")} lang={lang} primaryColor={prompt.primaryColor} accentColor={prompt.accentColor} />
          </div>
        )}
      </section>
    </div>
  );
}
