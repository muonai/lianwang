-- A language an installation added beside the built-in ones (src/lib/languages.ts):
-- its code, its own name, and its entries in the same shape as a file in src/i18n/locales/.
-- An installation table like chapters: one French, one Japanese, for every site.
create table languages (
  code              text primary key check (code ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$'),
  name              text not null,
  entries           jsonb not null default '{}',
  added_by          uuid references persons (id) on delete set null,
  added_in_chapter  uuid references chapters (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- A language waits for its person like anything else an agent prepares, or an admin pastes.
alter table agent_items drop constraint agent_items_kind_check;
alter table agent_items add constraint agent_items_kind_check
  check (kind in ('post', 'reply', 'event', 'going', 'page', 'news', 'language'));
