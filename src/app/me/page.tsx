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
  return { title: (await getTr())("common.my_profile") };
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
        <h1 className="text-xl font-bold mb-4">{tr("common.my_profile")}</h1>
        <Notice error={error} notice={notice} />
        <form action={updateProfileAction} className="grid gap-3">
          <ProfileFields value={{ name: person.name, admission_year: person.admission_year, major: person.major ?? "", tags: person.tags, intro_md: person.intro_md, link_url: person.link_url ?? "", wechat_id: person.wechat_id ?? "" }} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify_replies" defaultChecked={person.notify_replies} />{tr("me.email_me_when_someone_replies_to_my")}</label>
          <div><button className="btn" type="submit">{tr("common.save")}</button></div>
        </form>
      </section>
      <aside className="grid gap-4 content-start">
        <section className="card">
          <h2 className="font-bold mb-2">{tr("me.my_chapters")}</h2>
          {mine.length === 0 ? <p className="muted text-sm">{tr("me.you_have_not_joined_a_chapter_yet")}</p> : (
            <ul className="grid gap-1 text-sm">
              {mine.map(({ m, chapter, host }) => (
                <li key={m.chapter_id}>
                  <a href={host ? urlOn(host) : "#"}>{chapter?.name ?? tr("common.chapter")}</a>
                  {m.role !== "member" && <span className="tag ml-2">{tr("common.admin_2")}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
        {can(viewer, "invite.create") && (
          <section className="card">
            <h2 className="font-bold mb-2">{tr("common.invite_members")}</h2>
            <p className="muted text-sm mb-3">{tr("me.joining_is_by_invitation_and_any_member")}</p>
            <a className="btn btn-sm" href="/me/invite">{tr("common.invite_members")}</a>
          </section>
        )}
        <section className="card text-sm">
          <div className="muted mb-2">{tr("me.signed_in_as_email", [session?.email ?? ""])}</div>
          <form action={signOutAction}><button className="btn btn-sm btn-ghost" type="submit">{tr("me.sign_out")}</button></form>
        </section>
      </aside>
    </div>
  );
}
