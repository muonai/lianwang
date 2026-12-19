-- The default words for a member, a chapter and the community are now neutral ("member"),
-- no longer an alumni network's. An installation that already exists and never chose
-- its own words keeps the ones it shows today; words it did choose are left alone.
update chapters set settings = settings || jsonb_build_object('terms', jsonb_build_object(
  'en', '{"member": "alumnus", "members": "alumni", "chapter": "chapter", "chapters": "chapters", "community": "community"}'::jsonb
        || coalesce(settings #> '{terms,en}', '{}'::jsonb),
  'zh', '{"member": "校友", "chapter": "校友会", "community": "校友社区"}'::jsonb
        || coalesce(settings #> '{terms,zh}', '{}'::jsonb)))
where kind = 'network';
