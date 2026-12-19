# Next: any organisation

Status: **built and checked end to end on 2026-12-18.** Not released to any live installation. This page leads the code for one piece of work. When a part
is built it moves into [`design.md`](design.md) and is removed from here.

## Goal

| | |
|---|---|
| **Goal** | Any organisation made of local groups can set Lianwang up from the platform console alone, with no alumni word or assumption left that a setting cannot change. |
| **For whom, why now** | The second organisation to adopt the open-source project. A local trial on 2026-12-18 (a made-up company with five offices) ran end to end on settings alone and found what would stop a real one. |
| **Measure** | A new browser test, "a company with five offices", passes in `npm run test:e2e`. It sets the company up through the console only, and fails if any screen it visits contains: alumni, alumnus, WeChat, Luma, admission, major, council, donation. The existing alumni tests pass with their expectations unchanged. |
| **Out of scope** | A private mode inside the platform (decided 2026-12-18: an organisation that wants privacy runs its installation on a private network or behind its own access gateway). Any change to sign-in or to who may join (decided 2026-12-18: sign-in stays an emailed code and joining stays by invitation; company sign-in and a list of allowed email domains are on hold). New interface languages. Messaging. Teams or departments. Showing email addresses. Renaming the database and cloud service called `alumni`. |
| **Limits** | Nothing is released to a live installation without the operator. After the database change, a live alumni installation looks exactly as it did the day before. |

## Overview

Everything an organisation chooses is already a setting on the network home (language, the words
for member, chapter and community). This work adds two more settings there, and turns every
remaining alumni word into either one of those settings or a neutral word.

```mermaid
flowchart LR
  subgraph S["Installation settings (network home)"]
    B[profile fields]
    D[forum labels]
  end
  B --> P[join form, profile, member list, export, agent]
  D --> F[forum post box and filters]
  W[Neutral words in the locale files] --> U[share button, sign-up link, starter page, time zones]
```

No new table, no new dependency, no new service. One database file adds two columns.

## Parts

| # | Part | Status | Size |
|---|---|---|---|
| 1 | Running it privately | Decided: not a feature; one section in the runbook | Tiny |
| 2 | Profile fields the installation defines | Built | Medium: the one real refactor |
| 3 | Removing a person everywhere | Built | Small |
| 4 | Forum labels as a setting | Built | Small |
| 5 | Neutral words and defaults | Built | Small, many files |
| 6 | Any time zone | Built | Small; deletes code |
| 7 | Two bugs found in the trial | Built | Tiny |
| 8 | Other chapters' shared events in "Upcoming events" | Built | Small |

### 1 · Running it privately

**Decided 2026-12-18: the platform gets no private mode.** An organisation that wants its sites
closed to the internet runs its installation where only its people can reach it: on a private
network, or behind an access gateway its cloud already offers. The platform stays one thing,
open pages and a members' community, and privacy stays one decision made in one place.

The runbook gains a short section, "Running it privately", that says:

1. Put the installation on a private network or behind an access gateway; nothing in the app changes.
2. Invitation and sign-in emails carry links to the site, so people must be on that network to open them.
3. A person's own AI agent reaches the site from wherever the agent runs. An assistant running
   outside the network cannot connect; that is a consequence of the choice, not a fault.
4. Mark public events and pages with that in mind: "public" then means "everyone on the network".

**Shown working when:** the runbook section exists and an engineer who has not seen the code
can follow it. No code, no test.

### 2 · Profile fields the installation defines

**Today.** A person has a name, tags, an introduction, and four fixed fields: admission year,
major, a LinkedIn or personal link, a WeChat ID. Year and major can be required, optional or
hidden, never renamed. A company cannot ask for a job title; a club cannot ask for anything else.

Rules:

1. **The installation lists its own fields**, up to six, in the platform console. Each has a
   label in each interface language, a kind, and whether it is required or optional.

   | Kind | Typed as | Shown as |
   |---|---|---|
   | `text` | a short line (60 characters) | text, and searchable in the member list |
   | `link` | an address starting `http://` or `https://` | a button that opens it |

   Two kinds only. A year is a short line; a chat handle is a short line.
2. **Name, tags and introduction stay built in.** Every organisation has them, and the
   greeting, the member list and the agent depend on the name.
3. **Values are stored on the person as one JSON object**, `persons.fields`, keyed by the field's
   id. A field removed from the list is no longer shown or asked for; its values stay in the
   database until the person next saves their profile.
4. **A new installation starts with one optional field, "Link", and no year or major.** Year and
   major are fields like any other: an installation that wants them adds them and chooses whether
   each is required or optional. Alumni is then a configuration, not the default.
5. **A live installation keeps what it has.** The database file writes its current four fields
   into the setting, with today's labels and today's required/optional/hidden choices, and copies
   every person's values into `fields`. Nobody's profile changes.
6. **Everything that shows a profile reads the list**: the join form, My profile, the member
   list and its search, a member's page, the admin member table, the export, the greeting drafted
   for a newcomer. The greeting becomes "Hi everyone, I'm Lena Park (Design, San Francisco)" from
   the required fields, in each language's own sentence.
7. **Email addresses stay hidden** (rule 6 of `AGENTS.md` is unchanged). An organisation that
   wants colleagues to see a work address adds a text field for it, and each person chooses.
8. **The old columns stay for one release** (`admission_year`, `major`, `link_url`, `wechat_id`)
   and are not written by the new code. A later release drops them. If a release is sent back in
   between, people who joined meanwhile show no year or major until it goes forward again.

What the platform admin sees:

```
Profile fields                                   (name, tags and introduction are always there)

  Label (English)     Label (中文)     Kind    Asked
  Job title           职位             text    required     [Remove]
  Team                团队             text    optional     [Remove]
  Work chat           工作聊天账号      text    optional     [Remove]
  [ Add a field ]                                           [ Save ]
```

Corrections made while building (2026-12-18):

- **What an installation requires is the line under a name** in lists ("Head of Design",
  "2008 · Computer Science"); optional fields show on the person's own page. This keeps a chat
  handle out of every list. The greeting uses the same line.
- **The alumni tests' expectations changed in three places**, all wording: the drafted greeting
  ("我是张三（2008 · 计算机科学）" where it said "我是2008级计算机科学的张三"), the link button (now the
  field's label) and the field ids in the form. The Measure above said "unchanged"; these are the
  exceptions.
- **One database file per slice**, not one for the whole work, so a slice can be released alone:
  this slice is `0009_profile_fields.sql`.
- **Removing a field and adding it again makes a new field**; values typed under the old one do
  not come back. Rename the label instead.
- The browser tests take their port from `E2E_PORT` when another program holds 3100, and
  start a second, empty installation on the next port for `company.spec.ts`.

**Shown working when:** the platform admin adds "Job title" (required) and "Team"; a newcomer's
join form asks for the name and Job title, with Team under More; the member list finds that
person by their team; the export has a column for each field. Journey J2. And: the alumni
installation in the existing tests still asks for year and major and still finds people by year.

### 3 · Removing a person everywhere

**Today.** Invitations decide who gets in. Nothing decides who gets out across chapters: a
person who leaves the organisation, or is banned, is removed chapter by chapter, and stays
signed in for up to 90 days until someone does.

Rules:

1. **"Remove everywhere" in the platform console.** A platform admin finds a person by email
   and removes them from every chapter in one step, confirmed in the page.
2. **Their sign-ins end at once.** Their agent connections stop with the membership, as they
   do today.
3. **Each chapter's log records it** as `platform`, like every other change a platform admin makes.
4. **It can be undone the ordinary way**: an invitation lets the person join again. Their profile
   and their posts are kept.
5. **Sign-in and joining do not change.** An emailed code signs a person in; an invitation lets
   them join. Company sign-in through an identity provider, and a list of allowed email
   domains, are on hold: they would make sign-in more complicated for a gain invitations
   already give.

6. **A platform admin is not removed this way** (added while building, 2026-12-18), so one
   platform admin cannot lock out another, or themselves, with one form.

**Shown working when:** after "Remove everywhere" on a member of two offices, their open
browser is signed out on the next click, signing in again shows the introduction and not the
community, and both offices' logs show the removal as `platform`. Journey J3. (Corrected
2026-12-18: the page said "page not found"; ending the sign-in means they see the sign-in
button instead.)

### 4 · Forum labels as a setting

**Today.** Six labels are fixed in code: Sharing, Help wanted, Housing, Jobs & referrals, For
sale, Co-founders.

Rules:

1. **The installation lists its labels**, `settings.forumLabels`: a code and a name in each
   interface language, edited in the platform console, up to twelve.
2. **A new installation has none**, and the post box and the forum show no label control until
   some are added.
3. **A live installation keeps its six**: the database file writes them into the setting.
4. **Removing a label hides it.** Posts keep the code they were given; a post whose label no
   longer exists shows no label.

**Shown working when:** the platform admin adds "IT help" and "Facilities"; the Forum's filter
shows exactly those two in English and their Chinese names on the Chinese office. Journey J4.

### 5 · Neutral words and defaults

| Today | Becomes | How |
|---|---|---|
| "Share to WeChat", "Paste it in a WeChat group" | "Share", "Copied. Paste it wherever your group talks." | Locale files |
| "Luma registration link", "Register on Luma" | "Sign-up link", "Sign up" | Locale files; new column `events.signup_url`, old one dropped a release later |
| Default words "alumnus / alumni" | "member / members" | Locale files; a live installation that never set its words gets today's words written into its settings |
| Starter pages: Council, Join our WeChat groups, Donate | One starter page: the name, a line about the group, coming events | `templates.ts` loses the second template and the choice in the console |
| Tag example "Bay Area, engineer" | "for example: design, running" | Locale files |
| Chinese join page: "only three items" | "a few details" | Locale file |
| Menu heading "Community" after a rename | Uses the installation's word | One key |
| Code names such as `alumnusElsewhere`, `__alumniSql` | Neutral names | Rename |

WeChat, Luma and donations remain possible as content: an admin can write them in a page, a
post or a field label. They are no longer words the platform itself says.

**Shown working when:** the company test visits every screen in its journey and finds none of
the eight words listed under Measure.

### 6 · Any time zone

**Today.** Eleven zones, each with two translated names in every locale file.

Rules:

1. **Any zone the server's JavaScript knows** (`Intl.supportedValuesOf("timeZone")`), for a
   chapter and for an event.
2. **The list shows the installation's own zones first** (the zones of its chapters), then every
   zone by region. Most people pick from the first few lines.
3. **Zone names come from the language itself** (`Intl.DateTimeFormat`, "Japan Time", "日本时间"),
   so the 22 name entries in each locale file are deleted.

**Shown working when:** an office is created in `Asia/Dubai`; its event at 15:00 shows
"15:00 Gulf Standard Time" and the reader's own time beside it. Journey J5.

### 7 · Two bugs found in the trial

- **Tags split on spaces**: "design systems" is saved as "systems". Tags are split on commas
  only (`,` `，` `、`). Proof: a unit test with "Bay Area, design systems".
- **"1 replies"**: add the `#one` form. Proof: the i18n test already fails when a counted key
  lacks one, once the key is marked as counted.

### 8 · Other chapters' shared events in a chapter's "Upcoming events"

**Today.** A company all-hands organised in Tokyo and shared with all offices does not appear
anywhere in the San Francisco office's community. A person must visit the global community to
learn of it.

Rules:

1. **The "Upcoming events" list beside a chapter's feed also shows events that other chapters
   shared with all**, each naming its chapter, after the chapter's own. At most three.
2. **It respects the chapters a person turned off**, like every other list of shared content.
3. **Posts are not included, and the feed itself is unchanged.** A chapter's feed still never
   shows another chapter's posts. Mixing them in is the larger question: in a network of fifty
   chapters it would bury the local group, which is the one thing "local first" protects.

It reads through the existing `network_events` doorway, which the agent interface already uses
for the same list. No database change.

**Shown working when:** an event organised in one office and shared with all appears, with that
office's name, in another office's "Upcoming events"; an office-only event does not. Journey:
organise both in Dubai, look from San Francisco.

## End-to-end test

One new browser test file, `tests/e2e/company.spec.ts`, on its own database, built from an empty
installation through the screens only. Made-up data: Example Co; offices San Francisco, Beijing
(Chinese) and Dubai; six people.

| | Function | Journey | Result to observe |
|---|---|---|---|
| J0 | Empty start | Run the runbook's SQL; sign in as the first platform admin | The platform console opens with no chapters |
| J2 | Profile fields | Add Job title (required), Team (optional). A newcomer joins. Search the member list for the team. Export | Form asks name and Job title; search finds them; export has both columns |
| J3 | Removing a person everywhere | A person is a member of two offices and signed in to both. The platform admin removes them everywhere | Signed out on the next click; signing in again shows no community; both logs record it |
| J4 | Forum labels | Add two labels; post with one; filter by it on the Chinese office | Exactly two labels, in each office's language |
| J5 | Any time zone | Create the Dubai office; organise an event | Gulf Standard Time, and the reader's own time |
| J8 | Shared events nearby | Organise one shared and one office-only event in Dubai; look at San Francisco's "Upcoming events" | The shared one shows, naming Dubai; the other does not |
| J6 | Neutral words | Every screen visited in J0, J2 to J5 and J8 | None of the eight words |
| J7 | Alumni still works | The existing `platform.spec.ts`, unchanged in what it expects | Passes |

Not covered by a journey, said plainly: a live installation's database change (rule 2.5, 4.3 and
the default words) is proved by a test in the isolation suite that loads the old shape, applies
the new file and compares what a member sees, not by a browser.

## Tech stack

Nothing new. Next.js, TypeScript strict, Postgres with hand-written SQL, Playwright and Vitest,
as today. The check command is `npm run check`, then `npm run test:e2e`.

| Choice | Reason | Turned down |
|---|---|---|
| Field values in one JSON column | Fields differ per installation; a column each cannot | A `person_fields` table: a join on every member list for six short strings |
| Settings on the network home's `settings` | Language and wording already live there | A settings table |
| Sign-in and joining left as they are | An emailed code and an invitation already work for any organisation | An identity-provider library, and a list of allowed email domains: both on hold |
| `Intl` for zones and their names | Built into Node; deletes translated entries | A time zone package |

## What is stored

One new file, `db/schema/0009_any_organisation.sql`. Additive only.

- `persons.fields jsonb not null default '{}'`, filled from the four old columns.
- `events.signup_url text`, filled from `luma_url`; the event doorway returns both for one release.
- On the network home's `settings`, only where a value is missing: `profileFields` (today's four),
  `forumLabels` (today's six), `terms` (today's default words).
- Dropped in a later release: `persons.admission_year`, `major`, `link_url`, `wechat_id`,
  `events.luma_url`, `chapters.template`.

## Build order

Each slice is one pull request that works without the next.

1. ✅ **Two bugs** (part 7). Code written 2026-12-18. Independent, and they affect live sites today.
2. ✅ **Profile fields** (part 2), code written 2026-12-18, with J0 and J2 as the start of `company.spec.ts`. The riskiest
   slice: it touches the most screens and carries the database change for live data. The
   old-shape test is written first.
3. ✅ **Remove everywhere** (part 3). Code written 2026-12-18.
4. ✅ **Forum labels** (part 4). Code written 2026-12-18. Its database file is `0010_forum_labels.sql`.
5. ✅ **Shared events in "Upcoming events"** (part 8). Code written 2026-12-18.
6. ✅ **Any time zone** (part 6). Code written 2026-12-18. Two zones read differently now: "China Standard Time" where it said "Beijing time", "Japan Standard Time" for "Tokyo time".
7. ✅ **Neutral words and defaults** (part 5), with the runbook section of part 1. Code written 2026-12-18. Not done: the column `events.luma_url` keeps its name (the label is "Sign-up link"); its database file is `0011_neutral_words.sql`, which only pins the words of an installation that already exists. Last, because J6
   can only pass when 2 to 6 are in.

## Evidence

**End-to-end run, 2026-12-18**, on the branch `any-organisation`, following [`verify.md`](verify.md):
a production build, an empty installation, a real browser, the screens only. All seven company
journeys and the 55 journeys of the made-up alumni network completed (62 of 62), and
`npm run check` passed (75 of 75). Pictures of each result are in
[`evidence/any-organisation/`](evidence/any-organisation/); they were looked at, not only produced.

| Journey | Observed | Picture |
|---|---|---|
| J0 | The console of an empty installation lists only the network home | `J0-empty-console.png` |
| J2 | The join form asks for Name and Job title; Team, Link, tags and introduction are folded away; the member's page shows "Team: Payments" | `J2-join-form-asks-name-and-job-title.png`, `J2-member-page.png` |
| J3 | "Removed Sam Okonkwo from 2 offices and ended their sign-ins"; his open browser shows Sign in; both logs say "Robin Okafor (platform) · member.removed" | `J3-*.png` |
| J4 | The forum offers exactly "IT help" and "Facilities"; the Chinese office shows "IT 支持" | `J4-*.png` |
| J5 | "Thu, January 7 at 15:00 Gulf Standard Time", with the reader's own time beside it | `J5-event-in-gulf-time.png` |
| J8 | The Beijing office's upcoming events show "Company all-hands · Example Co San Francisco"; the office-only lunch is absent | `J8-shared-event-seen-from-beijing.png` |
| J6 | 21 screens read; none says alumni, WeChat, Luma, admission, major, council or donation | `J6-screens-read.txt` |
| J7 | The alumni network's 55 journeys pass, with the wording changes listed under part 2 and part 6 | the run above |

Not exercised: the database files against a real installation's data (covered only by
`tests/isolation/upgrade.test.ts`, on made-up rows); `npm run demo`; sending email through
Resend; a phone-sized screen for the 400-entry zone list.

Found while looking at the pictures and fixed the same day: the English join page's heading
read "JoinExample Co San Francisco", with no space, and the console said a new chapter is
"admitted by the panel of representatives".


- The trial of 2026-12-18: eleven scenarios, all completed on settings alone; the findings above
  are what it could not configure.
- Read in the code before writing: profile data crosses chapters through no database function, so part 2 changes
  one table and no doorway except the event one (for `signup_url`).
- Not checked: how a 400-entry zone list feels on a phone. Slice 6 starts by looking at it.

## Open questions

None.

## Decided

- 2026-12-18: no private mode in the platform; see part 1.
- 2026-12-18: year and major are optional, configurable fields; a new installation has neither.
- 2026-12-18: "Remove everywhere" is added. Company sign-in through an identity provider and a
  list of allowed email domains are on hold, so that sign-in stays simple.
- 2026-12-18: part 8 is added: other chapters' shared events in "Upcoming events".
