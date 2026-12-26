# RPC contract (pinned 2026-12-25)

- `dashboard_overview()` → accounts, subscriptions, games, streaming,
  competitions, exceptions, recent_activity. Authenticated, owner email guard.
- `review_gmail_queue(p_status, p_search, p_limit, p_offset)` → inbox_id,
  sender, subject, received_at, classification, confidence, rationale,
  decision, approved_type, total_count, has_more.
- `decide_gmail_review(p_inbox_id, p_decision, p_approved_type, p_note)`.

Changing a signature requires a migration + updating this file + frontend
types in the same PR.
