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
    tr("prompt.you_are_going_to_help_me_make"),
    tr("prompt.the_site_the_page_to_work_on", [p.siteName, p.siteUrl, p.pageTitle, p.pageUrl]),
    ...(p.news ? [tr("prompt.this_is_a_news_item_it_will")] : []),
    tr("prompt.what_to_deliver_one_piece_of_html"),
    tr("prompt.how_the_page_is_shown_the_page"),
    tr("prompt.suggestions_not_limits_the_site_already", [p.primaryColor, p.accentColor]),
    tr("prompt.risks_please_tell_me_without_being_asked"),
    tr("prompt.preview_first_show_me_a_preview_that"),
    tr("prompt.site_styles") + "\n" + fence("css", PAGE_CSS.replace("--brand: #1f5a2e", `--brand: ${p.primaryColor}`).replace("--accent: #b8503c", `--accent: ${p.accentColor}`)),
    tr("prompt.uploaded_pictures") + "\n" + (p.pictures.length ? p.pictures.map((x) => `- ${x.url}  (${x.name})`).join("\n") : tr("prompt.none_yet")),
    tr("prompt.the_page_s_current_content") + "\n" + (p.html.trim() ? fence("html", p.html) : tr("prompt.empty_this_is_a_new_page")),
    tr("prompt.my_request_write_here_what_you_want"),
  ].join("\n\n");
}

/** For a platform admin: hands a page to their own assistant to explain and, if needed, fix. */
export function reviewPrompt(tr: Tr, p: { siteName: string; pageTitle: string; pageUrl: string; findings: PageFindings; html: string }): string {
  return [
    tr("prompt.please_review_a_web_page_for_me"),
    tr("prompt.the_page_of_at", [p.siteName, p.pageTitle, p.pageUrl]),
    tr("prompt.the_platform_s_automatic_check_script_s", [p.findings.scripts, p.findings.loads.join(", ") || tr("common.none")]),
    tr("prompt.background_the_page_is_shown_in_a"),
    tr("prompt.please_answer_1_what_does_each_script"),
    tr("prompt.page_source") + "\n" + fence("html", p.html),
  ].join("\n\n");
}
