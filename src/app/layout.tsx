import { tr, locale } from "@/i18n";
import { I18nProvider } from "@/i18n/client";
import { getSiteLanguage } from "@/lib/language";
/* eslint-disable @next/next/no-img-element */
import type { Metadata, Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import "./globals.css";
import { getContext } from "@/lib/auth";
import { can } from "@/lib/access";
import { getNav } from "@/lib/site";
import { MainNav, type MainNavItem } from "@/components/MainNav";
import { getHost, hostForChapter, listChapters, urlOn } from "@/lib/tenant";

const color = (v: string | undefined, fallback: string) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);

// viewport-fit lets the phone tab bar keep clear of the home indicator.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await getContext();
  if (!ctx) return { title: tr("site.site_not_found") };
  return {
    title: { default: ctx.chapter.name, template: `%s - ${ctx.chapter.name}` },
    description: ctx.chapter.settings.tagline,
    icons: ctx.chapter.settings.logoUrl ? { icon: ctx.chapter.settings.logoUrl } : undefined,
  };
}

// suppressHydrationWarning on <html>: browser extensions add attributes there before React loads,
// which is harmless. It applies to that one element only, not to the page content.
export default async function RootLayout({ children }: { children: ReactNode }) {
  const ctx = await getContext();
  if (!ctx) {
    return (
      <html lang={locale()} suppressHydrationWarning>
        <body>
          <main className="mx-auto max-w-xl px-4 py-24 text-center">
            <h1 className="text-2xl font-bold">{tr("site.site_not_found")}</h1>
            <p className="muted mt-2">{tr("site.there_is_no_site_at_this_address")}</p>
          </main>
        </body>
      </html>
    );
  }
  const { chapter, session, viewer } = ctx;
  const site = await getSiteLanguage();
  const s = chapter.settings;
  const nav = chapter.kind === "network" ? [{ slug: "", title: tr("common.chapters") }] : await getNav(chapter.id);
  // A site of public pages only has no community, and so nothing to sign in for.
  const hasCommunity = chapter.kind !== "site";
  // Every chapter site links to the network home and the global community. Just links, no claim.
  const network = chapter.kind !== "network" ? (await listChapters()).find((c) => c.kind === "network") : undefined;
  const networkHost = network ? await hostForChapter(network.id, await getHost()) : null;
  const isNetwork = chapter.kind === "network";
  const items: MainNavItem[] = [
    ...nav.map((n) => ({ href: `/${encodeURIComponent(n.slug)}`, label: n.title })),
    // On the network home the member list is part of the global community.
    ...(hasCommunity ? [{ href: "/community", label: isNetwork ? tr("common.global_community") : tr("common.community"), prefixes: isNetwork ? ["/community", "/directory"] : ["/community"] }] : []),
    ...(can(viewer, "content.edit") ? [{ href: "/admin", label: tr("common.admin"), prefixes: ["/admin"] }] : []),
    ...(isNetwork && viewer.isPlatformAdmin ? [{ href: "/platform", label: tr("common.platform"), prefixes: ["/platform"] }] : []),
    ...(session?.person
      ? [{ href: "/me", label: session.person.name, prefixes: ["/me"], kind: "person" as const }]
      : hasCommunity ? [{ href: "/signin", label: tr("common.sign_in"), prefixes: ["/signin"], kind: "button" as const }] : []),
  ];
  const style = { "--brand": color(s.primaryColor, "#1f5a2e"), "--accent": color(s.accentColor, "#b8503c") } as CSSProperties;

  return (
    <html lang={locale()} suppressHydrationWarning>
      <body style={style}>
        <I18nProvider lang={site.lang} terms={site.terms} added={site.added && { code: site.added.code, name: site.added.name, entries: site.added.entries }}>
        <header className="bg-white border-b" style={{ borderColor: "var(--line)" }}>
          <div className="mx-auto max-w-screen-2xl px-4 py-3 sm:py-4 flex flex-wrap items-center gap-x-6 gap-y-2 sm:gap-y-3">
            <a href="/" className="flex items-center gap-3 hover:no-underline">
              {s.logoUrl && <img src={s.logoUrl} alt="" className="h-9 sm:h-12 w-auto" />}
              <span>
                <span className="block text-lg font-bold leading-tight" style={{ color: "var(--brand)" }}>{chapter.name}</span>
                {s.tagline && <span className="hidden sm:block text-xs muted">{s.tagline}</span>}
              </span>
            </a>
            <MainNav items={items} />
          </div>
        </header>
        <main className="mx-auto max-w-screen-2xl px-4 py-5 sm:py-8">{children}</main>
        <footer className="mx-auto max-w-screen-2xl px-4 py-8 text-sm muted border-t" style={{ borderColor: "var(--line)" }}>
          <div>{s.footerText || chapter.name}</div>
          {s.contactEmail && <div>{tr("site.contact_email", [s.contactEmail])}</div>}
          {network && networkHost && (
            <div className="mt-3" data-testid="network-line">
              <a href={urlOn(networkHost)}>{tr("common.chapters")}</a> · <a href={urlOn(networkHost, "/community")}>{tr("common.global_community")}</a>
            </div>
          )}
        </footer>
        </I18nProvider>
      </body>
    </html>
  );
}
