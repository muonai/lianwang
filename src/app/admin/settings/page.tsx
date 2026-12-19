import { tr, lang, langs } from "@/i18n";
import { missingEntries } from "@/lib/languages";
import { proposeLanguageAction } from "../languages/actions";
import { requireCan } from "@/lib/guard";
import { Notice, flash } from "@/components/Notice";
import { withContext } from "@/lib/db";
import { timeZoneOr } from "@/lib/timezones";
import { ZoneSelect } from "@/components/ZoneSelect";
import { listSpaces } from "@/lib/community";
import { addSpaceAction, saveSettingsAction, setSpaceAudienceAction } from "../actions";

export default async function AdminSettings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("content.edit", "/admin/settings");
  const spaces = (await withContext({ chapterId: chapter.id, personId: person.id }, (tx) => listSpaces(tx, chapter.id))).filter((sp) => sp.kind === "posts");
  const { error, notice } = flash(await searchParams);
  const s = chapter.settings;
  return (
    <div className="grid gap-6 max-w-2xl">
      <h1 className="text-2xl font-bold">{tr("common.settings")}</h1>
      <Notice error={error} notice={notice} />
      <form action={saveSettingsAction} className="card grid gap-3">
        <div><label className="label" htmlFor="tagline">{tr("admin.tagline")}</label><input id="tagline" name="tagline" className="input" defaultValue={s.tagline ?? ""} maxLength={120} /></div>
        <div><label className="label" htmlFor="logoUrl">{tr("admin.emblem_picture_address_upload_it_under_admin")}</label><input id="logoUrl" name="logoUrl" className="input" defaultValue={s.logoUrl ?? ""} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="primaryColor">{tr("admin.main_colour")}</label><input id="primaryColor" name="primaryColor" type="color" className="input !p-1 h-10" defaultValue={s.primaryColor ?? "#1f5a2e"} /></div>
          <div><label className="label" htmlFor="accentColor">{tr("admin.accent_colour")}</label><input id="accentColor" name="accentColor" type="color" className="input !p-1 h-10" defaultValue={s.accentColor ?? "#b8503c"} /></div>
        </div>
        <div>
          <label className="label" htmlFor="language">{tr("common.interface_language")}</label>
          <select id="language" name="language" className="select" defaultValue={lang()}>
            {langs().map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
          <p className="muted text-xs mt-1">{tr("admin.the_whole_site_and_the_community_use")}</p>
        </div>
        <div>
          <label className="label" htmlFor="timezone">{tr("admin.this_chapter_s_time_zone_the_default")}</label>
          <ZoneSelect defaultValue={timeZoneOr(s.timezone)} />
        </div>
        <div><label className="label" htmlFor="contactEmail">{tr("admin.contact_email_shown_in_the_footer")}</label><input id="contactEmail" name="contactEmail" type="email" className="input" defaultValue={s.contactEmail ?? ""} /></div>
        <div><label className="label" htmlFor="footerText">{tr("admin.footer_text")}</label><input id="footerText" name="footerText" className="input" defaultValue={s.footerText ?? ""} maxLength={200} /></div>
        <div><button className="btn" type="submit" data-testid="save-settings">{tr("common.save")}</button></div>
      </form>

      <section className="card grid gap-3" data-testid="languages">
        <div>
          <h2 className="font-bold">{tr("admin.languages")}</h2>
          <p className="muted text-sm mt-1">{tr("admin.the_interface_comes_in_these_languages_to")}</p>
        </div>
        <ul className="grid gap-1 text-sm">
          {langs().map((l) => {
            const missing = Object.keys(missingEntries(l.id)).length;
            return <li key={l.id} data-testid={`language-${l.id}`}>{tr("admin.language_name_and_code", [l.label, l.id])} · {missing === 0 ? tr("admin.fully_translated") : tr("admin.entries_not_translated_yet", [missing])} · <a href={`/admin/languages/${l.id}`}>{tr("admin.download")}</a></li>;
          })}
        </ul>
        <form action={proposeLanguageAction} className="grid gap-3" data-testid="add-language">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="lang-code">{tr("admin.language_code_such_as_fr_ja_or")}</label><input id="lang-code" name="code" className="input" maxLength={20} required /></div>
            <div><label className="label" htmlFor="lang-name">{tr("admin.the_language_s_own_name")}</label><input id="lang-name" name="name" className="input" maxLength={30} required /></div>
          </div>
          <div><label className="label" htmlFor="lang-entries">{tr("admin.the_translated_file_paste_it_here")}</label><textarea id="lang-entries" name="entries" className="textarea font-mono text-xs" rows={6} required /></div>
          <div><button className="btn" type="submit">{tr("admin.check_it")}</button></div>
        </form>
      </section>
      <section className="card grid gap-4" data-testid="spaces-admin">
        <div>
          <h2 className="font-bold">{tr("admin.spaces_in_the_community")}</h2>
          <p className="muted text-sm mt-1">{tr("admin.each_space_sets_how_widely_its_posts")}</p>
        </div>
        <ul className="grid gap-2">
          {spaces.map((sp) => (
            <li key={sp.slug} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{sp.name}</span>
              <form action={setSpaceAudienceAction} className="flex items-center gap-2">
                <input type="hidden" name="slug" value={sp.slug} />
                <select name="mode" className="select !w-auto !py-1 text-sm" aria-label={tr("admin.audience_for", [sp.name])} defaultValue={sp.max_audience === "chapter" ? "chapter" : sp.default_audience === "chapter" ? "optin" : "network"}>
                  <option value="network">{tr("admin.shared_with_all_chapters_by_default")}</option>
                  <option value="optin">{tr("admin.this_chapter_by_default_the_writer_may")}</option>
                  <option value="chapter">{tr("admin.this_chapter_only_cannot_be_shared")}</option>
                </select>
                <button className="btn btn-sm btn-ghost" type="submit">{tr("common.save")}</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addSpaceAction} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto_auto] items-end border-t pt-4" style={{ borderColor: "var(--line)" }}>
          <div><label className="label" htmlFor="space-name">{tr("admin.new_space_name")}</label><input id="space-name" name="name" className="input" placeholder={tr("admin.e_g_jobs_referrals")} maxLength={20} required /></div>
          <div><label className="label" htmlFor="space-about">{tr("admin.one_line_description_optional")}</label><input id="space-about" name="about" className="input" maxLength={200} /></div>
          <div>
            <label className="label" htmlFor="space-audience">{tr("admin.audience")}</label>
            <select id="space-audience" name="audience" className="select" defaultValue="network">
              <option value="network">{tr("common.all_chapters")}</option>
              <option value="chapter">{tr("common.this_chapter_only")}</option>
            </select>
          </div>
          <button className="btn" type="submit">{tr("admin.add_space")}</button>
        </form>
      </section>
    </div>
  );
}
