# Lianwang │ 联网: design

This document sets where Lianwang is going and the rules that get it there. The code follows
the design, not the other way round. Parts 1 and 2 describe the stage the code has reached, and
Part 3 lists what still separates it from the north star.

## North star

Lianwang is a lightweight platform for a network of self-run local groups. It keeps people close
to the group they live in day to day, aware of what matters across the wider network, and free
of everything else.

**Local first, network aware.**

- A person's home is their local group: its people, its posts, its events. Each group runs
  itself; nobody owns it and the network cannot reach into it.
- What reaches a person from beyond their group is what someone chose to share with the
  network, and each person chooses which groups they hear from. Nothing is ranked or pushed
  to hold attention: no algorithmic feed, no notification stream.
- It stays light: small enough for volunteers to run for almost nothing, and for one person
  to understand.

**Built by agents, used with agents, for people.**

- Coding agents write the changes; a person reviews and merges every one.
- Members and admins bring their own assistant to read, draft and prepare. The product has no
  model of its own and favours no assistant.
- A person is always at the centre of the loop: nothing reaches other people until a person
  has seen it and sent it.

### How far the code is

| Aim | Today | Still to do |
|---|---|---|
| Home in the local group | Chapter communities with spaces, posts, groups, events and a member list. A chapter's feed never shows another chapter's posts. | Reaching people still depends on someone pasting a link into a chat group. |
| Aware of the wider network | One audience setting per post; a global community that gathers what was shared; forwarding into one's own chapter. | Awareness means visiting the global community. Nothing brings the few relevant things to a person. |
| Free of the irrelevant | Each person chooses the chapters they see. No ranking, no notification stream. | The choice is by chapter only, not by interest or kind of content. |
| Self-run groups | Admins are equals, nobody owns a chapter, each chapter has its own settings, pages and language. | All chapters of a network live in one installation run by one operator. Networks do not connect to each other. |
| Light | One container, one database, no staging, runs on free or near-free plans. | Setting up an installation still takes an engineer. |
| Built by agents | Every change is written by a coding agent and reviewed by a person; the rules are in `AGENTS.md`. | |
| Used with agents | Pages and news by hand-over, events by paste-to-fill, and a connection for a person's own agent to read and prepare. | Not yet tried with the common assistant products. An agent can read and prepare, but cannot yet help a person follow only what matters to them. |
| People at the centre | Every prepared item waits for its person and goes out through the ordinary form. | |

## The rules it rests on

1. **One app, one database, many sites.** The address of a request decides the site. A new chapter is a few rows, not a deployment.
2. **Chapters are isolated by the database, not by care.** Every chapter row is behind row-level security; what crosses chapters goes through a few narrow, named functions.
3. **People bring their own AI assistant; the product has none.** Pages and news are HTML an admin writes with their assistant; an event form fills itself from an assistant's reply; a person's agent can connect, read and prepare. A person always sends what others will see.
4. **An admin's page is never trusted, and never limited.** It may hold any markup and script, and is shown in a sealed frame that cannot act as the visitor.
5. **Content is shown as written; only the interface is translated.** Interface text is looked up by key, one file per language, English by default. An installation chooses its own words for member, chapter and community.
6. **Settings, never code, per organisation.** Names, pages, colours, time zone, language and wording are data. The repository carries no organisation's content.
7. **Small and cheap to run.** One container, one Postgres, no staging, nobody on call.

Interface names below are the English ones. The examples use the made-up alumni network that
`npm run setup` creates, a network home and two chapters; its sample content is written in
Chinese. Alumni wording is this example's own choice (a new installation says "member"): see
[Languages and wording](#languages-and-wording).

- [Part 1 · What people can do](#part-1--what-people-can-do)
- [Part 2 · How it is built](#part-2--how-it-is-built)
- [Part 3 · Known gaps](#part-3--known-gaps)

## Part 1 · What people can do

### Sites

One app and one database serve every site. The hostname of a request decides which one.
Creating a chapter adds rows, not a deployment.

| Site in the example | Local address | What it is |
|---|---|---|
| The network home | `global.localhost:3000` | The network home: the list of chapters, the global community, the platform console. |
| A Bay Area chapter | `bay.localhost:3000` | A chapter with several public pages. |
| A medical school chapter | `med.localhost:3000` | A chapter with a one-page site. |

Each chapter site has a public part anyone can read and a community that needs
sign-in. Several addresses can point at one chapter, for example a bare domain and `www`.

There is a third kind of site, for public pages only (`kind = 'site'`): an organisation's main
address, or a site kept for people who know an old address. It has no community, so its menu has
no Community or Sign in, it is not listed among the chapters, and platform admins look after its pages.
A platform admin creates one in the platform console by choosing Site only.

### Roles

| Role | Can | Cannot |
|---|---|---|
| Visitor | Read a chapter's public pages and public events. See the introduction to the community. See the title of a shared post or event if they hold its link. | Read anything inside a community. |
| Member of a chapter | Everything in their chapter's community: post, reply, add photos, organise events, say they are going, invite others, forward shared content in. Read and reply in the global community. See the member list of every chapter. | See another chapter's local posts. Put an event on the public site. Pin, or delete other people's posts. |
| Chapter admin | All of the above, plus: edit the public site, publish public events, pin and delete, manage members and applications, create group invitation links, add spaces and set how widely each is shared, export the chapter's data. | Anything in another chapter. Announcements. |
| Platform admin | Everything in every chapter, for support. Create chapters. Post announcements. Take a post out of the global community. Set the installation's language, wording, profile fields and forum labels. Change a site after creating it: its name, language and time zone, and add an admin by email (its short name and type are fixed). Remove a person from every chapter at once, which also ends their sign-ins. | Nothing is closed to them in the app. What they change in a chapter is written to that chapter's log as `platform`. |

Nobody owns a chapter. Its admins are equals: any admin can make another member an admin or
take that away, so the people running a chapter can change over time. Nobody can change their
own role, which means a chapter always keeps at least one admin. A platform admin can do the
same in any chapter.

Members are not second to admins inside their own community. Only the chapter's public face
and moderation are kept for admins.

### Joining and accounts

Joining is by invitation.

- **A member's link**: up to 20 people, 14 days.
- **A group link** made by an admin for a whole chat group, with a limit and expiry they choose. It is named, so it can be told apart and revoked.
- **Batch invitation by email**: one single-use link per address.
- **Invited by email address, without the link**: a chapter's first admin, or anyone invited by email, can simply sign in on that chapter's site with the invited address. A verified address is the proof, so they are taken straight to their invitation. An address nobody invited is told so on the page it lands on, with how to join.
- **Applying from another chapter**: a member of one chapter applies to another with one tap. That chapter's admin approves or declines, and both sides get an email. An invitation link admits them at once.

The first visit is: email, a six-digit code typed on the same screen, then a short form.
There are no passwords. A newcomer lands in Say hello with a greeting drafted from their
profile, ready to edit and post.

The profile has a required name, tags and a short introduction, plus the **fields the
installation defined** in the platform console: up to six, each a short text or a link, each
required or optional, each with a label in every interface language. A new installation has
one optional link. The made-up alumni network asks for year of admission and major (required),
a LinkedIn or personal link and a WeChat ID (optional). What an installation requires is the
line under a person's name wherever people are listed; everything optional sits in one folded
section of the form. A person's values are kept in `persons.fields`, keyed by the field's id,
so renaming a field keeps them and removing one hides them. There is no messaging, and email
addresses are never shown to other members: a link or a handle someone chose to add is the
only way to reach them.

A sign-in lasts 90 days and renews on every visit. One sign-in covers every chapter address
under the same domain. A link opened while signed out returns to that page after sign-in.

### The chapter community

A sidebar of spaces, a feed in the middle, upcoming events and new members at the side. A
visitor sees a short introduction, the member count, a sign-in button and how to get invited.

| Space | Holds | Default audience |
|---|---|---|
| Feed | Newest posts and events from every space in this chapter, with announcements on top. Never another chapter's posts. | n/a |
| Welcome | One page written by the chapter's admins. | This chapter |
| Say hello | Introductions. | All chapters |
| Forum | The general space. Posts can carry one of the installation's labels (none until it defines some), be filtered, searched and marked resolved. | All chapters |
| Interest groups | One post per group: what it is, who runs it, how to join. The post is the group's page. | All chapters |
| Events | Events, organised by any member. | All chapters |
| Members | The member list, searchable by name, tag and the installation's short text fields, in this chapter or all. | All chapters' members |

- **Posts**: Markdown and up to four photos, one level of replies. Authors edit their own text and photos and delete their own; admins pin and delete. The author gets one email when someone replies and can switch that off.
- **Interest groups**: a group is its introduction post, created by any member. There is no group membership. A forum post can name one group, chosen in the post box or by posting from the group's page; it stays an ordinary forum post, shows the group as a link, and is listed on the group's page. Whoever started the group, and the chapter's admins, can change its name, introduction and pictures from Group settings (an admin's change is logged), can change who sees it in either direction, and can end it: its posts stay and it takes no new ones. In the global community a shared group lists its shared posts; members of other chapters reply but do not post into it.
- **Events**: name, time and time zone, place, details, optional picture and optional sign-up link. Members say they are going and reply. Registration itself stays wherever that link leads.
- **Phones first**: most visits come from a link tapped in a chat app. On a phone the header is one line plus a menu row that scrolls sideways, the community's main places (feed, forum, groups, events, me) sit in a bar fixed at the bottom, and the rest are a row of chips. There is no separate app. On a wide screen the page grows to 1,536 px, with the reading column capped so lines stay readable.
- **Video and links**: video is not uploaded. A YouTube, Bilibili or Vimeo link pasted on its own line plays in place, wherever Markdown is used (posts, replies, event details, pages). Only those three players are ever embedded. Any other pasted address becomes a link.
- **Photos**: one photo is shown whole, never cropped, so a QR code stays usable; several are a grid of squares. Tapping one opens it full screen, with swipe between photos. A phone photo is scaled down in the browser before upload, so it sends quickly and stays under the 8 MB limit. Animated GIFs are kept as they are and play in the post.
- **Photos** in the community menu is a view, not an album: it gathers the photos of the chapter's posts into one grid, newest first, 24 posts to a page. A tap shows the photo large with the post's title, who posted it and a link to the post. Nothing is uploaded there, so a photo is seen by exactly the people who can see its post, and removing it means editing or deleting the post.
- **Confirming**: deleting, removing a member, revoking a link, declining an application, cancelling an event and restoring an earlier version of a page each ask once more, in the page itself, before anything happens.
- **Reaching people**: the platform sends no feed notifications. Every post and event has a share button that copies its title and link for pasting into a chat group.
- **Events from elsewhere**: the "Upcoming events" list beside a chapter's feed also shows up to three events that other chapters shared with everyone, each naming its chapter and opening in the global community. Posts are not brought in: the feed stays local.
- **Time zones**: any zone, named by the language itself ("Pacific Time", "印度时间"); a picker lists the installation's own zones first. Each chapter has one, the default for its events and the zone its other dates are shown in, and each event records its own. An event's time is shown as local time at the event with the zone named. A reader elsewhere also sees their own time.
- **Adding spaces**: an admin adds a posts space from settings and chooses how widely it is shared. No code.

#### Audience: one setting per post

Every post is either **all chapters**, seen and answered by members of every
chapter, or **this chapter only**. Whoever can see a post can reply to it; there is
no per-reply setting. The space sets the widest audience its posts may have and the default.
A post can be narrower than its space, never wider, and a database trigger enforces that.
Events have one more level, **public**, which only admins may choose.

### The global community

The network home's community has almost no content of its own. It shows what members marked
for all chapters, or public, each item naming its chapter. Any member of any chapter can read
and reply there. Members write in their own chapter, so every post has a home chapter whose
admins are responsible for it.

- **Choosing chapters**: every chapter is shown by default. A member can untick the chapters they do not want to see, from a small control above the feed; a chapter that joins later is shown until they untick it. The choice filters the lists only. Announcements, and a post opened by its link, are always shown.
- **Announcements**: platform admins only. Shown at the top of every chapter's feed for two weeks.
- **Forwarding** (Forward to my chapter): a member forwards a shared post or event into their own chapter's forum. It becomes a local post that points at the original. The original is never copied; if it is withdrawn, the forward says so.
- **Withdrawing**: the author, a chapter admin, or a platform admin can narrow a post to its chapter, and it leaves the global community at once.

### Chapter sites and admin

- **Pages** are plain HTML that the chapter's admin pastes in, usually written with their own AI assistant. The admin has full control: any markup, styles and scripts.
  1. In Admin → Pages the admin clicks Copy instructions for AI. The copied text carries the site's name and colours, its base styles, the pictures already uploaded, the page as it is now, and a request that the assistant explain the risks of any script or outside content before adding it.
  2. They paste it into any assistant, say what they want (or give a link to a page to follow), and iterate there.
  3. They paste the result back, look at the preview at phone and computer width, and publish.
  4. The last 20 versions of each page are kept, with a button to restore one.
- **Pictures for pages** are kept in the site's picture library (Admin → Pictures): upload several at once, see thumbnails, copy a picture's address, delete one that no page or emblem uses. The page editor shows the same pictures with a tick on each: ticked pictures have their addresses put into the instructions for the assistant. Up to twelve pictures are all ticked to begin with; beyond that only the ones the page already uses, and anything uploaded while editing. A photo from a member's post is not in the library until an admin taps Use on site pages on it in Photos; removing such a picture from the library leaves the post untouched.
- **Events have one home, the community.** Any member organises one there; an admin may also mark it public, which puts it on the public site. The admin screens have no event form of their own.
- **News** is written the same way: a title first, then a summary and a body, with the same editor, frame, pictures and reporting as a page. The instructions ask the assistant to propose the title and summary too. Older items keep their Markdown body until someone edits them. A link to where the news was first published, such as a WeChat article, is optional: it adds a link on the item, and only an item with no body of its own opens that link directly.
- **A page is shown in a sealed frame** (`PageFrame`, a sandboxed `iframe` without `allow-same-origin`), between the site's own header and footer. Its scripts run, but as a stranger to the site: no sign-in cookie, no way to call the site as the visitor, no access outside the frame. This is the safety boundary; the HTML itself is not cleaned.
- **Two live lists** can be asked for in a page, and the site fills them in: `<site-events>` and `<site-news>`.
- **Another website inside a page** (a calendar, a map, a form, a video) is asked for with `<site-embed src="https://…">`. Frames written inside the sealed page mostly fail, so the site shows an embed as an ordinary frame of that website's own, between the parts of the page.
- **Scripts are reported, not forbidden.** On every save the site records in the audit log how many scripts a page has and which websites it loads from, tells the admin in plain words, and marks the page in the page list. When a chapter admin publishes new scripts or outside content, platform admins get one email, and the platform console lists such pages with a button that copies review instructions for the platform admin's own AI assistant. The platform itself does not judge or fix pages.
- **Public events** each have a page anyone can open, with add-to-calendar.
- **Admin screens**: pages, news, pictures, members and applications, invitations, community spaces, settings, a full data export, and a log of every change by admins and platform admins.

### Languages and wording

- The interface comes in English and Chinese, and in **any language an installation adds**. A chapter's admin adds one in Admin → Settings: they paste a translated file, or their own agent prepares it through its connection, in parts if it likes. Every entry is checked with the standard parser, the admin sees how much is translated, what was refused and why, and a few words as they will read, and then adds it. What a language lacks is shown in English, so a partial one works at once. One language serves every site; whoever added it, or a platform admin, may change it, and platform admins are told of a new one. Any language can be downloaded as a file. English is the default. Each site uses **one language for everyone**, chosen by its admin. The network home's setting is the installation default.
- **Only the interface is translated**: menus, buttons, labels, notices, emails, dates. Anything an admin or member can edit (pages, introductions, space names, posts, events, chapter names) is content and is shown exactly as written. Changing the language never rewrites content.
- The platform admin can change what a **member**, a **chapter** and the **community** are called, in each language, and which profile fields are asked for. This is what lets a club or society that is not an alumni network use the platform.

## Part 2 · How it is built

### Stack

```mermaid
flowchart LR
  B[Browser] -->|chapter address| A[One app container<br/>Next.js]
  A -->|SQL, chapter stated per transaction| D[(Postgres<br/>row-level security)]
  A --> F[File storage]
  A --> E[Email service]
```

The browser talks only to the chapter's address. Everything else is called from the server.

| Layer | Choice | Note |
|---|---|---|
| App | TypeScript, Next.js, React, Tailwind | Server-rendered. Changes are server actions. |
| Database | Postgres | SQL written by hand, the schema as plain SQL files in `db/schema/`. No ORM. |
| Sign-in | A small module in the app | Emailed code, hashed tokens, session cookie. |
| Files | Local folder, or a Google Cloud Storage bucket | Chosen by `STORAGE_DRIVER`. |
| Email | Local outbox file, or Resend | Chosen by `EMAIL_DRIVER`. |

The reference deployment in [`runbook.md`](runbook.md) is one container on Google Cloud Run
with a managed Postgres, chosen to run on free or near-free plans with nobody on call. Nothing
in the app depends on that choice beyond the two drivers above.

### Data and isolation

- **Chapter tables** carry a `chapter_id`: memberships, invitations, pages, news, events, attendees, spaces, posts, replies, files, page versions, invitation-list drafts, agent connections and the items they prepared, audit log. Each has a row-level security policy: a request sees only rows of the chapter it stated at the start of its transaction (`withContext()` in `src/lib/db.ts`).
- **Global tables**: chapters and their addresses, people, sessions, sign-in codes, platform admins. A person has one account and one membership per chapter.
- **The app's database role** owns no tables and cannot bypass the policies. A query that forgets its chapter filter returns nothing from other chapters.

Anything that crosses chapters goes through a **doorway**: a small database function that
checks for itself who is asking and what for. Table policies are never loosened.

| Doorway | Lets through |
|---|---|
| Member list | Who is an active member of which chapter, to an active member. |
| Shared posts, events, replies | Only content marked for all chapters or public, to an active member. |
| Reply and attendance | One reply or attendance, stored in the home chapter, only on shared content. |
| Forward | A local post in a chapter the caller belongs to, pointing at shared content elsewhere. |
| Narrow | A platform admin withdrawing a post from the global community, logged. |
| Link title | The title and chapter of shared content, to anyone holding its link. Nothing else. |
| Reply email | The address to notify about a reply, to the server only. |
| Picture | Where an uploaded picture is stored, by its unguessable id, so a shared post's photos load on any chapter's site. |

### Permissions

Every permission decision is in `src/lib/access.ts`. Pages and actions call `can()` and never
compare roles themselves. Server actions check permission before doing work.

### Interface text

A screen never contains its own words. It calls `tr("area.key")`, and the text of each language
is in `src/i18n/locales/<language>.json`, English included; English is the default and what a
missing translation falls back to. A test fails when a screen uses a key no file has, when a
language lacks a key, when text is written in the code, or when an entry is only a piece of a
sentence. Every entry is a whole phrase with `{0}` values, so each language orders its own words;
a link inside a sentence is a value too, and lists of names are joined by the language's own
rules. No code tests which language is in use. The installation's own words are filled in through
placeholders such as `{member}` and `{chapters}`; each language's file holds its default words
(`term.*`), and plural forms are separate entries (`key#one`, `key#other`). What is stored or shown in an address, such
as a forum label, is a code; its word is looked up like any other text. Adding a language is
described in [`translating.md`](translating.md).

### Working with a person's own assistant

The site is built so that people can bring their own AI assistant to it, in three forms:

1. **Hand-over** (pages, news): the site gives instructions to copy, the assistant writes HTML, the person pastes it back.
2. **Paste to fill** (events): the assistant returns a small JSON object, and the event form fills itself in from it (`src/lib/event-fill.ts`). The form stays the main way; this is an optional shortcut above it. Only known fields are read, a time zone must be one the site knows, and a link must be http or https. Nothing is saved until the member has checked the form and published.

3. **Connection** (members and admins): a person connects their own agent to their chapter. It reads what they can read, never contact details, and prepares posts, replies, events and pages that wait in Waiting for me until the person sends them. A connection lasts seven days at most. An admin can mute a member who posts too much. [`agent-access.md`](agent-access.md) describes it in full.

In all three, a person sends everything that other people see.

### No AI model

Nothing in the product calls an AI model. The profile is a short form. Pages are written with
an AI assistant, but it is the admin's own, outside the product: the site only hands over
instructions to copy and takes back HTML. Reviewing a page with scripts works the same way for
platform admins. If a model is ever added to the product, it may only draft, and a person confirms
before anything is saved.

### Pipeline and tests

1. An engineer writes an issue. A coding agent opens a pull request with code, tests and any database change.
2. Checks run: types, unit tests, the chapter isolation suite, and browser tests on a production build.
3. An engineer reviews and merges. This is the one approval.
4. Releasing is a separate, deliberate step. An installation runs the release job from its own
   private repository (`infra/deploy/`), so its settings and secrets never sit beside the shared
   code. The job builds one image, backs up the database, applies database changes, deploys, and
   checks every site. A failed check sends traffic back to the previous version.

There is no staging environment, to keep running it cheap and simple. The browser tests run on a
production build with a real database, a backup is taken before every release, and database changes
are additive, so the previous version keeps working if a release is sent back.

| Layer | Proves |
|---|---|
| Unit and isolation (`npm run check`) | Permission rules, parsing, that every language has every piece of interface text, and that every read, write and doorway refuses another chapter's local data. A new chapter table fails the suite until it is covered. |
| Browser, end to end (`npm run test:e2e`) | Every flow in Part 1, across the three example sites, in a real browser against a production build. |

Migrations are additive first: add the new column, release, remove the old one in a later
release, so the previous version keeps working and rollback stays possible.

### An organisation's own content

The repository carries no organisation's names, pages, people or logos. Everything specific
to one is data in its database: names, pages, colours, logo, time zone, language, wording.
There is no import or export tool. An organisation's content lives in its database and its
backups; moving it is a database restore, the same steps as recovery in the runbook.

## Part 3 · Known gaps

Built in December 2026: [a language in minutes](next-languages.md), and [any organisation](next-any-organisation.md), the work that
made profile fields, forum labels, default wording and time zones the installation's own choice.

- Not yet tried inside WeChat's own browser: joining, opening a shared link, staying signed in.
- Sending through Resend and storing files in Google Cloud Storage have no automated tests; the local drivers are what the tests use.
- The photo grids show each picture at its uploaded size (at most 2000 pixels a side); there are no small thumbnail copies yet, so a long grid costs more data than it should.
- The picture library's "in use" check sees only that site's own pages. A picture used only by another site's page can be deleted from under it.
- A language an installation added is sent to the browser whole with every page of a site that uses it (about 60 KB before compression for a complete one); the built-in two are part of the app's script instead.
- The reasons a language entry was refused are written in English, for the assistant that will fix them.
- A page's content sits in a frame, which search engines may index less well than ordinary page text. The title and description are outside the frame.
- A page's script cannot reach the site or its members' data, but it can still show misleading content or report visits to another website. That is visible (the log, the mark, the email to platform admins) but not prevented.
- A script in one part of a page cannot reach another part when an embed sits between them, because each part is a frame of its own.
- The unused `pages.blocks` column is still in the database; a later release drops it.
- A space cannot be deleted from the screen.
- Expired sessions are not cleaned up.
- The English text has not been reviewed by a second reader.
- The sample content (`db/seed.ts`, `demo/build.ts`) and the browser tests are still written in Chinese.
- The column that holds an event's sign-up link is still called `luma_url`. Nobody sees the name; renaming it is a database change kept for a later release.
- A chapter that never chose a time zone falls back to Pacific time (`DEFAULT_TIME_ZONE`). Every chapter made in the console has one.
