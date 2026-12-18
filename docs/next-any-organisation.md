# Next: any organisation

Status: **proposed, nothing built.** This page leads the code for one piece of work. When a part
is built it moves into [`design.md`](design.md) and is removed from here.

## Goal

| | |
|---|---|
| **Goal** | Any organisation made of local groups can set Lianwang up from the platform console alone, with no alumni word or assumption left that a setting cannot change. |
| **For whom, why now** | The second organisation to adopt the open-source project. A local trial on 2026-12-18 (a made-up company with five offices) ran end to end on settings alone and found four things that would stop a real one. |
| **Measure** | A new browser test, "a company with five offices", passes in `npm run test:e2e`. It sets the company up through the console only, and fails if any screen it visits contains: alumni, alumnus, WeChat, Luma, admission, major, council, donation. The existing alumni tests pass with their expectations unchanged. |
| **Out of scope** | Company sign-in through an identity provider (SSO). New interface languages. Messaging. Teams or departments. Showing email addresses. Renaming the database and cloud service called `alumni`. |
| **Limits** | Nothing is released to a live installation without the operator. After the database change, a live alumni installation looks exactly as it did the day before. |

## Overview

Everything an organisation chooses is already a setting on the network home (language, the words
for member, chapter and community). This work adds four more settings there, and turns every
remaining alumni word into either one of those settings or a neutral word.

```mermaid
flowchart LR
  subgraph S["Installation settings (network home)"]
    A[access: open or private]
    B[profile fields]
    C[who may join: email domains]
    D[forum labels]
  end
  A --> G["requireSite(): who may read a page"]
  B --> P[join form, profile, member list, export, agent]
  C --> J[joining and invitations]
  D --> F[forum post box and filters]
  W[Neutral words in the locale files] --> U[share button, sign-up link, starter page, time zones]
```

No new table, no new dependency, no new service. One database file adds two columns.

## Parts

| # | Part | Status | Size |
|---|---|---|---|
| 1 | Private installation | Proposed | Small |
| 2 | Profile fields the installation defines | Proposed | Medium: the one real refactor |
| 3 | Who may join, and removing a person everywhere | Proposed | Small |
| 4 | Forum labels as a setting | Proposed | Small |
| 5 | Neutral words and defaults | Proposed | Small, many files |
| 6 | Any time zone | Proposed | Small; deletes code |
| 7 | Two bugs found in the trial | Proposed | Tiny |

### 1 · Private installation

**Today.** Every chapter has a public face that cannot be closed: its pages, its news, public
events, the member count on the community introduction, and the list of chapters on the network
home. `can(viewer, "site.read")` exists in `src/lib/access.ts` and always answers yes.

**Is this a significant change?** No. The permission already exists and every public page
already passes through one function, `requireSite()`. The switch makes that permission answer
from a setting. No table, policy, doorway or page structure changes.

```mermaid
flowchart TD
  R[A request for any page] --> Q{Installation private?}
  Q -- no --> O[As today]
  Q -- yes --> M{Active member of any chapter, or platform admin?}
  M -- yes --> O
  M -- "no, signed out" --> SI["Sign in, then back to this page"]
  M -- "no, signed in" --> NF[Page not found]
```

Rules:

1. **One setting, for the whole installation**: `settings.access` on the network home, `open`
   (default) or `private`, changed in the platform console. Per-chapter privacy is not offered,
   because a member of one chapter already reads every chapter's shared content and member list;
   a private chapter inside an open network would promise more than the platform keeps.
2. **`site.read` is the decision.** `Viewer` gains `privateInstallation`; `can(v, "site.read")`
   becomes "not private, or an active member of any chapter". Platform admins pass as always.
   This is the same test as `directory.read`, so "inside" means one thing everywhere.
3. **`requireSite()` enforces it.** A signed-out visitor goes to sign-in and returns to the page
   they asked for. A signed-in person with no membership gets "page not found". Sign-in and the
   invitation page call a variant that skips the check, because they are the way in.
4. **Signed out, a private site shows its name and a sign-in button.** No menu of pages, no
   tagline, no contact email, no member count, no title of a shared post from its link.
5. **Pages stay; they are now for members.** An office's pages become its handbook. Nothing is
   deleted when the switch is turned on, and turning it off shows the pages again.
6. **No public events.** The "Public" choice is not offered when organising an event, and an
   event already marked public is treated as "all chapters".
7. **Search engines are told not to index** a private installation (`robots: noindex`).
8. **Pictures keep their unguessable address.** `/files/<id>` stays readable by anyone who has
   the address, because a page's sealed frame cannot send the sign-in cookie. This is the one
   thing a private installation does not close, and the platform console says so beside the switch.

Touches: `access.ts`, `auth.ts` (one field), `guard.ts`, `layout.tsx`, the community
introduction, two route handlers (`events/[id]/ics`, `agent`), the event form, the platform
console. About 80 lines and their tests.

**Shown working when:** with the switch on, a signed-out browser opening `/`, `/news/<id>`,
`/events/<id>`, `/community` and the network home sees only the site's name and Sign in; after
sign-in as a member of another chapter, each of those pages opens. Journey J1.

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
4. **A new installation starts with one optional field, "Link".** Alumni is then a
   configuration, not the default: year (required), major (required), link, chat ID.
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

**Shown working when:** the platform admin adds "Job title" (required) and "Team"; a newcomer's
join form asks for the name and Job title, with Team under More; the member list finds that
person by their team; the export has a column for each field. Journey J2. And: the alumni
installation in the existing tests still asks for year and major and still finds people by year.

### 3 · Who may join, and removing a person everywhere

**Today.** Any email address holding an invitation link joins. A person who leaves the
organisation is removed chapter by chapter, by each chapter's admin.

Rules:

1. **An optional list of email domains**, `settings.joinDomains` on the network home. Empty
   (the default) means any address, as today. When set, a new person can join only with an address
   in one of those domains; the join page says so before sending a code.
2. **It is checked where a membership is created**: accepting an invitation, a batch invitation,
   an application from another chapter. People who are already members are not affected.
3. **"Remove everywhere" in the platform console.** A platform admin finds a person by email
   and removes them from every chapter in one confirmed step. Their sign-ins end at once, and
   their agent connections stop with the membership, as they do today. Each chapter's log
   records it as `platform`.
4. **No identity-provider sign-in.** A code sent to a company mailbox proves what a company
   sign-in would prove, with no new dependency and no per-installation setup. It does not end
   access the moment a mailbox is closed: a sign-in lasts 90 days, so rule 3 is the way to end it.

**Shown working when:** with `example-co.test` set, `omar@personal-mail.test` holding a valid
link is told which addresses are accepted and no code is sent; after "Remove everywhere" on
Lena, her open browser gets "page not found" in both her offices on the next click. Journey J3.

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

**Shown working when:** an office is created in `Asia/Kolkata`; its event at 15:00 shows
"15:00 India Time" and the reader's own time beside it. Journey J5.

### 7 · Two bugs found in the trial

- **Tags split on spaces**: "design systems" is saved as "systems". Tags are split on commas
  only (`,` `，` `、`). Proof: a unit test with "Bay Area, design systems".
- **"1 replies"**: add the `#one` form. Proof: the i18n test already fails when a counted key
  lacks one, once the key is marked as counted.

## End-to-end test

One new browser test file, `tests/e2e/company.spec.ts`, on its own database, built from an empty
installation through the screens only. Made-up data: Example Co; offices San Francisco, Beijing
(Chinese) and Bangalore; six people.

| | Function | Journey | Result to observe |
|---|---|---|---|
| J0 | Empty start | Run the runbook's SQL; sign in as the first platform admin | The platform console opens with no chapters |
| J1 | Private installation | Turn it on. Signed out, open an office's home, a news item, an event, the community, the network home | Name and Sign in only, five times. Signed in as a member of another office: all five open |
| J1b | Open is unchanged | Turn it off | The same five pages open signed out |
| J2 | Profile fields | Add Job title (required), Team (optional). A newcomer joins. Search the member list for the team. Export | Form asks name and Job title; search finds them; export has both columns |
| J3 | Who may join | Set the domain. Try to join with another address. Then "Remove everywhere" on a member of two offices | Refused before a code is sent. Removed person gets "page not found" in both |
| J4 | Forum labels | Add two labels; post with one; filter by it on the Chinese office | Exactly two labels, in each office's language |
| J5 | Any time zone | Create the Bangalore office; organise an event | India Time, and the reader's own time |
| J6 | Neutral words | Every screen visited in J0 to J5 | None of the eight words |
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
| Email domain list | Proves a company mailbox with what is already built | An identity-provider library: a dependency and setup per installation |
| `Intl` for zones and their names | Built into Node; deletes translated entries | A time zone package |

## What is stored

One new file, `db/schema/0009_any_organisation.sql`. Additive only.

- `persons.fields jsonb not null default '{}'`, filled from the four old columns.
- `events.signup_url text`, filled from `luma_url`; the event doorway returns both for one release.
- On the network home's `settings`, only where a value is missing: `profileFields` (today's four),
  `forumLabels` (today's six), `terms` (today's default words). New keys used by code:
  `access`, `joinDomains`.
- Dropped in a later release: `persons.admission_year`, `major`, `link_url`, `wechat_id`,
  `events.luma_url`, `chapters.template`.

## Build order

Each slice is one pull request that works without the next.

1. **Two bugs** (part 7). Independent, and they affect live sites today.
2. **Private installation** (part 1), with J0, J1, J1b as the start of `company.spec.ts`.
3. **Profile fields** (part 2). The riskiest slice: it touches the most screens and carries the
   database change for live data. The old-shape test is written first.
4. **Who may join, remove everywhere** (part 3).
5. **Forum labels** (part 4).
6. **Any time zone** (part 6).
7. **Neutral words and defaults** (part 5), last, because J6 can only pass when 2 to 6 are in.

## Evidence

- The trial of 2026-12-18: eleven scenarios, all completed on settings alone; the findings above
  are what it could not configure.
- Read in the code before writing: `site.read` exists and is constant; every public page calls
  `requireSite()`; profile data crosses chapters through no database function, so part 2 changes
  one table and no doorway except the event one (for `signup_url`).
- Not checked: how a 400-entry zone list feels on a phone. Slice 6 starts by looking at it.

## Open questions

Each is worded so that "yes" accepts the recommendation.

1. **No company sign-in through an identity provider; an email-domain list and "Remove
   everywhere" instead?** You asked for company sign-in. This is the smaller thing that gives
   the same proof of a company mailbox.
2. **Privacy is for the whole installation, not per chapter?**
3. **A new installation says "member", asks for no year or major, and has no forum labels, so
   alumni becomes one configuration among others?** Live installations are pinned to what they
   show today.
4. **Leave the chapter feed as it is?** The trial found that a company-wide event does not reach
   an office's own feed. That is the north star's open gap for every kind of organisation, and
   it deserves its own design, not a line in this one.
