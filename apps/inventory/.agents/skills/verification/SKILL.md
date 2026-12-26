---
name: verification
description: Verify changes across UI, API, data, accessibility, and deployment boundaries with explicit evidence. Use before declaring any non-trivial change done, or when diagnosing behavior.
---

# Verification skill

Use after any non-trivial feature or when diagnosing behavior.

## Plan

Translate the user story into observable acceptance criteria. Identify the exact UI entry point, API/RPC, data boundary, and expected result.

## Verify

1. Typecheck and production build.
2. Automated unit/component/e2e checks that exist; report skipped checks honestly.
3. Browser flow at mobile and desktop sizes when browser access is available.
4. Keyboard-only path, focus behavior, labels, and error announcements.
5. Loading, empty, filtered-empty, error, retry, and mutation states.
6. Network requests and console errors. Confirm no private tables or secrets are accessed from the client.
7. Deployment environment and commit identity when deployed.

## Browser checks

- `npm run test:e2e` builds the app and mocks Supabase. Run one case with `npm run test:e2e -- --project=mobile -g "<test name>"`. If Chromium is missing, run `npx playwright install chromium`.
- Use the Node version in `.nvmrc`. On Node 26, the pinned Playwright version can hang without output; no output is not a pass.
- Tests must not reach the live project. Mock every RPC a flow calls with `page.route`, using synthetic data, as in `tests/review.spec.ts`.
- For exploratory checks use the Playwright MCP server, or the agent's built-in browser. Open only the local app, at 320 and 1280 px, and check the console and network. Never sign in with a real account.
- Turn a bug found while exploring into a Playwright test.

## Evidence

For each acceptance criterion record pass, fail, or not tested, with the command, screenshot, request, or observed behavior that supports it. Stop at the first broken boundary and fix it before testing downstream behavior.

Never claim end-to-end success based only on a successful build. Never claim accessibility compliance from an automated scan alone.

- Shared chrome changes (nav, layout, primitives) require the full e2e suite locally before pushing, and audit budgets updated in the same PR. Running only the new spec is how CI broke on 2026-12-25.
