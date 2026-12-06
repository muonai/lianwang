-- Words that were stored or written in one language become codes, so that the
-- interface text lives only in the locale files.

-- The heading a space is listed under in the community menu.
update spaces set group_label = 'start' where group_label in ('开始', 'Get started');
update spaces set group_label = 'community' where group_label in ('社区', 'Community');

-- What a forum post is about.
update topics set label = case label
  when '分享' then 'share' when '求助' then 'help' when '租房' then 'housing'
  when '求职内推' then 'jobs' when '二手' then 'market' when '创业合作' then 'partners'
  else label end
where label is not null;

-- The reply notice named an untitled post in Chinese. It now returns an empty
-- title, and the email fills in the words in the site's language.
create or replace function reply_recipient(p_topic uuid, p_event uuid)
  returns table (email citext, name text, title text, shared boolean)
  language sql stable security definer set search_path = public as
$$
  select p.email, p.name, t.title, t.audience = 'network'
    from topics t join persons p on p.id = t.author_id
    where p_topic is not null and t.id = p_topic and t.deleted_at is null
      and p.notify_replies and p.id <> app_person_id() and is_active_member()
  union all
  select p.email, p.name, e.title, e.visibility <> 'members'
    from events e join persons p on p.id = e.created_by
    where p_event is not null and e.id = p_event
      and p.notify_replies and p.id <> app_person_id() and is_active_member()
$$;
