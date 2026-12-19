# Next: a language in minutes

Status: **built and checked end to end on 2026-12-18, except for one check listed under Evidence.** Not released. French is only the example: every rule here is for any language the runtime knows. This page leads the code for one piece of work. When a part
is built it moves into [`design.md`](design.md) and [`translating.md`](translating.md).

## Goal

| | |
|---|---|
| **Goal** | A chapter admin gets their chapter into a language the platform does not ship, in a few minutes, with their own assistant, without an engineer or a release. |
| **For whom, why now** | Any organisation whose language the platform does not ship: French, Japanese, Russian, any other. Today a new language needs a file in the code, a pull request and a release. |
| **Measure** | A browser test in which one chapter admin adds French by hand and another's own agent prepares Japanese through its connection; each confirms once, and the chapters' sign-in pages read "Se connecter" and "ログイン". Two languages with different plural rules, so nothing is built for one of them. No file in the repository changes and nothing is released. The existing suites pass. |
| **Out of scope** | The platform translating anything itself (there is no model in the product). Languages written right to left. A different French per chapter. Translating what people write. |
| **Limits** | A language reaches no reader until a person has confirmed it. English and Chinese stay files in the code, so an installation always has a complete fallback. |

## Overview

```mermaid
flowchart LR
  A[Admin's own agent] -- "reads English text and the rules" --> S[The site]
  A -- "prepares French (in parts if it likes)" --> W[Waiting for me]
  W -- "admin opens it: checked, previewed" --> F[Language form]
  P[Or: paste a file by hand] --> F
  F -- "Add this language" --> D[(languages table)]
  D --> C["Chapter's language choice: Français"]
  D --> G[Download as fr.json]
```

One format, checked by its standard parser. One table. One form, which the agent's prepared
item opens already filled in, like every other thing an agent prepares.

## Parts

| # | Part | Status | Size |
|---|---|---|---|
| 1 | The standard message format | Built | Medium: a refactor with no visible change |
| 2 | A language is data | Built | Medium |
| 3 | Adding one through an agent connection | Built | Small |
| 4 | Keeping it up to date, and giving it back | Built | Small |
| 5 | An installation's own names, in the languages it uses | Built | Small |

### 1 · The standard message format

**Today.** Interface text uses a format of our own: `{0}` values, and plural forms as separate
entries (`community.replies#one`, `community.replies#other`). The check that every language
"has the same values and valid plural forms" is our own code, and "no replies" is decided by the
screen, not by the text.

Rules:

1. **Every entry is ICU MessageFormat**, the format translators, tools and assistants already
   know, read by the library built for it (`intl-messageformat`, from FormatJS).

   ```
   "community.replies": "{0, plural, =0 {No replies yet} one {# reply} other {# replies}}"
   ```

   `=0` is the exact case for none; `one`, `few`, `many`, `other` are the language's own plural
   categories. A language with one form writes only `other`.
2. **Almost nothing is rewritten.** Tried on today's files before proposing this: 701 of the 704
   English entries, and 689 of the 692 Chinese ones, already parse as they are. The other three
   contain `<` and parse once the parser is told not to read tags. The 12 plural keys (24
   entries) are merged into one entry each. `{0}` and `{member}` are already valid.
3. **The check is the parser.** An entry is accepted when it parses, uses exactly the values its
   English entry uses, and every plural has `other` and only categories that language has. A
   language code is accepted when the runtime knows it (`Intl`). No rule of our own remains.
4. **A failed entry says which and why**, in a sentence a person or an agent can act on:
   `community.replies: uses {1}, which the English text does not have`.

**Shown working when:** the unit suite formats 0, 1 and 5 replies in English, French and Russian
from one entry each; and every screen of the existing browser suites reads as it does today.

### 2 · A language is data

**Today.** A language is a file compiled into the app, listed in `src/i18n/locales/index.ts`.

Rules:

1. **One table, `languages`**: its code (`fr`, `pt-BR`), its own name ("Français"), its entries,
   who added it and when. It is an installation table, like `chapters`: one French for everyone.
2. **English and Chinese stay files.** An entry a language lacks is shown in English, so a
   partial language works from the first minute.
3. **Any chapter admin may add a language that does not exist yet.** Whoever added it, and any
   platform admin, may change it. Platform admins get one email when a language is added, and
   the chapter's log records it. A language file is plain text and is always shown as text, so
   it cannot run anything; it can mislead, which is why it is logged and announced.
4. **The form is in Admin → Settings → Language.** Paste a file, or open what an agent prepared.
   The form shows: how many entries are translated, each entry that failed and why, and the
   sign-in screen and the feed's menu in that language. Then **Add this language**.

   ```
   Français (fr)                                   612 of 704 translated · 3 need fixing
     community.replies   uses {1}, which the English text does not have
     ...
   Preview   [ Se connecter ]   Fil · Forum · Événements · Membres
                                         [ Add this language ]   [ Discard ]
   ```
5. **A language can be removed** by a platform admin. Sites using it fall back to the
   installation's default language at once.

**Shown working when:** an admin pastes a small French file; the chapter's sign-in page reads
"Se connecter"; an entry the file lacks reads in English; a file with a wrong value is refused
with the entry named. Journeys L1, L3.

### 3 · Adding one through an agent connection

**Today.** An admin's agent can prepare pages and news. It cannot see or prepare interface text.

Rules:

1. **Two more things an admin's agent can ask**, on the connection it already has:
   - `GET /agent/<key>/language` : the English entries, the rules of part 1 in plain words, the
     languages that exist, and for one of them (`?code=fr`) only what is missing or failing.
   - `POST /agent/<key>/prepare` with `{"kind": "language", "code": "fr", "name": "Français", "entries": {...}}`.
     It may be sent in parts; parts for the same code gather in one waiting item.
2. **The answer to a prepare lists what failed**, so the agent fixes its own mistakes before the
   admin ever looks.
3. **It waits for its person.** The item shows in Waiting for me and opens the form of part 2,
   filled in. One tap adds the language. This is the rule every agent action follows: an agent
   prepares, a person sends.
4. **Only an admin's connection** may read or prepare a language, like pages.

**Shown working when:** an agent, given only its connection address, reads the English text,
prepares French in two parts, and is told which entries failed; the admin opens the waiting
item, taps once, and the chapter is in French. Journey L2.

### 4 · Keeping it up to date, and giving it back

1. **New text arrives untranslated.** After a release adds entries, the language form says
   "37 entries are not translated yet", and `?code=fr` gives an agent exactly those.
2. **Download.** `fr.json`, in the repository's own format, from the language form. A good
   translation can be offered to the project and become a built-in language.

**Shown working when:** the downloaded file is the entries that were saved, and adding a new
English entry makes the form count one missing. Journey L4.

### 5 · An installation's own names, in the languages it uses

**Today.** The platform console asks for every label, profile field and word once per language
the platform ships.

Rule: **it asks only in the languages this installation's sites use** (the network home's and
each chapter's). A language added in part 2 gets its boxes when a site first chooses it; until
they are filled, the name it has is shown.

**Shown working when:** an English-only installation sees one box per name; after a chapter
chooses French it sees two. Journey L5.

## End-to-end test

Made-up data: a French file of about thirty entries, written for the test.

| | Function | Journey | Result to observe |
|---|---|---|---|
| L1 | Add a language by hand | A chapter admin pastes the French file, previews, adds it, chooses it for the chapter | Signed out, the chapter's sign-in page reads "Se connecter"; an untranslated screen reads in English |
| L2 | Add one through an agent | A second chapter's admin, with only the connection address: read, prepare Japanese in two parts, read the failures, fix; the admin confirms | That chapter's sign-in page reads "ログイン", and nobody saw Japanese before the admin's tap |
| L3 | A bad file | Paste entries with a missing value, an unknown plural form, a code that is not a language | Each refused, with the entry and the reason |
| L4 | Upkeep and download | Download the file; add an English entry; open the form | The file equals what was saved; the form counts one missing |
| L5 | Names in the languages in use | Platform console before and after a chapter chooses French | One box per name, then two |
| L6 | Who may | A member's connection asks for `/language`; a second admin changes the first admin's language | Both refused; the platform admin was emailed about the new language |
| L7 | Nothing else changed | The existing alumni and company suites | Pass with no expectation changed |

## Tech stack

| Choice | Reason | Turned down |
|---|---|---|
| `intl-messageformat` (FormatJS), a new dependency | The standard format with its standard parser; replaces our own plural and value checks | Keeping our own format: every adopter's translator and assistant would have to learn it |
| Languages in one table, cached like site addresses | An admin can add one without a release | Files only: the wait this work exists to remove |
| The agent path reuses prepare and Waiting for me | One rule for everything an agent does | Letting an agent save a language itself |

The check command stays `npm run check`, then `npm run test:e2e`.

## What is stored

One new file in `db/schema/`: the table `languages (code, name, entries, added_by, added_in_chapter, updated_at)`.
No chapter column, so it is an installation table, readable by everyone and written only through
the app's actions. `agent_items.kind` gains `language`. Nothing is removed.

## Build order

1. ✅ **The standard format** (part 1). Code written 2026-12-18. One correction: an entry may use the installation's words (`{member}`, `{chapters}`) wherever its language needs them; only the numbered values must match the English entry.
2. ✅ **A language is data**, with the form, the check and download (parts 2 and 4). L1, L3, L4. Code written 2026-12-18.
3. ✅ **The agent path** (part 3). L2, L6. Code written 2026-12-18.
4. ✅ **Names in the languages in use** (part 5). L5. Code written 2026-12-18.

Corrections made while building (2026-12-18):

- The journeys live in `tests/e2e/company.spec.ts`, after the company's own: French is added by hand in a Lyon office and Japanese by an agent in an Osaka office.
- **Untranslated text uses the installation's own words.** A language with no word yet for a member or a chapter uses the installation's word in the default language, because the text around it is in that language too.
- **The reasons an entry was refused are written in English**, for the assistant that will fix them; the review says so. Everything else on the review screen is translated.
- **Updating a language keeps what it had**: new entries are added over the old ones, so parts can be added over time.
- The database file is `0012_languages.sql`. A proposed language is stored as a waiting item (`agent_items`, kind `language`) whether it was pasted or prepared by an agent, so there is one review and one way in.

## Evidence

**End-to-end run, 2026-12-18**, on the branch `languages`, following [`verify.md`](verify.md): a
production build, an empty installation, a real browser, the screens only, and plain requests
to an agent connection. All 67 journeys completed, and `npm run check` passed (79 of 79).
Pictures are in [`evidence/languages/`](evidence/languages/); they were looked at.

| Journey | Observed | Picture |
|---|---|---|
| L1 | French pasted by an office's admin: "9 of 723 entries translated · 0 need fixing", a preview reading "Se connecter"; after one tap and choosing it, the sign-in page reads "Se connecter", an event page reads "Partager" and "1 réponse", dates and the time zone are in French, and the rest is English | `L1-*.png` |
| L2 | Japanese prepared through a connection in two parts; the first answer named the one mistake, the second was clean; nobody saw Japanese until the admin's tap; then the sign-in page reads "ログイン"; a member's connection was refused | `L2-*.png` |
| L3 | Three mistakes named with their reasons; a made-up code refused whole | `L3-mistakes-named.png` |
| L4 | The downloaded file equals what was saved; the list says how many entries are untranslated | the run above |
| L5 | With every site in English the console asks for each name once; after a Chinese office exists it asks in Chinese too, and names typed earlier are kept | `L5-console-asks-in-the-languages-in-use.png` |
| L6 | Another office's admin could not change French; the platform admin was emailed "A language was added: Français (fr)" | the run above |
| L7 | The 55 alumni journeys and the 7 company journeys pass; the only expectation changed is where the company test typed Chinese names, which the console now asks for later | the run above |

**A real assistant, twice, 2026-12-18.** Two fresh agent sessions were each given one connection
address and one sentence ("prepare the whole interface in French" / "in Japanese"), with no
access to the code, against a clean local installation.

| | French (Lyon office) | Japanese (Osaka office) |
|---|---|---|
| Entries accepted | 723 of 723 | 723 of 723 |
| Requests | 12 (4 parts) | 12 (5 parts) |
| First request to last | about 5.5 minutes | about 4 minutes 50 seconds |
| Entries the site refused | none | none |

Each office's admin then opened the waiting item, read "723 of 723 entries translated · 0 need
fixing", tapped once, and chose the language. The sign-in page, the feed, the event form and the
admin screens read in French and in Japanese, with no errors in the browser. Pictures:
`evidence/languages/real-*.png`. Nobody who speaks either language has read the translations.

What the two agents found unclear, and what was done:

- **Fixed.** Asked "what is left" before the admin had added anything, the site listed all 723
  entries again. It now counts what is waiting and says so.
- **Fixed.** A straight apostrophe before a brace (`l'{chapter}`) hides the value and still
  parses. The check now refuses it and the rules say to write `l’{chapter}`.
- **Fixed.** The rules now say: a language with one plural form writes only `other`; what a
  capitalised word placeholder gives; that `name` is needed once; what the check does and does
  not judge; and the answer carries the organisation's own English words, so a language's default
  words can fit it ("office", not "chapter").
- **Left, and worth doing next.** These are in the English text itself, not in this work:
  a few entries are pieces of a sentence joined by the code (`community.posted_in`,
  `community.forwarded_to`, `community.upcoming_events`, `community.photos_2`), which a
  verb-last language cannot put right; some counts have no plural form (`community.going`,
  `community.posts`, the minutes, hours and days ago); several pairs of entries have the same
  English and nothing to tell them apart (`common.admin` and `common.admin_2`); and entries carry
  no note of where they appear.
- **Left, by nature.** A word placeholder carries no gender, so "cette {chapter}" is right only
  while the installation's word is feminine.
- **Not translated, by rule.** Space names and the welcome page of an office created in English
  ("Say hello", "Forum") stay as written, because what an admin can edit is content.

Also not exercised: the database file on a real installation; languages written right to left
(out of scope); one full browser run stalled for 37 minutes and failed on a closed browser, and
two runs after it passed in about a minute each, so it was not reproduced.


- Throwaway trial on 2026-12-18 with `intl-messageformat` 12.2.2: counts above; `=0`, `one`,
  `other` format as expected; a plural without `other` is refused by the parser; the parser lists
  an entry's values, which is what the "same values as English" check needs.
- Not checked: the size of a language sent to the browser for interactive screens (the two
  built-in languages are already in the page's script today); how the common assistant products
  cope with returning 5,200 words, which is why a language may arrive in parts.

## Decided

- 2026-12-18: the agent prepares a language and the admin adds it with one tap.
- 2026-12-18: `intl-messageformat` is added as a dependency.
- 2026-12-18: this is for any language, not for French.

## Open questions (answered above)

Each is worded so that "yes" accepts the recommendation.

1. **The agent prepares the language and the admin adds it with one tap, rather than the agent
   saving it directly?** You asked for the agent to update it directly. Every other agent action
   waits for its person, by your decision of 2026-12-06, and a language changes what every member
   of a chapter reads.
2. **Add `intl-messageformat` as a dependency?** It is the tool built for this, and it deletes
   checking code of our own.
