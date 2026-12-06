-- A person can connect their own AI agent to a chapter's site. The agent reads what
-- its person can read and prepares things for them; the person confirms each one.
-- See docs/agent-access.md.

-- One connection: a person, a chapter, a key (stored hashed), and an end date.
-- A connection never lasts longer than seven days; the person renews it.
create table agent_connections (
  id            uuid primary key default gen_random_uuid(),
  chapter_id    uuid not null references chapters (id) on delete cascade,
  person_id     uuid not null references persons (id) on delete cascade,
  name          text not null,
  key_hash      text not null unique,
  -- false: the agent only reads. true: it may also prepare things for its person to confirm.
  can_prepare   boolean not null default false,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  check (expires_at <= now() + interval '7 days 1 minute')
);
create index agent_connections_person_idx on agent_connections (chapter_id, person_id, created_at desc);

-- Something an agent prepared. Nobody but its person sees it, and nothing happens
-- until that person opens it in the ordinary form and sends it themselves.
create table agent_items (
  id             uuid primary key default gen_random_uuid(),
  chapter_id     uuid not null references chapters (id) on delete cascade,
  person_id      uuid not null references persons (id) on delete cascade,
  connection_id  uuid references agent_connections (id) on delete set null,
  kind           text not null check (kind in ('post', 'reply', 'event', 'going', 'page', 'news')),
  payload        jsonb not null,
  status         text not null default 'waiting' check (status in ('waiting', 'confirmed', 'discarded')),
  created_at     timestamptz not null default now(),
  decided_at     timestamptz
);
create index agent_items_waiting_idx on agent_items (chapter_id, person_id, created_at desc) where status = 'waiting';

do $$
declare t text;
begin
  foreach t in array array['agent_connections', 'agent_items'] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy chapter_isolation on %I for all using (chapter_id = app_chapter_id()) with check (chapter_id = app_chapter_id())', t);
  end loop;
end $$;

-- A muted member, and any agent of theirs, cannot post, reply or organise events
-- in this chapter until an admin lifts it. They can still read and say they are going.
alter table memberships add column muted_at timestamptz;
