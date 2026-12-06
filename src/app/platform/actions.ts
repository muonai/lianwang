"use server";
import { getTr } from "@/i18n/server";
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
import { langOr, termsOr, translator } from "@/i18n";
import { getSiteLanguage } from "@/lib/language";
import { createInvitation } from "@/lib/invitations";
import { sendEmail } from "@/lib/email";
import { urlOn } from "@/lib/tenant";

const str = (form: FormData, key: string, max = 200) => String(form.get(key) ?? "").trim().slice(0, max);

/**
 * Creates a chapter: its row, its address, starter pages from the template, and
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
  const template = form.get("template") === "standard" ? "standard" : "quick";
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
             values (${chapterId}, ${slug}, ${name}, ${kind}, ${template}, ${tx.json({ primaryColor: "#1f5a2e", accentColor: "#b8503c", timezone: timeZoneOr(form.get("timezone")), language })})`;
    await tx`insert into chapter_hosts (host, chapter_id, is_primary) values (${host}, ${chapterId}, true)`;
    let order = 0;
    for (const p of templatePages(template, { name }, say).pages) {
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
  redirect(withQuery("/platform", { notice: tr("platform.created", [name, host, kind === "site" ? tr("platform.platform_admins_look_after_it") : first ? tr("platform.the_first_admin_is_set") : tr("platform.an_invitation_was_emailed_to_the_first")]) }));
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
  const mode = (k: string) => (["required", "optional", "hidden"].includes(String(form.get(k))) ? String(form.get(k)) : "required");
  const settings = {
    language: langOr(form.get("language")),
    terms: termsOr({
      zh: { member: word("zh_member"), chapter: word("zh_chapter"), community: word("zh_community") },
      en: { member: word("en_member"), members: word("en_members"), chapter: word("en_chapter"), chapters: word("en_chapters"), community: word("en_community") },
    }),
    profileFields: { year: mode("field_year"), major: mode("field_major") },
    intro: str(form, "intro", 500),
  };
  await withContext({ chapterId: ctx.chapter.id, personId: admin.id }, async (tx) => {
    await tx`update chapters set settings = settings || ${tx.json(settings as never)} where id = ${ctx.chapter.id}`;
    await audit(tx, { chapterId: ctx.chapter.id, actorId: admin.id, actorKind: "platform", action: "platform.settings_saved" });
  });
  invalidateHosts();
  redirect(withQuery("/platform", { notice: translator(settings.language, settings.terms)("platform.platform_settings_saved") }));
}
