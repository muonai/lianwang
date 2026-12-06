// The instructions an admin copies into their own AI assistant. The product has no
// AI model: the admin's assistant writes the page, the admin pastes it back.
// No server-only imports: the editor builds the prompt from what is on screen.
import type { Tr } from "@/i18n/core";
import { PAGE_CSS, type PageFindings } from "./page-html";

export type PromptInput = {
  siteName: string;
  siteUrl: string;
  pageTitle: string;
  pageUrl: string;
  primaryColor: string;
  accentColor: string;
  pictures: { url: string; name: string }[];
  html: string;
  /** A news item rather than a page: the assistant is also asked for a title and a summary. */
  news?: boolean;
};

const fence = (lang: string, body: string) => "```" + lang + "\n" + body.trim() + "\n```";

export function pagePrompt(tr: Tr, p: PromptInput): string {
  return [
    tr("你要帮我制作或修改一个网站页面。请先读完下面的说明，再按最后的“我的要求”去做。"),
    tr("【网站】{0}（{1}）。要做的页面：「{2}」，地址 {3}。", [p.siteName, p.siteUrl, p.pageTitle, p.pageUrl]),
    ...(p.news ? [tr("【这是一篇新闻】它会出现在网站的“最新消息”里，有标题、日期和一句摘要，下面要做的是正文。请在代码块之外，另外建议一个标题和一句不超过 60 字的摘要，我会分别填进去。")] : []),
    tr("【你要交付的东西】\n一段 HTML，可以包含 <style> 和 <script>。我会把它整段粘贴到网站里。只需要页面正文：网站自己的页头、导航和页脚已经有了，不要重复，也不要写 <html>、<head>、<body>。每次修改都请给出完整的新版本，放在一个代码块里，方便我复制。"),
    tr("【页面怎样显示】\n- 页面显示在网站页头和页脚之间的一个独立框里，宽度随屏幕变化。大多数访客用手机从聊天软件里点开，请先保证手机上好看。\n- 框里的脚本拿不到访客的登录状态，也不能使用 cookie 和 localStorage。\n- 链接会在整个窗口打开。站内链接用相对地址，例如 /加入我们。"),
    tr("【建议，不是限制】\n- 网站已经带有下面“网站样式”里的样式。直接使用其中的类名（例如 center、columns-2、card、banner、button、people），页面就和网站风格一致；你也可以自己写样式。\n- 网站主色 {0}，辅色 {1}，可以用 CSS 变量 --brand 和 --accent。\n- 想显示网站上的近期活动或最新消息，写 <site-events limit=\"3\"></site-events> 或 <site-news limit=\"3\"></site-news>，网站会自动填入内容。\n- 图片请用下面“已上传的图片”里的地址。其他网站上的图片随时可能失效；需要新图片时，请提醒我先上传到网站。\n- 要嵌入其他网站的内容（Google 日历、地图、表单、YouTube 或哔哩哔哩视频），请写 <site-embed src=\"嵌入地址\" height=\"600\"></site-embed>，单独放在页面最外层，不要放进其他标签里。不要直接写 <iframe>：页面在沙盒里，里面的 iframe 大多无法正常显示。", [p.primaryColor, p.accentColor]),
    tr("【风险提醒：请你主动告诉我】\n我不是工程师。如果页面需要脚本，或者要从其他网站加载内容（小组件、日历、字体、统计代码等），请在给出代码之前，用我看得懂的话说明：它做什么、从哪个网站加载、对访客可能有什么影响（例如访问被第三方网站记录、页面变慢、对方网站出问题时这一块打不开）。没有必要就不要加。页面发布后，平台会记录哪些页面含有脚本，并通知平台管理员。"),
    tr("【预览】请先用下面的网站样式做一个预览给我看，我会告诉你要怎么改。"),
    tr("【网站样式】") + "\n" + fence("css", PAGE_CSS.replace("--brand: #1f5a2e", `--brand: ${p.primaryColor}`).replace("--accent: #b8503c", `--accent: ${p.accentColor}`)),
    tr("【已上传的图片】") + "\n" + (p.pictures.length ? p.pictures.map((x) => `- ${x.url}  (${x.name})`).join("\n") : tr("（还没有。）")),
    tr("【页面现在的内容】") + "\n" + (p.html.trim() ? fence("html", p.html) : tr("（空白，这是一个新页面。）")),
    tr("【我的要求】\n（在这里写：想做成什么样，或者贴上参考网页的链接。）"),
  ].join("\n\n");
}

/** For a platform admin: hands a page to their own assistant to explain and, if needed, fix. */
export function reviewPrompt(tr: Tr, p: { siteName: string; pageTitle: string; pageUrl: string; findings: PageFindings; html: string }): string {
  return [
    tr("请帮我审查一个网站页面。我是这个平台的管理员，不是这个页面的作者。"),
    tr("【页面】{0} 的「{1}」，地址 {2}。", [p.siteName, p.pageTitle, p.pageUrl]),
    tr("【平台的自动检查】脚本 {0} 处；从这些网站加载内容：{1}。", [p.findings.scripts, p.findings.loads.join("、") || tr("无")]),
    tr("【背景】页面显示在一个沙盒框里：其中的脚本拿不到访客的登录状态，不能读写本站的数据，也不能改动框外的内容。它仍然可以向其他网站发送请求、显示任何内容、消耗访客设备的资源。"),
    tr("【请你回答】\n1. 这些脚本和外部内容各自做什么？\n2. 对访客有哪些风险（隐私、误导或钓鱼、性能、依赖的网站不可靠）？\n3. 你的建议：保留、修改，还是下线？\n4. 如果建议修改，请给出修改后的完整 HTML，放在一个代码块里。\n请用非工程师也看得懂的话。"),
    tr("【页面源码】") + "\n" + fence("html", p.html),
  ].join("\n\n");
}
