import { tr, msg } from "@/i18n";
import { getTr } from "@/i18n/server";
import type { ReactNode } from "react";
import { requireCan } from "@/lib/guard";

export async function generateMetadata() {
  return { title: (await getTr())("管理"), robots: { index: false } };
}

const TABS = [
  ["/admin", msg("概览")], ["/admin/pages", msg("页面")], ["/admin/pictures", msg("图片")], ["/admin/posts", msg("新闻")], ["/admin/events", msg("活动")],
  ["/admin/members", msg("成员与邀请")], ["/admin/settings", msg("设置")],
] as const;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { chapter } = await requireCan("content.edit", "/admin");
  // A site of public pages only has no members and no events of its own.
  const tabs = chapter.kind === "site" ? TABS.filter(([href]) => href !== "/admin/members" && href !== "/admin/events") : TABS;
  return (
    <div className="grid gap-6">
      <nav aria-label={tr("管理导航")} className="flex flex-wrap gap-x-5 gap-y-1 border-b pb-3 text-[0.95rem]" style={{ borderColor: "var(--line)" }}>
        {tabs.map(([href, label]) => <a key={href} href={href}>{tr(label)}</a>)}
      </nav>
      {children}
    </div>
  );
}
