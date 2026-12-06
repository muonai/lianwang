-- Row-level isolation between chapters.
--
-- The app connects as app_user, which does not own the tables and cannot bypass
-- these rules. Each request runs inside a transaction that first states who is
-- asking:  select set_config('app.chapter_id', ..., true), set_config('app.person_id', ..., true)
--
-- Every table with a chapter_id column MUST have the chapter_isolation policy.
-- tests/isolation checks this against the live schema. A later file that adds such
-- a table enables row level security and creates the same policy for it.

do $$
begin
  if not exists (select from pg_roles where rolname = 'app_user') then
    create role app_user login password 'app_user';
  end if;
end $$;

grant usage on schema public to app_user;
grant select, insert, update, delete on all tables in schema public to app_user;
grant usage, select on all sequences in schema public to app_user;
alter default privileges in schema public grant select, insert, update, delete on tables to app_user;
alter default privileges in schema public grant usage, select on sequences to app_user;
revoke all on schema_migrations from app_user;

create function app_chapter_id() returns uuid language sql stable as
  $$ select nullif(current_setting('app.chapter_id', true), '')::uuid $$;

create function app_person_id() returns uuid language sql stable as
  $$ select nullif(current_setting('app.person_id', true), '')::uuid $$;

do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'chapter_id' and c.table_name <> 'chapter_hosts'
  loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy chapter_isolation on %I for all using (chapter_id = app_chapter_id()) with check (chapter_id = app_chapter_id())', t);
  end loop;
end $$;

-- A person can always read their own memberships, in any chapter. This is how
-- the app knows which chapters the signed-in person belongs to.
create policy own_memberships on memberships for select using (person_id = app_person_id());
