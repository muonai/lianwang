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
    { href: "/community", label: tr("community.feed"), icon: <Icon name="home" />, group: "" },
    ...groups.flatMap((g) => [...inGroup(g), ...(g === "community" ? [
      { href: "/community/photos", label: tr("community.photos"), icon: <Icon name="photos" />, group: g },
      { href: "/community/members", label: tr("common.members"), icon: <Icon name="members" />, group: g },
    ] : [])]),
    // Shown only while something an AI agent prepared is waiting, with the number waiting.
    ...(waiting > 0 ? [{ href: "/community/waiting", label: tr("community.waiting_for_me_3", [waiting]), icon: <Icon name="pin" />, group: "me" }] : []),
    { href: "/me", label: tr("common.my_profile"), icon: <Icon name="me" />, group: "me" },
    { href: "/me/invite", label: tr("common.invite_members"), icon: <Icon name="invite" />, group: "me" },
    { href: "/me/agents", label: tr("common.connect_an_ai_assistant"), icon: <Icon name="globe" />, group: "me" },
    // Set apart at the bottom: the way out to the wider network, not one more local space.
    ...(global ? [{ href: global, label: tr("common.global_community"), icon: <Icon name="globe" />, group: "network" }] : []),
  ];
  return <Frame items={items}>{children}</Frame>;
}

/** The global community's frame. Its spaces gather what every chapter shared. */
export function GlobalShell({ children }: { children: ReactNode }) {
  const items: NavItem[] = [
    { href: "/community", label: tr("community.feed"), icon: <Icon name="home" />, group: "" },
    { href: "/community/s/announcements", label: tr("common.announcements"), icon: <Icon name="pin" />, group: "shared" },
    { href: "/community/s/forum", label: tr("common.forum"), icon: <Icon name="posts" />, group: "shared" },
    { href: "/community/s/hello", label: tr("common.say_hello"), icon: <Icon name="hello" />, group: "shared" },
    { href: "/community/s/groups", label: tr("common.interest_groups"), icon: <Icon name="posts" />, group: "shared" },
    { href: "/community/s/events", label: tr("common.events"), icon: <Icon name="events" />, group: "shared" },
    { href: "/directory", label: tr("common.members"), icon: <Icon name="members" />, group: "network" },
    { href: "/", label: tr("common.chapters"), icon: <Icon name="globe" />, group: "network" },
    { href: "/me", label: tr("common.my_profile"), icon: <Icon name="me" />, group: "me" },
  ];
  return <Frame items={items}>{children}</Frame>;
}
