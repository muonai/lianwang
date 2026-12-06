-- Interface text lives only in the locale files, so nothing in the database is a
-- word in some language. Forum labels and the headings of the community menu are
-- stored as codes (see TOPIC_LABELS and GROUPS in src/lib/spaces.ts).

-- The reply notice no longer supplies words for an untitled post. It returns an empty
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
