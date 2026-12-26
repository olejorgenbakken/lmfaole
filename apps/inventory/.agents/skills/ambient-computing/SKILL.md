---
name: ambient-computing
description: Dashboard-first, background-first product design. Use when designing any feature, automation, notification or approval flow, to automate by default and surface only exceptions.
---

# Ambient computing — core value

The app works in the background so Ole doesn't have to. Manual approval is the exception, never the workflow.

## Rules

- Dashboard first: home is status/overview (counts, recent background activity, exceptions), not a task queue.
- Background by default: sync, classification, enrichment, dedupe and updates run server-side/scheduled, idempotently, with provenance and audit log.
- Confidence thresholds: high confidence (≥0.9, deterministic source) auto-apply; medium (0.6–0.9) auto-apply with visible activity log + undo; low (<0.6), conflicting, irreversible or consequential (delete, pay, send, share) → exceptions queue.
- No interruption by default: no badges/prompts for routine success. Notify only exceptions, failures, deadlines.
- Exceptions UI: one-tap approve/reject/defer, context in one glance, batch where safe. Empty exceptions = success state.
- Every automation: dry-run/bounded first, metadata-only where possible, cursor after writes, rollback/undo path, verified counts.
- Never auto-create from untrusted content without threshold + provenance; never expose secrets client-side; RPC allowlist only.

## Check before shipping

Would this work if Ole never opened the app for a month? If not, move it to background. Does the UI ask him something the system could decide? Remove the question.
