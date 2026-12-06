"use client";
import { useMemo, useState } from "react";
import { useTr } from "@/i18n/client";
import { shrinkImage } from "@/lib/shrink-image";
import { inspectPage, needsReview } from "@/lib/page-html";
import { pagePrompt, type PromptInput } from "@/lib/page-prompt";
import { CopyButton } from "./CopyButton";
import { PageView } from "./PageView";
import { PageFindingsNote } from "./PageFindingsNote";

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
  const [preview, setPreview] = useState(false);
  const [narrow, setNarrow] = useState(true);
  const [error, setError] = useState("");
  const origin = prompt.siteUrl.replace(/\/$/, "");
  const findings = useMemo(() => inspectPage(html, ownHosts), [html, ownHosts]);
  // The live lists are filled in by the site; the preview only marks where they go.
  const shown = useMemo(
    () => html.replace(/<site-(events|news)\b[^>]*>(?:\s*<\/site-\1>)?/gi, (_, kind: string) =>
      `<p class="card muted">${kind.toLowerCase() === "events" ? tr("（这里会显示近期活动）") : tr("（这里会显示最新消息）")}</p>`),
    [html, tr],
  );

  async function upload(file: File) {
    setError("");
    try {
      const body = new FormData();
      body.set("file", await shrinkImage(file));
      const res = await fetch(uploadTo, { method: "POST", body });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? tr("上传失败"));
      setPictures((list) => [{ url: origin + data.url, name: file.name }, ...list]);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("上传失败"));
    }
  }

  return (
    <div className="grid gap-5">
      <section className="card grid gap-3">
        <h2 className="font-bold">{tr("第一步：把说明交给你的 AI 助手")}</h2>
        <p className="muted text-sm">{tr("点下面的按钮复制一份说明，粘贴到你常用的 AI 助手（ChatGPT、Claude、豆包、Kimi 等），在最后写上你的要求，或者贴上参考网页的链接。说明里已经带上了这个页面现在的内容和本站的样式。")}</p>
        <div><CopyButton text={pagePrompt(tr, { ...prompt, pictures, html })} label={tr("复制给 AI 的说明")} done={tr("已复制，去粘贴给 AI 吧")} /></div>
        <details>
          <summary className="cursor-pointer text-sm">{tr("页面要用的图片（{0}）", [pictures.length])}</summary>
          <div className="grid gap-2 mt-2">
            <p className="muted text-sm">{tr("先把图片上传到这里，说明里会自动带上它们的地址。")}</p>
            <label className="btn btn-ghost btn-sm justify-self-start">
              {tr("上传图片")}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            {error && <div className="text-sm" role="alert" style={{ color: "#8f2020" }}>{error}</div>}
            <ul className="grid gap-1 text-sm" data-testid="page-pictures">
              {pictures.slice(0, 30).map((p) => <li key={p.url} className="break-all"><code>{p.url}</code> <span className="muted">{p.name}</span></li>)}
            </ul>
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
