# Engineering standards

These standards are enforced where practical by CI and otherwise form the review contract. See [AGENTS.md](../AGENTS.md) for the authoritative policy. Detailed domain rules live in [Frontend standards](FRONTEND-STANDARDS.md) and [Database standards](DATABASE-STANDARDS.md).

## Quality gates
- Every pull request must pass lint, formatting, TypeScript, production build, end-to-end and accessibility checks.
- `npm run check` also runs deterministic AI-source and TypeScript-AST architecture boundary guards; do not bypass them with suppressions.
- Pin the Node major/minor through `.nvmrc`; use lockfile-based installs.
- Keep dependency updates automated and review lockfile diffs.
- Add tests for bugs before or alongside the fix. Prefer behavior-level tests over implementation-detail assertions.
- Do not lower thresholds, skip suites or add broad lint/secret-scanner suppressions to make CI green.
- CI uses least-privilege permissions, concurrency cancellation and immutable or reviewed third-party actions where feasible.

## React and TypeScript
- Keep components pure and render predictable. Avoid effects for derived state; derive values during render or memoize only when measurement justifies it.
- Keep hooks unconditional and dependency arrays accurate.
- Define explicit types for API boundaries and user-controlled input. Parse/validate unknown data before use.
- Avoid `any`, `@ts-ignore`, unsafe casts and non-null assertions. Prefer discriminated unions for async and domain states.
- Keep data fetching and mutations in the API layer; components consume typed results.
- Use stable keys, avoid index keys for reorderable collections, and avoid unnecessary state duplication.

## Frontend simplicity and minimalism
- Solve the user task with the fewest clear elements and steps; do not equate more UI with more capability.
- Give each screen a clear information hierarchy and a primary action. Keep secondary actions visually quieter and avoid competing calls to action.
- Prefer whitespace, typography and alignment to containers and decoration. Avoid wrapping every section or datum in a card; use surfaces only to express meaningful grouping, separation or interaction.
- Remove redundant copy, labels, icons, badges, dividers and repeated status text. Every element should have a clear functional or informational purpose.
- Use progressive disclosure for advanced settings and infrequent details without hiding essential content or common actions.
- Keep colors, shadows, borders, radii and motion restrained and token-based. Accent color should signal interaction or meaningful state, not provide decoration.
- Prefer established components and patterns over one-off variants. Add abstractions only when they reduce real duplication or complexity.
- Review each UI change in context at mobile and desktop sizes. Check visual hierarchy, density, scanability and whether any element can be removed without reducing usability.
- Minimalism is not an excuse to remove labels, focus indicators, accessible names, feedback, confirmation or sufficient hit areas.
 
## Deterministic UI guardrails
- Eyebrow labels and uppercase eyebrow styling are prohibited. The UI convention guard rejects `Eyebrow` identifiers and uppercase utility classes in application source.
- `npm run check` includes `npm run check:ui`; CI must fail on palette-specific Tailwind colors, arbitrary color literals in utility classes, gradient utilities and JSX inline style attributes in `src/`.
- Use semantic color tokens and Tailwind utilities mapped in `src/styles.css`. Add or change a token centrally rather than introducing one-off colors.
- Playwright must check horizontal overflow at 320, 360, 390, 768 and 1280 CSS px, run axe against key states, and verify visible interactive targets are at least 44×44 CSS px.
- Keep automated rules narrow and deterministic. Do not turn subjective visual preferences into brittle static checks; use the review checklist for hierarchy, density, card usage and redundancy.
- Exceptions require a documented reason and a narrowly scoped allowlist; never disable a whole check to accommodate one component.

## Mobile-first interaction
- Start at 320 CSS px. Validate 320, 360, 390, 768 and 1280 px viewports.
- Use content-first breakpoints, fluid containers and responsive grids. No fixed desktop canvas on mobile.
- Avoid horizontal scrolling except for explicitly labelled, keyboard-accessible data regions.
- Minimum interactive target: 44×44 CSS px; provide spacing between adjacent controls. Test all visible buttons, links and form controls on every authenticated mobile state.
- Navigation and destinations must be real `<a href>` links with a non-empty, meaningful destination. Use `<button>` only for in-place actions; never simulate links with buttons or `role="link"` on non-anchor elements. Reject empty, `#`-only and `javascript:` hrefs.
- Authenticated content columns must remain readable and bounded on wide screens (maximum 960 CSS px for primary content); use fluid mobile gutters and never compensate for a wide desktop canvas with horizontal scrolling.
- Test 320, 360, 390, 430, 768 and 1280 CSS px with realistic long and unbroken content. Assert document width equals viewport width and verify link destinations and browser history navigation.
- Ensure forms, dialogs, menus, tables and charts work with touch and narrow screens.
- Do not hide essential information or actions behind hover, gestures or color-only indicators.

## Accessibility
- Target WCAG 2.2 AA.
- Use semantic landmarks, one clear page-level heading, correctly nested headings, labels and native button/link semantics.
- All functionality must work by keyboard; focus must be visible and never obscured by sticky UI.
- Provide accessible names for icon-only controls, useful alt text, form error associations and live announcements for async status.
- Maintain sufficient contrast, support 200% zoom/reflow, and respect `prefers-reduced-motion`.
- Axe automation is a regression net, not proof of conformance. Manually review keyboard and screen-reader-critical flows.

## Resilience and usability
- Design loading, empty, error, success, offline/stale and disabled states.
- Preserve user input after recoverable errors. Explain what happened and the next safe action.
- Prevent duplicate submissions; make mutations idempotent where possible.
- Destructive actions need clear consequence, confirmation and a recovery path where feasible.
- Use optimistic UI only when rollback and conflict handling are defined.

## AI-native architecture
- Prefer deterministic logic; add models only for tasks where semantic inference is useful.
- Keep model calls server-side. Validate structured outputs against runtime schemas before use.
- Treat model output and retrieved content as untrusted. Defend against prompt injection and data exfiltration.
- Scope tools to the task and separate read/write permissions. Require explicit confirmation for external or irreversible writes.
- Bound context, payload size, retries, latency and spend. Add timeouts and graceful fallbacks.
- Evaluate with versioned fixtures, adversarial examples and regression criteria before enabling user-facing behavior.
- Use idempotency and audit trails for writes. Never execute model-generated SQL, shell or code.
- Log operational metadata, not private raw content. Document retention and provider data handling.


## Database enforcement status

- A local Supabase CLI v3 / PostgreSQL 17 / pgTAP workflow runs an isolated RLS security-contract fixture in CI (`.github/workflows/database-checks.yml`). It tests owner isolation, insert/update `WITH CHECK`, rejected ownership transfer, explicit role grants and anonymous denial.
- The repository currently has only 2 migration files while the linked database records 49 applied migrations. Migration replay is intentionally disabled until the missing historical migration sources are recovered and reconciled. The CI fixture validates the isolated RLS contract; it does **not** prove that every live application table, view, RPC or migration is represented or secure. Never claim full application-schema coverage until a complete baseline is restored and replay tests pass.
- Database changes must run the pgTAP workflow. Add schema-specific regression tests as authoritative migration history is restored.
- Database rules are mandatory review requirements in `docs/DATABASE-STANDARDS.md`. Before Supabase work, check current documentation and inspect the installed CLI help rather than assuming command names.

## Review checklist
- [ ] Scope and acceptance criteria are clear.
- [ ] No secrets, personal data or production exports in diff.
- [ ] Types and validation cover trust boundaries.
- [ ] Loading, empty, error and success states are handled.
- [ ] Mobile layout works from 320 px; no accidental horizontal overflow.
- [ ] Keyboard, focus, labels and contrast are reviewed.
- [ ] Tests cover changed behavior and regressions.
- [ ] AI use (if any) has evaluations, bounded context and safe tool permissions.
- [ ] Docs and rollback notes are updated.


## Local pre-commit and pre-push verification

- Install repository hooks with `./scripts/setup-git-hooks.sh` after installing Gitleaks.
- The pre-commit hook runs Gitleaks against staged content and the complete `npm run check` suite (lint, deterministic guards, Prettier, TypeScript and production build).
- The pre-push hook runs the complete Playwright desktop/mobile/accessibility suite. If outgoing commits change `supabase/`, it also runs the local Supabase pgTAP suite.
- These hooks mirror CI's main quality gates and prevent avoidable formatting or browser-test failures from being discovered only after pushing. CI remains authoritative and hooks can be bypassed locally.

## Deterministic AI source policy

- `npm run check:ai-source` runs in the standard `npm run check` pipeline.
- Application source may not disable ESLint inline, use `@ts-ignore`/`@ts-nocheck`, leave unexplained `@ts-expect-error`, log debug information, execute dynamic code or inject raw HTML.
- UI components in `src/screens/` and `src/components/` must use the typed data/API layer rather than direct `fetch()` calls.
- Exceptions must be implemented as narrow, reviewed ESLint configuration with a documented rationale; inline suppression comments are not an exception mechanism.
- These checks are syntactic. They do not prove semantic correctness or replace review and tests.
