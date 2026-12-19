-- The member list is for active members of any chapter. A platform admin can open every
-- screen for support, and the page already let them in, but this doorway returned nobody to
-- one who belongs to no chapter. It now asks the same question as the other doorways:
-- is_active_member(), which is true for an active member anywhere and for a platform admin.
create or replace function directory_memberships()
  returns table (person_id uuid, chapter_id uuid, joined_at timestamptz)
  language sql stable security definer set search_path = public as
$$
  select m.person_id, m.chapter_id, m.joined_at
  from memberships m
  where m.status = 'active' and is_active_member()
$$;
