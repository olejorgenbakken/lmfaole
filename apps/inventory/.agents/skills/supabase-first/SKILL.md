---
name: supabase-first
description: Keep data processing in Supabase, not the frontend. Use for any data feature, SQL migration, RPC, RLS or grant change, Edge Function, or change to src/lib/api.ts.
---

# Supabase-first data processing — core rule

Ole's rule: the vast majority of data processing happens in Supabase. The frontend is a thin render + interaction layer.

## In Supabase (Postgres RPC/views, Edge Functions, pg_cron)

- Aggregation, counts, classification, dedupe, enrichment, joining, filtering, searching, sorting, pagination (limit/offset or cursor), confidence thresholds and auto-apply decisions.
- Validation and business rules on writes; decision logs and audit/activity history.
- Display-ready shaping where practical (labels, percentages, relative dates) so the client does not re-derive meaning.
- Background/scheduled work: sync, classification and updates run server-side, idempotently (see ambient-computing skill).

## In the frontend (only)

- Render server-shaped data; hold UI state only (selected tab/item, form input, dialog open, current page).
- Pass user intent as RPC parameters (status, search text, limit, offset, decision) — never fetch a broad set and filter/sort/count/group it client-side.
- Presentation formatting only (locale date/number rendering of a single value). No business logic, no derived totals, no client-side joins.

## RPC contract rules

- One RPC per screen/use-case returning exactly what the screen renders; SECURITY DEFINER, fixed search_path, authenticated + email allowlist, metadata-only where applicable.
- Paginate server-side; return total_count/has_more from Postgres when the UI needs them instead of counting rows in the client.
- If a computation is missing server-side, add/extend the RPC (document it in docs/ARCHITECTURE.md) rather than computing it in React.

## Migrations

- Add a new `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql`; never edit one already on `main`. Not all live objects have a migration here, so do not assume the directory is the full schema. If a definition is missing, say so; do not guess it.
- `create or replace` replaces the whole object. Start from its latest definition and preserve its authorization check. Changing an RPC's return columns requires drop and recreate, which also drops its grants.
- New SECURITY DEFINER functions: `set search_path = ''` with schema-qualified names. Postgres grants EXECUTE to PUBLIC by default, so follow with `revoke all on function ... from public, anon` and grant only the roles that need it.
- Browser-facing RPCs reject callers who fail the `auth.uid()` and account-allowlist check with errcode `42501`. Follow the existing check; do not copy personal identifiers into docs, tests or new files.
- `app_private` tables: enable RLS, revoke from `public, anon, authenticated`, grant only what the server role needs. Views use `security_invoker = true`.
- Keep migrations rerunnable where practical, and describe rollback in the PR. Never apply one to the live project without explicit authorization.

## Changing a contract end to end

Update together: migration → `docs/ARCHITECTURE.md` → `src/types.ts` → `src/lib/api.ts` → UI states → RPC mocks in `tests/review.spec.ts`. Keep the old browser client working until the new one is deployed.

## Edge Functions

- Deno runtime with pinned `npm:` specifiers; root ESLint/TypeScript/Vite dependencies do not apply. Follow `supabase/functions/collect-github-observability/index.ts`.
- `npm run check` does not type-check or run migrations or Edge Functions. Report them as unverified unless you tested them separately.

## Check before shipping

Grep the diff for client-side filter/sort/reduce/group/count over fetched data. Each hit either moves to an RPC parameter/column or is justified as pure presentation.
