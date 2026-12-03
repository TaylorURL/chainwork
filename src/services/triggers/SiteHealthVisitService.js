// Visits sites with time limits: each visit, each handshake and the whole sweep have a deadline,
// and the sweep stops early instead of being killed. Certificates are read with Node's TLS.

import { faultOf, urgent } from './SiteHealthTriggerService.js'

/** How long one visit may take. */
export const VISIT_TIMEOUT_MS = 10_000

/** How long one handshake may take. */
export const HANDSHAKE_TIMEOUT_MS = 8_000

/** What the sweep tells a site it is, so an owner reading a log knows who called. */
export const USER_AGENT =
  'Mozilla/5.0 (compatible; chainwork site check; +https://github.com/TaylorURL/chainwork)'

const hostOf = url => {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname
  } catch {
    return null
  }
}

// When a host's certificate expires, read from the TLS handshake, or null (no handshake, or plain
// HTTP). `connect` defaults to Node's `tls.connect`; tests pass their own.
export async function certificateFor(
  host,
  { connect = null, timeout = HANDSHAKE_TIMEOUT_MS } = {}
) {
  const name = hostOf(host)
  if (!name) return null
  const open = connect ?? (await import('node:tls')).connect
  return new Promise(resolve => {
    let settled = false
    const done = answer => {
      if (settled) return
      settled = true
      resolve(answer)
    }
    let socket
    try {
      socket = open({ host: name, port: 443, servername: name, timeout }, () => {
        const cert = socket.getPeerCertificate?.()
        const until = cert?.valid_to ? Date.parse(cert.valid_to) : Number.NaN
        socket.destroy()
        done(
          Number.isFinite(until) ? { expiresAt: new Date(until).toISOString(), host: name } : null
        )
      })
    } catch {
      done(null)
      return
    }
    socket.on('error', () => {
      socket.destroy()
      done(null)
    })
    socket.on('timeout', () => {
      socket.destroy()
      done(null)
    })
  })
}

// One visit: the home page's status and the certificate. Redirects are followed,
// since a site that moved is being looked after.
export async function visit(
  url,
  { fetch: get = fetch, certificate = certificateFor, timeout = VISIT_TIMEOUT_MS } = {}
) {
  const address = /^https?:\/\//i.test(url) ? url : `https://${url}`
  const stop = AbortSignal.timeout(timeout)
  let status = null
  let error = null
  try {
    const answer = await get(address, {
      redirect: 'follow',
      signal: stop,
      headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
    })
    status = answer.status
  } catch (cause) {
    error = String(cause?.message ?? cause).slice(0, 200)
  }
  const cert = address.startsWith('https://') ? await certificate(address) : null
  return { status, error, certificate: cert, url: address }
}

// The source that rechecks sites already on file and files the broken ones. The host passes
// `rows` (`{ id, website }`); `how` goes to `visit`; `budgetMs` limits the whole sweep.
export function siteHealthSource({
  id = 'broken-site',
  source = 'broken-site',
  rows,
  how = {},
  budgetMs = 240_000,
}) {
  if (typeof rows !== 'function') {
    throw new TypeError('siteHealthSource needs `rows`, which answers the sites to re-check')
  }
  return {
    id,
    async find(context = {}) {
      const now = context.now instanceof Date ? context.now : new Date()
      const began = Date.now()
      const found = []
      const sites = (await rows(context)) ?? []
      for (const site of sites) {
        // Stop with one visit's worth of time left, so the run ends on its own instead of being killed.
        if (Date.now() - began > budgetMs - VISIT_TIMEOUT_MS) break
        if (!site?.website) continue
        const seen = await visit(site.website, how)
        const fault = faultOf({ ...seen, now })
        if (!fault) continue
        found.push({
          source,
          // The row's own id, so a site found again next week is the same row.
          ref: String(site.id ?? seen.url),
          payload: {
            website: seen.url,
            status: seen.status,
            fault: fault.fault,
            says: fault.says,
            fault_at: fault.at,
            fault_days: fault.days,
            urgent: urgent(fault),
            checked_at: now.toISOString(),
          },
        })
      }
      return found
    },
  }
}
