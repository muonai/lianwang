"use server";
// Adding a language to the installation. A proposed language always waits as an item of its
// person's (pasted by hand, or prepared by their agent) and becomes real only when they add it
// from the review screen.
import { getTr } from "@/i18n/server";
import { redirect } from "@/lib/action";
import { db, withContext } from "@/lib/db";
import { getContext } from "@/lib/auth";
import { can, isChapterAdmin } from "@/lib/access";
import { audit } from "@/lib/audit";
import { sendEmail } from "@/lib/email";
import { withQuery } from "@/lib/guard";
import { getHost, urlOn } from "@/lib/tenant";
import { invalidateLanguages, parseEntries, reviewLanguage } from "@/lib/languages";

const MAX_FILE = 600_000;
const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);

async function admin(next: string) {
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect(`/signin?next=${encodeURIComponent(next)}`);
  if (!can(ctx.viewer, "content.edit")) redirect("/");
  return { ctx, person, as: { chapterId: ctx.chapter.id, personId: person.id } };
}

/** A pasted language file becomes a waiting item, and its person is shown the review. */
export async function proposeLanguageAction(form: FormData) {
  const tr = await getTr();
  const { as } = await admin("/admin/settings");
  const code = text(form, "code", 20);
  const name = text(form, "name", 30);
  const file = String(form.get("entries") ?? "");
  const entries = file.length <= MAX_FILE ? parseEntries(file) : null;
  if (!code || !name || !entries) redirect(withQuery("/admin/settings", { error: tr("admin.a_language_needs_its_code_its_own") }));
  const id = await withContext(as, async (tx) => (await tx<{ id: string }[]>`
    insert into agent_items (chapter_id, person_id, kind, payload)
    values (${as.chapterId}, ${as.personId}, 'language', ${tx.json({ code, name, entries: JSON.stringify(entries) })}) returning id`)[0].id);
  redirect(`/admin/languages/review/${id}`);
}

export async function discardLanguageAction(form: FormData) {
  const tr = await getTr();
  const { as } = await admin("/admin/settings");
  await withContext(as, (tx) => tx`update agent_items set status = 'discarded', decided_at = now()
    where chapter_id = ${as.chapterId} and person_id = ${as.personId} and id = ${text(form, "id", 40)} and kind = 'language' and status = 'waiting'`);
  redirect(withQuery("/admin/settings", { notice: tr("admin.discarded_nothing_was_changed") }));
}

/** The person has read the review: the entries that passed are saved, and the language can be chosen. */
export async function addLanguageAction(form: FormData) {
  const tr = await getTr();
  const { ctx, person, as } = await admin("/admin/settings");
  const id = text(form, "id", 40);
  const back = `/admin/languages/review/${id}`;
  const [item] = /^[0-9a-f-]{36}$/i.test(id) ? await withContext(as, (tx) => tx<{ payload: Record<string, string> }[]>`
    select payload from agent_items where chapter_id = ${as.chapterId} and person_id = ${as.personId} and id = ${id} and kind = 'language' and status = 'waiting'`) : [];
  if (!item) redirect(withQuery("/admin/settings", { error: tr("community.this_item_has_already_been_dealt_with") }));
  const { code, name } = item.payload;
  const review = reviewLanguage(code, parseEntries(item.payload.entries));
  if (review.codeProblem || Object.keys(review.valid).length === 0) redirect(withQuery(back, { error: tr("admin.there_is_nothing_here_that_can_be") }));

  const sql = db();
  const [existing] = await sql<{ added_by: string | null }[]>`select added_by from languages where code = ${code}`;
  // One language serves every site, so only whoever added it, or a platform admin, changes it.
  if (existing && existing.added_by !== person.id && !ctx.viewer.isPlatformAdmin) redirect(withQuery(back, { error: tr("admin.only_whoever_added_this_language_or_a") }));
  await sql`insert into languages (code, name, entries, added_by, added_in_chapter)
            values (${code}, ${name}, ${sql.json(review.valid)}, ${person.id}, ${as.chapterId})
            on conflict (code) do update set name = excluded.name, entries = languages.entries || excluded.entries, updated_at = now()`;
  await withContext(as, async (tx) => {
    await tx`update agent_items set status = 'confirmed', decided_at = now() where chapter_id = ${as.chapterId} and id = ${id}`;
    await audit(tx, { chapterId: as.chapterId, actorId: person.id, actorKind: isChapterAdmin(ctx.viewer) ? "admin" : "platform",
      action: existing ? "language.updated" : "language.added", target: code, detail: { name, entries: Object.keys(review.valid).length } });
  });
  invalidateLanguages();
  if (!existing) {
    // A language changes what every member of a site reads, so platform admins hear of a new one.
    const where = urlOn(await getHost(), "/admin/settings");
    for (const a of await sql<{ email: string }[]>`select p.email from platform_admins a join persons p on p.id = a.person_id`) {
      await sendEmail({ to: a.email, subject: tr("admin.a_language_was_added", [name, code]),
        text: tr("admin.an_admin_of_added_the_language", [person.name, ctx.chapter.name, name, code, Object.keys(review.valid).length, review.total, where]) }).catch(() => {});
    }
  }
  redirect(withQuery("/admin/settings", { notice: tr(existing ? "admin.language_updated" : "admin.language_added_choose_it_under_interface_language", [name]) }));
}
