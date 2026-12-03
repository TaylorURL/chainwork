// fetch with a deadline, so a stalled request can't hold a serverless function open until it's killed.

/** How long a request is given when the caller names no ceiling of its own. */
const DEFAULT_TIMEOUT_MS = 10_000

/** `fetch` with a deadline; rejects with a TimeoutError when it passes. */
export function timedFetch(input, init = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) })
}
