# Deterministic rules

Rule in skill + machine check. A rule without a check is a suggestion.

| Area | Rule | Enforced by |
| --- | --- | --- |
| UI slop | No decorative shadow/pill/animation/badge/nested card | `check:ui`, audit budgets |
| Typography | Type-scale tokens, balance/pretty, 65ch, tabular numbers | `check:ui`, Playwright computed style |
| Copy | No exclamation/filler, visible-word budget per screen | `check-deterministic`, audit spec |
| Tokens | No arbitrary Tailwind values in screens | `check-deterministic` |
| Spacing | Scale only | `check:ui` |
| Bundle | JS ≤160kB gzip, CSS ≤12kB gzip | `check-deterministic` after build |
| Migrations | Timestamp name, RLS on new tables, definer needs search_path + guard/revoke | `check-deterministic` |
| Headers | CSP/nosniff/referrer/permissions in vercel.json | `check-deterministic` |
| Forms/states | Label+autocomplete, loading/empty/error audited | Playwright audit spec |
| RPC contract | Signatures pinned in `docs/RPC-CONTRACT.md`; update with migration | PR review + migration lint |
| Data quality | Duplicate/incomplete-account queries in `supabase/queries/data-quality.sql`, run weekly, report only deviations | Scheduled check |
| Sync | Source stale >6h or repeated error is an exception, not a dashboard tile | `data-quality.sql` sync section |
| Backup | Weekly backup must restore into a scratch schema check | Backup cron verification step |
| Dependencies | Dependabot auto-merge patch/minor, major manual, audit high blocks | GitHub + CI |
