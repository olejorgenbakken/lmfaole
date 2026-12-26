# GitHub observability collector

The first provider adapter is a manually invoked Supabase Edge Function at
`supabase/functions/collect-github-observability/index.ts`.

## Secrets

Set these in Supabase Edge Function secrets (never in Git or browser variables):

- `GITHUB_TOKEN`: fine-grained GitHub token with read-only access to the target repository:
  - Metadata: read
  - Contents: read (commit listing)
  - Pull requests: read
  - Issues: read
  - Actions: read
- `GITHUB_REPOSITORY`: `owner/repository`.
- `OBSERVABILITY_INGESTION_SECRET`: high-entropy random value used in the `x-observability-secret` request header.

The Edge Function uses Supabase's injected `SUPABASE_DB_URL` to write directly to
`app_private`. It does not expose the private schema through the Data API. Database
credentials remain in the Edge Function environment.

## Deployment and first run

1. Merge and apply the observability schema migration after review.
2. Add the three secrets above in Supabase Dashboard → Edge Functions → Secrets.
3. Deploy `collect-github-observability` with JWT verification enabled. The function
   additionally checks `x-observability-secret`; keep this value private.
4. Invoke it manually with an empty JSON POST body and the secret header.
5. Confirm a successful/partial row in `app_private.observability_collection_runs`
   and samples in `app_private.observability_metric_samples`.

No schedule is created by this implementation. Run manually first and inspect provider
coverage, rate-limit behavior and data quality before scheduling.

## Current coverage and limitations

- Seven-day rolling window; repeated runs upsert the same metric/time/dimensions sample.
- Commits, pull requests opened/merged/closed-unmerged, issues opened/closed,
  Actions workflow runs/failures and average workflow duration.
- Actions permission failures are recorded as partial collection, not zero activity.
- Other provider errors fail the run. Raw commit messages, issue bodies, PR titles,
  workflow logs and user content are never persisted.
- API pagination is bounded to ten pages (up to 1,000 records per endpoint) to avoid
  unbounded execution and rate consumption. Values are counts within the fetched window,
  so repositories exceeding that bound need a cursor-based incremental collector.
- Security alert counts, deployments and review-time distributions are not yet collected.
- GitHub API responses may omit or restrict data depending on token permissions and
  repository visibility. The collector does not infer missing metrics as zero.
