"use client";
import { useTr } from "@/i18n/client";
import { groupName } from "@/lib/spaces";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: ReactNode; group: string };

const TABS = ["/community", "/community/s/forum", "/community/s/groups", "/community/s/events", "/me"];

function isCurrent(pathname: string, href: string) {
  if (!href.startsWith("/") || href === "/") return false;
  // the feed and My profile have other items beneath their addresses, so they match exactly.
  return href === "/community" || href === "/me" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

/** The community's sidebar: a column on wide screens, a row of chips on phones. */
export function SideNav({ items }: { items: NavItem[] }) {
  const tr = useTr();
  const pathname = decodeURIComponent(usePathname());
  const groups = [...new Set(items.map((i) => i.group))];
  // The phone's row of chips scrolls sideways; bring the current one into view.
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => { chips.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" }); }, [pathname]);
  return (
    <nav aria-label={tr("community.community_navigation")}>
      <div className="hidden lg:block">
        {groups.map((g) => (
          <div key={g}>
            {g && <div className="side-group">{groupName(tr, g)}</div>}
            {items.filter((i) => i.group === g).map((i) => (
              <a key={i.href} href={i.href} className="side-link" aria-current={isCurrent(pathname, i.href) ? "page" : undefined}>
                {i.icon}
                {i.label}
              </a>
            ))}
          </div>
        ))}
      </div>
      <div ref={chips} className="lg:hidden flex gap-2 overflow-x-auto pb-2 -mx-4 px-4">
        {items.map((i) => (
          <a key={i.href} href={i.href} className="chip-link" aria-current={isCurrent(pathname, i.href) ? "page" : undefined}>
            {i.label}
          </a>
        ))}
      </div>
      {/* Phones: the places people go most, fixed at the bottom. Everything else is in the chips above. */}
      <div className="tabbar" data-testid="tabbar">
        {TABS.map((href) => items.find((i) => i.href === href)).filter((i) => i !== undefined).map((i) => (
          <a key={i.href} href={i.href} aria-current={isCurrent(pathname, i.href) ? "page" : undefined}>
            {i.icon}
            <span>{i.href === "/me" ? tr("community.me") : i.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
