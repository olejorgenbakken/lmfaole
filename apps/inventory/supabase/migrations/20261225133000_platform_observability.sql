create schema if not exists app_private;

create table if not exists app_private.observability_sources (
 id uuid primary key default gen_random_uuid(),
 provider text not null check (provider in ('cloudflare','vercel','github')),
 external_account_id text not null,
 display_name text not null,
 status text not null default 'pending' check (status in ('pending','active','degraded','disabled')),
 capabilities jsonb not null default '[]'::jsonb check (jsonb_typeof(capabilities) = 'array'),
 last_success_at timestamptz, last_attempt_at timestamptz, last_error_code text, last_error_at timestamptz,
 metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique (provider, external_account_id)
);

create table if not exists app_private.observability_metric_catalog (
 metric_key text primary key check (metric_key ~ '^[a-z][a-z0-9_.-]{1,127}$'),
 provider text not null check (provider in ('cloudflare','vercel','github','derived')),
 domain text not null, display_name text not null, description text not null, unit text not null default 'count',
 value_type text not null default 'number' check (value_type in ('number','integer','boolean')),
 aggregation text not null default 'sum' check (aggregation in ('sum','avg','min','max','last','rate')),
 preferred_interval text not null default 'hour' check (preferred_interval in ('minute','hour','day')),
 enabled boolean not null default true, required_capability text,
 metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists app_private.observability_collection_runs (
 id uuid primary key default gen_random_uuid(),
 source_id uuid not null references app_private.observability_sources(id) on delete cascade,
 collector text not null, status text not null check (status in ('running','succeeded','partial','failed','skipped')),
 started_at timestamptz not null default now(), finished_at timestamptz, window_start timestamptz, window_end timestamptz,
 metrics_written integer not null default 0 check (metrics_written >= 0),
 records_seen integer not null default 0 check (records_seen >= 0),
 error_code text, error_summary text, request_id text,
 metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object')
);

create table if not exists app_private.observability_metric_samples (
 id bigint generated always as identity primary key,
 source_id uuid not null references app_private.observability_sources(id) on delete cascade,
 collection_run_id uuid references app_private.observability_collection_runs(id) on delete set null,
 metric_key text not null references app_private.observability_metric_catalog(metric_key),
 observed_at timestamptz not null, period_start timestamptz, period_end timestamptz,
 value_numeric numeric not null, dimensions jsonb not null default '{}'::jsonb check (jsonb_typeof(dimensions) = 'object'),
 external_sample_id text, created_at timestamptz not null default now(),
 unique (source_id, metric_key, observed_at, dimensions)
);

create index if not exists observability_samples_metric_time_idx on app_private.observability_metric_samples (metric_key, observed_at desc);
create index if not exists observability_samples_source_time_idx on app_private.observability_metric_samples (source_id, observed_at desc);
create index if not exists observability_runs_source_started_idx on app_private.observability_collection_runs (source_id, started_at desc);
create index if not exists observability_catalog_provider_domain_idx on app_private.observability_metric_catalog (provider, domain, enabled);

alter table app_private.observability_sources enable row level security;
alter table app_private.observability_metric_catalog enable row level security;
alter table app_private.observability_collection_runs enable row level security;
alter table app_private.observability_metric_samples enable row level security;
revoke all on app_private.observability_sources from public, anon, authenticated;
revoke all on app_private.observability_metric_catalog from public, anon, authenticated;
revoke all on app_private.observability_collection_runs from public, anon, authenticated;
revoke all on app_private.observability_metric_samples from public, anon, authenticated;
grant all on app_private.observability_sources to service_role;
grant all on app_private.observability_metric_catalog to service_role;
grant all on app_private.observability_collection_runs to service_role;
grant all on app_private.observability_metric_samples to service_role;
grant usage, select on sequence app_private.observability_metric_samples_id_seq to service_role;

insert into app_private.observability_metric_catalog
(metric_key,provider,domain,display_name,description,unit,aggregation,preferred_interval,required_capability) values
('cloudflare.requests','cloudflare','traffic','Requests','Total HTTP requests','requests','sum','hour','zone_analytics'),
('cloudflare.unique_visitors','cloudflare','traffic','Unique visitors','Unique visitors reported by Cloudflare','visitors','sum','hour','zone_analytics'),
('cloudflare.bandwidth_bytes','cloudflare','traffic','Bandwidth','Bytes served','bytes','sum','hour','zone_analytics'),
('cloudflare.cached_bytes','cloudflare','cache','Cached bytes','Bytes served from cache','bytes','sum','hour','zone_analytics'),
('cloudflare.cache_hit_ratio','cloudflare','cache','Cache hit ratio','Cached requests divided by cacheable requests','ratio','avg','hour','zone_analytics'),
('cloudflare.status_2xx','cloudflare','http','2xx responses','Successful HTTP responses','requests','sum','hour','zone_analytics'),
('cloudflare.status_3xx','cloudflare','http','3xx responses','Redirect HTTP responses','requests','sum','hour','zone_analytics'),
('cloudflare.status_4xx','cloudflare','http','4xx responses','Client error HTTP responses','requests','sum','hour','zone_analytics'),
('cloudflare.status_5xx','cloudflare','http','5xx responses','Server error HTTP responses','requests','sum','hour','zone_analytics'),
('cloudflare.threats','cloudflare','security','Threats','Requests classified as threats','requests','sum','hour','security_analytics'),
('cloudflare.blocked_requests','cloudflare','security','Blocked requests','Requests blocked by security controls','requests','sum','hour','security_analytics'),
('cloudflare.bot_requests','cloudflare','security','Bot requests','Requests classified as bots','requests','sum','hour','security_analytics'),
('cloudflare.worker_invocations','cloudflare','workers','Worker invocations','Worker invocation count','invocations','sum','hour','workers_analytics'),
('cloudflare.worker_errors','cloudflare','workers','Worker errors','Worker uncaught errors','errors','sum','hour','workers_analytics'),
('cloudflare.worker_cpu_ms','cloudflare','workers','Worker CPU time','Worker CPU time','ms','sum','hour','workers_analytics'),
('vercel.pageviews','vercel','traffic','Page views','Vercel Web Analytics page views','views','sum','hour','web_analytics'),
('vercel.visitors','vercel','traffic','Visitors','Vercel Web Analytics visitors','visitors','sum','hour','web_analytics'),
('vercel.deployments','vercel','deployments','Deployments','Deployment count','deployments','sum','day','deployments'),
('vercel.deployment_failures','vercel','deployments','Deployment failures','Deployments ending in ERROR','deployments','sum','day','deployments'),
('vercel.build_duration_ms','vercel','deployments','Build duration','Deployment build duration','ms','avg','day','deployment_details'),
('vercel.runtime_errors','vercel','runtime','Runtime errors','Runtime error log records','errors','sum','hour','runtime_logs'),
('vercel.runtime_warnings','vercel','runtime','Runtime warnings','Runtime warning log records','warnings','sum','hour','runtime_logs'),
('vercel.function_invocations','vercel','functions','Function invocations','Function invocation count where exposed','invocations','sum','hour','function_usage'),
('vercel.function_duration_ms','vercel','functions','Function duration','Function execution duration','ms','avg','hour','function_usage'),
('vercel.lcp_ms','vercel','web_vitals','Largest Contentful Paint','LCP field metric','ms','avg','day','speed_insights'),
('vercel.inp_ms','vercel','web_vitals','Interaction to Next Paint','INP field metric','ms','avg','day','speed_insights'),
('vercel.cls','vercel','web_vitals','Cumulative Layout Shift','CLS field metric','score','avg','day','speed_insights'),
('vercel.fcp_ms','vercel','web_vitals','First Contentful Paint','FCP field metric','ms','avg','day','speed_insights'),
('vercel.ttfb_ms','vercel','web_vitals','Time to First Byte','TTFB field metric','ms','avg','day','speed_insights'),
('vercel.ai_requests','vercel','ai_gateway','AI Gateway requests','AI Gateway request count','requests','sum','hour','ai_gateway'),
('vercel.ai_cost_usd','vercel','ai_gateway','AI Gateway cost','Billed AI Gateway spend','USD','sum','day','ai_gateway'),
('vercel.ai_input_tokens','vercel','ai_gateway','AI input tokens','Input tokens','tokens','sum','hour','ai_gateway'),
('vercel.ai_output_tokens','vercel','ai_gateway','AI output tokens','Output tokens','tokens','sum','hour','ai_gateway'),
('github.commits','github','activity','Commits','Commit count','commits','sum','day','repository'),
('github.pull_requests_opened','github','delivery','Pull requests opened','PRs opened','pull_requests','sum','day','pull_requests'),
('github.pull_requests_merged','github','delivery','Pull requests merged','PRs merged','pull_requests','sum','day','pull_requests'),
('github.pull_requests_closed_unmerged','github','delivery','Pull requests closed unmerged','PRs closed without merge','pull_requests','sum','day','pull_requests'),
('github.issues_opened','github','planning','Issues opened','Issues opened','issues','sum','day','issues'),
('github.issues_closed','github','planning','Issues closed','Issues closed','issues','sum','day','issues'),
('github.workflow_runs','github','ci','Workflow runs','GitHub Actions workflow runs','runs','sum','day','actions'),
('github.workflow_failures','github','ci','Workflow failures','Failed GitHub Actions workflow runs','runs','sum','day','actions'),
('github.workflow_duration_ms','github','ci','Workflow duration','Workflow execution duration','ms','avg','day','actions'),
('github.deployments','github','delivery','Deployments','GitHub deployment records','deployments','sum','day','deployments'),
('github.code_scanning_alerts','github','security','Code scanning alerts','Open code scanning alerts','alerts','last','day','code_scanning'),
('github.dependabot_alerts','github','security','Dependabot alerts','Open Dependabot alerts','alerts','last','day','dependabot'),
('github.secret_scanning_alerts','github','security','Secret scanning alerts','Open secret scanning alerts','alerts','last','day','secret_scanning'),
('github.review_time_ms','github','quality','Review time','Time from PR ready to first review','ms','avg','day','pull_request_reviews')
on conflict (metric_key) do update set display_name=excluded.display_name, description=excluded.description,
 unit=excluded.unit, aggregation=excluded.aggregation, preferred_interval=excluded.preferred_interval,
 required_capability=excluded.required_capability, updated_at=now();
