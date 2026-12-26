-- Weekly data-quality / sync-observability checks. Report only deviations.
-- Duplicate accounts (known left-alone pairs excluded by review, not here)
select platform, account_email, count(*) from public.accounts
where account_email is not null group by 1,2 having count(*) > 1;
-- Active accounts missing login methods or profile URL
select platform, account_email from public.accounts
where status = 'active' and (login_methods is null or profile_url is null);
-- Sync sources enabled but stale or erroring
select provider, status, error, updated_at from app_private.google_sync_state
where status not in ('disabled') and (error is not null or updated_at < now() - interval '6 hours');
-- Review queue size (exceptions should trend to zero)
select count(*) from app_private.gmail_review_queue where decision is null;
