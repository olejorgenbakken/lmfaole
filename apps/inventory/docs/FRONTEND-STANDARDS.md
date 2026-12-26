# Frontend engineering standard

**Status:** Required for all frontend changes in this repository  
**Last reviewed:** 2026-12-25  
**Stack baseline:** React 19, TypeScript, Vite, Tailwind CSS v4, Base UI, Playwright

This document is the implementation standard, not a suggestion list. Prefer platform semantics and the existing design system over custom abstractions. When a rule conflicts with a platform requirement or an upstream security advisory, follow the safer current upstream requirement and update this document.

## 1. Architecture and boundaries

- Keep React as the presentation and interaction layer. Business rules, authorization, aggregation, filtering, sorting and pagination belong in PostgreSQL/RPCs or trusted server-side code.
- Keep components focused and cohesive. Extract a component or hook when it gives a stable domain boundary or removes meaningful duplication, not merely to reduce line count.
- Keep network and persistence access behind typed data-access modules. Components must not contain ad-hoc SQL, authorization decisions or duplicated data transformations.
- Separate domain models, transport/API shapes and view models. Convert between them at explicit boundaries.
- Model asynchronous states explicitly: idle, loading, success, empty, error, stale/offline and disabled where relevant.
- Keep state minimal. Derive values from existing state during render; do not mirror derived values in state or use Effects to orchestrate ordinary data flow.
- Effects are for synchronizing with external systems. Include complete dependencies, clean up subscriptions/timers/listeners, abort obsolete requests and guard against stale responses.
- Use error boundaries for recoverable rendering failures. Show users actionable errors without leaking stack traces, SQL, tokens or internal identifiers.
- Do not add a state-management, data-fetching, form or validation library until the existing platform and dependencies have been evaluated and a concrete gap is documented.

## 2. React correctness

- Components and hooks must be pure during render. No network calls, DOM mutations, timers, analytics writes or other side effects during render.
- Call hooks only at the top level of React components or custom hooks, never in conditions, loops, callbacks or after early returns.
- Treat props and state as immutable snapshots. Never mutate arrays, objects, props or hook arguments in place.
- Use stable domain identifiers as React keys. Array indexes are prohibited for reorderable, filterable or insertable collections.
- Do not call component functions directly; render them as components.
- Prefer controlled state only when the UI needs it. Avoid duplicating state already owned by a form control, URL, server cache or parent.
- Use `useMemo` and `useCallback` only when identity stability or measured performance requires them. They are not default decoration.
- Do not use an Effect to calculate derived state, mirror props, or respond to a user event that can be handled in the event callback.
- Strict Mode must remain enabled in development. Fix the double-invocation issues it reveals instead of suppressing Strict Mode.

## 3. HTML semantics and navigation

- Use native HTML elements according to their purpose. A navigation destination is an anchor (`<a href>` or a router component that renders one); an in-place action is a `<button type="button">`.
- A form submission uses `<button type="submit">` inside the relevant form.
- Never implement a link with a button, clickable `<div>`, clickable `<span>`, `role="link"` on a non-anchor, or an empty/placeholder `href`.
- Every visible anchor must have a meaningful destination. Reject empty `href`, `href="#"`, `javascript:` and unvalidated user-controlled URLs.
- Validate untrusted URLs against the expected schemes and, for internal redirects or resource-loading attributes, an explicit origin allowlist. Never trust a URL merely because it starts with HTTPS.
- Opening a new tab must be intentional. Use `target="_blank"` only when needed and include `rel="noopener noreferrer"`.
- Do not nest interactive elements (for example, a button inside a link). Give each action its own correctly named control.
- Use buttons for actions, anchors for navigation, labels for inputs, and native disclosure/select controls where they provide the correct behavior.
- Icon-only controls require a programmatic accessible name and a visible focus indicator. Prefer visible text labels.
- Avoid `tabIndex` values greater than zero. Do not use `div` or `span` as controls when a native element exists.

## 4. Mobile, responsive layout and touch

- Design from 320 CSS px upward. Required viewport coverage: 320, 360, 390, 430, 768, 1024 and 1280 CSS px.
- The document must not overflow horizontally at any required width. A horizontally scrollable table or code region is an explicit exception only when it is labelled, keyboard-accessible, visually discoverable and does not widen the page.
- Use fluid containers, min-width: 0 on shrinkable flex/grid children, content-driven breakpoints and wrapping for long user-controlled text.
- Do not use fixed page widths or fixed heights that clip content. Use min-height and content sizing unless a fixed dimension is an intentional control contract.
- Long URLs, email addresses, IDs and unbroken strings must wrap or be safely contained without creating page-level overflow.
- Primary content in this product is bounded to 960 CSS px on wide screens unless a documented data visualization or workspace genuinely needs more.
- Every visible interactive target must be at least 44×44 CSS px in this product. This is a stricter house rule than WCAG 2.2 AA's minimum target-size criterion.
- Provide adequate spacing between adjacent targets. Do not rely on hover, drag, swipe or color alone for essential actions.
- Test real content and all relevant authenticated states: navigation, lists, filters, search, pagination, dialogs, menus, empty/error states and long-content cases.
- Check mobile browser zoom, text scaling, virtual keyboard behavior, sticky elements and safe-area insets where relevant.

## 5. Accessibility

- Target WCAG 2.2 Level AA for every user-facing flow.
- Use semantic landmarks, a clear page-level heading, correctly nested headings, native controls and explicit labels.
- All functionality must work with keyboard alone. Focus order must follow the visual/reading order; focus must be visible and never obscured by sticky headers, dialogs or floating controls.
- Dialogs must have an accessible name, manage focus on open/close, keep focus within the modal while open and return focus to the invoking control.
- Associate field errors and help text programmatically with their inputs. Announce asynchronous success, failure and loading changes when they are not otherwise perceivable.
- Maintain text and non-text contrast, support 200% zoom and reflow, and do not encode meaning by color alone.
- Respect `prefers-reduced-motion`. Avoid flashing content and unnecessary motion.
- Images conveying information need useful alternative text; decorative images need empty alt text. Do not use filenames as alt text.
- Prefer native HTML and Base UI primitives over custom ARIA widgets. ARIA supplements semantics; it does not repair incorrect semantics.
- Run axe on critical states, but do not treat a clean automated scan as proof of conformance. Manually test keyboard and screen-reader-critical flows.

## 6. Visual system and CSS

- Use the existing design tokens and semantic Tailwind utilities. Add or change tokens centrally in `src/styles.css`.
- Do not introduce palette-specific colors, arbitrary color literals, decorative gradients, inline style attributes or one-off design tokens.
- Avoid visual noise: unnecessary cards, borders, shadows, badges, icons, separators, uppercase micro-labels and redundant copy.
- Eyebrow labels and overline headings are prohibited.
- Every visible element must provide information, orientation or an action. Remove elements that do not.
- Do not use color, shape or icon alone to communicate state; pair them with text or another perceivable cue.
- Keep focus, disabled, hover, active, selected, invalid and loading states visually distinct and consistent.
- Use CSS layout primitives rather than JavaScript measurements where possible. Avoid layout thrashing and forced synchronous reflow.
- Use responsive images, intrinsic dimensions or aspect ratios to prevent layout shifts. Lazy-load below-the-fold media; do not lazy-load the primary above-the-fold image.

## 7. TypeScript and trust boundaries

- Keep `strict` enabled. Treat `unknown` as the default for untrusted values; `any` disables useful checking and requires a narrowly scoped, documented reason.
- Avoid non-null assertions and type assertions at trust boundaries. A cast does not validate runtime data.
- Validate all data from APIs, URL parameters, local storage, browser messages, files and external services at runtime. Derive TypeScript types from the validation schema where practical.
- Use discriminated unions for state machines and result types. Model nullable and optional values explicitly.
- Prefer exhaustive switches with a `never` check for closed domain unions.
- Consider `noUncheckedIndexedAccess` and other stricter compiler options when the existing code can support them. Introduce stricter flags incrementally with fixes, not blanket suppressions.
- Catch `unknown` errors, normalize them into safe application errors and preserve the original cause only in protected diagnostics.
- Avoid broad `@ts-ignore`, `eslint-disable` and `as unknown as` workarounds. Any exception must be local and explained.

## 8. Security and privacy

- Treat every browser input and API response as untrusted, including data from authenticated users.
- Never put service-role keys, database passwords, OAuth secrets, signing keys or privileged credentials in browser bundles or `VITE_*` variables. Only publishable client keys may be exposed.
- Never use `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML` or `insertAdjacentHTML` with untrusted content. If rich HTML is essential, sanitize it with a maintained allowlist sanitizer and review the data flow.
- Never spread untrusted objects into DOM props. Destructure known properties or use a component-specific allowlist.
- Never use `eval`, `new Function`, string-based timers or dynamic code execution.
- Validate URL schemes and origins before rendering or navigating to untrusted destinations.
- Use a restrictive Content Security Policy where deployment architecture permits. Do not add `unsafe-eval` or `unsafe-inline` to make an implementation work without a documented security review.
- Minimize data delivered to the browser and stored in component state. Hiding data in the UI does not make it private.
- Do not log access tokens, refresh tokens, email bodies, private records, secrets or personal data. Log safe operational metadata and correlation IDs only.
- Protect mutation flows against CSRF where cookie-based authentication is used, and rate-limit sensitive or expensive server operations.

## 9. Data fetching, forms and interaction resilience

- Send filtering, sorting, pagination and business rules to the server. Do not fetch an unbounded dataset and filter it in the browser.
- Bound every list request with a server-side limit and deterministic ordering. Use cursor/keyset pagination when offset pagination becomes expensive or unstable.
- Pass cancellation signals to requests when supported. Prevent late responses from overwriting newer state.
- Make mutation errors visible and actionable. Preserve user input on recoverable errors.
- Prevent accidental double submissions. Use server-side idempotency for retriable writes.
- Optimistic UI is allowed only when the rollback, conflict and retry behavior are defined and tested.
- Destructive actions must state the consequence and require deliberate confirmation when recovery is difficult.
- Do not silently discard user changes on navigation, timeout or refresh.

## 10. Performance and production readiness

- Use Core Web Vitals at the 75th percentile as the field-performance target: LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1, segmented by mobile and desktop.
- Measure before optimizing. Use browser performance profiles, field telemetry and bundle analysis rather than speculative memoization.
- Keep initial JavaScript small. Lazy-load non-critical routes and expensive components when it improves actual loading behavior.
- Avoid unnecessary dependencies, duplicate polyfills, large icon packs and multiple competing UI primitives.
- Optimize images and fonts; specify dimensions, use appropriate formats and avoid loading unused font weights.
- Avoid long main-thread tasks. Move expensive data processing to the server or a worker only when profiling justifies it.
- Add timeouts and bounded retries for network calls. Do not retry non-idempotent writes without an idempotency contract.
- Track errors, latency and user-visible failures without collecting private content.

## 11. Testing and CI

- Every bug fix gets a regression test at the level where the failure occurs.
- Unit-test pure domain logic and validation. Component-test important interaction states where useful. Use Playwright for real navigation, responsive behavior, keyboard flows and end-to-end contracts.
- Test links as links and buttons as buttons. Assert actual destinations, browser history, keyboard activation and the absence of placeholder/unsafe hrefs.
- Run responsive overflow and 44×44 target checks on all relevant authenticated surfaces, not only the dashboard landing state.
- Run axe on representative success, empty, error, dialog and form states. Add manual keyboard checks for complex interactions.
- Use realistic fixtures: long text, missing fields, null values, Unicode, malformed input, empty results, large result sets and network failures.
- CI must run lint, formatting, typecheck, production build, dependency audit, secret scan and browser/accessibility tests.
- Do not weaken tests or suppress rules to obtain a green build. Document narrowly scoped exceptions.

## 12. Review checklist

- [ ] Semantic links navigate; buttons perform actions; no fake or placeholder links.
- [ ] 320–1280 px layouts have no unintended horizontal overflow.
- [ ] Visible interactive targets are at least 44×44 CSS px.
- [ ] Keyboard, focus, screen-reader names, labels and WCAG 2.2 AA have been reviewed.
- [ ] Long/untrusted content cannot break layout or inject markup.
- [ ] Runtime validation protects every external data boundary.
- [ ] Loading, empty, error, success and retry behavior are defined.
- [ ] Performance impact and bundle impact are understood.
- [ ] Tests cover the regression and relevant responsive states.
- [ ] No secrets, private content or unnecessary personal data enter the client or logs.

## Primary references

- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) and [ISO/IEC 40500:2025 announcement](https://www.w3.org/press-releases/2025/wcag22-iso-pas/)
- [React: Rules of React](https://react.dev/reference/rules) and [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks)
- [TypeScript TSConfig reference](https://www.typescriptlang.org/tsconfig/)
- [OWASP React Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/React_Security_Cheat_Sheet.html)
- [OWASP JavaScript and TypeScript Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JavaScript_and_TypeScript_Security_Cheat_Sheet.html)
- [web.dev: Web Vitals](https://web.dev/articles/vitals)
- [Vite: Env Variables and Modes](https://vite.dev/guide/env-and-mode)
