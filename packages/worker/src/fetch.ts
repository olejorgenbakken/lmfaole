/** fetch for a job's run: the type the sync code takes (so a test can hand it `fakeFetch`), and the global fetch made safe to pass around, with a
 *  User-Agent, a timeout and retries when asked for. Pure apart from the fetch itself. */

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export interface FetchOptions {
  /** Sent where the request has no User-Agent of its own: a polite one names the site (`catalog (+https://lmfaole.party)`). */
  userAgent?: string
  /** Milliseconds before a request is given up (an `AbortSignal.timeout`, alongside the request's own signal). */
  timeout?: number
  /** Further tries of a GET or HEAD that failed on the network, timed out or was answered 429 or 5xx. Each try is a call the run makes. */
  retries?: number
  /** The wait before the first retry, doubled for each one after, or the answer's `Retry-After` when that is shorter than a minute. 500 ms by default. */
  backoff?: number
  /** The fetch to wrap; the global one by default. */
  fetch?: typeof fetch
  /** How to wait; `setTimeout` by default (the tests make it instant). */
  sleep?: (ms: number) => Promise<void>
}

const RETRY_STATUS = (status: number): boolean => status === 429 || status >= 500

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/** The request's own signal and the timeout's as one, or none where there is neither. */
function signalOf(own: AbortSignal | null | undefined, timeout: number | undefined): AbortSignal | undefined {
  const signals = [own, timeout === undefined ? undefined : AbortSignal.timeout(timeout)].filter((s): s is AbortSignal => s !== null && s !== undefined)
  return signals.length > 0 ? AbortSignal.any(signals) : undefined
}

/** The wait before the next try: the answer's `Retry-After` when that is shorter than a minute, else the backoff doubled for each try so far. */
function waitBefore(retryAfter: string | null, backoff: number, attempt: number): number {
  const after = Number(retryAfter)
  return after > 0 && after < 60 ? after * 1000 : backoff * 2 ** (attempt - 1)
}

/** The headers the request is sent with (a User-Agent added where it has none) and its method. */
function prepare(input: string | URL | Request, init: RequestInit | undefined, userAgent: string | undefined): { headers: Headers; method: string } {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  if (userAgent !== undefined && !headers.has("user-agent")) headers.set("user-agent", userAgent)
  return { headers, method: (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase() }
}

/** One try: the answer to return, or what it said of when to try again (nothing, where it failed on the network). The last try's failure is thrown. */
async function once(
  send: () => Promise<Response>,
  last: boolean,
  own: AbortSignal | null | undefined,
): Promise<{ response: Response } | { retryAfter: string | null }> {
  try {
    const response = await send()
    if (last || !RETRY_STATUS(response.status)) return { response }
    return { retryAfter: response.headers.get("retry-after") }
  } catch (error) {
    if (last || own?.aborted === true) throw error
    return { retryAfter: null }
  }
}

/**
 * The global fetch as a function of its own, so a sync can be handed it (or a test's fake) and call it as `options.fetch(…)`.
 * Without options it is only that.
 */
export function jobFetch(options: FetchOptions = {}): (input: string | URL | Request, init?: RequestInit) => Promise<Response> {
  const { userAgent, timeout, retries = 0, backoff = 500, sleep = wait } = options
  const inner = options.fetch ?? ((input: string | URL | Request, init?: RequestInit) => fetch(input, init))
  if (userAgent === undefined && timeout === undefined && retries === 0) return (input, init) => inner(input, init)
  return async (input, init) => {
    const { headers, method } = prepare(input, init, userAgent)
    const tries = method === "GET" || method === "HEAD" ? retries + 1 : 1
    for (let attempt = 1; ; attempt++) {
      const request: RequestInit = { ...init, headers }
      const signal = signalOf(init?.signal, timeout)
      if (signal !== undefined) request.signal = signal
      const answer = await once(() => inner(input, request), attempt >= tries, init?.signal)
      if ("response" in answer) return answer.response
      await sleep(waitBefore(answer.retryAfter, backoff, attempt))
    }
  }
}

/** Deprecated: the Worker name, kept while anything still imports it; new code says `jobFetch`. */
export const workerFetch = jobFetch
