# Platform observability data collection

Backend-first ingestion layer. No dashboard is included in this phase.

## Provider scope

| Provider | Domains | Candidate metrics |
| --- | --- | --- |
| Cloudflare | Traffic, HTTP, cache, security, bots, Workers | Requests, visitors, bytes, cache hit ratio, status classes, threats, blocks, bot traffic, Worker invocations/errors/CPU |
| Vercel | Web Analytics, Speed Insights, deployments, runtime/functions, AI Gateway | Page views, visitors, LCP/INP/CLS/FCP/TTFB, deployment counts/failures/build duration, runtime errors/warnings, function usage/duration, AI requests/tokens/cost |
| GitHub | Repository, pull requests, issues, Actions, deployments, security | Commits, PR lifecycle, issues, workflow runs/failures/duration, deployments, review latency, code scanning, Dependabot and secret-scanning alert counts |

This is a capability catalogue, not a guarantee that every metric is available on every plan. Discover and persist actual capabilities. Unsupported metrics remain catalogued but are not represented as collected. Provider retention, sampling, aggregation, plan limits, API permissions and endpoint availability apply.

## Storage model

All data lives in app_private:
- observability_sources: provider account/project/repository identity, status and capability discovery (never credentials).
- observability_metric_catalog: typed metric definitions and required capability.
- observability_collection_runs: auditable collection windows, counts and sanitized errors.
- observability_metric_samples: append-only numeric samples, dimensions and time windows; idempotent unique key prevents duplicate imports.

Tables have RLS enabled and no grants for anon or authenticated. Only service_role may access. Do not expose raw provider payloads, request headers, user identifiers, IP addresses, prompts, or secrets in samples.

## Ingestion design

1. Supabase Edge Functions are the trusted collector runtime.
2. Store provider credentials only as Edge Function secrets (Cloudflare API token, Vercel access token, GitHub App installation token/PAT with least privilege). Never commit them or store them in ordinary database rows.
3. Each provider adapter discovers account/project/repository IDs and API capabilities before collection.
4. Fetch bounded time windows with pagination, rate-limit handling, retries with exponential backoff and jitter, and per-provider request budgets.
5. Normalize responses to catalogued metrics; preserve dimensions only when aggregate and privacy-safe (zone/project/repository, environment, status class). Never persist request-level event logs as metric samples.
6. Upsert by source_id, metric_key, observed_at, dimensions; record run status, time window and sanitized error code.
7. Schedule incremental collection with Supabase Cron. Use overlapping windows plus idempotency to tolerate late-arriving aggregates. Backfill only within provider retention limits.
8. Add derived metrics (error rates, cache ratios, deployment success rate, lead time) in SQL views/materialized aggregates, not in the browser.

## Provider implementation notes

### Cloudflare
Use GraphQL Analytics for zone-level HTTP traffic and Workers analytics where enabled; use REST for account/zone inventory and security aggregates available to token/plan. API token should be read-only and scoped to exact account and zones. Cloudflare datasets and fields differ by product and plan.

### Vercel
Use Vercel APIs for projects, deployments and supported usage/analytics endpoints. Web Analytics and Speed Insights are separate project capabilities and may have plan/usage implications. Runtime logs, function usage and Speed Insights have plan-specific retention and availability. Do not enable billable or usage-metered features automatically; verify plan and settings first.

### GitHub
Use GitHub REST/GraphQL for repository activity, pull requests/reviews, issues, Actions runs and security alert counts. Use read-only permissions, repository-scoped where possible. Derive cycle/review time from event timestamps and document definitions.

## Operational rules

- Collection is read-only against providers.
- No automatic production deployment or provider-setting changes from collectors.
- No credentials in Git, client bundles, logs, sample dimensions, or error messages.
- Persist aggregate metrics only; avoid personal identifiers and high-cardinality dimensions.
- Respect API rate limits and plan quotas; collect daily where hourly data is unavailable.
- Record last-success, last-attempt, error code, duration and rows written per source.
- Keep provider timestamps and UTC windows; never infer zero when data is missing.
- Configure retention and rollups after observing real volume and provider limits.

## Rollout sequence

1. Apply the database migration and verify private-schema grants/RLS.
2. Configure provider secrets with least privilege.
3. Implement and test one adapter at a time; first GitHub Actions/repository metrics, then Vercel, then Cloudflare analytics.
4. Add cron schedules only after successful manual collection and API quota review.
5. Build dashboard queries only after real samples and coverage gaps are known.
