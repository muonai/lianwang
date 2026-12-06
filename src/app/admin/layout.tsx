import { tr, msg } from "@/i18n";
import { getTr } from "@/i18n/server";
import type { ReactNode } from "react";
import { requireCan } from "@/lib/guard";

export async function generateMetadata() {
  return { title: (await getTr())("common.admin"), robots: { index: false } };
}

const TABS = [
  ["/admin", msg("admin.overview")], ["/admin/pages", msg("common.pages")], ["/admin/pictures", msg("admin.picture")], ["/admin/posts", msg("common.news")],
  ["/admin/members", msg("admin.members_invitations")], ["/admin/settings", msg("common.settings")],
] as const;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { chapter } = await requireCan("content.edit", "/admin");
  // A site of public pages only has no members.
  const tabs = chapter.kind === "site" ? TABS.filter(([href]) => href !== "/admin/members") : TABS;
  return (
    <div className="grid gap-6">
      <nav aria-label={tr("admin.admin_navigation")} className="flex flex-wrap gap-x-5 gap-y-1 border-b pb-3 text-[0.95rem]" style={{ borderColor: "var(--line)" }}>
        {tabs.map(([href, label]) => <a key={href} href={href}>{tr(label)}</a>)}
      </nav>
      {children}
    </div>
  );
}
