# Contributing

Thank you for helping. This project is small on purpose, and we would like to keep it that way.

## Before you write code

- Open an issue describing what you want and why. A change only one organisation needs should be
  a setting that every chapter gets, or it does not belong here.
- Read `AGENTS.md`. It lists the rules that keep chapters isolated from each other. A change that
  loosens them will not be merged.

## Making a change

```
npm run setup        # Postgres in Docker, the schema, a made-up university as seed data
npm run dev
npm run check        # types, unit tests, chapter isolation suite
npm run test:e2e     # browser tests on a production build
```

- Add or update a test with every behaviour change. `npm run check` and `npm run test:e2e` must pass.
- A new table with a `chapter_id` column needs the isolation policy and a fixture in
  `tests/isolation/isolation.test.ts`.
- Update `docs/design.md` when behaviour changes, and `demo/build.ts` when a new feature deserves
  an example in the demo.
- Never commit an organisation's real content, names, logos or secrets. Seed data is fictional.
- Interface text is never written in the code. A screen calls `tr("area.key")`, and the text is in
  `src/i18n/locales/`, one file per language, English (`en.json`) being the default. Add a new key
  to every file; `npm run i18n:check` tells you what is missing. To add a language, see
  [`docs/translating.md`](docs/translating.md).

## Security

Please do not open a public issue for a security problem, especially one that lets a chapter read
another chapter's data. Report it privately; see [`SECURITY.md`](SECURITY.md).

By contributing you agree that your work is licensed under the Apache License 2.0.
