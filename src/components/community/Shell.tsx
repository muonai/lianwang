import { tr } from "@/i18n";
import type { ReactNode } from "react";
import { withContext } from "@/lib/db";
import { listSpaces } from "@/lib/community";
import { Icon, spaceIcon } from "@/components/ui";
import { globalUrl } from "@/app/community/member";
import { SideNav, type NavItem } from "./SideNav";

function Frame({ items, children }: { items: NavItem[]; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <SideNav items={items} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A chapter's signed-in frame: its spaces on the left, the page on the right. */
export async function CommunityShell({ chapterId, personId, children }: { chapterId: string; personId: string; children: ReactNode }) {
  const { spaces, waiting } = await withContext({ chapterId, personId }, async (tx) => ({
    spaces: await listSpaces(tx, chapterId),
    waiting: (await tx<{ n: number }[]>`select count(*)::int as n from agent_items where chapter_id = ${chapterId} and person_id = ${personId} and status = 'waiting'`)[0].n,
  }));
  const global = await globalUrl();
  const inGroup = (g: string) => spaces.filter((s) => s.group_label === g).map((s) => ({ href: `/community/s/${s.slug}`, label: s.name, icon: <Icon name={spaceIcon(s)} />, group: g }));
  const groups = [...new Set(spaces.map((s) => s.group_label))];
  const items: NavItem[] = [
    { href: "/community", label: tr("动态"), icon: <Icon name="home" />, group: "" },
    ...groups.flatMap((g) => [...inGroup(g), ...(g === "社区" ? [
      { href: "/community/photos", label: tr("照片"), icon: <Icon name="photos" />, group: g },
      { href: "/community/members", label: tr("成员"), icon: <Icon name="members" />, group: g },
    ] : [])]),
    // Shown only while something an AI agent prepared is waiting, with the number waiting.
    ...(waiting > 0 ? [{ href: "/community/waiting", label: tr("待我确认（{0}）", [waiting]), icon: <Icon name="pin" />, group: "我的" }] : []),
    { href: "/me", label: tr("我的档案"), icon: <Icon name="me" />, group: "我的" },
    { href: "/me/invite", label: tr("邀请校友"), icon: <Icon name="invite" />, group: "我的" },
    { href: "/me/agents", label: tr("连接 AI 助手"), icon: <Icon name="globe" />, group: "我的" },
    // Set apart at the bottom: the way out to the wider network, not one more local space.
    ...(global ? [{ href: global, label: tr("全球校友社区"), icon: <Icon name="globe" />, group: "联网" }] : []),
  ];
  return <Frame items={items}>{children}</Frame>;
}

/** The global community's frame. Its spaces gather what every chapter shared. */
export function GlobalShell({ children }: { children: ReactNode }) {
  const items: NavItem[] = [
    { href: "/community", label: tr("动态"), icon: <Icon name="home" />, group: "" },
    { href: "/community/s/announcements", label: tr("公告"), icon: <Icon name="pin" />, group: "各地校友会的分享" },
    { href: "/community/s/forum", label: tr("论坛"), icon: <Icon name="posts" />, group: "各地校友会的分享" },
    { href: "/community/s/hello", label: tr("打个招呼"), icon: <Icon name="hello" />, group: "各地校友会的分享" },
    { href: "/community/s/groups", label: tr("兴趣小组"), icon: <Icon name="posts" />, group: "各地校友会的分享" },
    { href: "/community/s/events", label: tr("活动"), icon: <Icon name="events" />, group: "各地校友会的分享" },
    { href: "/directory", label: tr("成员"), icon: <Icon name="members" />, group: "联网" },
    { href: "/", label: tr("各地校友会"), icon: <Icon name="globe" />, group: "联网" },
    { href: "/me", label: tr("我的档案"), icon: <Icon name="me" />, group: "我的" },
  ];
  return <Frame items={items}>{children}</Frame>;
}
