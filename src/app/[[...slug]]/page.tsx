import { tr } from "@/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSite } from "@/lib/guard";
import { getPublicPage, listEvents } from "@/lib/site";
import { hostForChapter, getHost, listChapters, urlOn } from "@/lib/tenant";
import { PageView } from "@/components/PageView";
import { escapeHtml } from "@/lib/page-html";
import { fillPlaceholders, hasPlaceholder } from "@/lib/page-render";
import { getSiteLanguage } from "@/lib/language";

type Props = { params: Promise<{ slug?: string[] }> };

function slugOf(parts: string[] | undefined): string {
  return (parts ?? [])
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    })
    .join("/");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { chapter } = await requireSite();
  const slug = slugOf((await params).slug);
  if (chapter.kind === "network") return {};
  const page = await getPublicPage(chapter.id, slug);
  return page && slug ? { title: page.title } : {};
}

async function NetworkHome({ name, tagline, intro }: { name: string; tagline?: string; intro?: string }) {
  const host = await getHost();
  const chapters = (await listChapters()).filter((c) => c.kind === "chapter");
  const links = await Promise.all(
    chapters.map(async (c) => ({ c, host: await hostForChapter(c.id, host) })),
  );
  return (
    <div className="grid gap-8">
      <section className="rounded-xl text-white px-6 py-10 sm:px-10" style={{ background: "var(--brand)" }}>
        <h1 className="text-3xl sm:text-4xl font-bold">{name}</h1>
        {tagline && <p className="mt-3 text-lg opacity-90">{tagline}</p>}
        <p className="mt-4 opacity-90 max-w-2xl">{intro || tr("site.a_shared_home_for_chapters_each_chapter")}</p>
      </section>
      <section>
        <h2 className="text-xl font-bold mb-4" style={{ color: "var(--brand)" }}>{tr("common.chapters")}</h2>
        <ul className="grid gap-4 sm:grid-cols-2" data-testid="chapter-list">
          {links.map(({ c, host }) => (
            <li key={c.id} className="card">
              <a className="text-lg font-semibold" href={host ? urlOn(host) : "#"}>{c.name}</a>
              {c.settings.tagline && <p className="muted text-sm mt-1">{c.settings.tagline}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default async function Page({ params }: Props) {
  const { chapter } = await requireSite();
  const slug = slugOf((await params).slug);
  if (chapter.kind === "network") {
    if (slug) notFound();
    return <NetworkHome name={chapter.name} tagline={chapter.settings.tagline} intro={chapter.settings.intro} />;
  }
  const page = await getPublicPage(chapter.id, slug);
  if (!page) notFound();
  // The home page always shows upcoming public events, even if the page does not ask for them.
  const html = slug === "" && !hasPlaceholder(page.html, "events") && (await listEvents(chapter.id, 3)).some((e) => e.starts_at.getTime() > Date.now())
    ? `${page.html}\n<section><h2>${escapeHtml(tr("common.upcoming_events"))}</h2><site-events limit="3"></site-events></section>`
    : page.html;
  const { lang } = await getSiteLanguage();
  return (
    <article className="grid gap-6">
      {slug && <h1 className="text-2xl font-bold">{page.title}</h1>}
      <PageView html={await fillPlaceholders(html, chapter.id)} title={page.title} lang={lang} primaryColor={chapter.settings.primaryColor} accentColor={chapter.settings.accentColor} />
    </article>
  );
}
