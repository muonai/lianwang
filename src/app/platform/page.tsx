import { tr, lang, LANGS } from "@/i18n";
import { getTr } from "@/i18n/server";
import { notFound } from "next/navigation";
import { db, withContext } from "@/lib/db";
import { requireCan } from "@/lib/guard";
import { urlOn } from "@/lib/tenant";
import { TIME_ZONES } from "@/lib/timezones";
import { Notice, flash } from "@/components/Notice";
import { inspectPage, needsReview, type PageFindings } from "@/lib/page-html";
import { reviewPrompt } from "@/lib/page-prompt";
import { CopyButton } from "@/components/CopyButton";
import { createChapterAction, savePlatformSettingsAction } from "./actions";
import { getProfileFields, getSiteLanguage } from "@/lib/language";

export async function generateMetadata() {
  return { title: (await getTr())("平台管理"), robots: { index: false } };
}

type ChapterRow = { id: string; slug: string; name: string; kind: string; template: string; hosts: string[]; created_at: Date };

export default async function Platform({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("platform.manage", "/platform");
  if (chapter.kind !== "network") notFound();
  const { error, notice } = flash(await searchParams);
  const { terms } = await getSiteLanguage();
  const fields = await getProfileFields();
  const chapters = await db()<ChapterRow[]>`
    select c.id, c.slug, c.name, c.kind, c.template, c.created_at,
           array(select h.host from chapter_hosts h where h.chapter_id = c.id order by h.is_primary desc, h.host) as hosts
    from chapters c order by c.created_at`;
  // Member counts are chapter data, so each is read inside that chapter's own context.
  const counts = new Map<string, number>();
  for (const c of chapters) {
    const [{ n }] = await withContext({ chapterId: c.id, personId: person.id }, (tx) =>
      tx<{ n: number }[]>`select count(*)::int as n from memberships where chapter_id = ${c.id} and status = 'active'`,
    );
    counts.set(c.id, n);
  }
  // Published pages and news that run scripts or load from other websites, for a platform admin to look over.
  const allHosts = chapters.flatMap((c) => c.hosts);
  const flagged: { chapter: ChapterRow; id: string; title: string; html: string; findings: PageFindings; view: string; edit: string }[] = [];
  for (const c of chapters) {
    const pages = await withContext({ chapterId: c.id, personId: person.id }, (tx) =>
      tx<{ id: string; slug: string; title: string; html: string }[]>`select id, slug, title, html from pages where chapter_id = ${c.id} and status = 'published'`,
    );
    const news = await withContext({ chapterId: c.id, personId: person.id }, (tx) =>
      tx<{ id: string; title: string; html: string }[]>`select id, title, html from posts where chapter_id = ${c.id} and html <> ''`,
    );
    const items = [
      ...pages.map((p) => ({ ...p, view: `/${encodeURIComponent(p.slug)}`, edit: `/admin/pages/${p.id}` })),
      ...news.map((n) => ({ ...n, view: `/news/${n.id}`, edit: `/admin/posts/${n.id}` })),
    ];
    for (const p of items) {
      const findings = inspectPage(p.html, allHosts);
      if (needsReview(findings)) flagged.push({ chapter: c, id: p.id, title: p.title, html: p.html, findings, view: p.view, edit: p.edit });
    }
  }

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">{tr("平台管理")}</h1>
      <Notice error={error} notice={notice} />
      <section className="card overflow-x-auto">
        <h2 className="font-bold mb-2">{tr("站点")}</h2>
        <table className="grid-table" data-testid="chapters">
          <thead><tr><th>{tr("名称")}</th><th>{tr("短名")}</th><th>{tr("类型")}</th><th>{tr("模板")}</th><th>{tr("成员")}</th><th>{tr("地址")}</th></tr></thead>
          <tbody>
            {chapters.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">{c.name}</td>
                <td>{c.slug}</td>
                <td>{c.kind === "network" ? tr("联网首页") : c.kind === "site" ? tr("仅网站") : tr("校友会")}</td>
                <td>{c.template}</td>
                <td>{counts.get(c.id)}</td>
                <td>{c.hosts.map((h) => <div key={h}><a href={urlOn(h)}>{h}</a></div>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card overflow-x-auto" data-testid="scripted-pages">
        <h2 className="font-bold mb-1">{tr("含脚本或外部内容的页面")}</h2>
        <p className="muted text-sm mb-3">{tr("各站管理员可以在页面里放脚本。页面显示在沙盒框里，脚本拿不到访客的登录状态，也不能读写本站数据；但它仍可能误导访客或把访问记录交给第三方。平台不替你判断：复制一份说明，交给你自己的 AI 助手审查，再决定保留、修改还是下线。")}</p>
        {flagged.length === 0 ? <p className="muted">{tr("目前没有这样的页面。")}</p> : (
          <table className="grid-table">
            <thead><tr><th>{tr("站点")}</th><th>{tr("页面")}</th><th>{tr("脚本")}</th><th>{tr("加载自")}</th><th></th></tr></thead>
            <tbody>
              {flagged.map((f) => {
                const host = f.chapter.hosts[0];
                const url = host ? urlOn(host, f.view) : "#";
                return (
                  <tr key={f.id}>
                    <td>{f.chapter.name}</td>
                    <td><a href={url}>{f.title}</a></td>
                    <td>{f.findings.scripts}</td>
                    <td>{f.findings.loads.join("、") || tr("无")}</td>
                    <td>
                      <span className="flex flex-wrap gap-2">
                        <CopyButton className="btn btn-sm btn-ghost" label={tr("复制给 AI 的审查说明")} done={tr("已复制")} text={reviewPrompt(tr, { siteName: f.chapter.name, pageTitle: f.title, pageUrl: url, findings: f.findings, html: f.html })} />
                        {host && <a className="btn btn-sm btn-ghost" href={urlOn(host, f.edit)}>{tr("去编辑")}</a>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <section className="card max-w-2xl">
        <h2 className="font-bold mb-1">{tr("新建校友会")}</h2>
        <p className="muted text-sm mb-3">{tr("新校友会的加入需经各地校友会代表小组同意。创建后还需运行一次地址映射脚本（infra/map-domain.sh），网站才能从新地址访问。")}</p>
        <form action={createChapterAction} className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="name">{tr("名称")}</label><input id="name" name="name" className="input" placeholder={tr("某某大学纽约校友会")} required maxLength={60} /></div>
          <div><label className="label" htmlFor="slug">{tr("英文短名（用作子域名）")}</label><input id="slug" name="slug" className="input" placeholder="nyc" pattern="[a-z][a-z0-9-]{1,28}" required /></div>
          <div>
            <label className="label" htmlFor="kind">{tr("类型")}</label>
            <select id="kind" name="kind" className="select" defaultValue="chapter">
              <option value="chapter">{tr("校友会：网站和社区")}</option>
              <option value="site">{tr("仅网站：只有公开页面，没有社区，由平台管理员维护")}</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="template">{tr("模板")}</label>
            <select id="template" name="template" className="select" defaultValue="quick">
              <option value="quick">{tr("快速起步：一个页面")}</option>
              <option value="standard">{tr("标准：多个页面")}</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="language">{tr("界面语言")} / Language</label>
            <select id="language" name="language" className="select" defaultValue={lang()}>
              {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="timezone">{tr("所在时区")}</label>
            <select id="timezone" name="timezone" className="select" defaultValue="America/Los_Angeles">
              {TIME_ZONES.map((z) => <option key={z.id} value={z.id}>{tr(z.label)}</option>)}
            </select>
          </div>
          <div><label className="label" htmlFor="admin_email">{tr("首位管理员的邮箱")}</label><input id="admin_email" name="admin_email" type="email" className="input" /><p className="muted text-xs mt-1">{tr("“仅网站”不需要填写。")}</p></div>
          <div><button className="btn" type="submit">{tr("创建")}</button></div>
        </form>
      </section>
      <form action={savePlatformSettingsAction} className="card max-w-2xl grid gap-4" data-testid="platform-settings">
        <div>
          <h2 className="font-bold">{tr("平台设置")}</h2>
          <p className="muted text-sm mt-1">{tr("这些设置对整个平台生效：默认语言，对成员、分会和社区的称呼，以及加入时要填写哪些信息。")}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="p-language">{tr("默认语言")} / Default language</label>
            <select id="p-language" name="language" className="select" defaultValue={chapter.settings.language === "en" ? "en" : "zh"}>
              {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
        </div>
        <div><label className="label" htmlFor="p-intro">{tr("首页介绍")}</label><textarea id="p-intro" name="intro" className="textarea !min-h-[4.5rem]" defaultValue={chapter.settings.intro ?? ""} maxLength={500} /></div>
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="label">{tr("中文称呼")}</legend>
          <div><label className="label" htmlFor="zh_member">{tr("成员叫什么")}</label><input id="zh_member" name="zh_member" className="input" defaultValue={terms.zh.member} maxLength={30} /></div>
          <div><label className="label" htmlFor="zh_chapter">{tr("分会叫什么")}</label><input id="zh_chapter" name="zh_chapter" className="input" defaultValue={terms.zh.chapter} maxLength={30} /></div>
          <div><label className="label" htmlFor="zh_community">{tr("社区叫什么")}</label><input id="zh_community" name="zh_community" className="input" defaultValue={terms.zh.community} maxLength={30} /></div>
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="label">English wording</legend>
          <div><label className="label" htmlFor="en_member">One member</label><input id="en_member" name="en_member" className="input" defaultValue={terms.en.member} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_members">Several members</label><input id="en_members" name="en_members" className="input" defaultValue={terms.en.members} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_community">The community</label><input id="en_community" name="en_community" className="input" defaultValue={terms.en.community} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_chapter">One local group</label><input id="en_chapter" name="en_chapter" className="input" defaultValue={terms.en.chapter} maxLength={30} /></div>
          <div><label className="label" htmlFor="en_chapters">Several local groups</label><input id="en_chapters" name="en_chapters" className="input" defaultValue={terms.en.chapters} maxLength={30} /></div>
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="label">{tr("加入时填写的信息（姓名总是必填）")}</legend>
          {([["field_year", tr("入学年份"), fields.year], ["field_major", tr("专业"), fields.major]] as const).map(([name, label, value]) => (
            <div key={name}>
              <label className="label" htmlFor={name}>{label}</label>
              <select id={name} name={name} className="select" defaultValue={value}>
                <option value="required">{tr("必填")}</option>
                <option value="optional">{tr("选填")}</option>
                <option value="hidden">{tr("不显示")}</option>
              </select>
            </div>
          ))}
        </fieldset>
        <div><button className="btn" type="submit">{tr("保存平台设置")}</button></div>
      </form>
    </div>
  );
}
