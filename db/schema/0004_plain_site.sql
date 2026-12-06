-- A third kind of site: public pages only. It has no community of its own and is
-- not listed among the chapters. Useful for an organisation's main address, or a
-- site kept for people who know an old address. Platform admins look after it.
alter table chapters drop constraint chapters_kind_check,
  add constraint chapters_kind_check check (kind in ('network', 'chapter', 'site'));
