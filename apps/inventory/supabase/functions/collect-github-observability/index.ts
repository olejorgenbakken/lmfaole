import postgres from 'npm:postgres@3.4.7'
const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://inventory.lmfaole.party',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-observability-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
const required = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`missing_${name.toLowerCase()}`)
  return value
}
type GitHubItem = Record<string, unknown>
type Metric = {
  key: string
  value: number
  observedAt: string
  dimensions?: Record<string, string>
}
async function githubGet<T>(url: URL, token: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })
  if (!response.ok) {
    const code = response.status === 403 ? 'github_forbidden_or_rate_limited' : `github_http_${response.status}`
    throw new Error(code)
  }
  return (await response.json()) as T
}

type PageResult = { items: GitHubItem[]; truncated: boolean }

async function githubPages(path: string, token: string): Promise<PageResult> {
  const items: GitHubItem[] = []
  let truncated = false
  for (let page = 1; page <= 10; page++) {
    const url = new URL(`https://api.github.com/repos/${path}`)
    url.searchParams.set('per_page', '100')
    url.searchParams.set('page', String(page))
    const pageItems = await githubGet<GitHubItem[]>(url, token)
    if (!Array.isArray(pageItems)) throw new Error('github_invalid_response')
    items.push(...pageItems)
    if (pageItems.length < 100) break
    if (page === 10) truncated = true
  }
  return { items, truncated }
}

async function githubWorkflowRuns(repo: string, token: string, since: Date): Promise<PageResult> {
  const items: GitHubItem[] = []
  let totalCount: number | null = null
  let truncated = false
  for (let page = 1; page <= 10; page++) {
    const url = new URL(`https://api.github.com/repos/${repo}/actions/runs`)
    url.searchParams.set('created', `>=${since.toISOString()}`)
    url.searchParams.set('per_page', '100')
    url.searchParams.set('page', String(page))
    const response = await githubGet<{
      total_count?: number
      workflow_runs?: GitHubItem[]
    }>(url, token)
    if (!Array.isArray(response.workflow_runs)) {
      throw new Error('github_invalid_response')
    }
    totalCount = typeof response.total_count === 'number' ? response.total_count : totalCount
    items.push(...response.workflow_runs)
    if (response.workflow_runs.length < 100 || items.length >= (totalCount ?? Number.POSITIVE_INFINITY)) {
      break
    }
    if (page === 10) truncated = true
  }
  if (totalCount !== null && items.length < totalCount) truncated = true
  return { items, truncated }
}

async function collect(repo: string, token: string, since: Date, until: Date): Promise<{ metrics: Metric[]; warnings: string[]; recordsSeen: number }> {
  const metrics: Metric[] = []
  const warnings: string[] = []
  const base = repo.replace(/^\/+|\/+$/g, '')
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(base)) {
    throw new Error('invalid_repository')
  }
  const queryWindow = `?since=${encodeURIComponent(since.toISOString())}&until=${encodeURIComponent(until.toISOString())}`
  const [commitPage, pullPage, issuePage, workflowPage] = await Promise.all([
    githubPages(`${base}/commits${queryWindow}`, token),
    githubPages(`${base}/pulls?state=all&sort=updated&direction=desc`, token),
    githubPages(`${base}/issues?state=all&sort=updated&direction=desc`, token),
    githubWorkflowRuns(base, token, since).catch((error) => {
      warnings.push(error instanceof Error ? error.message : 'github_actions_unavailable')
      return null
    }),
  ])
  const { items: commits } = commitPage
  const { items: pulls } = pullPage
  const { items: issues } = issuePage
  const workflowRuns = workflowPage?.items ?? []
  if (commitPage.truncated) warnings.push('github_commits_pagination_limit_reached')
  if (pullPage.truncated) warnings.push('github_pull_requests_pagination_limit_reached')
  if (issuePage.truncated) warnings.push('github_issues_pagination_limit_reached')
  if (workflowPage?.truncated) warnings.push('github_actions_pagination_limit_reached')
  const inWindow = (value: unknown) => typeof value === 'string' && Date.parse(value) >= since.getTime() && Date.parse(value) <= until.getTime()
  const sample = (key: string, value: number) =>
    metrics.push({
      key,
      value,
      observedAt: until.toISOString(),
      dimensions: { window: '7d' },
    })
  sample('github.commits', commits.length)
  const pullOpened = pulls.filter((item) => inWindow(item.created_at))
  sample('github.pull_requests_opened', pullOpened.length)
  sample('github.pull_requests_merged', pulls.filter((item) => inWindow(item.merged_at)).length)
  sample('github.pull_requests_closed_unmerged', pulls.filter((item) => item.state === 'closed' && !item.merged_at && inWindow(item.closed_at)).length)
  const repositoryIssues = issues.filter((item) => !item.pull_request)
  sample('github.issues_opened', repositoryIssues.filter((item) => inWindow(item.created_at)).length)
  sample('github.issues_closed', repositoryIssues.filter((item) => inWindow(item.closed_at)).length)
  if (workflowPage !== null) {
    sample('github.workflow_runs', workflowRuns.length)
    sample(
      'github.workflow_failures',
      workflowRuns.filter((run) => run.status === 'completed' && ['failure', 'timed_out', 'action_required'].includes(String(run.conclusion))).length,
    )
    const durations = workflowRuns.flatMap((run) => {
      if (run.status !== 'completed') return []
      const start = Date.parse(String(run.run_started_at ?? ''))
      const end = Date.parse(String(run.updated_at ?? ''))
      return Number.isFinite(start) && Number.isFinite(end) && end >= start ? [end - start] : []
    })
    if (durations.length) {
      sample('github.workflow_duration_ms', durations.reduce((a, b) => a + b, 0) / durations.length)
    }
  }

  return {
    metrics,
    warnings,
    recordsSeen: commits.length + pulls.length + repositoryIssues.length + workflowRuns.length,
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405)
  }

  const expected = required('OBSERVABILITY_INGESTION_SECRET')
  if (request.headers.get('x-observability-secret') !== expected) {
    return json({ error: 'unauthorized' }, 401)
  }

  const databaseUrl = required('SUPABASE_DB_URL')
  const githubToken = required('GITHUB_TOKEN')
  const repo = required('GITHUB_REPOSITORY')
  const sql = postgres(databaseUrl, {
    max: 1,
    prepare: false,
    idle_timeout: 5,
  })
  const until = new Date()
  const since = new Date(until.getTime() - 7 * 24 * 60 * 60 * 1000)
  let runId: string | null = null
  let sourceId: string | null = null
  try {
    const sourceRows = await sql`
      insert into app_private.observability_sources (
        provider, external_account_id, display_name, status, capabilities
      )
      values ('github', ${repo}, ${repo}, 'active', '["repository","commits","pull_requests","issues","actions"]'::jsonb)
      on conflict (provider, external_account_id) do update
        set display_name = excluded.display_name, status = 'active', updated_at = now()
      returning id
    `
    sourceId = String(sourceRows[0].id)
    const runRows = await sql`
      insert into app_private.observability_collection_runs (
        source_id, collector, status, window_start, window_end
      )
      values (${sourceId}, 'github', 'running', ${since.toISOString()}, ${until.toISOString()})
      returning id
    `
    runId = String(runRows[0].id)
    const result = await collect(repo, githubToken, since, until)
    for (const metric of result.metrics) {
      await sql`
        insert into app_private.observability_metric_samples
          (
            source_id, collection_run_id, metric_key, observed_at,
            period_start, period_end, value_numeric, dimensions
          )
        values
          (
            ${sourceId}, ${runId}, ${metric.key}, ${metric.observedAt},
            ${since.toISOString()}, ${until.toISOString()}, ${metric.value},
            ${JSON.stringify(metric.dimensions ?? {})}::text::jsonb
          )
        on conflict (source_id, metric_key, observed_at, dimensions) do update
          set collection_run_id = excluded.collection_run_id, period_start = excluded.period_start,
              period_end = excluded.period_end, value_numeric = excluded.value_numeric
      `
    }

    const status = result.warnings.length ? 'partial' : 'succeeded'
    await sql`
      update app_private.observability_collection_runs
      set status = ${status}, finished_at = now(), metrics_written = ${result.metrics.length},
          records_seen = ${result.recordsSeen},
          error_code = case when ${result.warnings.length > 0} then 'partial_provider_data' else null end,
          error_summary = ${result.warnings.length ? result.warnings.join(', ').slice(0, 500) : null}
      where id = ${runId}
    `
    if (status === 'succeeded') {
      await sql`
        update app_private.observability_sources
        set last_success_at = now(), last_attempt_at = now(),
            last_error_code = null, last_error_at = null
        where id = ${sourceId}
      `
    } else {
      await sql`
        update app_private.observability_sources
        set last_attempt_at = now(), last_error_code = 'partial_provider_data',
            last_error_at = now()
        where id = ${sourceId}
      `
    }
    return json({
      status,
      repository: repo,
      metrics_written: result.metrics.length,
      warnings: result.warnings,
    })
  } catch (error) {
    const code = error instanceof Error ? error.message : 'collector_failed'
    if (runId) {
      await sql`
        update app_private.observability_collection_runs
        set status = 'failed', finished_at = now(),
            error_code = ${code.slice(0, 100)},
            error_summary = 'Collection failed; inspect function logs using request id.'
        where id = ${runId}
      `.catch(() => undefined)
    }
    if (sourceId) {
      await sql`
        update app_private.observability_sources
        set status = 'degraded', last_attempt_at = now(),
            last_error_code = ${code.slice(0, 100)}, last_error_at = now()
        where id = ${sourceId}
      `.catch(() => undefined)
    }
    return json({ error: code }, 502)
  } finally {
    await sql.end({ timeout: 2 })
  }
})
