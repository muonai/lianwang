# Lianwang │ 联网

A shared home for the independent chapters of one organisation: an alumni network, a professional
society, a club with local groups. One app and one database give every chapter its own public site
and a members-only community, plus a global community that gathers what chapters share.
Built for volunteer-run organisations: almost no running cost and nothing to maintain.

## What it does

- **A site per chapter**, chosen by hostname. Creating a chapter adds rows, not a deployment.
- **A members-only community per chapter**: a feed, a forum with labels and search, introductions,
  interest groups, events any member can organise, and a member list.
- **A global community**: posts and events members chose to share with every chapter, with replies,
  forwarding into your own chapter, and announcements.
- **Made for people who use AI assistants**: admins write pages and news with their own assistant,
  and any member can connect their own agent to keep up with events and prepare posts. The agent
  never sends anything by itself, and the product contains no AI model. See [`docs/agent-access.md`](docs/agent-access.md).
- **Joining by invitation**: personal links, group links for a whole chat group, email batches, and
  applications from members of other chapters.
- **Isolation enforced by the database**: one chapter cannot read another's rows. Sharing goes
  through a handful of narrow, tested functions.

The interface comes in English and Chinese, and another language is one file
([`docs/translating.md`](docs/translating.md)). Each site chooses one; the installation sets the
default. What a member, a chapter and the community are called is a setting too. The defaults and
the demo use an alumni network, but nothing in the code is specific to alumni.

## Try the demo

Needs Node 22+ and Docker.

```
git clone https://github.com/muonai/lianwang.git
cd lianwang
npm install
npm run demo
```

Then open http://bay.localhost:3200. The demo is a made-up university with three chapters (two in
Chinese, one in English), about twenty made-up members, and posts, groups, events and photos that
show every part of the product. It lives in its own database, built from [`demo/build.ts`](demo/build.ts).

| Site | Address |
|---|---|
| Bay Area chapter (full site, most content) | http://bay.localhost:3200 |
| Medical school chapter (one-page site) | http://med.localhost:3200 |
| Example University Alumni of New York (in English) | http://nyc.localhost:3200 |
| Network home, global community, platform console (in English) | http://global.localhost:3200 |

Sign in as `admin@example.org` (platform admin) or any account the command prints. There are no
passwords: the six-digit sign-in code is printed in the terminal. Photos are fetched from
picsum.photos while the demo is built; nothing else needs a network.

## Develop

```
npm run setup       # Postgres in Docker, the schema, a small seed (the same university, two chapters)
npm run dev         # http://bay.localhost:3000  http://med.localhost:3000  http://global.localhost:3000
npm run check       # types, unit tests, chapter isolation suite
npm run test:e2e    # browser tests on a production build
```

Settings are in `.env.local`, created from [`.env.example`](.env.example) on first run. Sign in as
`admin@example.org` or `med-admin@example.org`. See [`CONTRIBUTING.md`](CONTRIBUTING.md) before
opening a pull request.

## Use it for your own organisation

Nothing in the code is specific to one organisation. Names, pages, colours, logos, time zones and the
network's introduction are all data, edited in the admin screens. [`docs/design.md`](docs/design.md)
explains how the platform works, using a made-up alumni network as the example. See [`docs/runbook.md`](docs/runbook.md)
for deployment (Google Cloud Run, Neon Postgres, any DNS provider) and for how to start with an
empty database or your own snapshot.

## Stack

TypeScript, Next.js, React, Tailwind, Postgres with row-level security, SQL written by hand.
Conventions for contributors and coding agents are in [`AGENTS.md`](AGENTS.md).

## Licence

Apache License 2.0. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
