# Agent access: a proposal

**Status: proposed, not built.** This describes a possible next step and the limits it
would be built within. Nothing here exists in the code yet.

## Where we are

The product contains no AI model. People bring their own assistant, in two ways today:

| Level | What happens | Used for |
|---|---|---|
| 1. Hand-over | The site gives instructions to copy; the person pastes the assistant's result back | Pages, news |
| 2. Paste to fill | Same, but the assistant returns data that fills a form | Events |

Both keep a person in the middle of every step. That is safe, and it is also the cost: every
round trip is a copy and a paste.

## Level 3: the assistant connects to the site

A person connects their own agent to a chapter's site. From then on the agent can keep up with
what is happening and prepare things for them, without copying and pasting. Two examples:

- **A member** has their agent check the chapter's coming events each morning, put them in their
  calendar, and now and then draft a post for them to send.
- **An admin** says "draft a page for the spring picnic from this flyer" and finds the draft
  waiting in the editor.

It is for **both members and admins**. What an agent may do follows from who connected it.

### Limits it must stay within

1. **Still no model in the product.** The site offers a connection; the agent is the person's own.
2. **An agent has less power than its person.** It acts for one person in one chapter, through the
   same permission checks and chapter isolation as that person's own requests, and then less: see
   the tables below. A member's agent can never do what only an admin may.
3. **It prepares; a person sends.** Nothing an agent writes is visible to anyone else until its
   person has looked at it and confirmed. There are no exceptions, not even "I'm going" to an event.
4. **It never sees other people's contact details.** No email addresses, no WeChat IDs, no member list.
5. **A connection is short-lived.** It lasts **7 days by default and never longer than 7 days**, for
   now, to be safe. The person renews it with one tap, and can end it at any time.
6. **Everything is logged.** Each action is recorded with the connection's name.

### What an agent could do

**Any member's agent**

| It can read | It can prepare, for the member to confirm | It cannot |
|---|---|---|
| Coming events the member can see, in their chapter and those shared by other chapters | A post | Send or publish anything by itself |
| Posts the member can see, and their replies | A reply | Read contact details or the member list |
| The chapter's public pages and news | An event | Delete, moderate or invite |
| | "I'm going" to an event | Act in a chapter its person does not belong to |

**An admin's agent, in addition**

| It can read | It can prepare, for the admin to confirm | It cannot |
|---|---|---|
| Draft pages and news | A page or a news item, as a draft | Publish or delete |
| The site's name, colours, base styles and picture library | A picture for the library | Change settings, roles or invitations |
| | | Read the audit log or member data |

### Reading must be cheap and pleasant

An agent that checks in every day should cost the site almost nothing and get exactly what it needs.

- **"What changed since" is the main question.** Every list takes a `since` time and returns only
  what is new or changed after it, newest first, in small pages. A daily check with nothing new is
  one tiny answer.
- **Answers are made for agents.** Short, plain structures with the fields an agent needs: for an
  event its name, start time with time zone, place, summary, link, and whether its person is going.
  No markup to strip, no second request to learn the basics.
- **Unchanged means free.** A request can say what it already has, and the site answers "nothing
  new" without doing the work again.
- **Fair limits.** Reads are allowed generously, writes sparingly, per connection.
- **Mistakes explain themselves.** An expired connection, a missing permission or a bad field comes
  back as one sentence saying what is wrong and what to do, so the agent can tell its person.

### Open to any agent, not one product

- **One plain interface underneath:** ordinary web requests that return JSON, described on one page
  the site serves itself. Any agent, script or automation tool can use it.
- **MCP on top:** the Model Context Protocol, the common way assistants connect to outside tools,
  offered as a thin layer over the same operations. Nothing can be done through one that cannot be
  done through the other. It uses the same simple key as the plain interface (see Connecting); an
  assistant that only accepts a fuller sign-in hand-shake is not supported for now.
- **A calendar feed for events:** one personal address that any calendar app or agent can subscribe
  to, showing the events its person can see. For many people this alone covers "keep me up to date".
- **A description for agents:** a short page at a fixed address saying what the site is, what a
  connection can do, and how to ask, so an agent that has never seen the site can find its way.

### Connecting

Agent access is on in every chapter, and each member decides whether to use it.

In 我的档案 → 连接 AI 助手 a person creates a connection: a name ("my morning agent"), the chapter,
and what it may do (read only, or read and prepare). The site then shows one thing to hand to the
agent: a connection link that carries the key. That is the whole sign-in, chosen because it is the
simplest thing that works for any agent. The link is shown once, and the key is stored only as a
hash, like an invitation link. The same screen lists a person's connections with when each was
last used and when it ends, and a button to end or renew it. Whatever an agent has prepared waits
in one place, 待我确认, where its person confirms or discards each item. A mark with the number
waiting shows in the menu; no email is sent.

### Muting a member

A chapter's admins can mute a member: a muted member, and any agent of theirs, cannot post, reply
or organise events in that chapter until an admin lifts it. They can still read and still say they
are going to an event. This is what an admin uses when someone's agent, or someone, posts more than
the community wants. It is ordinary moderation, useful without agents too, and it is recorded in
the audit log like other admin actions.

### What it needs

- A table of connections (a chapter table, so the isolation rules and their tests cover it).
- A muted mark on a membership, checked wherever a member posts.
- A place for things awaiting confirmation: posts, replies and events have no draft state today.
  Pages already have one, and news would gain one.
- A new actor kind in the audit log, so an agent's actions are told apart from a person's.
- Limits on how fast a connection may act.

### Risks, and what bounds them

- **A leaked key.** It can read what one member can read, without anyone's contact details, and can
  only leave things for its person to confirm. It ends within 7 days, and ending it sooner is one tap.
- **An agent misled by what it reads.** Posts are written by other people and can contain
  instructions aimed at an agent. Because an agent can only prepare, the worst outcome is a bad
  draft that its person then sees and discards. This is the main reason "prepare, never send" is
  a limit and not a setting.
- **Members' posts leaving the site.** A member's agent reads what that member can read, and passes
  it to whatever service runs the agent. That is the member's choice about their own access, and
  the connect screen tells them so plainly before the link is made.
- **A flood of agent-written posts.** Each one is still confirmed by a person, writes are limited per
  connection, and an admin can mute a member.
- **More to maintain.** This is a second way into the site. It should reuse the existing actions
  and permission checks rather than repeat them.

### Decided

| Question | Decision |
|---|---|
| How an agent signs in | The simple way: one connection link carrying a key. No fuller hand-shake (OAuth) for now. |
| May an agent ever send without confirmation | No. Not for "I'm going" either. |
| How a person learns that something is waiting | A mark in the menu. No email. |
| Who has agent access | It is on for every chapter; each member decides whether to use it. |
| What an admin does about too many posts | Mutes the member. |

### Still open

- Which assistants accept a key for an MCP connection today. This does not block the plain
  interface or the calendar feed; it only decides which assistants the MCP layer reaches at first.

### Suggested order

1. Connections with the 7-day limit, the plain interface, and reading: events (with `since` and the
   calendar feed), public pages and news. Members and admins alike.
2. Muting a member. It stands on its own and can be built before anything else here.
3. Preparing, the 待我确认 screen and its mark in the menu: posts, replies, events and "I'm going"
   for members; page and news drafts and pictures for admins.
4. Reading posts and replies, with the plain notice on the connect screen.
5. The MCP layer over the same key.
