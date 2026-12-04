import { tr, lang, LANGS } from "@/i18n";
import { requireCan } from "@/lib/guard";
import { Notice, flash } from "@/components/Notice";
import { withContext } from "@/lib/db";
import { TIME_ZONES, timeZoneOr } from "@/lib/timezones";
import { listSpaces } from "@/lib/community";
import { addSpaceAction, saveSettingsAction, setSpaceAudienceAction } from "../actions";

export default async function AdminSettings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { chapter, person } = await requireCan("content.edit", "/admin/settings");
  const spaces = (await withContext({ chapterId: chapter.id, personId: person.id }, (tx) => listSpaces(tx, chapter.id))).filter((sp) => sp.kind === "posts");
  const { error, notice } = flash(await searchParams);
  const s = chapter.settings;
  return (
    <div className="grid gap-6 max-w-2xl">
      <h1 className="text-2xl font-bold">{tr("设置")}</h1>
      <Notice error={error} notice={notice} />
      <form action={saveSettingsAction} className="card grid gap-3">
        <div><label className="label" htmlFor="tagline">{tr("口号")}</label><input id="tagline" name="tagline" className="input" defaultValue={s.tagline ?? ""} maxLength={120} /></div>
        <div><label className="label" htmlFor="logoUrl">{tr("会徽图片地址（可先在任一页面的图片块里上传，再把地址粘贴到这里）")}</label><input id="logoUrl" name="logoUrl" className="input" defaultValue={s.logoUrl ?? ""} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="primaryColor">{tr("主色")}</label><input id="primaryColor" name="primaryColor" type="color" className="input !p-1 h-10" defaultValue={s.primaryColor ?? "#1f5a2e"} /></div>
          <div><label className="label" htmlFor="accentColor">{tr("辅色")}</label><input id="accentColor" name="accentColor" type="color" className="input !p-1 h-10" defaultValue={s.accentColor ?? "#b8503c"} /></div>
        </div>
        <div>
          <label className="label" htmlFor="language">{tr("界面语言")} / Language</label>
          <select id="language" name="language" className="select" defaultValue={lang()}>
            {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
          <p className="muted text-xs mt-1">{tr("整个网站和校友社区的界面使用这种语言。成员发的帖子不会被翻译。")}</p>
        </div>
        <div>
          <label className="label" htmlFor="timezone">{tr("本会所在时区（新活动默认使用）")}</label>
          <select id="timezone" name="timezone" className="select" defaultValue={timeZoneOr(s.timezone)}>
            {TIME_ZONES.map((z) => <option key={z.id} value={z.id}>{tr(z.label)}</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="contactEmail">{tr("联系邮箱（显示在页脚）")}</label><input id="contactEmail" name="contactEmail" type="email" className="input" defaultValue={s.contactEmail ?? ""} /></div>
        <div><label className="label" htmlFor="footerText">{tr("页脚文字")}</label><input id="footerText" name="footerText" className="input" defaultValue={s.footerText ?? ""} maxLength={200} /></div>
        <div><button className="btn" type="submit" data-testid="save-settings">{tr("保存")}</button></div>
      </form>

      <section className="card grid gap-4" data-testid="spaces-admin">
        <div>
          <h2 className="font-bold">{tr("校友社区的版块")}</h2>
          <p className="muted text-sm mt-1">{tr("每个版块决定里面的帖子最多能被谁看到。发帖的人可以把范围缩小，不能放大。版块的名称和说明在社区里点“设置”修改。")}</p>
        </div>
        <ul className="grid gap-2">
          {spaces.map((sp) => (
            <li key={sp.slug} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{sp.name}</span>
              <form action={setSpaceAudienceAction} className="flex items-center gap-2">
                <input type="hidden" name="slug" value={sp.slug} />
                <select name="mode" className="select !w-auto !py-1 text-sm" aria-label={tr("{0}的可见范围", [sp.name])} defaultValue={sp.max_audience === "chapter" ? "chapter" : sp.default_audience === "chapter" ? "optin" : "network"}>
                  <option value="network">{tr("默认全部校友会可见")}</option>
                  <option value="optin">{tr("默认仅本会，发帖人可选全部校友会")}</option>
                  <option value="chapter">{tr("仅本会，不能分享出去")}</option>
                </select>
                <button className="btn btn-sm btn-ghost" type="submit">{tr("保存")}</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addSpaceAction} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto_auto] items-end border-t pt-4" style={{ borderColor: "var(--line)" }}>
          <div><label className="label" htmlFor="space-name">{tr("新版块名称")}</label><input id="space-name" name="name" className="input" placeholder={tr("例如：求职内推")} maxLength={20} required /></div>
          <div><label className="label" htmlFor="space-about">{tr("一句话说明（选填）")}</label><input id="space-about" name="about" className="input" maxLength={200} /></div>
          <div>
            <label className="label" htmlFor="space-audience">{tr("可见范围")}</label>
            <select id="space-audience" name="audience" className="select" defaultValue="network">
              <option value="network">{tr("全部校友会")}</option>
              <option value="chapter">{tr("仅本会")}</option>
            </select>
          </div>
          <button className="btn" type="submit">{tr("添加版块")}</button>
        </form>
      </section>
    </div>
  );
}
