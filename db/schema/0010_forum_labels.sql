-- Forum labels are a list the installation defines on its network home (src/lib/spaces.ts),
-- no longer six fixed ones. An installation that already exists keeps the six it has,
-- with the names it shows today. Posts keep the codes they were given.
update chapters set settings = settings || '{"forumLabels": [
  {"code": "share",    "name": {"en": "Sharing",          "zh": "分享"}},
  {"code": "help",     "name": {"en": "Help wanted",      "zh": "求助"}},
  {"code": "housing",  "name": {"en": "Housing",          "zh": "租房"}},
  {"code": "jobs",     "name": {"en": "Jobs & referrals", "zh": "求职内推"}},
  {"code": "market",   "name": {"en": "For sale",         "zh": "二手"}},
  {"code": "partners", "name": {"en": "Co-founders",      "zh": "创业合作"}}
]}'::jsonb
where kind = 'network' and coalesce(jsonb_typeof(settings->'forumLabels'), 'null') <> 'array';
