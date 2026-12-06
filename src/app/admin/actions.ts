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
  if (!title || slug === null || slug === "") redirect(withQuery("/admin/pages", { error: tr("请填写标题和有效的网址（不能使用系统保留的名称）。") }));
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
  if (!id) redirect(withQuery("/admin/pages", { error: tr("这个网址已经被另一个页面使用。") }));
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
  if (!title || slug === null || (!isHome && slug === "")) redirect(withQuery(back, { error: tr("请填写标题和有效的网址。") }));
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
    const hosts = (await tx<{ host: string }[]>`select host from chapter_hosts`).map((h) => h.host);
    const findings = inspectPage(html, hosts);
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "page.saved", target: slug, detail: { status, scripts: findings.scripts, loads: findings.loads } });
    // Tell platform admins once, when a chapter admin publishes scripts or outside content that were not there before.
    const was = inspectPage(before.status === "published" ? before.html : "", hosts);
    const news = status === "published" && c.actorKind === "admin" && needsReview(findings)
      && (findings.scripts !== was.scripts || findings.loads.join() !== was.loads.join());
    return { news, findings, chapterName: c.chapterName };
  });
  if (!saved) redirect(withQuery(back, { error: tr("这个网址已经被另一个页面使用。") }));
  if (saved.news) await tellPlatformAdmins({ chapterName: saved.chapterName, title, path: `/${encodeURIComponent(slug ?? "")}`, findings: saved.findings });
  redirect(withQuery(back, { notice: status === "published" ? tr("已保存并发布。") : tr("已保存为草稿。") }));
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
      subject: tr("{0} 发布了含脚本的页面：{1}", [what.chapterName, what.title]),
      text: tr("{0} 的管理员发布了页面「{1}」（{2}）。\n\n自动检查：脚本 {3} 处；从这些网站加载内容：{4}。\n\n页面显示在沙盒框里，脚本拿不到访客的登录状态，也不能读写本站数据。请在平台管理里查看，那里可以复制一份说明交给你的 AI 助手帮忙审查：\n{5}", [
        what.chapterName, what.title, urlOn(host, what.path), what.findings.scripts, what.findings.loads.join("、") || tr("无"),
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
  redirect(withQuery(`/admin/pages/${id}`, ok ? { notice: tr("已恢复到所选的版本。") } : { error: tr("没有找到这个版本。") }));
}

export async function deletePageAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  await asAdmin("content.edit", async (tx, c) => {
    const [row] = await tx<{ slug: string }[]>`delete from pages where chapter_id = ${c.chapterId} and id = ${id} and slug <> '' returning slug`;
    if (row) await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "page.deleted", target: row.slug });
  });
  redirect(withQuery("/admin/pages", { notice: tr("页面已删除。") }));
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
  if (!result) redirect(withQuery("/admin/pictures", { error: tr("这张图片还在使用，或者已经不存在，没有删除。") }));
  if (result.key) await deleteObject(result.key).catch(() => {});
  redirect(withQuery("/admin/pictures", { notice: result.key ? tr("图片已删除。") : tr("已从图片库移出。它来自成员的帖子，帖子里仍然保留。") }));
}

// ---------- news and events ----------

const urlOrNull = (v: string) => (/^https?:\/\/[^\s]+$/i.test(v) ? v : null);

export async function createPostAction(form: FormData) {
  const tr = await getTr();
  const title = str(form, "title", 120);
  if (!title) redirect(withQuery("/admin/posts", { error: tr("请填写标题。") }));
  const id = await asAdmin("content.edit", async (tx, c) => {
    const [row] = await tx<{ id: string }[]>`
      insert into posts (chapter_id, title, external_url) values (${c.chapterId}, ${title}, ${urlOrNull(str(form, "external_url", 600))}) returning id`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "post.created", target: title });
    return row.id;
  });
  redirect(withQuery(`/admin/posts/${id}`, { notice: tr("新闻已发布。可以在下面补充摘要和正文。") }));
}

/** Saves a news item. Its body is HTML, stored as pasted and shown in a sandboxed frame, like a page. */
export async function savePostAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  const back = `/admin/posts/${id}`;
  const title = str(form, "title", 120);
  const html = String(form.get("html") ?? "").slice(0, 400_000);
  if (!title) redirect(withQuery(back, { error: tr("请填写标题。") }));
  const saved = await asAdmin("content.edit", async (tx, c) => {
    const [before] = await tx<{ html: string }[]>`select html from posts where chapter_id = ${c.chapterId} and id = ${id}`;
    if (!before) return null;
    await tx`update posts set title = ${title}, summary = ${str(form, "summary", 300)}, external_url = ${urlOrNull(str(form, "external_url", 600))}, html = ${html}
             where chapter_id = ${c.chapterId} and id = ${id}`;
    const hosts = (await tx<{ host: string }[]>`select host from chapter_hosts`).map((h) => h.host);
    const findings = inspectPage(html, hosts);
    const was = inspectPage(before.html, hosts);
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "post.saved", target: title, detail: { scripts: findings.scripts, loads: findings.loads } });
    const news = c.actorKind === "admin" && needsReview(findings) && (findings.scripts !== was.scripts || findings.loads.join() !== was.loads.join());
    return { news, findings, chapterName: c.chapterName };
  });
  if (!saved) redirect(withQuery("/admin/posts", { error: tr("没有找到这条新闻。") }));
  if (saved.news) await tellPlatformAdmins({ chapterName: saved.chapterName, title, path: `/news/${id}`, findings: saved.findings });
  redirect(withQuery(back, { notice: tr("已保存。") }));
}

export async function deletePostAction(form: FormData) {
  const tr = await getTr();
  await asAdmin("content.edit", async (tx, c) => {
    await tx`delete from posts where chapter_id = ${c.chapterId} and id = ${str(form, "id", 40)}`;
  });
  redirect(withQuery("/admin/posts", { notice: tr("新闻已删除。") }));
}

export async function createEventAction(form: FormData) {
  const tr = await getTr();
  const title = str(form, "title", 120);
  // Wall-clock time in the zone chosen on the form. Sent as text: typed as a timestamp, the
  // driver would reinterpret it in the server's own time zone.
  const zone = timeZoneOr(form.get("timezone"));
  const local = str(form, "starts_at", 20);
  if (!title || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) redirect(withQuery("/admin/events", { error: tr("请填写标题和时间。") }));
  await asAdmin("content.edit", async (tx, c) => {
    await tx`insert into events (chapter_id, created_by, title, starts_at, timezone, location, luma_url, summary, visibility, details_md)
             values (${c.chapterId}, ${c.personId}, ${title}, (${local}::text::timestamp at time zone ${zone}), ${zone},
                     ${str(form, "location", 200)}, ${urlOrNull(str(form, "luma_url", 600))}, ${str(form, "summary", 500)},
                     ${["public", "network", "members"].includes(String(form.get("visibility"))) ? String(form.get("visibility")) : "public"},
                     ${str(form, "details_md", 10000)})`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "event.created", target: title });
  });
  redirect(withQuery("/admin/events", { notice: tr("活动已添加。") }));
}

export async function deleteEventAction(form: FormData) {
  const tr = await getTr();
  await asAdmin("content.edit", async (tx, c) => {
    await tx`delete from events where chapter_id = ${c.chapterId} and id = ${str(form, "id", 40)}`;
  });
  redirect(withQuery("/admin/events", { notice: tr("活动已删除。") }));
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
  redirect(withQuery("/admin/settings", { notice: translator(language, before.terms)("设置已保存。") }));
}

// ---------- community spaces ----------

/** Adds a posts space to the chapter's community, such as 求职内推 or 亲子. */
export async function addSpaceAction(form: FormData) {
  const tr = await getTr();
  const name = str(form, "name", 20);
  if (!name) redirect(withQuery("/admin/settings", { error: tr("请填写版块名称。") }));
  const shared = form.get("audience") !== "chapter";
  await asAdmin("content.edit", async (tx, c) => {
    await tx`insert into spaces (chapter_id, slug, name, kind, group_label, sort_order, with_title, body_md, max_audience, default_audience)
             values (${c.chapterId}, ${"s" + crypto.randomUUID().slice(0, 8)}, ${name}, 'posts', '社区',
                     (select coalesce(max(sort_order), 0) + 1 from spaces where chapter_id = ${c.chapterId}), true, ${str(form, "about", 200)},
                     ${shared ? "network" : "chapter"}, ${shared ? "network" : "chapter"})`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "space.added", target: name });
  });
  redirect(withQuery("/admin/settings", { notice: tr("已添加版块“{0}”。", [name]) }));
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
  redirect(withQuery("/admin/settings", { notice: tr("已保存。") }));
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
  redirect(withQuery("/admin/members", { notice: tr("角色已更新。") }));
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
  redirect(withQuery("/admin/members", { notice: tr("已移出该成员。") }));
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
      subject: tr("您已加入{0}", [result.chapterName]),
      text: tr("{0}，您好！\n\n您加入{1}的申请已通过，现在可以进入本会的校友社区：\n\n{2}", [result.name, result.chapterName, urlOn(host, "/community")]),
    }).catch(() => {});
  }
  redirect(withQuery("/admin/members", { notice: result ? (approve ? tr("已批准，对方会收到邮件通知。") : tr("已拒绝。")) : tr("申请不存在。") }));
}

export async function revokeInvitationAction(form: FormData) {
  const tr = await getTr();
  const id = str(form, "id", 40);
  await asAdmin("members.manage", async (tx, c) => {
    await tx`update invitations set revoked_at = now() where chapter_id = ${c.chapterId} and id = ${id} and revoked_at is null`;
    await audit(tx, { chapterId: c.chapterId, actorId: c.personId, actorKind: c.actorKind, action: "invitation.revoked", target: id });
  });
  redirect(withQuery("/admin/members", { notice: tr("邀请已撤销。") }));
}

/** A link for a whole WeChat group: a limit and expiry the admin chooses, named so it can be told apart and revoked. */
export async function createGroupInviteAction(form: FormData) {
  const tr = await getTr();
  const note = str(form, "note", 60);
  const maxUses = Math.min(Math.max(Number(form.get("max_uses")) || 500, 1), 2000);
  const days = Math.min(Math.max(Number(form.get("days")) || 30, 1), 90);
  const token = await asAdmin("invite.batch", async (tx, c) => {
    const inv = await createInvitation(tx, { chapterId: c.chapterId, createdBy: c.personId, note: note || tr("群邀请链接"), maxUses, days });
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
  if (invitees.length === 0) redirect(withQuery("/admin/members", { error: tr("没有找到邮箱地址。") }));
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
        subject: tr("邀请您加入{0}", [inv.chapterName]),
        text: tr("{0}您好！\n\n{1}邀请您加入校友录。请点击下面的链接，{2} 天内有效：\n\n{3}\n\n这个链接只能由 {4} 使用一次。", [inv.name ? inv.name + tr("，") : "", inv.chapterName, EMAIL_INVITE_DAYS, urlOn(host, `/join/${inv.token}`), inv.email]),
      });
    } catch {
      failed++;
    }
  }
  if (total === 0) redirect(withQuery("/admin/members", { error: tr("名单不存在或已发送过。") }));
  redirect(withQuery("/admin/members", {
    notice: tr("已发出 {0} 封邀请{1}{2}。", [created.length - failed, total - created.length ? tr("，跳过 {0} 位已是成员的校友", [total - created.length]) : "", failed ? tr("，{0} 封发送失败", [failed]) : ""]),
  }));
}
