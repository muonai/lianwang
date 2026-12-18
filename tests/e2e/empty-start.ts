// An empty installation for the "any organisation" browser tests: the schema, a network
// home and one platform admin, exactly what docs/runbook.md tells an operator to create
// by hand. Everything else in those tests is done through the screens.
import postgres from "postgres";
import { migrate } from "../../db/migrate";

const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL is not set");
await migrate(url, { reset: true });
const sql = postgres(url, { max: 1, onnotice: () => {} });
await sql.unsafe(`
  with site as (
    insert into chapters (slug, name, kind, template, settings)
    values ('hq', 'Example Co', 'network', 'standard', '{}') returning id
  ), host as (
    insert into chapter_hosts (host, chapter_id, is_primary) select 'hq.localhost', id, true from site
  ), space as (
    insert into spaces (chapter_id, slug, name, kind, with_title, max_audience, default_audience, admins_only)
    select id, 'announcements', 'Announcements', 'posts', true, 'network', 'network', true from site
  ), admin as (
    insert into persons (email, name) values ('it@example-co.test', 'Robin Okafor') returning id
  )
  insert into platform_admins (person_id) select id from admin`);
await sql.end();
console.log("empty installation: hq (Example Co)");
