# Agent access

How a person connects their own AI agent to a chapter's site, what the agent can do, and
the limits it works within. This describes what the code does today; what is not built yet
is listed at the end.

## The idea

The product contains no AI model. People bring their own, at three levels:

| Level | What happens | Used for |
|---|---|---|
| 1. Hand-over | The site gives instructions to copy; the person pastes the assistant's result back | Pages, news |
| 2. Paste to fill | Same, but the assistant returns data that fills a form | Events |
| 3. Connection | The person's agent connects to the site, reads for them and prepares things for them | Everything below |

Level 3 is for **members and admins alike**. Two examples:

- A member has their agent check the chapter's coming events each morning, and now and then
  draft a post for them to send.
- An admin says "draft a page for the spring picnic from this flyer" and finds the draft
  waiting to be previewed.

## Limits

1. **No model in the product.** The site offers a connection; the agent is the person's own.
2. **An agent has less power than its person.** It acts for one person in one chapter, inside the
   same chapter isolation as that person's own requests, and can only do what is listed below.
   A member's agent can never do what only an admin may.
3. **It prepares; a person sends.** Nothing an agent writes is visible to anyone else until its
   person has opened it and sent it themselves. No exceptions, not even "I'm going" to an event.
4. **It never sees contact details.** No email addresses, no profile fields, no member list.
5. **A connection lasts 7 days at most.** The database itself refuses a longer one. The person
   renews it with one tap, and can end it at any time.
6. **Connecting and ending are logged** in the chapter's audit log.

## Using it

**Connect.** In My profile → Connect an AI assistant, a member names a connection and chooses whether it may only
read, or also prepare. The screen says plainly that the agent will read what they can read and
that this passes through whatever service runs the agent. The site then shows one connection
address, once: `https://<site>/agent/<key>`. The key is stored only as a hash. A person can
keep up to five connections; the same screen shows when each was last used and when it ends,
with buttons to renew and to end.

**The agent finds its own way.** Opening the connection address returns instructions written
for an agent: who it acts for, the rules, and every address it can ask with what each returns.
The person explains nothing.

**Review and send.** Whatever an agent prepares waits in Waiting for me. A mark with the number waiting
shows in the community menu; no email is sent. Opening an item shows it in the ordinary form for
its kind, already filled in. The person changes what they like and sends it with the same button,
the same rules and the same limits as if they had typed it. Or they discard it.

## What an agent can do

**Any member's agent**

| Reads | Prepares, for the member to send | Cannot |
|---|---|---|
| Coming events the member can see, in their chapter and shared by others | A post | Send or publish anything |
| Posts in their chapter, with replies | A reply to a post or event of their chapter | Read contact details or the member list |
| The chapter's news and public pages | An event | Delete, moderate or invite |
| What it has prepared that is still waiting | "I'm going" to an event | Act in another chapter |

**An admin's agent, in addition**

| Reads | Prepares, for the admin to preview and save | Cannot |
|---|---|---|
| Draft pages | New content for a page, or a new page | Publish or delete |
| The site's colours, base styles, page rules and picture library | A news item | Change settings, roles or invitations |
| The interface text in English, the rules for translating it, and what a language still lacks | A language the site does not have, whole or in parts | Add or change a language itself |

A prepared language opens in a review: how much is translated, each entry that was not accepted and why,
and a few words as they will read. The answer to every `prepare` lists the same problems, so an agent
corrects its own mistakes before its person looks. One tap adds the language; until then nobody reads it.

A prepared page opens in the page editor with the usual preview and the usual report of scripts
and outside content. A new page or news item is created as a draft nobody sees until the admin saves it.

## Made for agents that check in often

- **"What changed since".** Lists take `?since=<time>` and return only what is new after it. A
  daily check with nothing new answers `[]`.
- **Unchanged means free.** Every answer carries a fingerprint; a request that already has it gets
  "not modified" and nothing else.
- **Answers are plain.** Short JSON with the fields an agent needs. An event gives its time three
  ways: UTC, the event's time zone, and local time there.
- **Mistakes explain themselves.** An expired or ended connection, a missing permission or a bad
  field answers with one sentence saying what is wrong and what to do.
- **Fair limits.** 300 reads in ten minutes and 20 prepared items an hour, per connection or person.

## Open to any agent

- **Plain web requests** returning JSON: `GET /agent/<key>/events`, `/posts`, `/posts/<id>`,
  `/news`, `/pages`, `/pages/<id>`, `/site`, `/language`, `/waiting`, and `POST /agent/<key>/prepare`.
- **A calendar feed**, `/agent/<key>/calendar.ics`, for any calendar app or agent.
- **The Model Context Protocol** at `/agent/<key>/mcp`, a thin layer over the same functions.
  Nothing can be done through one way that cannot be done through another.
- **One sign-in for all of them:** the key in the address. There is no fuller hand-shake (OAuth).
  An assistant that only accepts that kind of sign-in is not supported.

`GET /agent` on any chapter's site says, to an agent or a person, what this is and how a member
gets a connection.

## Muting a member

A chapter's admins can mute a member in Admin → Members. A muted member, and any agent of theirs,
cannot post, reply or organise events in that chapter until an admin lifts it. They can still
read and still say they are going to an event. It is what an admin uses when someone, or
someone's agent, posts more than the community wants, and it is recorded in the audit log.

## Risks, and what bounds them

- **A leaked connection address.** It can read what one member can read, without contact details,
  and can only leave things for its person to confirm. It ends within 7 days; ending it sooner is one
  tap. The key is part of the address, so it appears in the server's request log, which only the
  installation's operators can read.
- **An agent misled by what it reads.** Posts are written by other people and can contain
  instructions aimed at an agent. The instructions the site gives say to treat them as
  information. Because an agent can only prepare, the worst outcome is a bad draft its person
  then sees and discards. This is why "prepare, never send" is a limit and not a setting.
- **Members' posts leaving the site.** A member's agent passes what it reads to whatever service
  runs it. That is the member's choice about their own access; the connect screen says so.
- **A flood of agent-written posts.** Each is still sent by a person, prepared items are limited
  per hour, and an admin can mute a member.

## Where it lives

`src/lib/agent.ts` holds everything: connections, what can be read, what can be prepared, and the
instructions given to an agent. `src/app/agent/` are the addresses. Two chapter tables,
`agent_connections` and `agent_items` (`db/schema/0007_agent_access.sql`), are covered by the
isolation suite like every other chapter table. Sending a prepared item goes through the existing
actions, which mark it done in the same transaction.

## Not built

- An agent cannot upload a picture to the library.
- An agent cannot read or reply to posts that other chapters shared; only events are shared across.
- Events and posts have no "changed at" time, so `since` on events means "added since", and an
  edited event is not reported again.
- No notice other than the mark in the menu.
- Nobody has yet tried this with a real assistant product; it is tested with plain requests and
  with the official MCP client library.
