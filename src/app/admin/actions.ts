"use server";
import { getTr } from "@/i18n/server";
import { redirect } from "@/lib/action";
import { withContext, type Tx } from "@/lib/db";
import { getContext } from "@/lib/auth";
import { can, isChapterAdmin, type Action } from "@/lib/access";
import { audit } from "@/lib/audit";
import { withQuery } from "@/lib/guard";
import { RESERVED_SLUGS, slugSchema } from "@/lib/slugs";
import { inspectPage, needsReview, type PageFindings } from "@/lib/page-html";
import { db } from "@/lib/db";
import { invalidateSite } from "@/lib/site";
import { invalidateHosts, getHost, hostForChapter, listChapters, urlOn } from "@/lib/tenant";
import { createInvitation, EMAIL_INVITE_DAYS } from "@/lib/invitations";
import { parseInviteList } from "@/lib/invite-list";
import { sendEmail } from "@/lib/email";
import { deleteObject } from "@/lib/storage";
import { settleAgentItem } from "@/lib/agent";
import { timeZoneOr } from "@/lib/timezones";
import { langOr, translator } from "@/i18n";
import { getSiteLanguage } from "@/lib/language";

/** Runs a chapter-admin change: permission check, chapter-scoped transaction, cache invalidation. */
type AdminCtx = { chapterId: string; personId: string; chapterName: string; actorKind: "admin" | "platform" };

async function asAdmin<T>(action: Action, fn: (tx: Tx, c: AdminCtx) => Promise<T>): Promise<T> {
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person) redirect("/signin?next=/admin");
  if (!can(ctx.viewer, action)) redirect("/");
  const result = await withContext({ chapterId: ctx.chapter.id, personId: person.id }, (tx) =>
    // A platform admin acting in a chapter they do not administer is recorded as "platform".
    fn(tx, { chapterId: ctx.chapter.id, personId: person.id, chapterName: ctx.chapter.name, actorKind: isChapterAdmin(ctx.viewer) ? "admin" : "platform" }),
  );
  invalidateSite(ctx.chapter.id);
  return result;
}

const str = (form: FormData, key: string, max = 500) => String(form.get(key) ?? "").trim().slice(0, max);

function parseSlug(raw: string): string | null {
  if (raw === "") return "";
  const r = slugSchema.safeParse(raw);
  return r.success && !RESERVED_SLUGS.has(r.data.toLowerCase()) ? r.data : null;
}

// ---------- pages ----------

export async function createPageAction(form: FormData) {
  const tr = await getTr();
  const title = str(form, "title", 80);
  const slug = parseSlug(str(form, "slug", 80));
  if (!title || slug === null || slug === "") redirect(withQuery("/admin/pages", { error: tr("admin.add_a_title_and_a_valid_address_2") }));
  const id = await asAdmin("content.edit", async (tx, c) => {
    const [dup] = await tx`select 1 from pages where chapter_id = ${c.chapterId} and slug = ${slug}`;
    if (dup) return null;
    const [row] = await tx<{ id: string }[]>`
      insert into pages (chapter_id, slug, title, status, nav_order, updated_by)
      values (${c.chapterId}, ${slug}, ${title}, 'draft',
              (select coalesce(max(nav_order), 0) + 1 from pages where chapter_id = ${c.chapterId}), ${c.personId})
      returning id`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "page.created", target: slug });
    return row.id;
  });
  if (!id) redirect(withQuery("/admin/pages", { error: tr("admin.another_page_already_uses_that_address") }));
  redirect(`/admin/pages/${id}`);
}

export async function publishPageAction(form: FormData) {
  return savePage(form, "published");
}

export async function saveDraftPageAction(form: FormData) {
  return savePage(form, "draft");
}

const VERSIONS_KEPT = 20;

async function savePage(form: FormData, status: "published" | "draft") {
  const tr = await getTr();
  const id = str(form, "id", 40);
  const back = `/admin/pages/${id}`;
  const title = str(form, "title", 80);
  const isHome = form.get("is_home") === "1";
  const slug = isHome ? "" : parseSlug(str(form, "slug", 80));
  // The page is stored exactly as pasted. It is shown in a sandboxed frame, never as part of this site.
  const html = String(form.get("html") ?? "").slice(0, 400_000);
  if (!title || slug === null || (!isHome && slug === "")) redirect(withQuery(back, { error: tr("admin.add_a_title_and_a_valid_address") }));
  const host = await getHost();
  const saved = await asAdmin("content.edit", async (tx, c) => {
    const [dup] = await tx`select 1 from pages where chapter_id = ${c.chapterId} and slug = ${slug} and id <> ${id}`;
    if (dup) return null;
    const [before] = await tx<{ title: string; html: string; status: string }[]>`select title, html, status from pages where chapter_id = ${c.chapterId} and id = ${id}`;
    if (!before) return null;
    if (before.html !== html) await keepVersion(tx, c, id, before);
    await tx`update pages set title = ${title}, slug = ${slug}, html = ${html}, status = ${status},
             show_in_nav = ${form.get("show_in_nav") === "on"}, nav_order = ${Number(form.get("nav_order")) || 0},
             updated_by = ${c.personId}, updated_at = now()
             where chapter_id = ${c.chapterId} and id = ${id}`;
    await settleAgentItem(tx, c, form.get("agent_item"));
    const hosts = (await tx<{ host: string }[]>`select host from chapter_hosts`).map((h) => h.host);
    const findings = inspectPage(html, hosts);
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "page.saved", target: slug, detail: { status, scripts: findings.scripts, loads: findings.loads } });
    // Tell platform admins once, when a chapter admin publishes scripts or outside content that were not there before.
    const was = inspectPage(before.status === "published" ? before.html : "", hosts);
    const news = status === "published" && c.actorKind === "admin" && needsReview(findings)
      && (findings.scripts !== was.scripts || findings.loads.join() !== was.loads.join());
    return { news, findings, chapterName: c.chapterName };
  });
  if (!saved) redirect(withQuery(back, { error: tr("admin.another_page_already_uses_that_address") }));
  if (saved.news) await tellPlatformAdmins({ chapterName: saved.chapterName, title, path: `/${encodeURIComponent(slug ?? "")}`, findings: saved.findings });
  redirect(withQuery(back, { notice: status === "published" ? tr("admin.saved_and_published") : tr("admin.saved_as_a_draft") }));
}

/** One email to each platform admin about a page or news item that now runs scripts or loads from other websites. */
async function tellPlatformAdmins(what: { chapterName: string; title: string; path: string; findings: PageFindings }) {
  const tr = await getTr();
  const host = await getHost();
  const network = (await listChapters()).find((c) => c.kind === "network");
  const networkHost = network ? await hostForChapter(network.id, host) : null;
  const admins = await db()<{ email: string }[]>`select p.email from platform_admins a join persons p on p.id = a.person_id`;
  for (const a of admins) {
    await sendEmail({
      to: a.email,
      subject: tr("admin.published_a_page_with_scripts", [what.chapterName, what.title]),
      text: tr("admin.an_admin_of_published_the_page_automatic", [
        what.chapterName, what.title, urlOn(host, what.path), what.findings.scripts, what.findings.loads.join(", ") || tr("common.none"),
        networkHost ? urlOn(networkHost, "/platform") : "/platform",
      ]),
    }).catch(() => {});
  }
}

/** Keeps what a page was, and drops versions beyond the newest twenty. */
async function keepVersion(tx: Tx, c: AdminCtx, pageId: string, before: { title: string; html: string }) {
  await tx`insert into page_versions (chapter_id, page_id, title, html, saved_by) values (${c.chapterId}, ${pageId}, ${before.title}, ${before.html}, ${c.personId})`;
  await tx`delete from page_versions where chapter_id = ${c.chapterId} and page_id = ${pageId} and id not in (
             select id from page_versions where chapter_id = ${c.chapterId} and page_id = ${pageId} order by saved_at desc limit ${VERSIONS_KEPT})`;
}

/** Puts an earlier version back. The content it replaces becomes a version itself, so this can be undone too. */
export async function restorePageVersionAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  const version = str(form, "version", 40);
  const ok = await asAdmin("content.edit", async (tx, c) => {
    const [old] = await tx<{ html: string }[]>`select html from page_versions where chapter_id = ${c.chapterId} and page_id = ${id} and id = ${version}`;
    const [now] = await tx<{ title: string; html: string; slug: string }[]>`select title, html, slug from pages where chapter_id = ${c.chapterId} and id = ${id}`;
    if (!old || !now) return false;
    await keepVersion(tx, c, id, now);
    await tx`update pages set html = ${old.html}, updated_by = ${c.personId}, updated_at = now() where chapter_id = ${c.chapterId} and id = ${id}`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "page.restored", target: now.slug });
    return true;
  });
  redirect(withQuery(`/admin/pages/${id}`, ok ? { notice: tr("admin.the_chosen_version_is_back") } : { error: tr("admin.that_version_was_not_found") }));
}

export async function deletePageAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  await asAdmin("content.edit", async (tx, c) => {
    const [row] = await tx<{ slug: string }[]>`delete from pages where chapter_id = ${c.chapterId} and id = ${id} and slug <> '' returning slug`;
    if (row) await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "page.deleted", target: row.slug });
  });
  redirect(withQuery("/admin/pages", { notice: tr("admin.page_deleted") }));
}

// ---------- pictures ----------

/**
 * Deletes a picture from the site's library, unless a page of this site or its emblem still uses it.
 * A picture that came from a member's post only leaves the library; the post keeps it.
 */
export async function deletePictureAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  const ctx = await getContext();
  const logo = ctx?.chapter.settings.logoUrl ?? "";
  const result = await asAdmin("content.edit", async (tx, c) => {
    const [used] = await tx`select 1 from pages where chapter_id = ${c.chapterId} and position(${id} in html) > 0 limit 1`;
    if (used || logo.includes(id)) return null;
    const [posted] = await tx`
      select 1 from topics where chapter_id = ${c.chapterId} and position(${id} in images::text) > 0
      union all select 1 from events where chapter_id = ${c.chapterId} and position(${id} in coalesce(cover_url, '')) > 0 limit 1`;
    const [row] = posted
      ? await tx<{ storage_key: string }[]>`update assets set in_library = false where chapter_id = ${c.chapterId} and id = ${id} and in_library returning storage_key`
      : await tx<{ storage_key: string }[]>`delete from assets where chapter_id = ${c.chapterId} and id = ${id} and in_library returning storage_key`;
    if (!row) return null;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: posted ? "picture.removed_from_library" : "picture.deleted", target: id });
    return { key: posted ? null : row.storage_key };
  });
  if (!result) redirect(withQuery("/admin/pictures", { error: tr("admin.this_picture_is_still_in_use_or") }));
  if (result.key) await deleteObject(result.key).catch(() => {});
  redirect(withQuery("/admin/pictures", { notice: result.key ? tr("admin.picture_deleted") : tr("admin.removed_from_the_picture_library_it_came") }));
}

// ---------- news ----------

const urlOrNull = (v: string) => (/^https?:\/\/[^\s]+$/i.test(v) ? v : null);

export async function createPostAction(form: FormData) {
  const tr = await getTr();
  const title = str(form, "title", 120);
  if (!title) redirect(withQuery("/admin/posts", { error: tr("admin.add_a_title") }));
  const id = await asAdmin("content.edit", async (tx, c) => {
    const [row] = await tx<{ id: string }[]>`
      insert into posts (chapter_id, title, external_url) values (${c.chapterId}, ${title}, ${urlOrNull(str(form, "external_url", 600))}) returning id`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "post.created", target: title });
    return row.id;
  });
  redirect(withQuery(`/admin/posts/${id}`, { notice: tr("admin.news_item_published_add_a_summary_and") }));
}

/** Saves a news item. Its body is HTML, stored as pasted and shown in a sandboxed frame, like a page. */
export async function savePostAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  const back = `/admin/posts/${id}`;
  const title = str(form, "title", 120);
  const html = String(form.get("html") ?? "").slice(0, 400_000);
  if (!title) redirect(withQuery(back, { error: tr("admin.add_a_title") }));
  const saved = await asAdmin("content.edit", async (tx, c) => {
    const [before] = await tx<{ html: string }[]>`select html from posts where chapter_id = ${c.chapterId} and id = ${id}`;
    if (!before) return null;
    // A news item an agent prepared stays unpublished until this first save.
    await tx`update posts set title = ${title}, summary = ${str(form, "summary", 300)}, external_url = ${urlOrNull(str(form, "external_url", 600))}, html = ${html},
                              published_at = case when published_at = 'infinity' then now() else published_at end
             where chapter_id = ${c.chapterId} and id = ${id}`;
    await settleAgentItem(tx, c, form.get("agent_item"));
    const hosts = (await tx<{ host: string }[]>`select host from chapter_hosts`).map((h) => h.host);
    const findings = inspectPage(html, hosts);
    const was = inspectPage(before.html, hosts);
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "post.saved", target: title, detail: { scripts: findings.scripts, loads: findings.loads } });
    const news = c.actorKind === "admin" && needsReview(findings) && (findings.scripts !== was.scripts || findings.loads.join() !== was.loads.join());
    return { news, findings, chapterName: c.chapterName };
  });
  if (!saved) redirect(withQuery("/admin/posts", { error: tr("admin.that_news_item_was_not_found") }));
  if (saved.news) await tellPlatformAdmins({ chapterName: saved.chapterName, title, path: `/news/${id}`, findings: saved.findings });
  redirect(withQuery(back, { notice: tr("common.saved") }));
}

export async function deletePostAction(form: FormData) {
  const tr = await getTr();
  await asAdmin("content.edit", async (tx, c) => {
    await tx`delete from posts where chapter_id = ${c.chapterId} and id = ${str(form, "id", 40)}`;
  });
  redirect(withQuery("/admin/posts", { notice: tr("admin.news_deleted") }));
}

// ---------- settings ----------

export async function saveSettingsAction(form: FormData) {
  const tr = await getTr();
  const color = (key: string) => (/^#[0-9a-f]{6}$/i.test(str(form, key, 7)) ? str(form, key, 7) : undefined);
  const logo = str(form, "logoUrl", 600);
  const language = langOr(form.get("language"));
  const settings = {
    tagline: str(form, "tagline", 120),
    logoUrl: /^(https?:\/\/|\/)[^\s]*$/i.test(logo) ? logo : "",
    primaryColor: color("primaryColor"),
    accentColor: color("accentColor"),
    contactEmail: str(form, "contactEmail", 120),
    timezone: timeZoneOr(form.get("timezone")),
    footerText: str(form, "footerText", 200),
    language,
  };
  const before = await getSiteLanguage();
  await asAdmin("content.edit", async (tx, c) => {
    // Merge: settings that are not on this form (such as the network's wording) are kept.
    await tx`update chapters set settings = settings || ${tx.json(settings as never)} where id = ${c.chapterId}`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "settings.saved" });
  });
  invalidateHosts();
  // Said in the language just chosen, which is the one the next page is in.
  redirect(withQuery("/admin/settings", { notice: translator(language, before.terms)("admin.settings_saved") }));
}

// ---------- community spaces ----------

/** Adds a posts space to the chapter's community, such as Jobs or Parents. */
export async function addSpaceAction(form: FormData) {
  const tr = await getTr();
  const name = str(form, "name", 20);
  if (!name) redirect(withQuery("/admin/settings", { error: tr("admin.give_the_space_a_name") }));
  const shared = form.get("audience") !== "chapter";
  await asAdmin("content.edit", async (tx, c) => {
    await tx`insert into spaces (chapter_id, slug, name, kind, group_label, sort_order, with_title, body_md, max_audience, default_audience)
             values (${c.chapterId}, ${"s" + crypto.randomUUID().slice(0, 8)}, ${name}, 'posts', 'community',
                     (select coalesce(max(sort_order), 0) + 1 from spaces where chapter_id = ${c.chapterId}), true, ${str(form, "about", 200)},
                     ${shared ? "network" : "chapter"}, ${shared ? "network" : "chapter"})`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "space.added", target: name });
  });
  redirect(withQuery("/admin/settings", { notice: tr("admin.added_the_space", [name]) }));
}

/**
 * Sets how widely a space's posts may be seen, and the default. Narrowing a
 * space to this chapter also narrows the posts already in it.
 */
export async function setSpaceAudienceAction(form: FormData) {
  const tr = await getTr();
  const slug = str(form, "slug", 80);
  const mode = String(form.get("mode"));
  const [max, def] = mode === "chapter" ? ["chapter", "chapter"] : mode === "optin" ? ["network", "chapter"] : ["network", "network"];
  await asAdmin("content.edit", async (tx, c) => {
    const [space] = await tx<{ id: string }[]>`
      update spaces set max_audience = ${max}, default_audience = ${def}
      where chapter_id = ${c.chapterId} and slug = ${slug} and kind = 'posts' returning id`;
    if (space && max === "chapter") await tx`update topics set audience = 'chapter' where chapter_id = ${c.chapterId} and space_id = ${space.id}`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "space.audience", target: slug, detail: { max, def } });
  });
  redirect(withQuery("/admin/settings", { notice: tr("common.saved") }));
}

// ---------- members and invitations ----------

export async function setRoleAction(form: FormData) {
  const tr = await getTr();
  const role = form.get("role") === "admin" ? "admin" : "member";
  const target = str(form, "person_id", 40);
  await asAdmin("members.manage", async (tx, c) => {
    if (target === c.personId) return;
    const [row] = await tx`update memberships set role = ${role}
      where chapter_id = ${c.chapterId} and person_id = ${target} returning id`;
    if (row) await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "member.role", target, detail: { role } });
  });
  redirect(withQuery("/admin/members", { notice: tr("admin.role_updated") }));
}

/** Mutes a member, or lifts it. A muted member cannot post, reply or organise events here; they can still read. */
export async function setMutedAction(form: FormData) {
  const tr = await getTr();
  const muted = form.get("muted") === "1";
  const target = str(form, "person_id", 40);
  await asAdmin("members.manage", async (tx, c) => {
    if (target === c.personId) return;
    const [row] = await tx`update memberships set muted_at = ${muted ? tx`now()` : null}
      where chapter_id = ${c.chapterId} and person_id = ${target} and status = 'active' returning id`;
    if (row) await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: muted ? "member.muted" : "member.unmuted", target });
  });
  redirect(withQuery("/admin/members", { notice: muted ? tr("admin.muted_they_can_still_read_but_cannot") : tr("admin.unmuted") }));
}

export async function removeMemberAction(form: FormData) {
  const tr = await getTr();
  const target = str(form, "person_id", 40);
  await asAdmin("members.manage", async (tx, c) => {
    if (target === c.personId) return;
    const [row] = await tx`update memberships set status = 'removed'
      where chapter_id = ${c.chapterId} and person_id = ${target} returning id`;
    if (row) await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "member.removed", target });
  });
  redirect(withQuery("/admin/members", { notice: tr("admin.member_removed") }));
}

/** Approves or declines an application from an alumnus of another chapter. */
export async function decideJoinRequestAction(form: FormData) {
  const tr = await getTr();
  const target = str(form, "person_id", 40);
  const approve = form.get("decision") === "approve";
  const host = await getHost();
  const result = await asAdmin("members.manage", async (tx, c) => {
    const [row] = approve
      ? await tx<{ email: string; name: string }[]>`
          update memberships m set status = 'active', joined_at = now() from persons p
          where m.chapter_id = ${c.chapterId} and m.person_id = ${target} and m.status = 'pending' and p.id = m.person_id
          returning p.email, p.name`
      : await tx<{ email: string; name: string }[]>`
          delete from memberships m using persons p
          where m.chapter_id = ${c.chapterId} and m.person_id = ${target} and m.status = 'pending' and p.id = m.person_id
          returning p.email, p.name`;
    if (row) await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: approve ? "member.join_approved" : "member.join_declined", target });
    return row ? { ...row, chapterName: c.chapterName } : null;
  });
  if (result && approve) {
    await sendEmail({
      to: result.email,
      subject: tr("admin.you_have_joined", [result.chapterName]),
      text: tr("admin.hello_your_application_to_join_was_approved", [result.name, result.chapterName, urlOn(host, "/community")]),
    }).catch(() => {});
  }
  redirect(withQuery("/admin/members", { notice: result ? (approve ? tr("admin.approved_they_will_be_told_by_email") : tr("admin.declined")) : tr("admin.that_application_no_longer_exists") }));
}

export async function revokeInvitationAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  await asAdmin("members.manage", async (tx, c) => {
    await tx`update invitations set revoked_at = now() where chapter_id = ${c.chapterId} and id = ${id} and revoked_at is null`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "invitation.revoked", target: id });
  });
  redirect(withQuery("/admin/members", { notice: tr("admin.invitation_revoked") }));
}

/** A link for a whole WeChat group: a limit and expiry the admin chooses, named so it can be told apart and revoked. */
export async function createGroupInviteAction(form: FormData) {
  const tr = await getTr();
  const note = str(form, "note", 60);
  const maxUses = Math.min(Math.max(Number(form.get("max_uses")) || 500, 1), 2000);
  const days = Math.min(Math.max(Number(form.get("days")) || 30, 1), 90);
  const token = await asAdmin("invite.batch", async (tx, c) => {
    const inv = await createInvitation(tx, { chapterId: c.chapterId, createdBy: c.personId, note: note || tr("admin.group_invitation_link"), maxUses, days });
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "invitation.group_link", target: note, detail: { maxUses, days } });
    return inv.token;
  });
  redirect(withQuery("/admin/members", { token }));
}

/** Batch invitation: the reviewed list is sent as one single-use, email-bound link per person. */
export async function previewInvitesAction(form: FormData) {
  const tr = await getTr();
  const text = str(form, "list", 200_000);
  const invitees = parseInviteList(text).slice(0, 500);
  if (invitees.length === 0) redirect(withQuery("/admin/members", { error: tr("admin.no_email_addresses_found") }));
  const id = await asAdmin("invite.batch", async (tx, c) => {
    const [row] = await tx<{ id: string }[]>`
      insert into drafts (chapter_id, person_id, kind, input, output)
      values (${c.chapterId}, ${c.personId}, 'invite_list', ${text}, ${tx.json(invitees as never)}) returning id`;
    return row.id;
  });
  redirect(withQuery("/admin/members", { preview: id }));
}

export async function sendBatchInvitesAction(form: FormData) {
  const tr = await getTr();
  const draftId = str(form, "preview", 40);
  const host = await getHost();
  let total = 0;
  const created = await asAdmin("invite.batch", async (tx, c) => {
    const [draft] = await tx<{ output: { name: string; email: string }[] }[]>`
      update drafts set status = 'accepted'
      where chapter_id = ${c.chapterId} and id = ${draftId} and kind = 'invite_list' and status = 'drafted' returning output`;
    const invitees = draft?.output ?? [];
    total = invitees.length;
    const existing = new Set(
      (await tx<{ email: string }[]>`
        select p.email from memberships m join persons p on p.id = m.person_id
        where m.chapter_id = ${c.chapterId} and m.status = 'active'`).map((r) => r.email.toLowerCase()),
    );
    const out: { email: string; name: string; token: string; chapterName: string }[] = [];
    for (const person of invitees) {
      if (existing.has(person.email)) continue;
      const inv = await createInvitation(tx, { chapterId: c.chapterId, createdBy: c.personId, email: person.email, note: person.name || null, maxUses: 1, days: EMAIL_INVITE_DAYS });
      out.push({ ...person, token: inv.token, chapterName: c.chapterName });
    }
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "invitation.batch", detail: { count: out.length } });
    return out;
  });
  // Emails go out after the invitations are committed, so a send failure never leaves a link that does not exist.
  let failed = 0;
  for (const inv of created) {
    try {
      await sendEmail({
        to: inv.email,
        subject: tr("admin.you_are_invited_to_join", [inv.chapterName]),
        text: inv.name
          ? tr("admin.invite_email_named", [inv.name, inv.chapterName, String(EMAIL_INVITE_DAYS), urlOn(host, `/join/${inv.token}`), inv.email])
          : tr("admin.invite_email", [inv.chapterName, String(EMAIL_INVITE_DAYS), urlOn(host, `/join/${inv.token}`), inv.email]),
      });
    } catch {
      failed++;
    }
  }
  if (total === 0) redirect(withQuery("/admin/members", { error: tr("admin.that_list_no_longer_exists_or_was") }));
  const sent = created.length - failed;
  const skipped = total - created.length;
  redirect(withQuery("/admin/members", {
    notice: skipped && failed ? tr("admin.sent_invitations_skipped_failed", [sent, skipped, failed])
      : skipped ? tr("admin.sent_invitations_skipped", [sent, skipped])
      : failed ? tr("admin.sent_invitations_failed", [sent, failed])
      : tr("admin.sent_invitations", [sent]),
  }));
}
