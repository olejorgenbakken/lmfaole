# Architecture

One doc for backend contracts and platform direction. Core values and
security boundaries live in `AGENTS.md`; this file is the detail.

# Ambient computing

Core value: most things happen in the background; the user sees a dashboard and only handles exceptions.

## Dashboard RPC (live in Supabase)

`dashboard_overview()` — SECURITY DEFINER, fixed search_path, EXECUTE only authenticated, requires auth email allowlist (a configured account allowlist), returns one row:
accounts, subscriptions, games, streaming, competitions, exceptions (bigint counts), recent_activity (jsonb [{label, at}]). Counts are aggregated server-side in Supabase; exceptions count unresolved rows in the Gmail review queue. The queue excludes messages classified as `other`, which are marked processed automatically. Recent activity comes from sync_runs. Created and verified 2026-12-25: anon and non-allowlisted authenticated blocked. Frontend only renders.

## Automation thresholds

≥0.9 auto-apply · 0.6–0.9 auto-apply + activity log/undo · <0.6/conflict/irreversible → exceptions. Gmail's `other` classification is a terminal irrelevant outcome, not a low-confidence exception; ambiguous and potentially consequential candidates remain reviewable.

# Data processing: Supabase first

Core rule (Ole): most data processing happens in Supabase, not in the frontend. Frontend = thin render + interaction; UI state only.

| Concern                                                | Where                                                          |
| ------------------------------------------------------ | -------------------------------------------------------------- |
| Aggregation/counts, classification, dedupe, enrichment | Postgres RPC/views, Edge Functions, pg_cron                    |
| Filtering, search, sorting, pagination                 | RPC parameters (`p_status`, `p_search`, `p_limit`, `p_offset`) |
| Validation/business rules, decision log, audit         | RPC (`decide_gmail_review`)                                   |
| Dashboard counts + recent activity                     | `dashboard_overview()` RPC                                     |
| Rendering, tab/dialog/form state, current page         | React                                                          |
| Locale formatting of a single value                    | React (presentation only)                                      |

## Current contracts

- `review_gmail_queue(p_status, p_search, p_limit, p_offset)` — server filters/searches/sorts (newest first) and paginates and returns `total_count`/`has_more`; frontend sends intent, renders rows. The underlying `app_private.gmail_review_queue` excludes terminal `other` classifications and retains unclassified or potentially relevant messages.
- `decide_gmail_review(p_inbox_id, p_decision, p_approved_type, p_note)` — server validates and writes only the decision log.
- `dashboard_overview()` — server aggregates counts and recent activity; exceptions count unresolved review-queue rows, not every low-confidence classification.

## Next server-side shaping (when RPCs are next touched)

Add display-ready `received_label`/`confidence_percent` columns, so the client needs no counting or derivation at all. Until then the client only formats single values for display and never aggregates fetched rows.

# AI platform direction

Status: architecture guidance only. No model provider, API route, or AI runtime is currently configured by this document.

## Current application boundary

The application is a React 19 + TypeScript + Vite browser client backed by Supabase Auth and narrowly scoped RPCs. It does not currently have a trusted server-side runtime for model calls. Do not call an LLM directly from the browser.

## Recommended target architecture

1. **UI:** React client sends a narrowly scoped task request to an authenticated server endpoint.
2. **Identity and authorization:** Server validates the Supabase access token, resolves the user, and independently enforces account and resource permissions. Never trust a user ID or allowlist claim supplied in the request body.
3. **AI orchestration:** Server uses Vercel AI SDK with Vercel AI Gateway for provider routing, model selection, observability, and spend controls.
4. **Structured output:** Validate model input and output against runtime schemas. Reject malformed or out-of-policy results.
5. **Tools:** Expose narrowly scoped read tools. Keep writes behind deterministic application services and explicit user confirmation.
6. **Persistence:** Store only necessary task metadata, evaluation results, and audit events. Avoid retaining raw prompts or sensitive content by default.
7. **Evaluation and operations:** Maintain representative eval cases, latency/error telemetry, token/cost budgets, rate limits, and trace IDs.

## Non-negotiable controls

- No provider secrets, service-role keys, refresh tokens, or privileged credentials in Vite-exposed variables.
- No direct browser access to app_private.
- No AI authority to change authorization, account allowlists, or database grants.
- No Gmail message bodies or attachments sent to an AI provider without explicit authorization and a documented data-flow review.
- AI suggestions must be distinguishable from verified facts. Show evidence and uncertainty where applicable.
- Consequential actions require a preview and explicit confirmation.
- Provide a deterministic fallback for critical workflows.

## First suitable AI feature

Start with a read-only assistant over explicitly approved metadata, such as explaining why an item was classified or helping prioritize a review queue. Do not begin with autonomous inbox actions.

## Implementation gate

Before enabling AI:

- Select and configure a trusted server runtime.
- Confirm authentication and per-user authorization at the server boundary.
- Read current Vercel AI SDK and AI Gateway documentation.
- Define data minimization, provider retention, and privacy requirements.
- Add schema validation, rate limits, spend limits, and observability.
- Build an eval set with normal, ambiguous, adversarial, malformed, and refusal examples.
- Verify the complete browser → server → model → validated response flow.

# Platform observability

See [PLATFORM-OBSERVABILITY.md](PLATFORM-OBSERVABILITY.md) for the provider-neutral backend ingestion architecture, metric catalogue, security boundaries and rollout plan. Metric samples and collection state are stored only in app_private; provider credentials belong in Edge Function secrets. The frontend remains a thin consumer and no dashboard is part of the initial ingestion phase.
