-- A public page is now one piece of HTML that its admin pastes in (often written
-- with their own AI assistant), shown inside a sandboxed frame. The old "blocks"
-- column is no longer read; it is dropped in a later release.
alter table pages add column html text not null default '';

-- The site's own pictures: uploaded by an admin for pages, the emblem and so on, and
-- managed in the admin's picture library. Pictures members attach to posts are not part of it.
alter table assets add column in_library boolean not null default false;

-- What a page was before each save, so a paste that went wrong can be undone.
create table page_versions (
  id          uuid primary key default gen_random_uuid(),
  chapter_id  uuid not null references chapters (id) on delete cascade,
  page_id     uuid not null references pages (id) on delete cascade,
  title       text not null,
  html        text not null,
  saved_by    uuid references persons (id) on delete set null,
  saved_at    timestamptz not null default now()
);
create index page_versions_page_idx on page_versions (page_id, saved_at desc);

alter table page_versions enable row level security;
create policy chapter_isolation on page_versions for all
  using (chapter_id = app_chapter_id()) with check (chapter_id = app_chapter_id());
