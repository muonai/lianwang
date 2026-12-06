import { tr, locale, list } from "@/i18n";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { getHost, urlOn } from "@/lib/tenant";
import { Notice, flash } from "@/components/Notice";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { CopyButton } from "@/components/CopyButton";
import { PictureGrid } from "@/components/PictureGrid";
import { PictureUploader } from "@/components/PictureUploader";
import { deletePictureAction } from "../actions";

type Row = { id: string; filename: string; storage_key: string; size: number; created_at: Date; used_in: string[] };

/** The site's pictures: upload, look at, copy the address of, and delete. */
export default async function AdminPictures({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("content.edit", "/admin/pictures");
  const { error, notice } = flash(await searchParams);
  const host = await getHost();
  const rows = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
    tx<Row[]>`
      select a.id, a.filename, a.storage_key, a.size, a.created_at,
             array(select p.title from pages p where p.chapter_id = a.chapter_id and position(a.id::text in p.html) > 0 order by p.nav_order) as used_in
      from assets a where a.chapter_id = ${chapter.id} and a.in_library order by a.created_at desc limit 300`,
  );
  const byUrl = new Map(rows.map((r) => [urlOn(host, `/files/${r.id}.${r.storage_key.split(".").pop()}`), r]));
  const date = new Intl.DateTimeFormat(locale(), { dateStyle: "medium" });
  const logo = chapter.settings.logoUrl ?? "";
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("admin.picture")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card grid gap-3">
        <p className="muted text-sm">{tr("admin.upload_the_pictures_your_pages_need_here")}</p>
        <PictureUploader uploadTo="/admin/upload" />
      </section>
      {rows.length === 0 ? <p className="muted">{tr("admin.no_pictures_yet")}</p> : (
        <PictureGrid
          pictures={[...byUrl.keys()].map((url) => ({ url, name: byUrl.get(url)!.filename }))}
          actions={(p) => {
            const r = byUrl.get(p.url)!;
            const used = [...r.used_in, ...(logo.includes(r.id) ? [tr("admin.the_emblem")] : [])];
            return (
              <div className="grid gap-1 text-xs">
                <span className="muted">{date.format(r.created_at)} · {Math.max(1, Math.round(r.size / 1024))} KB</span>
                {used.length > 0 && <span data-testid="used-in">{tr("admin.used_in", [list(used)])}</span>}
                <CopyButton className="btn btn-sm btn-ghost" text={p.url} label={tr("common.copy_address")} done={tr("common.copied")} />
                {used.length === 0 && (
                  <form action={deletePictureAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <ConfirmSubmit className="btn btn-sm btn-ghost" label={tr("common.delete")} />
                  </form>
                )}
              </div>
            );
          }}
        />
      )}
    </div>
  );
}
