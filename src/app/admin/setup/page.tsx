import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { tr } from "@/i18n";
import { withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { parseBlocks } from "@/lib/blocks";
import type { SiteDraft } from "@/lib/templates";
import { Notice, flash } from "@/components/Notice";
import { Blocks } from "@/components/Blocks";
import { applySiteDraftAction, draftSiteAction } from "../actions";

export default async function AdminSetup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { chapter, person } = await requireCan("content.edit", "/admin/setup");
  const { error, notice } = flash(sp);
  const draftId = sp.draft && /^[0-9a-f-]{36}$/i.test(sp.draft) ? sp.draft : null;
  const draft = draftId
    ? (await withContext({ chapterId: chapter.id, personId: person.id }, (tx) =>
        tx<{ output: SiteDraft }[]>`select output from drafts where chapter_id = ${chapter.id} and id = ${draftId} and kind = 'site' and status = 'drafted'`))[0]?.output
    : null;

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("快速起草网站")}</h1>
      <Notice error={error} notice={notice} />
      {!draft ? (
        <form action={draftSiteAction} className="card grid gap-3 max-w-2xl">
          <p className="text-sm">{tr("介绍一下校友会，或粘贴现有网站、公众号简介的内容。系统会从中找出简介、理事名单和链接，起草一套页面，您预览后再决定是否使用。")}</p>
          <div>
            <label className="label" htmlFor="description">{tr("校友会介绍")}</label>
            <textarea id="description" name="description" className="textarea" style={{ minHeight: "12rem" }} required
              placeholder={tr("例如：某某大学湾区校友会成立于2010年，由在湾区工作生活的校友组成。\n会长：张三；秘书长：李四\n活动报名：https://lu.ma/...")} />
          </div>
          <div>
            <label className="label" htmlFor="template">{tr("模板")}</label>
            <select id="template" name="template" className="select" defaultValue={chapter.template === "quick" ? "quick" : "standard"}>
              <option value="quick">{tr("快速起步：一个页面")}</option>
              <option value="standard">{tr("标准：简介、理事会、加入我们、捐助")}</option>
            </select>
          </div>
          <p className="muted text-xs">{tr("应用草稿会覆盖相同网址的现有页面。")}</p>
          <div><button className="btn" type="submit">{tr("生成草稿")}</button></div>
        </form>
      ) : (
        <>
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold">{tr("草稿预览：")}{draft.pages.length}{tr(" 个页面")}</div>
              <div className="muted text-sm">{tr("应用后会发布这些页面，并覆盖相同网址的现有页面。之后仍可逐页修改。")}</div>
            </div>
            <div className="flex gap-3">
              <form action={applySiteDraftAction}><input type="hidden" name="draft" value={draftId!} /><ConfirmSubmit className="btn" label={tr("应用并发布")} question={tr("相同网址的现有页面会被覆盖。")} /></form>
              <a className="btn btn-ghost" href="/admin/setup">{tr("重新起草")}</a>
            </div>
          </div>
          {draft.pages.map((p) => (
            <section key={p.slug} className="grid gap-4" data-testid="draft-page">
              <h2 className="text-lg font-bold border-b pb-1" style={{ borderColor: "var(--line)" }}>{p.title} <span className="muted text-sm font-normal">/{p.slug}</span></h2>
              <Blocks blocks={parseBlocks(p.blocks)} chapterId={chapter.id} />
            </section>
          ))}
        </>
      )}
    </div>
  );
}
