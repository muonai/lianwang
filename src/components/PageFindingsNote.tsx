"use client";
import { useTr } from "@/i18n/client";
import type { PageFindings } from "@/lib/page-html";

/** Says in plain words what a page brings with it: scripts, content from other websites, pictures kept elsewhere. */
export function PageFindingsNote({ findings: f }: { findings: PageFindings }) {
  const tr = useTr();
  const lines = [
    f.scripts > 0 && tr("此页面包含脚本（{0} 处）。", [f.scripts]),
    f.loads.length > 0 && tr("会从这些网站加载内容：{0}。", [f.loads.join("、")]),
    f.forms > 0 && tr("包含表单（{0} 个）：填写的内容会发到表单指定的网站，不会存到本站。", [f.forms]),
    f.outsidePictures > 0 && tr("有 {0} 张图片放在其他网站上，对方删除或关站后就看不到了。建议上传到本站。", [f.outsidePictures]),
  ].filter(Boolean) as string[];
  if (lines.length === 0) return <p className="muted text-sm" data-testid="page-findings">{tr("这个页面没有脚本，也不从其他网站加载内容。")}</p>;
  return <ul className="text-sm grid gap-1" data-testid="page-findings">{lines.map((l) => <li key={l}>{l}</li>)}</ul>;
}
