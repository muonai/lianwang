-- An installation defines its own profile fields (src/lib/profile.ts). Their values
-- are kept on the person as one object, keyed by the field's id.
--
-- The four fixed columns (admission_year, major, link_url, wechat_id) stay for one
-- release so the previous version keeps working; a later file drops them.
alter table persons add column fields jsonb not null default '{}';

update persons set fields = jsonb_strip_nulls(jsonb_build_object(
  'year', admission_year::text, 'major', nullif(major, ''), 'link', nullif(link_url, ''), 'wechat', nullif(wechat_id, '')));

-- An installation that already exists keeps the fields it has today, with today's
-- labels and today's choice of required, optional or hidden for year and major.
update chapters c set settings = c.settings || jsonb_build_object('profileFields', (
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label, 'kind', f.kind, 'required', f.mode = 'required') order by f.ord), '[]'::jsonb)
  from (values
    (1, 'year',   '{"en": "Year of admission", "zh": "入学年份"}'::jsonb, 'text',
        coalesce(case when jsonb_typeof(c.settings->'profileFields') = 'object' then c.settings->'profileFields'->>'year' end, 'required')),
    (2, 'major',  '{"en": "Major", "zh": "专业"}'::jsonb, 'text',
        coalesce(case when jsonb_typeof(c.settings->'profileFields') = 'object' then c.settings->'profileFields'->>'major' end, 'required')),
    (3, 'link',   '{"en": "LinkedIn or personal site", "zh": "LinkedIn 或个人主页"}'::jsonb, 'link', 'optional'),
    (4, 'wechat', '{"en": "WeChat ID", "zh": "微信号"}'::jsonb, 'text', 'optional')
  ) as f(ord, id, label, kind, mode)
  where f.mode <> 'hidden'))
where c.kind = 'network' and coalesce(jsonb_typeof(c.settings->'profileFields'), 'null') <> 'array';
