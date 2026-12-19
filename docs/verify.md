# Verifying Lianwang end to end

How to show, from the outside, that the product does what its design says. This is separate
from the checks a change must pass (`npm run check`, `npm run test:e2e`).

## Launch

The browser tests start their own two installations from a production build, each with its own
database, and stop them when they finish. Nothing a person is using is touched.

```
E2E_PORT=3510 VERIFY_SHOTS=docs/evidence/<part> npx playwright test
```

- `E2E_PORT` moves both installations off port 3100 when another program holds it. The made-up
  alumni network runs on that port, and an empty installation for the made-up company on the next.
- Ready when `http://127.0.0.1:<port>/api/health` answers `{"ok":true}`; Playwright waits for it.
- Docker must be running for the database (`npm run db:up`).

## Drive

`tests/e2e/company.spec.ts` walks the journeys of the design through the screens only, starting
from an empty installation: a real browser, a real sign-in code read from the local outbox, the
ordinary forms. `tests/e2e/platform.spec.ts` does the same for the made-up alumni network.

## Evidence

With `VERIFY_SHOTS` set, each journey saves a picture of the result it is meant to show, named
after the journey (`J3-removed-everywhere.png`). Keep the latest run only, in
`docs/evidence/<part>/`, and link it from the design page with the date and the commit. Look at
the pictures; a passing run is not the evidence.

## Clean up

Nothing to stop. The databases `alumni_e2e` and `alumni_e2e_company` are rebuilt on the next run.
