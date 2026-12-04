import { withContext } from "@/lib/db";
import { getContext } from "@/lib/auth";
import { can, isChapterAdmin } from "@/lib/access";
import { audit } from "@/lib/audit";

/** Everything a chapter owns, as one JSON file. A chapter can take its data and leave at any time. */
export async function GET() {
  const ctx = await getContext();
  const person = ctx?.session?.person;
  if (!ctx || !person || !can(ctx.viewer, "chapter.export")) return new Response("not found", { status: 404 });
  const id = ctx.chapter.id;
  const data = await withContext({ chapterId: id, personId: person.id }, async (tx) => {
    await audit(tx, { chapterId: id, actorId: person.id, actorKind: isChapterAdmin(ctx.viewer) ? "admin" : "platform", action: "chapter.exported" });
    return {
      exported_at: new Date().toISOString(),
      chapter: { slug: ctx.chapter.slug, name: ctx.chapter.name, template: ctx.chapter.template, settings: ctx.chapter.settings },
      pages: await tx`select slug, title, blocks, status, show_in_nav, nav_order, updated_at from pages where chapter_id = ${id} order by nav_order`,
      posts: await tx`select title, summary, external_url, body_md, published_at from posts where chapter_id = ${id} order by published_at`,
      events: await tx`select title, starts_at, location, luma_url, summary from events where chapter_id = ${id} order by starts_at`,
      members: await tx`
        select p.name, p.email, p.admission_year, p.major, p.link_url, p.wechat_id, p.tags, p.intro_md, m.role, m.status, m.joined_at, i.name as invited_by
        from memberships m join persons p on p.id = m.person_id left join persons i on i.id = m.invited_by
        where m.chapter_id = ${id} order by m.joined_at`,
    };
  });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${ctx.chapter.slug}-export.json"`,
      "Cache-Control": "no-store",
    },
  });
}
