import { tr, rich, list } from "@/i18n";
import { withContext } from "@/lib/db";
import { listChapters } from "@/lib/tenant";
import { Avatar } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import type { Chapter } from "@/lib/types";

// The member list and profile, used both inside the community and at /directory
// (where members of other chapters and the network home reach it).

type Row = { id: string; name: string; admission_year: number | null; major: string | null; link_url: string | null; tags: string[]; chapters: string[] };
type Who = { chapter: Chapter; personId: string; basePath: string };

export async function MemberDirectory({ chapter, personId, basePath, sp }: Who & { sp: Record<string, string | undefined> }) {
  const q = (sp.q ?? "").trim().slice(0, 60);
  const chapters = (await listChapters()).filter((c) => c.kind === "chapter");
  // Scope: this chapter, every chapter, or one named chapter (for someone moving or travelling).
  const picked = chapters.find((c) => c.slug === sp.scope);
  const scopeId = picked?.id ?? (chapter.kind === "chapter" && sp.scope !== "all" ? chapter.id : null);
  const all = scopeId === null;
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const year = /^\d{4}$/.test(q) ? Number(q) : null;
  const rows = await withContext({ chapterId: chapter.id, personId }, (tx) =>
    tx<Row[]>`
      select p.id, p.name, p.admission_year, p.major, p.link_url, p.tags, array_agg(d.chapter_id::text) as chapters
      from directory_memberships() d join persons p on p.id = d.person_id
      where (${q === ""} or p.name ilike ${like} or p.major ilike ${like} or p.admission_year = ${year}
             or exists (select 1 from unnest(p.tags) t where t ilike ${like}))
      group by p.id
      having ${all} or bool_or(d.chapter_id = ${scopeId})
      order by p.admission_year nulls last, p.name limit 300`,
  );
  const names = new Map(chapters.map((c) => [c.id, c.name]));

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{tr("common.members")}</h1>
        <form className="flex flex-wrap gap-2" action={basePath}>
          <input name="q" className="input !w-56" placeholder={tr("ui.name_year_major_or_tag")} defaultValue={q} aria-label={tr("common.search")} />
          <select name="scope" className="select !w-auto" defaultValue={picked?.slug ?? (all ? "all" : "this")} aria-label={tr("ui.scope")}>
            {chapter.kind === "chapter" && <option value="this">{tr("ui.this_chapter")}</option>}
            <option value="all">{tr("common.all_chapters")}</option>
            {chapters.filter((c) => c.id !== chapter.id).map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
          </select>
          <button className="btn" type="submit">{tr("common.search")}</button>
        </form>
      </div>
      <p className="muted text-sm">{tr("ui.members_count_note", [rows.length])}</p>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="directory">
        {rows.map((r) => (
          <li key={r.id} className="card !p-4">
            <div className="flex items-center gap-3">
              <Avatar id={r.id} name={r.name} size={44} />
              <div className="min-w-0 leading-tight">
                <a className="font-semibold text-lg" style={{ color: "var(--ink)" }} href={`${basePath}/${r.id}`}>{r.name}</a>
                <div className="muted text-sm">{[r.admission_year ? tr("common.entered", [r.admission_year]) : null, r.major].filter(Boolean).join(" · ")}</div>
              </div>
            </div>
            {r.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{r.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
            {/* In one chapter's list everyone belongs to it, so only a person's other chapters are worth saying. */}
            {all
              ? <div className="muted text-xs mt-2">{list(r.chapters.map((c) => names.get(c) ?? "").filter(Boolean))}</div>
              : r.chapters.some((c) => c !== scopeId && names.has(c)) && <div className="muted text-xs mt-2">{tr("ui.also_in", [list(r.chapters.filter((c) => c !== scopeId).map((c) => names.get(c) ?? "").filter(Boolean))])}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Returns null when the person is not in the directory. */
export async function MemberProfile({ chapter, personId, basePath, id }: Who & { id: string }) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await withContext({ chapterId: chapter.id, personId }, (tx) =>
    tx<{ name: string; admission_year: number | null; major: string | null; link_url: string | null; wechat_id: string | null; tags: string[]; intro_md: string; chapters: string[] }[]>`
      select p.name, p.admission_year, p.major, p.link_url, p.wechat_id, p.tags, p.intro_md, array_agg(d.chapter_id::text) as chapters
      from directory_memberships() d join persons p on p.id = d.person_id
      where p.id = ${id} group by p.id`,
  );
  if (!row) return null;
  const names = new Map((await listChapters()).map((c) => [c.id, c.name]));
  return (
    <article className="max-w-2xl card grid gap-3">
      <div className="flex items-center gap-4">
        <Avatar id={id} name={row.name} size={64} />
        <div>
          <h1 className="text-2xl font-bold">{row.name}</h1>
          <div className="muted">{[row.admission_year ? tr("common.entered", [row.admission_year]) : null, row.major].filter(Boolean).join(" · ")}</div>
        </div>
      </div>
      {row.tags.length > 0 && <div className="flex flex-wrap gap-1">{row.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
      {(row.link_url || row.wechat_id) ? (
        <div className="flex flex-wrap items-center gap-3">
          {row.link_url && <a className="btn btn-sm" href={row.link_url} target="_blank" rel="noopener noreferrer nofollow">{/linkedin\.com/i.test(row.link_url) ? tr("ui.contact_on_linkedin") : tr("ui.visit_personal_site")}</a>}
          {row.wechat_id && <span data-testid="wechat">{rich(tr, "ui.wechat_id_is", [<span className="font-semibold select-all">{row.wechat_id}</span>])}</span>}
        </div>
      ) : (
        <p className="muted text-sm">{tr("ui.this_member_has_not_left_a_way")}</p>
      )}
      {row.intro_md && <Markdown>{row.intro_md}</Markdown>}
      <div className="muted text-sm">{tr("ui.chapters_list", [list(row.chapters.map((c) => names.get(c) ?? "").filter(Boolean))])}</div>
      <p><a href={basePath}>{tr("ui.back_to_members")}</a></p>
    </article>
  );
}
