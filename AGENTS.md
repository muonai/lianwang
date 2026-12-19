# Lianwang │ 联网

One app, one Postgres database, many chapter sites. The hostname of a request
decides the chapter. The project is open source (Apache 2.0) and carries no organisation's own content.

Coding agents write the changes here; an engineer reviews and merges. Keep the
codebase small. Prefer deleting code to adding it.

## Commands

```
npm run setup        # start Postgres in Docker, migrate, seed a made-up university
npm run dev          # http://bay.localhost:3000  http://med.localhost:3000  http://global.localhost:3000
npm run check        # typecheck + unit tests + chapter isolation suite
npm run test:e2e     # browser tests on a production build (own database, port 3100)
npm run db:reset     # wipe and reseed the local database
npm run demo         # a demo with three chapters and made-up members, own database, http://bay.localhost:3200
```

Local sign-in codes and invitation emails are printed by the dev server and
appended to `.data/outbox.jsonl`. Seeded accounts: `admin@example.org` (platform
admin, and an admin of the 湾区 chapter) and `med-admin@example.org` (an admin of the 医学院 chapter).

## Layout

```
db/schema/       the database as SQL files, applied in order by db/migrate.ts: tables, isolation
                 rules, sharing functions. A change to the database is a new numbered file.
db/seed.ts       a made-up university: network home and two chapters
src/lib/         db, tenant (host -> chapter), auth, access, pages (page-html, page-prompt), site queries, invitations,
                 community (spaces, posts, events for members)
src/app/         pages: public site, signin, join, community, me, directory, admin, platform
demo/build.ts    the demo: three chapters, made-up members and content for every feature
tests/           unit, isolation (real Postgres), e2e (Playwright)
infra/           scripts engineers run against Google Cloud; deploy/ holds the release and backup
                 jobs an installation copies into its own private repository
docs/            design.md (how it works; update it with every behavior change), runbook.md,
                 agent-access.md (how a person's own AI agent connects)
```

## Rules that must not be broken

1. **Every query on a chapter table goes through `withContext()`** (`src/lib/db.ts`).
   Never query a chapter table with `db()` directly. Global tables (`chapters`,
   `chapter_hosts`, `persons`, `sessions`, `verifications`, `platform_admins`, `languages`) may use `db()`.
2. **A new table with a `chapter_id` column** must, in the same schema file, enable row level
   security and create the `chapter_isolation` policy (copy it from `db/schema/0002_isolation.sql`). Add a fixture
   for the table in `tests/isolation/isolation.test.ts`. The suite fails until both are done.
3. **Permission decisions live in `src/lib/access.ts`.** Platform admins can do anything in any
   chapter (for debugging); their changes are written to that chapter's audit log as `platform`.
   Pages and actions call `can()`;
   they do not compare roles themselves.
4. **Server actions check permission before doing work.**
5. **There is no AI model in the product.** The profile is a short form. Admins write pages with
   their own AI assistant: the site hands over instructions to copy (`src/lib/page-prompt.ts`) and
   takes back HTML. If a model is added later it must only draft: no tools,
   validated output, a person confirms before anything is saved, outside text treated as data.
6. **Email addresses are never rendered to other members.** Only the chapter export includes them.
7. **Chapters change settings and content, never code.** A request only one chapter needs
   becomes a setting for all or is declined.
8. **Database changes are additive first, and never edit a released file in `db/schema/`.** Add the new column, release, remove the old one in a
   later release, so the previous version keeps working and rollback stays possible.
9. Never commit secrets, or any real organisation's content, names or logos. Seed data is fictional.
   Names, pages, colours and time zones are data, never constants in code.
   Never give a coding agent production credentials or real member data.

## Conventions

- Next.js 16 differs from older versions in its APIs and file names. Read the guide in
  `node_modules/next/dist/docs/` before using a Next.js API, and heed deprecation notices.
- TypeScript strict. SQL is written by hand with `postgres` tagged templates; there is no ORM.
- Mutations are server actions that end in `redirect()` with `?notice=` or `?error=`. Import `redirect`
  from `@/lib/action`, which also refreshes the header and menus.
- A button that deletes, removes or overwrites is a `ConfirmSubmit` (asks once more in the page; no
  browser dialogs, which in-app browsers may not show).
- Check new screens at phone width first; most visits come from a link tapped in a chat app.
- Interface text is looked up by key: write `tr("area.short_name")` and add the text to **every**
  file in `src/i18n/locales/` (`en.json` is the default and the fallback; `npm run i18n:check`
  fails when a key is missing from a file or a screen uses a key no file has). Never write screen
  text in the code. Keys are lower-case, `area.what_it_says`; Every entry is ICU MessageFormat, read by `intl-messageformat`:
  `{0}` and `{1}` are values, and a count is one entry, `{0, plural, =0 {No replies} one {# reply} other {# replies}}`. Lists
  defined outside a function use `msg("area.key")` and are passed through `tr()` where shown. Server
  actions and route handlers start with `const tr = await getTr()`; interactive components use
  `useTr()`. Never build a sentence by joining translated pieces; use `{0}` values
  (`rich(tr, key, [<a>…</a>])` when a value is a link, `list(names)` to join names). Code never tests which language is in use.
- Each site has one language (`settings.language`); the network home's is the default. The words
  for member, chapter and community, and the profile fields beyond the name (`src/lib/profile.ts`), are installation
  settings on the network home (`src/lib/language.ts`). In every locale file write `{member}`,
  `{chapters}`, `{community}` and so on instead of the words themselves.
- What is stored or appears in an address is a code, never a word in some language: forum labels
  (the installation's own list, `settings.forumLabels`), menu groups (`GROUPS`), roles, audiences. The word shown
  is looked up by key, or for a forum label is the name the installation gave it in each language.
- Only the interface is translated: menus, buttons, labels, notices, emails. Anything an admin or
  member can edit (pages, introductions, space names, posts, events, chapter names) is content and
  is shown exactly as written, in every language. Changing a site's language never rewrites content.
- Code, comments and commit messages are English.
- A public page is HTML its admin pasted in, stored as it is and never trusted. It is only ever
  shown through `PageView`, which puts it in a sandboxed frame without `allow-same-origin`. Never
  render `pages.html` into the site's own document, and never add `allow-same-origin` to that frame:
  a page's scripts would then act as the signed-in visitor.
- Everything that needs sign-in lives under `/community`. Its layout shows the introduction to
  anyone who is not a member of this chapter; pages there start with `communityMember()` and
  return null when it is null. Actions there go through `asMember()`.
- Every post has an audience, `network` (every chapter) or `chapter` (this chapter only). The space sets the widest
  audience and the default; a post can be narrower, never wider (a database trigger enforces this).
  Whoever can see a post can reply. There is no per-reply setting.
- Cross-chapter reading and replying goes only through the `network_*` functions in
  `db/schema/0003_sharing.sql`. Never widen a table policy to share content; add or adjust a
  doorway function, and add a case to "the global community's doorways" in the isolation suite.
- Forwarding to one's own chapter creates an ordinary local post that points at the original (`source_topic_id` /
  `source_event_id`). The original is never copied; cards load it through the doorways.
- A chapter's feed never shows another chapter's posts. The global community (network home) does.
- Each person can turn chapters off in the global community (`persons.hidden_chapters`; empty means
  all, so a new chapter shows for everyone). It filters lists only: announcements and a post opened
  by its link are always shown.
- An interest group is its introduction post in the `groups` space; a forum post joins it through
  `topics.group_id` (a trigger keeps it to the same chapter). There is no group table or membership.
- A space is a row in `spaces` (kind: page, posts or events). Adding a posts space needs no code.
- Event times are typed in as wall-clock time in the event's own time zone. Other dates use the site's zone (`timeZone()`). Pass them to SQL as `::text::timestamp at time zone ...`;
  typed as a timestamp, the driver reinterprets them in the server's own time zone.
- `src/proxy.ts` tells pages which path was requested (`currentPath()` in `guard.ts`) and renews
  the sign-in cookie. Use `currentPath()` whenever a visitor must sign in first, so they return to that page.
- A site is one of three kinds (`chapters.kind`): `network` (the network home), `chapter` (public
  pages and a community) and `site` (public pages only: no community, not listed as a chapter,
  edited by platform admins). Lists of chapters filter on `kind === "chapter"`.
- Agent access (`src/lib/agent.ts`, `/agent/<key>/...`) lets a person's own AI agent read and
  prepare. It must never send, publish or delete: a prepared item becomes real only when its
  person submits the ordinary form, through the existing action. Never return an email address
  or other contact detail from it, and never let a connection outlive seven days.
- A chapter has two roles, member and admin. Nobody owns a chapter: admins are equals, any admin
  can make or unmake another, and nobody changes their own role (so a chapter always keeps one).
- Members can do everything in their own community, including organising events. Keep admin-only
  to the chapter's public face and to moderation.
- A change is done when `npm run check` and `npm run test:e2e` pass. Add or update a test
  with every behavior change.
