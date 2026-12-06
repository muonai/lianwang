import { langOr, tr, lang, LANGS } from "@/i18n";
import { getTr } from "@/i18n/server";
import { notFound } from "next/navigation";
import { db, withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { urlOn } from "@/lib/tenant";
import { TIME_ZONES } from "@/lib/timezones";
import { Notice, flash } from "@/components/Notice";
import { inspectPage, needsReview, type PageFindings } from "@/lib/page-html";
import { reviewPrompt } from "@/lib/page-prompt";
import { CopyButton } from "@/components/CopyButton";
import { createChapterAction, savePlatformSettingsAction } from "./actions";
import { getProfileFields, getSiteLanguage } from "@/lib/language";

export async function generateMetadata() {
  return { title: (await getTr())("common.platform"), robots: { index: false } };
}

type ChapterRow = { id: string; slug: string; name: string; kind: string; template: string; hosts: string[]; created_at: Date };

export default async function Platform({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("platform.manage", "/platform");
  if (chapter.kind !== "network") notFound();
  const { error, notice } = flash(await searchParams);
  const { terms } = await getSiteLanguage();
  const fields = await getProfileFields();
  const chapters = await db()<ChapterRow[]>`
    select c.id, c.slug, c.name, c.kind, c.template, c.created_at,
           array(select h.host from chapter_hosts h where h.chapter_id = c.id order by h.is_primary desc, h.host) as hosts
    from chapters c order by c.created_at`;
  // Member counts are chapter data, so each is read inside that chapter's own context.
  const counts = new Map<string, number>();
  for (const c of chapters) {
    const [{ n }] = await withContext({ chapterId: c.id, personId: person.id }, (tx) =>
      tx<{ n: number }[]>`select count(*)::int as n from memberships where chapter_id = ${c.id} and status = 'active'`,
    );
    counts.set(c.id, n);
  }
  // Published pages and news that run scripts or load from other websites, for a platform admin to look over.
  const allHosts = chapters.flatMap((c) => c.hosts);
  const flagged: { chapter: ChapterRow; id: string; title: string; html: string; findings: PageFindings; view: string; edit: string }[] = [];
  for (const c of chapters) {
    const pages = await withContext({ chapterId: c.id, personId: person.id }, (tx) =>
      tx<{ id: string; slug: string; title: string; html: string }[]>`select id, slug, title, html from pages where chapter_id = ${c.id} and status = 'published'`,
    );
    const news = await withContext({ chapterId: c.id, personId: person.id }, (tx) =>
      tx<{ id: string; title: string; html: string }[]>`select id, title, html from posts where chapter_id = ${c.id} and html <> ''`,
    );
    const items = [
      ...pages.map((p) => ({ ...p, view: `/${encodeURIComponent(p.slug)}`, edit: `/admin/pages/${p.id}` })),
      ...news.map((n) => ({ ...n, view: `/news/${n.id}`, edit: `/admin/posts/${n.id}` })),
    ];
    for (const p of items) {
      const findings = inspectPage(p.html, allHosts);
      if (needsReview(findings)) flagged.push({ chapter: c, id: p.id, title: p.title, html: p.html, findings, view: p.view, edit: p.edit });
    }
  }

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("common.platform")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card overflow-x-auto">
        <h2 className="font-bold mb-2">{tr("platform.sites")}</h2>
        <table className="grid-table" data-testid="chapters">
          <thead><tr><th>{tr("common.name_2")}</th><th>{tr("platform.short_name")}</th><th>{tr("common.type")}</th><th>{tr("platform.template")}</th><th>{tr("common.members")}</th><th>{tr("platform.addresses")}</th></tr></thead>
          <tbody>
            {chapters.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.name}</td>
                <td>{c.slug}</td>
                <td>{c.kind === "network" ? tr("platform.network_home") : c.kind === "site" ? tr("platform.site_only") : tr("common.chapter")}</td>
                <td>{c.template}</td>
                <td>{counts.get(c.id)}</td>
                <td>{c.hosts.map((h) => <div key={h}><a href={urlOn(h)}>{h}</a></div>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card overflow-x-auto" data-testid="scripted-pages">
        <h2 className="font-bold mb-1">{tr("platform.pages_with_scripts_or_outside_content")}</h2>
        <p className="muted text-sm mb-3">{tr("platform.admins_of_each_site_can_put_scripts")}</p>
        {flagged.length === 0 ? <p className="muted">{tr("platform.there_are_no_such_pages_at_the")}</p> : (
          <table className="grid-table">
            <thead><tr><th>{tr("platform.sites")}</th><th>{tr("common.pages")}</th><th>{tr("platform.scripts")}</th><th>{tr("platform.loads_from")}</th><th></th></tr></thead>
            <tbody>
              {flagged.map((f) => {
                const host = f.chapter.hosts[0];
                const url = host ? urlOn(host, f.view) : "#";
                return (
                  <tr key={f.id}>
                    <td>{f.chapter.name}</td>
                    <td><a href={url}>{f.title}</a></td>
                    <td>{f.findings.scripts}</td>
                    <td>{f.findings.loads.join("、") || tr("common.none")}</td>
                    <td>
                      <span className="flex flex-wrap gap-2">
                        <CopyButton className="btn btn-sm btn-ghost" label={tr("platform.copy_review_instructions_for_ai")} done={tr("common.copied")} text={reviewPrompt(tr, { siteName: f.chapter.name, pageTitle: f.title, pageUrl: url, findings: f.findings, html: f.html })} />
                        {host && <a className="btn btn-sm btn-ghost" href={urlOn(host, f.edit)}>{tr("platform.edit")}</a>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <section className="card max-w-2xl">
        <h2 className="font-bold mb-1">{tr("platform.new_chapter")}</h2>
        <p className="muted text-sm mb-3">{tr("platform.a_new_chapter_is_admitted_by_the")}</p>
        <form action={createChapterAction} className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="name">{tr("common.name_2")}</label><input id="name" name="name" className="input" placeholder={tr("platform.e_g_new_york_chapter")} required maxLength={60} /></div>
          <div><label className="label" htmlFor="slug">{tr("platform.short_name_used_as_the_subdomain")}</label><input id="slug" name="slug" className="input" placeholder="nyc" pattern="[a-z][a-z0-9-]{1,28}" required /></div>
          <div>
            <label className="label" htmlFor="kind">{tr("common.type")}</label>
            <select id="kind" name="kind" className="select" defaultValue="chapter">
              <option value="chapter">{tr("platform.chapter_a_site_and_a_community")}</option>
              <option value="site">{tr("platform.site_only_public_pages_no_community_looked")}</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="template">{tr("platform.template")}</label>
            <select id="template" name="template" className="select" defaultValue="quick">
              <option value="quick">{tr("platform.quick_start_one_page")}</option>
              <option value="standard">{tr("platform.standard_several_pages")}</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="language">{tr("common.interface_language")} / Language</label>
            <select id="language" name="language" className="select" defaultValue={lang()}>
              {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="timezone">{tr("platform.time_zone")}</label>
            <select id="timezone" name="timezone" className="select" defaultValue="America/Los_Angeles">
              {TIME_ZONES.map((z) => <option key={z.id} value={z.id}>{tr(z.label)}</option>)}
            </select>
          </div>
          <div><label className="label" htmlFor="admin_email">{tr("platform.first_admin_s_email")}</label><input id="admin_email" name="admin_email" type="email" className="input" /><p className="muted text-xs mt-1">{tr("platform.not_needed_for_a_site_only")}</p></div>
          <div><button className="btn" type="submit">{tr("platform.create")}</button></div>
        </form>
      </section>
      <form action={savePlatformSettingsAction} className="card max-w-2xl grid gap-4" data-testid="platform-settings">
        <div>
          <h2 className="font-bold">{tr("platform.platform_settings")}</h2>
          <p className="muted text-sm mt-1">{tr("platform.these_apply_to_the_whole_installation_the")}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="p-language">{tr("platform.default_language")} / Default language</label>
            <select id="p-language" name="language" className="select" defaultValue={langOr(chapter.settings.language)}>
              {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
        </div>
        <div><label className="label" htmlFor="p-intro">{tr("platform.home_page_introduction")}</label><textarea id="p-intro" name="intro" className="textarea !min-h-[4.5rem]" defaultValue={chapter.settings.intro ?? ""} maxLength={500} /></div>
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="label">{tr("platform.chinese_wording")}</legend>
          <div><label className="label" htmlFor="zh_member">{tr("platform.a_member_is_called")}</label><input id="zh_member" name="zh_member" className="input" defaultValue={terms.zh.member} maxLength={30} /></div>
          <div><label className="label" htmlFor="zh_chapter">{tr("platform.a_local_group_is_called")}</label><input id="zh_chapter" name="zh_chapter" className="input" defaultValue={terms.zh.chapter} maxLength={30} /></div>
          <div><label className="label" htmlFor="zh_community">{tr("platform.the_community_is_called")}</label><input id="zh_community" name="zh_community" className="input" defaultValue={terms.zh.community} maxLength={30} /></div>
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="label">English wording</legend>
          <div><label className="label" htmlFor="en_member">One member</label><input id="en_member" name="en_member" className="input" defaultValue={terms.en.member} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_members">Several members</label><input id="en_members" name="en_members" className="input" defaultValue={terms.en.members} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_community">The community</label><input id="en_community" name="en_community" className="input" defaultValue={terms.en.community} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_chapter">One local group</label><input id="en_chapter" name="en_chapter" className="input" defaultValue={terms.en.chapter} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_chapters">Several local groups</label><input id="en_chapters" name="en_chapters" className="input" defaultValue={terms.en.chapters} maxLength={30} /></div>
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="label">{tr("platform.asked_when_joining_the_name_is_always")}</legend>
          {([["field_year", tr("common.year_of_admission"), fields.year], ["field_major", tr("common.major"), fields.major]] as const).map(([name, label, value]) => (
            <div key={name}>
              <label className="label" htmlFor={name}>{label}</label>
              <select id={name} name={name} className="select" defaultValue={value}>
                <option value="required">{tr("platform.required")}</option>
                <option value="optional">{tr("platform.optional")}</option>
                <option value="hidden">{tr("platform.hidden")}</option>
              </select>
            </div>
          ))}
        </fieldset>
        <div><button className="btn" type="submit">{tr("platform.save_platform_settings")}</button></div>
      </form>
    </div>
  );
}
