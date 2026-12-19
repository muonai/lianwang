import { langOr, tr, lang, list, msg, translator, wordsFor, wordsUsedBy, langs, type Word } from "@/i18n";
import { getTr } from "@/i18n/server";
import { notFound } from "next/navigation";
import { db, withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { urlOn } from "@/lib/tenant";
import { DEFAULT_TIME_ZONE, timeZoneOr } from "@/lib/timezones";
import { ZoneSelect } from "@/components/ZoneSelect";
import { Notice, flash } from "@/components/Notice";
import { inspectPage, needsReview, type PageFindings } from "@/lib/page-html";
import { reviewPrompt } from "@/lib/page-prompt";
import { CopyButton } from "@/components/CopyButton";
import { createChapterAction, removeEverywhereAction, removeLanguageAction, savePlatformSettingsAction, updateSiteAction } from "./actions";
import { loadLanguages } from "@/lib/languages";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { getProfileFields, getSiteLanguage, languagesInUse } from "@/lib/language";
import { MAX_FIELDS } from "@/lib/profile";
import { MAX_LABELS, labelsOr } from "@/lib/spaces";

export async function generateMetadata() {
  return { title: (await getTr())("common.platform"), robots: { index: false } };
}

type ChapterRow = { id: string; slug: string; name: string; kind: string; settings: { language?: string; timezone?: string }; hosts: string[]; created_at: Date };

const WORD_LABEL: Record<Word, string> = {
  member: msg("platform.word_member"), members: msg("platform.word_members"), chapter: msg("platform.word_chapter"),
  chapters: msg("platform.word_chapters"), community: msg("platform.word_community"),
};

export default async function Platform({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("platform.manage", "/platform");
  if (chapter.kind !== "network") notFound();
  const sp = await searchParams;
  const { error, notice } = flash(sp);
  const { terms } = await getSiteLanguage();
  const fields = await getProfileFields();
  const added = await loadLanguages();
  const inUse = await languagesInUse();
  const labels = labelsOr(chapter.settings.forumLabels);
  const chapters = await db()<ChapterRow[]>`
    select c.id, c.slug, c.name, c.kind, c.settings, c.created_at,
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
  const editing = chapters.find((c) => c.slug === sp.edit);
  // Admins named for the site who have not joined yet, so the platform admin can see why it has no members.
  const invited = editing?.kind === "chapter"
    ? (await withContext({ chapterId: editing.id, personId: person.id }, (tx) => tx<{ email: string }[]>`
        select distinct email from invitations where chapter_id = ${editing.id} and grant_role = 'admin' and email is not null
          and revoked_at is null and expires_at > now() and used_count < max_uses order by email`)).map((r) => r.email)
    : [];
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
          <thead><tr><th>{tr("common.name_2")}</th><th>{tr("platform.short_name")}</th><th>{tr("common.type")}</th><th>{tr("common.members")}</th><th>{tr("platform.addresses")}</th><th></th></tr></thead>
          <tbody>
            {chapters.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.name}</td>
                <td>{c.slug}</td>
                <td>{c.kind === "network" ? tr("platform.network_home") : c.kind === "site" ? tr("platform.site_only") : tr("common.chapter")}</td>
                <td>{counts.get(c.id)}</td>
                <td>{c.hosts.map((h) => <div key={h}><a href={urlOn(h)}>{h}</a></div>)}</td>
                <td><a href={`/platform?edit=${c.slug}#edit-site`}>{tr("platform.edit")}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {editing && (
        <form action={updateSiteAction} className="card max-w-2xl grid gap-3" id="edit-site" data-testid="edit-site">
          <h2 className="font-bold">{tr("platform.edit_site", [editing.name])}</h2>
          <input type="hidden" name="slug" value={editing.slug} />
          <div><label className="label" htmlFor="edit-name">{tr("common.name_2")}</label><input id="edit-name" name="name" className="input" defaultValue={editing.name} maxLength={60} required /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="edit-language">{tr("common.interface_language")}</label>
              <select id="edit-language" name="language" className="select" defaultValue={langOr(editing.settings.language, langOr(chapter.settings.language))}>
                {langs().map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </select>
            </div>
            <div><label className="label" htmlFor="edit-timezone">{tr("platform.time_zone")}</label><ZoneSelect id="edit-timezone" defaultValue={timeZoneOr(editing.settings.timezone)} /></div>
          </div>
          <p className="muted text-sm">{tr("platform.short_name_and_type_cannot_be_changed", [editing.slug, editing.kind === "network" ? tr("platform.network_home") : editing.kind === "site" ? tr("platform.site_only") : tr("common.chapter")])}</p>
          {editing.kind === "chapter" && (
            <div>
              <label className="label" htmlFor="edit-admin">{tr("platform.add_an_admin_by_email_optional")}</label>
              <input id="edit-admin" name="admin_email" type="email" className="input" />
              <p className="muted text-xs mt-1">{tr("platform.someone_with_a_profile_becomes_an_admin")}</p>
              {invited.length > 0 && <p className="text-sm mt-2" data-testid="invited-admins">{tr("platform.invited_as_admin_not_joined_yet", [list(invited)])}</p>}
            </div>
          )}
          <div className="flex gap-3"><button className="btn" type="submit">{tr("platform.save_site")}</button><a className="btn btn-ghost" href="/platform">{tr("common.cancel")}</a></div>
        </form>
      )}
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
                    <td>{f.findings.loads.join(", ") || tr("common.none")}</td>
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
        <p className="muted text-sm mb-3">{tr("platform.after_creating_run_the_address_mapping")}</p>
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
            <label className="label" htmlFor="language">{tr("common.interface_language")}</label>
            <select id="language" name="language" className="select" defaultValue={lang()}>
              {langs().map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="timezone">{tr("platform.time_zone")}</label>
            <ZoneSelect defaultValue={DEFAULT_TIME_ZONE} />
          </div>
          <div><label className="label" htmlFor="admin_email">{tr("platform.first_admin_s_email")}</label><input id="admin_email" name="admin_email" type="email" className="input" /><p className="muted text-xs mt-1">{tr("platform.not_needed_for_a_site_only")}</p></div>
          <div><button className="btn" type="submit">{tr("platform.create")}</button></div>
        </form>
      </section>
      <section className="card max-w-2xl grid gap-2" data-testid="added-languages">
        <h2 className="font-bold">{tr("platform.added_languages")}</h2>
        {added.length === 0 ? <p className="muted text-sm">{tr("platform.none_added_an_admin_adds_one_under")}</p> : (
          <ul className="grid gap-2">
            {added.map((l) => (
              <li key={l.code} className="flex flex-wrap items-center gap-3">
                <span>{tr("admin.language_name_and_code", [l.name, l.code])}</span>
                <form action={removeLanguageAction}><input type="hidden" name="code" value={l.code} /><ConfirmSubmit className="btn btn-sm btn-danger" label={tr("platform.remove_language")} /></form>
              </li>
            ))}
          </ul>
        )}
      </section>
      <form action={removeEverywhereAction} className="card max-w-2xl grid gap-3" data-testid="remove-everywhere">
        <div>
          <h2 className="font-bold">{tr("platform.remove_a_person_everywhere")}</h2>
          <p className="muted text-sm mt-1">{tr("platform.for_someone_who_left_or_was_banned")}</p>
        </div>
        <div><label className="label" htmlFor="remove-email">{tr("platform.their_email_address")}</label><input id="remove-email" name="email" type="email" className="input" required /></div>
        <div><ConfirmSubmit className="btn btn-danger" label={tr("platform.remove_everywhere")} /></div>
      </form>
      <form action={savePlatformSettingsAction} className="card max-w-2xl grid gap-4" data-testid="platform-settings">
        <div>
          <h2 className="font-bold">{tr("platform.platform_settings")}</h2>
          <p className="muted text-sm mt-1">{tr("platform.these_apply_to_the_whole_installation_the")}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="p-language">{tr("platform.default_language")}</label>
            <select id="p-language" name="language" className="select" defaultValue={langOr(chapter.settings.language)}>
              {langs().map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
        </div>
        <div><label className="label" htmlFor="p-intro">{tr("platform.home_page_introduction")}</label><textarea id="p-intro" name="intro" className="textarea !min-h-[4.5rem]" defaultValue={chapter.settings.intro ?? ""} maxLength={500} /></div>
        {inUse.map((l) => {
          const words = wordsFor(l.id, terms);
          return (
            <fieldset key={l.id} className="grid gap-3 sm:grid-cols-3">
              <legend className="label">{tr("platform.wording_in", [l.label])}</legend>
              {wordsUsedBy(l.id).map((w) => (
                <div key={w}><label className="label" htmlFor={`${l.id}_${w}`}>{tr(WORD_LABEL[w])}</label><input id={`${l.id}_${w}`} name={`${l.id}_${w}`} className="input" defaultValue={words[w]} maxLength={30} /></div>
              ))}
            </fieldset>
          );
        })}
        <fieldset className="grid gap-2" data-testid="profile-fields">
          <legend className="label">{tr("platform.profile_fields_name_tags_and_introduction")}</legend>
          {/* The fields it has, then empty rows up to the limit: a row with no label is not saved. */}
          {[...fields, ...Array.from({ length: Math.min(2, MAX_FIELDS - fields.length) }, () => null)].map((f, i) => (
            <div key={f?.id ?? `new${i}`} className="grid gap-2 grid-cols-2 sm:grid-cols-4" data-testid="profile-field-row">
              <input type="hidden" name={`pf_id_${i}`} value={f?.id ?? ""} />
              {inUse.map((l) => (
                <input key={l.id} name={`pf_label_${l.id}_${i}`} className="input" defaultValue={f ? f.label[l.id] ?? (Object.keys(f.label).length === 0 ? translator(l.id, terms)("ui.link") : "") : ""} maxLength={40} placeholder={tr("platform.field_label_in", [l.label])} aria-label={tr("platform.field_label_in", [l.label])} />
              ))}
              <select name={`pf_kind_${i}`} className="select" defaultValue={f?.kind ?? "text"} aria-label={tr("platform.field_kind")}>
                <option value="text">{tr("platform.short_text")}</option>
                <option value="link">{tr("ui.link")}</option>
              </select>
              <select name={`pf_ask_${i}`} className="select" defaultValue={f ? (f.required ? "required" : "optional") : "optional"} aria-label={tr("platform.asked")}>
                <option value="required">{tr("platform.required")}</option>
                <option value="optional">{tr("platform.optional")}</option>
                {f && <option value="remove">{tr("platform.remove_this_field")}</option>}
              </select>
            </div>
          ))}
        </fieldset>
        <fieldset className="grid gap-2" data-testid="forum-labels">
          <legend className="label">{tr("platform.forum_labels_what_a_post_is_about")}</legend>
          {[...labels, ...Array.from({ length: Math.min(2, MAX_LABELS - labels.length) }, () => null)].map((l, i) => (
            <div key={l?.code ?? `new${i}`} className="grid gap-2 grid-cols-2" data-testid="forum-label-row">
              <input type="hidden" name={`fl_code_${i}`} value={l?.code ?? ""} />
              {inUse.map((g) => (
                <input key={g.id} name={`fl_name_${g.id}_${i}`} className="input" defaultValue={l?.name[g.id] ?? ""} maxLength={30} placeholder={tr("platform.field_label_in", [g.label])} aria-label={tr("platform.field_label_in", [g.label])} />
              ))}
            </div>
          ))}
        </fieldset>
        <div><button className="btn" type="submit">{tr("platform.save_platform_settings")}</button></div>
      </form>
    </div>
  );
}
