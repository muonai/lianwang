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

An admin connects their own assistant to their chapter's site once. After that they can say
"draft a page for the spring picnic from this flyer" and find the draft waiting in the editor.

### Limits it must stay within

1. **Still no model in the product.** The site offers a connection; the assistant is the person's own.
2. **An assistant has less power than its person.** It acts for one person in one chapter, and only
   through the same permission checks and chapter isolation as that person's own requests.
3. **It drafts; a person publishes.** Nothing an assistant writes is visible to anyone else until a
   person has opened it, looked at the preview and pressed publish.
4. **It never sees member data.** No member list, no email addresses, no community posts.
5. **Everything is logged and revocable.** Each action is recorded with the connection's name, and
   the person can cut the connection at any time.

### How it would work

- **Connection.** The site would speak the Model Context Protocol (MCP), the common way assistants
  connect to outside tools, at one address on each chapter's site.
- **Access.** In 我的档案 → 连接 AI 助手 a person creates a named connection for one chapter. It
  expires (90 days by default), can be revoked, and is stored only as a hash, like an invitation link.
- **What the assistant could do in a first version:**

  | It can | It cannot |
  |---|---|
  | Read the site's name, colours, base styles and picture library | Publish or delete anything |
  | Read the chapter's pages and news, including drafts | Read members, emails or the community |
  | Save a page or a news item **as a draft** | Change settings, roles or invitations |
  | Prepare an event for a person to confirm | Touch another chapter |
  | Upload a picture to the library | |

- **The person's step.** The draft appears in the usual editor with the usual preview and the usual
  report of scripts and outside content. Publishing is the same button as today.

### What it needs

- A table of connections (a chapter table, so the isolation rules and their tests cover it).
- A draft state for events; pages already have one, and news would gain one.
- A new actor kind in the audit log, so an assistant's actions are told apart from a person's.
- Limits on how fast a connection may act.

### Risks, and what bounds them

- **A leaked connection.** It can only read public-facing content and leave drafts. It expires, and
  revoking it is one tap.
- **An assistant misled by what it reads.** Text on a page can contain instructions aimed at an
  assistant. Draft-only writing means the worst outcome is a bad draft that a person then sees.
  Keeping community posts out of reach removes the largest source of such text.
- **More to maintain.** This is a second way into the site. It should reuse the existing actions
  rather than repeat them.

### Open questions

1. Which sign-in the major assistants require for a connection like this. Some accept a key; some
   insist on a fuller hand-shake (OAuth). This decides how much has to be built and must be checked
   against their current documentation before any work starts.
2. Whether ordinary members get this too, for example to draft a post or an event, or admins only.
3. Whether a person is told when their assistant leaves a draft, and how.

### Suggested order

1. Connections, reading, and page drafts.
2. News and event drafts, and picture upload.
3. Member-side drafting, if question 2 is answered yes.
