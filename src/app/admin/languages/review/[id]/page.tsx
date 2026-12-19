import { tr } from "@/i18n";
import { previewText } from "@/i18n/core";
import { notFound } from "next/navigation";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { Notice, flash } from "@/components/Notice";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { loadLanguages, parseEntries, reviewLanguage } from "@/lib/languages";
import { addLanguageAction, discardLanguageAction } from "../../actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

// A few words every visitor meets first, shown in the proposed language.
const PREVIEW = ["common.sign_in", "community.feed", "common.forum", "common.events", "common.members"];

/** A proposed language, checked: what passed, what did not and why, and how it will read. Its person adds it or discards it. */
export default async function ReviewLanguage({ params, searchParams }: Props) {
  const { chapter, person } = await requireCan("content.edit", "/admin/settings");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { error, notice } = flash(await searchParams);
  const [item] = await withContext({ chapterId: chapter.id, personId: person.id }, (tx) => tx<{ payload: Record<string, string> }[]>`
    select payload from agent_items where chapter_id = ${chapter.id} and person_id = ${person.id} and id = ${id} and kind = 'language' and status = 'waiting'`);
  if (!item) notFound();
  const { code, name } = item.payload;
  const review = reviewLanguage(code, parseEntries(item.payload.entries));
  const existing = (await loadLanguages()).find((l) => l.code === code);
  const exists = Boolean(existing);
  // An update is added over what the language has, so the preview shows the two together.
  const preview = { code, name, entries: { ...existing?.entries, ...review.valid } };
  const passed = Object.keys(review.valid).length;
  return (
    <div className="grid gap-4 max-w-3xl" data-testid="language-review">
      <a className="text-sm" href="/admin/settings">{tr("common.settings")}</a>
      <h1 className="text-2xl font-bold">{tr("admin.language_name_and_code", [name, code])}</h1>
      <Notice error={error} notice={notice} />
      {review.codeProblem && <p role="alert" className="notice notice-error">{tr(review.codeProblem === "built_in" ? "admin.code_is_built_in" : "admin.code_is_not_a_language", [code])}</p>}
      <p data-testid="language-counts">{tr("admin.translated_of_need_fixing", [passed, review.total, review.problems.length])}</p>
      <p className="muted text-sm">{tr("admin.anything_not_translated_is_shown_in_english")}</p>
      {review.problems.length > 0 && (
        <section className="card overflow-x-auto">
          <h2 className="font-bold mb-2">{tr("admin.entries_that_need_fixing")}</h2>
          <ul className="grid gap-1 text-sm" data-testid="language-problems">
            {review.problems.slice(0, 50).map((p) => <li key={p.key}><code>{p.key}</code> {p.problem}</li>)}
          </ul>
        </section>
      )}
      {!review.codeProblem && passed > 0 && (
        <section className="card" data-testid="language-preview" lang={code}>
          <h2 className="font-bold mb-2">{tr("admin.how_it_will_read")}</h2>
          <p className="flex flex-wrap items-center gap-3">
            <span className="btn btn-sm">{previewText(preview, PREVIEW[0])}</span>
            {PREVIEW.slice(1).map((key) => <span key={key}>{previewText(preview, key)}</span>)}
          </p>
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        {!review.codeProblem && passed > 0 && (
          <form action={addLanguageAction}>
            <input type="hidden" name="id" value={id} />
            {exists ? <ConfirmSubmit className="btn" label={tr("admin.update_this_language")} /> : <button className="btn" type="submit">{tr("admin.add_this_language")}</button>}
          </form>
        )}
        <form action={discardLanguageAction}><input type="hidden" name="id" value={id} /><ConfirmSubmit className="btn btn-danger" label={tr("admin.discard")} /></form>
      </div>
    </div>
  );
}
