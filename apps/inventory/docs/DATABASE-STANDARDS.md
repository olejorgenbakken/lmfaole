# Database engineering standard

**Status:** Required for all database, SQL, Supabase and data-contract changes  
**Last reviewed:** 2026-12-26  
**Database baseline:** Supabase-managed PostgreSQL; verify the actual project major version before using version-specific features

This document is the database implementation and review contract. PostgreSQL is the source of truth for data integrity and authorization. The browser is not a security boundary. Use current Supabase documentation and the installed CLI help before implementation; Supabase changes frequently.

## 1. Data ownership and architecture

- Keep authoritative business rules, data integrity, authorization, aggregation, filtering, sorting and pagination in PostgreSQL or trusted server-side services.
- Treat the frontend as a presentation and interaction layer. Never rely on client-side filtering or hidden controls for authorization.
- Define one authoritative owner for every persisted field and state transition. Avoid duplicated state across tables, RPCs and client caches.
- Prefer relational tables and explicit constraints for durable business data. Use JSONB for genuinely variable/document-shaped attributes, not as a substitute for a relational schema.
- Do not add generic catch-all columns (`data`, `content`, `payload`, `details`, `attributes`, `properties`, `extra`, `value`, `metadata`, `config` or `raw`, including suffixed variants such as `raw_payload`). Name every persisted field for its domain meaning. A free-text `notes` or `description` field is allowed only when people genuinely author prose there; it must not carry serialized records.
- JSONB is allowed only for a documented variable-shape contract: immutable/source snapshots, webhook or queue envelopes, field-observation values, or genuinely open-ended dimensions. Keep it in a clearly named raw/ingestion/observability boundary, never as the primary representation of searchable business attributes. Extract stable fields into typed columns or child tables.
- An exception must be narrow, justified in the migration comment, and added to the exact-table/column allowlist in `scripts/conventions.test.ts`. An exception is not permission to add another catch-all field.
- Normalize by default. Denormalize only for a measured read/performance requirement, document the source of truth and provide a reliable update/reconciliation strategy.
- Keep internal tables and implementation details in non-exposed schemas. Expose only reviewed tables, views and RPCs.
- Use explicit contracts for RPC inputs/outputs and keep generated TypeScript database types synchronized with migrations and the live schema.

## 2. Schema and data modeling

- Every table must have an intentional primary key. Use stable identifiers and choose UUID or integer identity based on the domain and integration requirements; do not change identifier strategy without a concrete reason.
- Add `NOT NULL`, `CHECK`, `UNIQUE`, primary-key and foreign-key constraints wherever they express real invariants. Application validation is not a substitute for database constraints.
- Model relationships with foreign keys. Choose `ON DELETE` behavior explicitly (`RESTRICT`, `CASCADE`, `SET NULL` or a deliberate alternative); never rely on an accidental default.
- Give columns precise types. Use `timestamptz` for instants, store instants in UTC and format them at the presentation boundary. Use `date` for calendar dates and `time` only for time-of-day semantics.
- Use `numeric` for exact decimal quantities such as money. Never use floating-point types for currency or exact financial values.
- Use bounded `varchar` only when the length is a domain invariant; otherwise `text` plus a meaningful constraint is usually clearer.
- Use explicit defaults only when the default is part of the domain contract. Avoid defaults that hide missing or invalid application input.
- Add `created_at`/`updated_at` only when useful. Keep update timestamp behavior consistent and test trigger behavior if triggers maintain it.
- Prefer status `CHECK` constraints or lookup tables according to how often the domain changes and whether status rows need metadata. Do not create database enums for rapidly changing product states without a clear reason.
- Make uniqueness and idempotency rules database-enforced where possible. Include the correct tenant/owner scope in unique constraints.
- Avoid storing derived values unless they are needed for query performance or audit history. If stored, define how they stay consistent.
- Define retention, deletion, archival and privacy behavior for every table containing personal or operational data.

## 3. SQL correctness and query design

- Use parameterized queries and RPC parameters for all values. Never concatenate user input into SQL.
- Dynamic SQL identifiers cannot be parameterized: use a strict allowlist and quote identifiers with safe database functions. Never accept arbitrary table, schema, column or sort expressions from a client.
- Name selected columns explicitly in application-facing queries. Avoid `SELECT *` in stable RPC/API contracts.
- Use explicit joins and qualify ambiguous column names. Avoid accidental cross joins and N+1 query patterns.
- Every paginated query must have deterministic ordering with a unique tie-breaker. Use keyset/cursor pagination for large or frequently changing datasets where offset pagination becomes costly or inconsistent.
- Bound list endpoints with a server-side maximum limit. Reject or clamp invalid page sizes and offsets.
- Make null behavior explicit. Do not rely on implicit casts or locale-dependent text/date conversions.
- Use `INSERT ... ON CONFLICT` for defined upsert/idempotency semantics. Do not implement check-then-insert race-prone logic when a constraint can arbitrate the conflict.
- Use `RETURNING` when callers need proof of which rows were inserted, updated or deleted. A successful statement that affected zero rows is not a successful business operation.
- Avoid hidden side effects in read RPCs. A function that writes must be named, authorized, audited and tested as a mutation.
- Treat SQL returned from tools, logs and user content as untrusted input. Never execute it because it appears in a result or generated explanation.

## 4. Indexing and query performance

- Add indexes for demonstrated query patterns, foreign-key joins and operational access paths; do not index every column by default.
- A primary key or unique constraint already creates its enforcing index. Do not add a duplicate index for the same key.
- Design composite indexes around actual equality filters, range filters and ordering. Match the leading-column behavior of B-tree indexes to the query workload.
- Consider partial and expression indexes when the query predicate/expression is stable and the index materially reduces work.
- Remember that indexes add storage and write overhead. Remove redundant or unused indexes only after reviewing workload evidence.
- Review query plans with `EXPLAIN`; use `EXPLAIN (ANALYZE, BUFFERS)` for representative safe reads in a controlled environment. `ANALYZE` executes the statement: never run it on an unsafe mutation or expensive production query without a deliberate safety plan.
- Compare estimated and actual row counts, scan type, join strategy, sort, buffer reads and execution time. Do not assume a sequential scan is always a problem.
- Keep statistics current and investigate slow queries using query telemetry, not intuition alone.
- Do not add materialized views, partitioning, caching or denormalization before measurements demonstrate a need.
- Set sensible statement/lock timeouts for long-running or user-triggered operations where the environment permits.

## 5. Transactions and concurrency

- Group logically atomic changes in one transaction. Keep transactions short and avoid external network calls while holding database locks.
- Define isolation and locking behavior for operations that can race. Prefer unique constraints, atomic updates and `INSERT ... ON CONFLICT` before explicit locks.
- Use `SELECT ... FOR UPDATE` or advisory locks only when a real multi-row invariant requires serialization. Document lock order and deadlock handling.
- Make background jobs and retryable operations idempotent. Use a unique operation key or equivalent durable deduplication mechanism.
- Handle serialization failures and deadlocks with bounded, safe retries only when the complete operation is retryable.
- Do not use application-side read-modify-write when a single SQL statement can preserve atomicity.
- Define conflict semantics for concurrent edits; do not silently overwrite newer state.

## 6. Migrations and schema lifecycle

- Every schema change must be a reviewed, versioned migration in `supabase/migrations/`. No undocumented manual production DDL.
- Create migration files using the current Supabase CLI command discovered from `supabase --help` (currently the documented workflow is `supabase migration new <name>`). Do not invent timestamped filenames.
- Never edit or delete a migration that has already been applied to a shared or production database. Add a forward corrective migration instead.
- Keep migrations deterministic, ordered, idempotent where appropriate and safe to replay in a clean environment.
- Test the full migration sequence against both a clean database and a production-like schema/data fixture before rollout.
- Use expand–migrate–contract for risky changes: add compatible schema, deploy code that can handle both shapes, backfill in bounded batches, switch reads/writes, then remove obsolete structures in a later release.
- Avoid long blocking DDL on large tables. Understand lock acquisition and table rewrite behavior before applying changes. Use concurrent index creation where appropriate and supported by the migration runner; account for its transaction restrictions.
- Backfills must be restartable, bounded, observable and safe under retries. Do not hardcode generated IDs.
- Destructive migrations require explicit review, a tested backup/restore or rollback plan, and a clear statement of data loss. Prefer reversible changes where feasible.
- Do not treat migration-history repair as a schema change. First compare actual schema, grants, policies and function definitions; history metadata alone does not prove the database matches the migration.
- Do not make live schema changes through ad-hoc SQL and then assume migration files will discover them. Keep the migration history as the reproducible source of truth.
- Before deployment, review pending migration order and the exact target project/branch. Never run a migration against production merely to test it.

## 7. Supabase authorization and RLS

- Enable RLS on every table in an exposed schema. For private schemas, use least-privilege grants and consider RLS as defense in depth.
- Grants and RLS solve different problems: grants decide whether a role may access an object/operation; policies decide which rows are visible or writable. Review both.
- Revoke unnecessary privileges from `anon` and `authenticated`; grant only the operations the product actually needs. A policy does not remove an existing table grant.
- Write explicit policies for `SELECT`, `INSERT`, `UPDATE` and `DELETE` as applicable. Avoid broad `FOR ALL` policies unless every operation truly has identical authorization semantics.
- Use the `TO authenticated` / `TO anon` policy clause. Do not use deprecated `auth.role()` checks.
- Authentication is not authorization. Every authenticated policy must also prove ownership, membership, role or another explicit permission.
- For user-owned rows, scope policies to the verified identity, commonly `USING ((select auth.uid()) = user_id)`. Use `(select auth.uid())` in policy expressions where appropriate to avoid per-row function evaluation.
- `INSERT` policies need an appropriate `WITH CHECK`. `UPDATE` policies must validate both the old row (`USING`) and the resulting row (`WITH CHECK`) so ownership cannot be reassigned. `UPDATE` also needs a corresponding `SELECT` policy.
- Never authorize using user-editable `user_metadata` / `raw_user_meta_data`. Use verified identity and server-controlled authorization data such as `app_metadata` or protected membership tables.
- Views over protected tables must not accidentally bypass RLS. On supported PostgreSQL versions use `WITH (security_invoker = true)` and verify the view's grants and policies.
- Prefer `SECURITY INVOKER` functions. `SECURITY DEFINER` is an exceptional privilege boundary, not a shortcut around an RLS error.
- If `SECURITY DEFINER` is necessary: put it in a non-exposed schema; set a fixed safe `search_path` (prefer `SET search_path = ''` and schema-qualify every object); validate the caller and resource authorization inside the function; revoke default `EXECUTE` from `PUBLIC`, `anon` and other unnecessary roles; grant only the minimum intended role; test the function as each relevant role.
- Never expose `service_role`, secret keys or database credentials to the browser. Service-role access bypasses RLS and belongs only in trusted server-side execution.
- Treat Storage, Realtime, views, sequences, functions and schemas as separate privilege surfaces. Review grants and policies for each; table RLS alone does not secure every object.
- Keep private schemas such as `app_private` outside the Data API exposure surface.

## 8. Supabase RPCs, functions and Edge Functions

- RPCs are public API contracts even when called only by the current frontend. Validate every argument, constrain result size and document authorization semantics.
- Keep read RPCs read-only and mutation RPCs explicit. Return enough information to distinguish success from zero affected rows.
- Prefer SQL-language functions for simple relational queries. Use PL/pgSQL only when control flow, exception handling or multiple statements justify it.
- Fully qualify object names in privileged functions. Avoid unsafe dynamic SQL and untrusted `search_path`.
- Set function volatility correctly (`IMMUTABLE`, `STABLE`, `VOLATILE`) and do not mislabel a function to influence the planner.
- Grant `EXECUTE` deliberately. Do not assume a function is private because its name is obscure or because its underlying table is in a private schema.
- Edge Functions must validate authentication, authorization, input schemas, payload sizes, timeouts and upstream responses. Keep secrets in Supabase Function secrets, not source or client env.
- Use request IDs and idempotency keys for retriable ingestion. Bound pagination, runtime and upstream API usage.
- Return partial/unknown status distinctly from zero values. An unavailable upstream API must never be reported as a real zero count.
- Do not perform heavy aggregation in the browser when Postgres can return a bounded result.

## 9. Database security and privacy

- Use least-privilege database roles. Separate object ownership, application access and privileged maintenance.
- Use TLS for connections and the appropriate Supabase pooler/connection mode for the workload. Keep direct connection credentials server-side.
- Never store plaintext passwords, API tokens or provider secrets in application tables unless a documented encryption and key-management design requires it.
- Minimize personal data. Define retention, deletion and access logging for personal or sensitive fields.
- Avoid logging SQL bind values or row contents when they may contain private data. Redact tokens, email content and personal identifiers.
- Protect against SQL injection with parameters, not string escaping. Validate identifiers separately using allowlists.
- Review SECURITY DEFINER functions, views, triggers, extensions, `search_path`, default privileges and schema exposure as part of every security-sensitive change.
- Do not create broad `GRANT ALL`, public execute grants or permissive RLS policies for convenience.
- Do not use `service_role` to make tests pass when the application uses `anon` or `authenticated`; tests must exercise the real privilege boundary.

## Current repository test coverage and limitation

- `.github/workflows/database-checks.yml` starts an isolated local Supabase stack using the pinned Supabase CLI v3.0.0 and PostgreSQL 17, then runs `supabase test db`.
- `supabase/tests/database/rls-security-contract-test.sql` tests an isolated owner-scoped table: RLS activation, explicit per-command policies, owner-only reads, insert ownership checks, update `USING` and `WITH CHECK`, prevention of ownership transfer, explicit grants and anonymous denial.
- This is a reusable security-contract fixture, not a live application-schema audit. `supabase/config.toml` deliberately sets `db.migrations.enabled = false` because the repository currently contains 2 migration files while the linked project records 67 applied migrations. Replaying the current repository migrations would not reconstruct the linked database and could give false confidence.
- Do not enable migration replay or claim that every application table is tested until the missing migration history is reconciled into a reviewed, complete baseline and a clean `supabase db reset` succeeds. Then add schema-specific pgTAP tests for the real tables, views and functions.
- CI never connects to the production database and never applies migrations or changes production data.

## 10. Testing and verification

- Add pgTAP tests under `supabase/tests/` for database behavior and run them with the current CLI's documented database-test command (`supabase test db` in current Supabase docs; verify `supabase test --help` for the installed CLI).
- For every exposed table, test grants and RLS allow/deny behavior for `anon`, `authenticated`, owner, non-owner and relevant membership roles.
- Test `SELECT`, `INSERT`, `UPDATE` and `DELETE` independently where those operations are granted. Verify both allowed and denied behavior, including that denied writes leave protected rows unchanged.
- Test `WITH CHECK` against attempts to change ownership, tenant IDs or privileged fields.
- Test views as the actual client roles to prove they do not bypass RLS.
- Test every SECURITY DEFINER function as authorized and unauthorized callers, including execute grants, search path and cross-user access.
- Test constraints, foreign-key delete behavior, uniqueness, nullability, pagination order, idempotency, retries and concurrency-sensitive invariants.
- Run migrations against a clean database and a realistic existing-data fixture. Verify the final schema, grants, policies, functions and generated types.
- Run Supabase security/performance advisors or the current replacement command after database changes. CLI guidance changes: inspect `supabase --help` and the changelog; do not assume a command name from an older version.
- Verify with read-only queries that the expected objects and policies exist after applying migrations. A successful migration command alone is not proof of correct behavior.
- Do not claim database checks passed unless they actually ran against the intended local, branch or remote database.

## 11. Operations, backups and observability

- Define backup and recovery expectations for important data. Periodically verify restore procedures; a backup that has never been restored is unverified.
- Monitor connection usage, pool saturation, slow queries, lock waits, deadlocks, failed jobs, replication lag and storage growth as relevant.
- Alert on failed migrations, failed scheduled jobs and unexpected drops in ingestion volume. Distinguish missing telemetry from a real zero.
- Keep operational metrics in private schemas and avoid storing raw personal content in observability tables.
- Use retention limits for logs and telemetry. Ensure dashboards and exports obey the same access controls as source data.
- Document recovery steps and safe retry behavior for scheduled jobs and external collectors.

## 12. Database change checklist

- [ ] Schema and business invariants are enforced with database constraints.
- [ ] Types, nullability, relationships and delete semantics are intentional.
- [ ] Queries are parameterized, bounded and deterministically ordered.
- [ ] Indexes are justified by query patterns and reviewed with query plans.
- [ ] Grants and RLS are both least-privilege and tested as real client roles.
- [ ] Views, RPCs, triggers and SECURITY DEFINER functions have explicit security review.
- [ ] Migration is forward-only, tested against clean and existing-data states, and safe to deploy.
- [ ] Generated application types match the resulting schema.
- [ ] pgTAP and relevant application integration tests cover allowed and denied behavior.
- [ ] Backup, rollback/recovery, observability and privacy implications are understood.

## Primary references

- [Supabase changelog](https://supabase.com/changelog.md) — check breaking changes before Supabase work.
- [Supabase: Securing your data](https://supabase.com/docs/guides/database/secure-data)
- [Supabase: Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase: Database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase: Testing your database](https://supabase.com/docs/guides/database/testing)
- [Supabase: Database overview and performance guides](https://supabase.com/docs/guides/database/overview)
- [PostgreSQL 18: Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18: Indexes](https://www.postgresql.org/docs/18/indexes.html)
- [PostgreSQL 18: Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18: Row Security Policies](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)
