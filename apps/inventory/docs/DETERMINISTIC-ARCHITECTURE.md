# Deterministic architecture contracts

These rules define enforceable module boundaries. They are checked by `npm run check:architecture` using the TypeScript compiler AST, not source-text regular expressions.

## Data ownership

- `src/lib/supabase.ts` is the only module allowed to construct/import the Supabase client.
- `src/lib/api.ts` is the only application module allowed to import the Supabase client wrapper.
- Screens may call typed functions from `src/lib/api.ts`; they must not issue direct network requests or access Supabase directly.
- Components are presentational. They receive data and callbacks through props and must not import the API or Supabase layers.
- The data layer must never import screens or UI components.
- New data access must expose a typed function from the API layer. Validate untrusted RPC and external data at the boundary before treating it as domain data.

## Change and test contracts

- A bug fix includes a regression test that fails on the old behavior.
- A new user-visible state covers loading, empty, error, success and disabled states where applicable.
- A mutation test covers authorization failure, duplicate submission and retry/idempotency behavior where applicable.
- Database changes include pgTAP coverage for grants, RLS visibility and write checks, plus constraints/indexes relevant to the change.
- Tests must assert observable behavior and security boundaries, not private implementation details.
- Never replace a failing test with a weaker assertion merely to make CI pass.

## Agent execution contract

1. Read `AGENTS.md` and the relevant domain standards before editing.
2. Inspect the existing implementation, tests, schema and recent history before proposing a new abstraction.
3. State the acceptance criteria internally as observable outcomes; implement only the requested scope and required supporting fixes.
4. Keep changes on a feature branch. Never push directly to `main`, merge a PR, deploy, or mutate production data/schema without explicit user authorization.
5. Run the narrowest relevant tests during development, then the complete repository checks before opening a PR.
6. Report exact commands and outcomes. Distinguish not run, failed, passed, queued and blocked; never infer success from a green-looking summary.
7. Do not fabricate schema, migration history, provider results, test output or production state. If evidence is missing, state the limitation and stop before irreversible actions.
8. Review the final diff for secrets, personal data, unrelated edits, generated artifacts and policy bypasses.

## Exceptions

- Prefer a structural fix over an exception.
- Exceptions require a narrowly scoped configuration change, rationale, owner and removal condition in the same PR.
- Do not add inline lint/TypeScript suppressions, blanket allowlists or undocumented policy bypasses.
