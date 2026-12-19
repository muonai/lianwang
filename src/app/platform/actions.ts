"use server";
import { getTr } from "@/i18n/server";
import { MAX_FIELDS, fieldsOr } from "@/lib/profile";
import { MAX_LABELS, labelsOr } from "@/lib/spaces";
import { invalidateLanguages } from "@/lib/languages";
import { invalidateSite } from "@/lib/site";
import { redirect } from "@/lib/action";
import { db, withContext } from "@/lib/db";
import { getContext, normalizeEmail } from "@/lib/auth";
import { can } from "@/lib/access";
import { audit } from "@/lib/audit";
import { withQuery } from "@/lib/guard";
import { invalidateHosts, getHost } from "@/lib/tenant";
import { templatePages } from "@/lib/templates";
import { timeZoneOr } from "@/lib/timezones";
import { DEFAULT_SPACES, insertDefaultSpaces } from "@/lib/spaces";
import { langs, WORDS, langOr, termsOr, translator } from "@/i18n";
import { languagesInUse, getSiteLanguage } from "@/lib/language";
import { createInvitation } from "@/lib/invitations";
import { sendEmail } from "@/lib/email";
import { urlOn } from "@/lib/tenant";

const str = (form: FormData, key: string, max = 200) => String(form.get(key) ?? "").trim().slice(0, max);

/**
 * Creates a chapter: its row, its address, a starter page, and
 * a first admin. If that person has no account yet they get a single-use invitation by email.
 * The address still has to be mapped to the app once (infra/map-domain.sh).
 */
export async function createChapterAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const admin = ctx?.session?.person;
  if (!ctx || !admin || ctx.chapter.kind !== "network" || !can(ctx.viewer, "platform.manage")) redirect("/");

  const name = str(form, "name", 60);
  const slug = str(form, "slug", 30).toLowerCase();
  const site = await getSiteLanguage();
  const language = langOr(form.get("language"), site.lang);
  const say = translator(language, site.terms); // the new chapter's own language, for its starting pages and spaces
  // A site of public pages only has no community and no admins of its own.
  const kind = form.get("kind") === "site" ? "site" : "chapter";
  const adminEmail = kind === "site" ? "" : normalizeEmail(str(form, "admin_email"));
  if (!name || !/^[a-z][a-z0-9-]{1,28}$/.test(slug) || (kind === "chapter" && !adminEmail)) {
    redirect(withQuery("/platform", { error: tr("platform.add_a_name_a_valid_short_name") }));
  }
  // New chapters live beside the network home: global.example.org -> <slug>.example.org.
  const current = await getHost();
  const parent = current.split(".").slice(1).join(".") || current;
  const host = `${slug}.${parent}`;

  const sql = db();
  const [taken] = await sql`select 1 from chapters where slug = ${slug} union all select 1 from chapter_hosts where host = ${host}`;
  if (taken) redirect(withQuery("/platform", { error: tr("platform.that_short_name_or_address_is_already") }));

  const [first] = adminEmail ? await sql<{ id: string }[]>`select id from persons where email = ${adminEmail}` : [];
  const chapterId = crypto.randomUUID();

  // One transaction: the chapter, its address, its starter pages and its first admin exist together or not at all.
  const invite = await withContext({ chapterId, personId: admin.id }, async (tx) => {
    await tx`insert into chapters (id, slug, name, kind, template, settings)
             values (${chapterId}, ${slug}, ${name}, ${kind}, 'standard', ${tx.json({ primaryColor: "#1f5a2e", accentColor: "#b8503c", timezone: timeZoneOr(form.get("timezone")), language })})`;
    await tx`insert into chapter_hosts (host, chapter_id, is_primary) values (${host}, ${chapterId}, true)`;
    let order = 0;
    for (const p of templatePages({ name }, say).pages) {
      await tx`insert into pages (chapter_id, slug, title, html, status, show_in_nav, nav_order)
               values (${chapterId}, ${p.slug}, ${p.title}, ${p.html}, 'published', ${p.show_in_nav}, ${order++})`;
    }
    await audit(tx, { chapterId, actorId: admin.id, actorKind: "platform", action: "chapter.created", target: slug, detail: { host, kind, adminEmail } });
    if (kind === "site") return null;
    await insertDefaultSpaces(tx, chapterId, name, DEFAULT_SPACES, say);
    if (first) {
      await tx`insert into memberships (chapter_id, person_id, role, invited_by) values (${chapterId}, ${first.id}, 'admin', ${admin.id})`;
      return null;
    }
    return createInvitation(tx, { chapterId, createdBy: admin.id, email: adminEmail, role: "admin", maxUses: 1, days: 30 });
  });
  invalidateHosts();

  if (invite && adminEmail) {
    await sendEmail({
      to: adminEmail,
      subject: tr("platform.the_site_for_has_been_created", [name]),
      text: tr("platform.hello_the_site_for_has_been_created", [name, urlOn(host), urlOn(host, `/join/${invite.token}`)]),
    });
  }
  redirect(withQuery("/platform", { notice: tr(kind === "site" ? "platform.created_site" : first ? "platform.created_with_admin" : "platform.created_and_invited", [name, host]) }));
}

/**
 * Installation-wide choices, kept on the network home: the default language, what
 * a member, a chapter and the community are called, and which profile fields are asked for.
 */
export async function savePlatformSettingsAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const admin = ctx?.session?.person;
  if (!ctx || !admin || ctx.chapter.kind !== "network" || !can(ctx.viewer, "platform.manage")) redirect("/");
  const word = (k: string) => str(form, k, 30);
  // Names are asked for only in the languages the sites use. What was written in any other language is kept.
  const inUse = await languagesInUse();
  const oldFields = new Map(fieldsOr(ctx.chapter.settings.profileFields).map((f) => [f.id, f.label]));
  const oldLabels = new Map(labelsOr(ctx.chapter.settings.forumLabels).map((l) => [l.code, l.name]));
  // One row per field. A row keeps its id, so the values people already typed stay attached; a new row gets a fresh one.
  const taken = new Set([...Array.from({ length: MAX_FIELDS + 2 }, (_, i) => str(form, `pf_id_${i}`, 30)), ...Array.from({ length: MAX_LABELS + 2 }, (_, i) => str(form, `fl_code_${i}`, 30))].filter(Boolean));
  const newId = (label: Record<string, string>) => {
    // Named after its first label where that makes a usable id ("Job title" -> job_title), so an export reads well.
    const named = (Object.values(label).find(Boolean) ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
    const id = /^[a-z]/.test(named) && !taken.has(named) ? named : `f${crypto.randomUUID().slice(0, 8)}`;
    taken.add(id);
    return id;
  };
  const rows = Array.from({ length: MAX_FIELDS + 2 }, (_, i) => {
    const label = Object.fromEntries(inUse.map((l) => [l.id, str(form, `pf_label_${l.id}_${i}`, 40)]));
    return { id: str(form, `pf_id_${i}`, 30), label, kind: form.get(`pf_kind_${i}`), required: form.get(`pf_ask_${i}`) === "required", remove: form.get(`pf_ask_${i}`) === "remove" };
  }).filter((r) => !r.remove && Object.values(r.label).some(Boolean)).map((r) => ({ ...r, id: r.id || newId(r.label), label: { ...oldFields.get(r.id), ...r.label } }));
  // A label keeps its code, which is what posts store; a new one is named after its first name, like a field.
  const labelRows = Array.from({ length: MAX_LABELS + 2 }, (_, i) => {
    const name = Object.fromEntries(inUse.map((l) => [l.id, str(form, `fl_name_${l.id}_${i}`, 30)]));
    return { code: str(form, `fl_code_${i}`, 30), name };
  }).filter((r) => Object.values(r.name).some(Boolean)).map((r) => ({ ...r, code: r.code || newId(r.name), name: { ...oldLabels.get(r.code), ...r.name } }));
  const settings = {
    language: langOr(form.get("language")),
    terms: termsOr({ ...termsOr(ctx.chapter.settings.terms), ...Object.fromEntries(inUse.map((l) => [l.id, Object.fromEntries(WORDS.map((w) => [w, word(`${l.id}_${w}`)]))])) }),
    profileFields: fieldsOr(rows),
    forumLabels: labelsOr(labelRows),
    intro: str(form, "intro", 500),
  };
  await withContext({ chapterId: ctx.chapter.id, personId: admin.id }, async (tx) => {
    await tx`update chapters set settings = settings || ${tx.json(settings as never)} where id = ${ctx.chapter.id}`;
    await audit(tx, { chapterId: ctx.chapter.id, actorId: admin.id, actorKind: "platform", action: "platform.settings_saved" });
  });
  invalidateHosts();
  redirect(withQuery("/platform", { notice: translator(settings.language, settings.terms)("platform.platform_settings_saved") }));
}

/**
 * Removes a person from every chapter at once and ends their sign-ins: for someone who
 * left the organisation or was banned. Their profile and posts stay, and an invitation
 * lets them join again. Each chapter's log records it as a platform admin's change.
 */
export async function removeEverywhereAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const admin = ctx?.session?.person;
  if (!ctx || !admin || ctx.chapter.kind !== "network" || !can(ctx.viewer, "platform.manage")) redirect("/");
  const email = normalizeEmail(str(form, "email"));
  const sql = db();
  const [target] = email ? await sql<{ id: string; name: string; is_admin: boolean }[]>`
    select p.id, p.name, exists (select 1 from platform_admins a where a.person_id = p.id) as is_admin from persons p where p.email = ${email}` : [];
  if (!target) redirect(withQuery("/platform", { error: tr("platform.nobody_has_that_email_address") }));
  // A platform admin is not removed this way: that would be one platform admin locking out another, or themselves.
  if (target.is_admin) redirect(withQuery("/platform", { error: tr("platform.a_platform_admin_cannot_be_removed_this") }));

  let removed = 0;
  // Chapters are isolated from each other, so each one is changed in its own context.
  for (const c of await sql<{ id: string }[]>`select id from chapters where kind = 'chapter'`) {
    await withContext({ chapterId: c.id, personId: admin.id }, async (tx) => {
      const [row] = await tx`update memberships set status = 'removed'
        where chapter_id = ${c.id} and person_id = ${target.id} and status <> 'removed' returning id`;
      if (!row) return;
      removed++;
      await audit(tx, { chapterId: c.id, actorId: admin.id, actorKind: "platform", action: "member.removed", target: target.id, detail: { everywhere: true } });
    });
  }
  await sql`delete from sessions where person_id = ${target.id}`;
  redirect(withQuery("/platform", { notice: tr("platform.removed_from_chapters", [removed, target.name]) }));
}

/** Removes a language the installation added. Sites that chose it fall back to the default language at once. */
export async function removeLanguageAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const admin = ctx?.session?.person;
  if (!ctx || !admin || ctx.chapter.kind !== "network" || !can(ctx.viewer, "platform.manage")) redirect("/");
  const [row] = await db()<{ name: string; code: string }[]>`delete from languages where code = ${str(form, "code", 20)} returning name, code`;
  if (row) {
    await withContext({ chapterId: ctx.chapter.id, personId: admin.id }, (tx) => audit(tx, { chapterId: ctx.chapter.id, actorId: admin.id, actorKind: "platform", action: "language.removed", target: row.code }));
    invalidateLanguages();
  }
  redirect(withQuery("/platform", { notice: row ? tr("platform.language_removed", [row.name]) : undefined }));
}

/**
 * Changes what a site was created with: its name, language and time zone, and adds an admin.
 * The short name and the type stay as they are: one is the site's address, the other decides
 * whether it has a community. The site's own log records the change as a platform admin's.
 */
export async function updateSiteAction(form: FormData) {
  const tr = await getTr();
  const ctx = await getContext();
  const admin = ctx?.session?.person;
  if (!ctx || !admin || ctx.chapter.kind !== "network" || !can(ctx.viewer, "platform.manage")) redirect("/");
  const sql = db();
  const [site] = await sql<{ id: string; slug: string; name: string; kind: string; settings: { language?: string; timezone?: string } }[]>`
    select id, slug, name, kind, settings from chapters where slug = ${str(form, "slug", 30)}`;
  if (!site) redirect("/platform");
  const back = `/platform?edit=${site.slug}`;
  const name = str(form, "name", 60);
  if (!name) redirect(withQuery(back, { error: tr("platform.a_site_needs_a_name") }));
  const settings = { language: langOr(form.get("language"), langOr(site.settings.language)), timezone: timeZoneOr(form.get("timezone"), timeZoneOr(site.settings.timezone)) };
  const email = site.kind === "chapter" ? normalizeEmail(str(form, "admin_email")) : null;
  const [person] = email ? await sql<{ id: string; name: string }[]>`select id, name from persons where email = ${email}` : [];

  const invite = await withContext({ chapterId: site.id, personId: admin.id }, async (tx) => {
    await tx`update chapters set name = ${name}, settings = settings || ${tx.json(settings)} where id = ${site.id}`;
    await audit(tx, { chapterId: site.id, actorId: admin.id, actorKind: "platform", action: "chapter.updated", target: site.slug,
      detail: { name: site.name === name ? undefined : { from: site.name, to: name }, ...settings, admin: email ?? undefined } });
    if (!email) return null;
    if (person) {
      await tx`insert into memberships (chapter_id, person_id, role, invited_by) values (${site.id}, ${person.id}, 'admin', ${admin.id})
               on conflict (chapter_id, person_id) do update set role = 'admin', status = 'active'`;
      return null;
    }
    return createInvitation(tx, { chapterId: site.id, createdBy: admin.id, email, role: "admin", maxUses: 1, days: 30 });
  });
  invalidateHosts();
  invalidateSite(site.id);

  if (invite && email) {
    const [{ host }] = await sql<{ host: string }[]>`select host from chapter_hosts where chapter_id = ${site.id} order by is_primary desc, host limit 1`;
    await sendEmail({
      to: email,
      subject: tr("platform.you_are_invited_to_be_an_admin_of", [name]),
      text: tr("platform.hello_you_are_invited_to_be_an_admin", [name, urlOn(host), urlOn(host, `/join/${invite.token}`)]),
    });
  }
  redirect(withQuery("/platform", { notice: !email ? tr("platform.site_saved", [name]) : person ? tr("platform.site_saved_and_admin_added", [name, person.name]) : tr("platform.site_saved_and_invited", [name, email]) }));
}

