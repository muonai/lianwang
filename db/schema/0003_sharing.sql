-- Sharing between chapters.
--
-- The isolation rules in 0002_isolation.sql are never widened. Everything that
-- crosses a chapter boundary goes through the functions in this file ("doorways").
-- Each runs with the owner's rights and checks for itself who is asking and whether
-- the content was marked for every chapter. To share something new, add or adjust a
-- doorway here; never widen a table policy. tests/isolation covers each one.

create function is_active_member() returns boolean
  language sql stable security definer set search_path = public as
$$
  select exists (select 1 from memberships m where m.person_id = app_person_id() and m.status = 'active')
      or exists (select 1 from platform_admins a where a.person_id = app_person_id())
$$;

-- ---------- the member list ----------

-- The cross-chapter directory. Active members of any chapter may see who is an
-- active member of which chapter, and nothing else about the membership
-- (not the inviter, not the role).
create function directory_memberships()
  returns table (person_id uuid, chapter_id uuid, joined_at timestamptz)
  language sql stable security definer set search_path = public as
$$
  select m.person_id, m.chapter_id, m.joined_at
  from memberships m
  where m.status = 'active'
    and exists (
      select 1 from memberships me
      where me.person_id = app_person_id() and me.status = 'active'
    )
$$;

-- ---------- reading what was shared with every chapter ----------

-- Posts. p_hidden is the reader's list of chapters turned off; it only narrows the result.
create function network_topics(
  p_id uuid default null, p_space text default null, p_exclude text[] default '{}',
  p_chapter uuid default null, p_before timestamptz default null, p_limit integer default 30,
  p_label text default null, p_q text default null, p_hidden uuid[] default '{}', p_group uuid default null)
  returns table (
    id uuid, chapter_id uuid, chapter_name text, title text, body_md text, images jsonb, pinned boolean,
    created_at timestamptz, updated_at timestamptz, last_activity_at timestamptz,
    author_id uuid, author_name text, space_slug text, space_name text, reply_count integer, audience text,
    label text, resolved_at timestamptz, group_id uuid, group_title text)
  language sql stable security definer set search_path = public as
$$
  select t.id, t.chapter_id, c.name, t.title, t.body_md, t.images, t.pinned,
         t.created_at, t.updated_at, t.last_activity_at,
         t.author_id, p.name, s.slug, s.name,
         (select count(*)::int from replies r where r.topic_id = t.id and r.deleted_at is null), t.audience,
         t.label, t.resolved_at, g.id, g.title
  from topics t
  join chapters c on c.id = t.chapter_id and c.status = 'active'
  join persons p on p.id = t.author_id
  join spaces s on s.id = t.space_id
  -- The group a post belongs to is named only while the group itself is shared with every chapter.
  left join topics g on g.id = t.group_id and g.deleted_at is null and g.audience = 'network'
  where is_active_member() and t.audience = 'network' and t.deleted_at is null
    and (p_id is null or t.id = p_id)
    and (p_space is null or s.slug = p_space)
    and s.slug <> all (p_exclude)
    and (p_chapter is null or t.chapter_id = p_chapter)
    and (p_before is null or t.last_activity_at < p_before)
    and (p_label is null or t.label = p_label)
    and (p_q is null or t.title ilike p_q or t.body_md ilike p_q)
    and t.chapter_id <> all (p_hidden)
    and (p_group is null or g.id = p_group)
  order by t.last_activity_at desc
  limit least(greatest(p_limit, 1), 100)
$$;

create function network_events(p_id uuid default null, p_chapter uuid default null, p_upcoming boolean default false, p_hidden uuid[] default '{}')
  returns table (
    id uuid, chapter_id uuid, chapter_name text, title text, starts_at timestamptz, location text, luma_url text,
    summary text, details_md text, visibility text, created_at timestamptz,
    going_count integer, going boolean, going_names text[], reply_count integer,
    organizer_id uuid, organizer_name text, cover_url text, timezone text)
  language sql stable security definer set search_path = public as
$$
  select e.id, e.chapter_id, c.name, e.title, e.starts_at, e.location, e.luma_url, e.summary, e.details_md,
         e.visibility, e.created_at,
         (select count(*)::int from event_attendees a where a.event_id = e.id),
         exists (select 1 from event_attendees a where a.event_id = e.id and a.person_id = app_person_id()),
         array(select p.name from event_attendees a join persons p on p.id = a.person_id
               where a.event_id = e.id order by a.created_at limit 30),
         (select count(*)::int from replies r where r.event_id = e.id and r.deleted_at is null),
         e.created_by, o.name, e.cover_url, e.timezone
  from events e join chapters c on c.id = e.chapter_id and c.status = 'active'
  left join persons o on o.id = e.created_by
  where is_active_member() and e.visibility in ('public', 'network')
    and (p_id is null or e.id = p_id)
    and (p_chapter is null or e.chapter_id = p_chapter)
    and (not p_upcoming or e.starts_at > now() - interval '6 hours')
    and e.chapter_id <> all (p_hidden)
  order by (e.starts_at < now() - interval '6 hours'), abs(extract(epoch from e.starts_at - now()))
  limit 100
$$;

create function network_replies(p_topic uuid default null, p_event uuid default null)
  returns table (id uuid, body_md text, created_at timestamptz, author_id uuid, author_name text)
  language sql stable security definer set search_path = public as
$$
  select r.id, r.body_md, r.created_at, r.author_id, p.name
  from replies r join persons p on p.id = r.author_id
  where is_active_member() and r.deleted_at is null
    and (
      (p_topic is not null and r.topic_id = p_topic and exists (
         select 1 from topics t where t.id = p_topic and t.audience = 'network' and t.deleted_at is null))
      or
      (p_event is not null and r.event_id = p_event and exists (
         select 1 from events e where e.id = p_event and e.visibility in ('public', 'network')))
    )
  order by r.created_at
$$;

-- What a link may reveal to someone who is not signed in: the title of a post or
-- event that was shared with every chapter, and which chapter it is from. Never
-- the content, the author, or anything kept to one chapter.
create function shared_teaser(p_topic uuid, p_event uuid)
  returns table (title text, chapter_name text)
  language sql stable security definer set search_path = public as
$$
  select t.title, c.name from topics t join chapters c on c.id = t.chapter_id
    where p_topic is not null and t.id = p_topic and t.audience = 'network' and t.deleted_at is null and t.title <> ''
  union all
  select e.title, c.name from events e join chapters c on c.id = e.chapter_id
    where p_event is not null and e.id = p_event and e.visibility in ('public', 'network')
$$;

-- A picture belongs to the chapter it was uploaded in, but a shared post or event
-- is read on other chapters' addresses too (the global community, a forward), and
-- its pictures must load there. A picture has always been readable by anyone who
-- holds its unguessable address on its own chapter's site; this doorway lets the
-- same address work on any site of the installation. It tells nothing else.
create function asset_location(p_id uuid) returns table (storage_key text, content_type text)
  language sql stable security definer set search_path = public as
$$
  select a.storage_key, a.content_type from assets a where a.id = p_id
$$;

-- ---------- taking part ----------

-- Whoever can see a shared post or event can reply to it. The reply is stored in the home chapter.
create function network_reply(p_topic uuid, p_event uuid, p_body text) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare v_chapter uuid; v_id uuid;
begin
  if not is_active_member() then raise exception 'not a member' using errcode = 'insufficient_privilege'; end if;
  if p_topic is not null then
    select t.chapter_id into v_chapter from topics t where t.id = p_topic and t.audience = 'network' and t.deleted_at is null;
  else
    select e.chapter_id into v_chapter from events e where e.id = p_event and e.visibility in ('public', 'network');
  end if;
  if v_chapter is null then raise exception 'not shared with all chapters' using errcode = 'insufficient_privilege'; end if;
  insert into replies (chapter_id, topic_id, event_id, author_id, body_md)
    values (v_chapter, p_topic, case when p_topic is null then p_event end, app_person_id(), p_body)
    returning id into v_id;
  if p_topic is not null then update topics set last_activity_at = now() where id = p_topic; end if;
  return v_id;
end $$;

create function network_delete_reply(p_id uuid) returns boolean
  language sql security definer set search_path = public as
$$
  with gone as (
    update replies set deleted_at = now()
    where id = p_id and author_id = app_person_id() and deleted_at is null returning 1)
  select exists (select 1 from gone)
$$;

create function network_toggle_attend(p_event uuid) returns boolean
  language plpgsql security definer set search_path = public as
$$
declare v_chapter uuid;
begin
  if not is_active_member() then raise exception 'not a member' using errcode = 'insufficient_privilege'; end if;
  select e.chapter_id into v_chapter from events e where e.id = p_event and e.visibility in ('public', 'network');
  if v_chapter is null then raise exception 'not shared with all chapters' using errcode = 'insufficient_privilege'; end if;
  delete from event_attendees where event_id = p_event and person_id = app_person_id();
  if found then return false; end if;
  insert into event_attendees (chapter_id, event_id, person_id) values (v_chapter, p_event, app_person_id());
  return true;
end $$;

-- Forwarding into your own chapter: an ordinary local post there that points at
-- the original. If the original is later narrowed or deleted, the forward simply
-- shows that it is no longer available.
create function network_forward(p_topic uuid, p_event uuid, p_chapter uuid, p_comment text) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare v_source_chapter uuid; v_space uuid; v_id uuid;
begin
  if not exists (select 1 from memberships m where m.chapter_id = p_chapter and m.person_id = app_person_id() and m.status = 'active') then
    raise exception 'not a member of that chapter' using errcode = 'insufficient_privilege';
  end if;
  if p_topic is not null then
    select t.chapter_id into v_source_chapter from topics t
      where t.id = p_topic and t.audience = 'network' and t.deleted_at is null and t.source_topic_id is null and t.source_event_id is null;
  else
    select e.chapter_id into v_source_chapter from events e where e.id = p_event and e.visibility in ('public', 'network');
  end if;
  if v_source_chapter is null then raise exception 'not shared with all chapters' using errcode = 'insufficient_privilege'; end if;
  if v_source_chapter = p_chapter then raise exception 'already in this chapter' using errcode = 'check_violation'; end if;

  select t.id into v_id from topics t
    where t.chapter_id = p_chapter and t.deleted_at is null
      and ((p_topic is not null and t.source_topic_id = p_topic) or (p_topic is null and t.source_event_id = p_event));
  if v_id is not null then return v_id; end if;

  select s.id into v_space from spaces s where s.chapter_id = p_chapter and s.kind = 'posts' and not s.admins_only
    order by (s.slug = 'forum') desc, s.sort_order limit 1;
  if v_space is null then raise exception 'that chapter has no space for posts' using errcode = 'check_violation'; end if;

  -- Always local: the original is already in the global community.
  insert into topics (chapter_id, space_id, author_id, title, body_md, audience, source_topic_id, source_event_id)
    values (p_chapter, v_space, app_person_id(), '', coalesce(p_comment, ''), 'chapter',
            p_topic, case when p_topic is null then p_event end)
    returning id into v_id;
  return v_id;
end $$;

-- Who to tell about a new reply: the author of the post, or the organiser of the
-- event, unless they wrote the reply themselves or switched these emails off.
-- Used by the server only, to send one email. The address is never shown to anyone.
create function reply_recipient(p_topic uuid, p_event uuid)
  returns table (email citext, name text, title text, shared boolean)
  language sql stable security definer set search_path = public as
$$
  select p.email, p.name, coalesce(nullif(t.title, ''), '你的帖子'), t.audience = 'network'
    from topics t join persons p on p.id = t.author_id
    where p_topic is not null and t.id = p_topic and t.deleted_at is null
      and p.notify_replies and p.id <> app_person_id() and is_active_member()
  union all
  select p.email, p.name, e.title, e.visibility <> 'members'
    from events e join persons p on p.id = e.created_by
    where p_event is not null and e.id = p_event
      and p.notify_replies and p.id <> app_person_id() and is_active_member()
$$;

-- ---------- moderation ----------

-- A platform admin can take any post out of the global community without deleting it.
-- It stays in its home chapter, and the chapter's audit log records who did it.
create function network_narrow_topic(p_id uuid) returns boolean
  language plpgsql security definer set search_path = public as
$$
declare v_chapter uuid;
begin
  if not exists (select 1 from platform_admins a where a.person_id = app_person_id()) then
    raise exception 'platform admins only' using errcode = 'insufficient_privilege';
  end if;
  update topics set audience = 'chapter' where id = p_id and audience = 'network' returning chapter_id into v_chapter;
  if v_chapter is null then return false; end if;
  insert into audit_log (chapter_id, actor_person_id, actor_kind, action, target)
    values (v_chapter, app_person_id(), 'platform', 'topic.narrowed', p_id::text);
  return true;
end $$;

-- Only the app may call the doorways.
do $$
declare f text;
begin
  for f in
    select p.oid::regprocedure::text from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
  loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
