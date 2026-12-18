// A live installation must look the same after a database change. Each case builds the
// database as it was before a schema file, adds rows in the old shape, applies the file
// and checks what the app will read.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { ensureDatabase } from "../../db/migrate";
import { fieldsOr } from "@/lib/profile";
import { labelsOr } from "@/lib/spaces";

const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL!.replace(/\/[^/]+$/, "/alumni_test_upgrade");
const dir = join(process.cwd(), "db", "schema");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
let sql: postgres.Sql;

async function databaseBefore(file: string) {
  await ensureDatabase(ADMIN_URL);
  await sql?.end();
  sql = postgres(ADMIN_URL, { max: 1, onnotice: () => {} });
  await sql.unsafe("drop schema public cascade; create schema public;");
  await sql`create table schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  for (const f of files.filter((f) => f < file)) await sql.unsafe(readFileSync(join(dir, f), "utf8"));
}
const apply = (file: string) => sql.unsafe(readFileSync(join(dir, file), "utf8"));

afterAll(() => sql?.end());

describe("upgrading a live installation", () => {
  it("0009: people keep their year, major, link and chat ID, and the installation keeps asking for what it asked", async () => {
    await databaseBefore("0009_profile_fields.sql");
    await sql`insert into chapters (slug, name, kind, template, settings) values
      ('global', 'Network', 'network', 'standard', ${sql.json({ language: "zh", profileFields: { year: "optional", major: "hidden" } })}),
      ('bay', 'Bay', 'chapter', 'standard', '{}')`;
    await sql`insert into persons (email, name, admission_year, major, link_url, wechat_id) values
      ('a@example.org', 'A', 2008, 'Computer Science', 'https://example.com/a', 'a_08'), ('b@example.org', 'B', null, null, null, null)`;
    await apply("0009_profile_fields.sql");

    const people = await sql<{ name: string; fields: Record<string, string> }[]>`select name, fields from persons order by name`;
    expect(people.map((p) => p.fields)).toEqual([{ year: "2008", major: "Computer Science", link: "https://example.com/a", wechat: "a_08" }, {}]);
    const [network] = await sql<{ settings: { profileFields: unknown; language: string } }[]>`select settings from chapters where kind = 'network'`;
    expect(network.settings.language).toBe("zh");
    // Major was hidden, so it is not asked for; year stays optional.
    expect(fieldsOr(network.settings.profileFields).map((f) => [f.id, f.kind, f.required, f.label.zh])).toEqual([
      ["year", "text", false, "入学年份"], ["link", "link", false, "LinkedIn 或个人主页"], ["wechat", "text", false, "微信号"],
    ]);
    const [bay] = await sql<{ settings: Record<string, unknown> }[]>`select settings from chapters where slug = 'bay'`;
    expect(bay.settings).toEqual({});
  });

  it("0009: an installation that never chose keeps year and major required", async () => {
    await databaseBefore("0009_profile_fields.sql");
    await sql`insert into chapters (slug, name, kind, template, settings) values ('global', 'Network', 'network', 'standard', '{}')`;
    await apply("0009_profile_fields.sql");
    const [network] = await sql<{ settings: { profileFields: unknown } }[]>`select settings from chapters where kind = 'network'`;
    expect(fieldsOr(network.settings.profileFields).map((f) => [f.id, f.required])).toEqual([["year", true], ["major", true], ["link", false], ["wechat", false]]);
  });

  it("0010: an installation keeps its six forum labels, and one that already chose keeps its choice", async () => {
    await databaseBefore("0010_forum_labels.sql");
    await sql`insert into chapters (slug, name, kind, template, settings) values ('global', 'Network', 'network', 'standard', '{}')`;
    await apply("0010_forum_labels.sql");
    const read = async () => labelsOr((await sql<{ settings: { forumLabels: unknown } }[]>`select settings from chapters where kind = 'network'`)[0].settings.forumLabels);
    expect((await read()).map((l) => [l.code, l.name.zh])).toEqual([["share", "分享"], ["help", "求助"], ["housing", "租房"], ["jobs", "求职内推"], ["market", "二手"], ["partners", "创业合作"]]);
    await sql`update chapters set settings = settings || '{"forumLabels": []}'::jsonb where kind = 'network'`;
    await apply("0010_forum_labels.sql");
    expect(await read()).toEqual([]);
  });

  it("0011: an installation keeps the words it shows today, and the ones it chose itself", async () => {
    await databaseBefore("0011_neutral_words.sql");
    await sql`insert into chapters (slug, name, kind, template, settings) values
      ('global', 'Network', 'network', 'standard', ${sql.json({ terms: { zh: { member: "会员" } } })}), ('bay', 'Bay', 'chapter', 'standard', '{}')`;
    await apply("0011_neutral_words.sql");
    const [network] = await sql<{ settings: { terms: Record<string, Record<string, string>> } }[]>`select settings from chapters where kind = 'network'`;
    expect(network.settings.terms.zh).toEqual({ member: "会员", chapter: "校友会", community: "校友社区" });
    expect(network.settings.terms.en).toMatchObject({ member: "alumnus", members: "alumni" });
    expect((await sql`select settings from chapters where slug = 'bay'`)[0].settings).toEqual({});
  });
});
