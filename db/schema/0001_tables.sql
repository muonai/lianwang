-- The tables, as of the first public version.
--
-- The files in this folder are applied in order by db/migrate.ts, each one once.
-- To change the database later, add a new numbered file; never edit one that has
-- been released, because existing installations have already applied it.
--
-- Two kinds of table:
--   global tables describe people and the platform (no chapter_id)
--   chapter tables carry chapter_id and are locked to one chapter by 0002_isolation.sql

create extension if not exists citext;

-- ---------- global ----------

-- A site: a chapter, or the network home (kind 'network'). Its name, colours, language
-- and other choices live in settings.
create table chapters (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  kind        text not null default 'chapter' check (kind in ('network', 'chapter')),
  template    text not null default 'quick' check (template in ('quick', 'standard', 'full')),
  settings    jsonb not null default '{}',
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_at  timestamptz not null default now()
);

-- The hostname of a request decides the chapter.
create table chapter_hosts (
  host        text primary key,
  chapter_id  uuid not null references chapters (id) on delete cascade,
  is_primary  boolean not null default false
);

-- One row per person, whichever chapters they belong to.
create table persons (
  id               uuid primary key default gen_random_uuid(),
  email            citext not null unique,
  name             text not null,
  admission_year   integer check (admission_year between 1900 and 2100),
  major            text,
  link_url         text,
  wechat_id        text,
  tags             text[] not null default '{}',
  intro_md         text not null default '',
  -- One email when someone replies to what they wrote.
  notify_replies   boolean not null default true,
  -- Chapters this person turned off in the global community. Empty means all are
  -- shown, so a new chapter appears for everyone.
  hidden_chapters  uuid[] not null default '{}',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table sessions (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text not null unique,
  email       citext not null,
  person_id   uuid references persons (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);

-- Sign-in codes sent by email.
create table verifications (
  id           uuid primary key default gen_random_uuid(),
  email        citext not null,
  code_hash    text not null,
  attempts     integer not null default 0,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  consumed_at  timestamptz
);
create index verifications_email_idx on verifications (email, created_at desc);

create table platform_admins (
  person_id   uuid primary key references persons (id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- ---------- chapter: who belongs ----------

create table invitations (
  id          uuid primary key default gen_random_uuid(),
  chapter_id  uuid not null references chapters (id) on delete cascade,
  token_hash  text not null unique,
  created_by  uuid references persons (id) on delete set null,
  email       citext,
  note        text,
  grant_role  text not null default 'member' check (grant_role in ('member', 'admin')),
  max_uses    integer not null default 1 check (max_uses > 0),
  used_count  integer not null default 0,
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index invitations_chapter_idx on invitations (chapter_id, created_at desc);

-- Two roles. Nobody owns a chapter: its admins are equals. 'pending' is a member of
-- another chapter who applied and waits for an admin here.
create table memberships (
  id             uuid primary key default gen_random_uuid(),
  chapter_id     uuid not null references chapters (id) on delete cascade,
  person_id      uuid not null references persons (id) on delete cascade,
  role           text not null default 'member' check (role in ('member', 'admin')),
  status         text not null default 'active' check (status in ('active', 'pending', 'removed')),
  invited_by     uuid references persons (id) on delete set null,
  invitation_id  uuid references invitations (id) on delete set null,
  joined_at      timestamptz not null default now(),
  unique (chapter_id, person_id)
);
create index memberships_person_idx on memberships (person_id);

-- ---------- chapter: the public site ----------

create table pages (
  id           uuid primary key default gen_random_uuid(),
  chapter_id   uuid not null references chapters (id) on delete cascade,
  slug         text not null,
  title        text not null,
  blocks       jsonb not null default '[]',
  status       text not null default 'draft' check (status in ('draft', 'published')),
  show_in_nav  boolean not null default true,
  nav_order    integer not null default 0,
  updated_by   uuid references persons (id) on delete set null,
  updated_at   timestamptz not null default now(),
  unique (chapter_id, slug)
);

-- News on the public site. (What members write in the community is in topics.)
create table posts (
  id            uuid primary key default gen_random_uuid(),
  chapter_id    uuid not null references chapters (id) on delete cascade,
  title         text not null,
  summary       text not null default '',
  cover_url     text,
  external_url  text,
  body_md       text not null default '',
  published_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index posts_chapter_idx on posts (chapter_id, published_at desc);

-- Any member can organise an event. Each records the time zone its time was entered
-- in, so it is always shown as local time at the event.
create table events (
  id          uuid primary key default gen_random_uuid(),
  chapter_id  uuid not null references chapters (id) on delete cascade,
  title       text not null,
  starts_at   timestamptz not null,
  timezone    text not null default 'America/Los_Angeles',
  location    text not null default '',
  luma_url    text,
  cover_url   text,
  summary     text not null default '',
  details_md  text not null default '',
  -- public: on the public site too.  network: members of every chapter.  members: this chapter only.
  visibility  text not null default 'public' check (visibility in ('public', 'network', 'members')),
  created_by  uuid references persons (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index events_chapter_idx on events (chapter_id, starts_at desc);

-- Uploaded pictures. The file itself is in storage under storage_key.
create table assets (
  id            uuid primary key default gen_random_uuid(),
  chapter_id    uuid not null references chapters (id) on delete cascade,
  filename      text not null,
  content_type  text not null,
  size          integer not null,
  storage_key   text not null,
  created_by    uuid references persons (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- Drafts an admin reviews before anything is saved: a first version of the site,
-- or a list of people to invite. Plain rules produce them; there is no AI model.
create table drafts (
  id          uuid primary key default gen_random_uuid(),
  chapter_id  uuid not null references chapters (id) on delete cascade,
  person_id   uuid references persons (id) on delete set null,
  kind        text not null check (kind in ('site', 'invite_list')),
  input       text,
  output      jsonb not null,
  status      text not null default 'drafted' check (status in ('drafted', 'accepted', 'discarded')),
  created_at  timestamptz not null default now()
);
create index drafts_chapter_idx on drafts (chapter_id, created_at desc);

-- ---------- chapter: the members' community ----------

-- A section of the community. Adding a posts space needs no code.
create table spaces (
  id                uuid primary key default gen_random_uuid(),
  chapter_id        uuid not null references chapters (id) on delete cascade,
  slug              text not null,
  name              text not null,
  kind              text not null check (kind in ('page', 'posts', 'events')),
  group_label       text not null default '',
  sort_order        integer not null default 0,
  with_title        boolean not null default true,
  body_md           text not null default '',
  -- The widest audience a post here may have, and what a new post starts with.
  max_audience      text not null default 'chapter' check (max_audience in ('network', 'chapter')),
  default_audience  text not null default 'chapter' check (default_audience in ('network', 'chapter')),
  admins_only       boolean not null default false,
  created_at        timestamptz not null default now(),
  unique (chapter_id, slug),
  constraint spaces_default_within_max check (max_audience = 'network' or default_audience = 'chapter')
);

-- A member's post.
create table topics (
  id                uuid primary key default gen_random_uuid(),
  chapter_id        uuid not null references chapters (id) on delete cascade,
  space_id          uuid not null references spaces (id) on delete cascade,
  author_id         uuid not null references persons (id) on delete cascade,
  title             text not null default '',
  body_md           text not null,
  images            jsonb not null default '[]',
  -- network: members of every chapter can read and reply.  chapter: this chapter only.
  audience          text not null default 'chapter' check (audience in ('network', 'chapter')),
  label             text,
  -- An interest group is its introduction post in the 'groups' space; a post joins
  -- the group by pointing at it. There is no group table or membership.
  group_id          uuid references topics (id) on delete set null,
  -- A forward is a local post that points at the original, which is never copied.
  source_topic_id   uuid references topics (id) on delete set null,
  source_event_id   uuid references events (id) on delete set null,
  pinned            boolean not null default false,
  resolved_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  last_activity_at  timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint topics_one_source check (source_topic_id is null or source_event_id is null)
);
create index topics_feed_idx on topics (chapter_id, last_activity_at desc) where deleted_at is null;
create index topics_network_idx on topics (last_activity_at desc) where audience = 'network' and deleted_at is null;
create index topics_group_idx on topics (group_id) where group_id is not null;
-- One forward of the same thing per chapter is enough.
create unique index topics_forward_topic_once on topics (chapter_id, source_topic_id) where source_topic_id is not null and deleted_at is null;
create unique index topics_forward_event_once on topics (chapter_id, source_event_id) where source_event_id is not null and deleted_at is null;

-- A post can be narrower than its space, never wider.
create function topics_audience_guard() returns trigger language plpgsql as $$
begin
  if new.audience = 'network'
     and (select s.max_audience from spaces s where s.id = new.space_id) is distinct from 'network' then
    raise exception 'a post cannot be shared more widely than its space allows' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger topics_audience_guard before insert or update of audience, space_id on topics
  for each row execute function topics_audience_guard();

-- A post can only name a group of its own chapter, and a group cannot sit inside a group.
create function topics_group_guard() returns trigger language plpgsql as $$
begin
  if new.group_id is not null and not exists (
    select 1 from topics g join spaces s on s.id = g.space_id
    where g.id = new.group_id and g.chapter_id = new.chapter_id and s.slug = 'groups' and g.group_id is null and g.id <> new.id
  ) then
    raise exception 'not a group of this chapter';
  end if;
  return new;
end $$;
create trigger topics_group_guard before insert or update of group_id on topics
  for each row execute function topics_group_guard();

-- A reply to a post or to an event. Whoever can see the post or event can reply.
create table replies (
  id          uuid primary key default gen_random_uuid(),
  chapter_id  uuid not null references chapters (id) on delete cascade,
  topic_id    uuid references topics (id) on delete cascade,
  event_id    uuid references events (id) on delete cascade,
  author_id   uuid not null references persons (id) on delete cascade,
  body_md     text not null,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  check ((topic_id is null) <> (event_id is null))
);
create index replies_topic_idx on replies (topic_id, created_at) where deleted_at is null;
create index replies_event_idx on replies (event_id, created_at) where deleted_at is null;

create table event_attendees (
  chapter_id  uuid not null references chapters (id) on delete cascade,
  event_id    uuid not null references events (id) on delete cascade,
  person_id   uuid not null references persons (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (event_id, person_id)
);

-- ---------- chapter: the record of what admins did ----------

create table audit_log (
  id               bigint generated always as identity primary key,
  chapter_id       uuid not null references chapters (id) on delete cascade,
  actor_person_id  uuid references persons (id) on delete set null,
  actor_kind       text not null check (actor_kind in ('member', 'admin', 'platform', 'system')),
  action           text not null,
  target           text,
  detail           jsonb not null default '{}',
  at               timestamptz not null default now()
);
create index audit_log_chapter_idx on audit_log (chapter_id, at desc);
