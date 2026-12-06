"use client";
import { useTr } from "@/i18n/client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export type MainNavItem = { href: string; label: string; /** Paths that count as "inside" this item. Defaults to an exact match on href. */ prefixes?: string[]; kind?: "link" | "person" | "button" };

/** The site header's links, with the one the visitor is on marked as current. */
export function MainNav({ items }: { items: MainNavItem[] }) {
  const tr = useTr();
  const pathname = decodeURIComponent(usePathname());
  const current = (i: MainNavItem) =>
    i.prefixes ? i.prefixes.some((p) => pathname === p || pathname.startsWith(p + "/")) : pathname === decodeURIComponent(i.href);
  // On a phone the menu scrolls sideways; bring the current item into view.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" }); }, [pathname]);
  return (
    <nav ref={ref} aria-label={tr("ui.main_navigation")} className="main-nav flex items-center gap-x-5 gap-y-1 text-[0.95rem] max-sm:w-[calc(100%+2rem)] max-sm:-mx-4 max-sm:px-4 max-sm:overflow-x-auto max-sm:whitespace-nowrap sm:flex-wrap sm:ml-auto">
      {items.map((i) => (
        <a
          key={i.href + i.label}
          href={i.href}
          aria-current={current(i) ? "page" : undefined}
          className={i.kind === "button" ? "btn btn-sm btn-ghost" : i.kind === "person" ? "font-semibold" : undefined}
        >
          {i.label}
        </a>
      ))}
    </nav>
  );
}
