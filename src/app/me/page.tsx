import { tr } from "@/i18n";
import { getTr } from "@/i18n/server";
import { requirePerson } from "@/lib/guard";
import { can } from "@/lib/access";
import { getHost, hostForChapter, listChapters, urlOn } from "@/lib/tenant";
import { Notice, flash } from "@/components/Notice";
import { ProfileFields } from "@/components/ProfileFields";
import { signOutAction } from "../signin/actions";
import { updateProfileAction } from "./actions";

export async function generateMetadata() {
  return { title: (await getTr())("我的档案") };
}

export default async function Me({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { person, viewer, memberships, session } = await requirePerson("/me");
  const { error, notice } = flash(await searchParams);
  const host = await getHost();
  const chapters = await listChapters();
  const mine = await Promise.all(
    memberships.filter((m) => m.status === "active").map(async (m) => ({
      m,
      chapter: chapters.find((c) => c.id === m.chapter_id),
      host: await hostForChapter(m.chapter_id, host),
    })),
  );

  return (
    <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
      <section className="card">
        <h1 className="text-xl font-bold mb-4">{tr("我的档案")}</h1>
        <Notice error={error} notice={notice} />
        <form action={updateProfileAction} className="grid gap-3">
          <ProfileFields value={{ name: person.name, admission_year: person.admission_year, major: person.major ?? "", tags: person.tags, intro_md: person.intro_md, link_url: person.link_url ?? "", wechat_id: person.wechat_id ?? "" }} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify_replies" defaultChecked={person.notify_replies} />{tr(" 有人回复我的帖子或我发起的活动时，发邮件通知我")}</label>
          <div><button className="btn" type="submit">{tr("保存")}</button></div>
        </form>
      </section>
      <aside className="grid gap-4 content-start">
        <section className="card">
          <h2 className="font-bold mb-2">{tr("我的校友会")}</h2>
          {mine.length === 0 ? <p className="muted text-sm">{tr("尚未加入任何校友会。")}</p> : (
            <ul className="grid gap-1 text-sm">
              {mine.map(({ m, chapter, host }) => (
                <li key={m.chapter_id}>
                  <a href={host ? urlOn(host) : "#"}>{chapter?.name ?? tr("校友会")}</a>
                  {m.role !== "member" && <span className="tag ml-2">{tr("管理员")}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
        {can(viewer, "invite.create") && (
          <section className="card">
            <h2 className="font-bold mb-2">{tr("邀请校友")}</h2>
            <p className="muted text-sm mb-3">{tr("校友会采用邀请制，任何成员都可以邀请其他校友。")}</p>
            <a className="btn btn-sm" href="/me/invite">{tr("邀请校友")}</a>
          </section>
        )}
        <section className="card text-sm">
          <div className="muted mb-2">{tr("登录邮箱：")}{session?.email}</div>
          <form action={signOutAction}><button className="btn btn-sm btn-ghost" type="submit">{tr("退出登录")}</button></form>
        </section>
      </aside>
    </div>
  );
}
