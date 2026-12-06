-- A news item's body is written the same way as a page: HTML its admin pastes in,
-- shown in a sandboxed frame. Older items keep their Markdown body until edited.
alter table posts add column html text not null default '';
