// Judges what is wrong with a site from one visit: an expired certificate, an erroring home page,
// a domain about to lapse. Redirects, slow answers and bot refusals are never faults.

/** How close to expiry a certificate has to be before it is worth a letter. */
export const CERT_WARNS_WITHIN_DAYS = 14

/** How close to expiry a domain has to be before it is worth a letter. */
export const DOMAIN_WARNS_WITHIN_DAYS = 60

/** The faults, in the order they are reported when a site has more than one. */
export const FAULTS = Object.freeze([
  'certificate-expired',
  'certificate-expiring',
  'server-error',
  'not-found',
  'unreachable',
  'domain-expiring',
])

const DAY_MS = 24 * 60 * 60 * 1000

const instantOf = value => {
  const at = value instanceof Date ? value.getTime() : Date.parse(value ?? '')
  return Number.isFinite(at) ? at : null
}

const daysBetween = (from, to) => Math.floor((to - from) / DAY_MS)

// Status codes a bot check sends to anything that isn't a browser. Never a fault: calling a
// working site broken is the worst letter this chain could send.
const REFUSES_ROBOTS = new Set([401, 403, 405, 406, 429])

// What is wrong with one site, or null. `status` is null when nothing answered; `certificate`
// is null on plain HTTP, which is not a fault.
export function faultOf({ status, error = null, certificate = null, domainExpiresAt = null, now }) {
  const at = instantOf(now)
  if (at === null) throw new TypeError('faultOf needs the moment it is being asked about')

  const certAt = instantOf(certificate?.expiresAt)
  if (certAt !== null) {
    if (certAt <= at) {
      return {
        fault: 'certificate-expired',
        says: `the security certificate expired ${daysBetween(certAt, at)} days ago`,
        at: new Date(certAt).toISOString(),
        days: -daysBetween(certAt, at),
      }
    }
    const left = daysBetween(at, certAt)
    if (left <= CERT_WARNS_WITHIN_DAYS) {
      return {
        fault: 'certificate-expiring',
        says: `the security certificate expires in ${left} days`,
        at: new Date(certAt).toISOString(),
        days: left,
      }
    }
  }

  if (status === null) {
    return {
      fault: 'unreachable',
      says: error ? `the site did not answer: ${error}` : 'the site did not answer',
      at: null,
      days: null,
    }
  }
  if (REFUSES_ROBOTS.has(status)) return null
  if (status >= 500) {
    return {
      fault: 'server-error',
      says: `the home page answers ${status}`,
      at: null,
      days: null,
    }
  }
  if (status === 404 || status === 410) {
    return {
      fault: 'not-found',
      says: `the home page answers ${status}`,
      at: null,
      days: null,
    }
  }

  const domainAt = instantOf(domainExpiresAt)
  if (domainAt !== null && domainAt > at) {
    const left = daysBetween(at, domainAt)
    if (left <= DOMAIN_WARNS_WITHIN_DAYS) {
      return {
        fault: 'domain-expiring',
        says: `the domain name lapses in ${left} days`,
        at: new Date(domainAt).toISOString(),
        days: left,
      }
    }
  }

  return null
}

// Whether a fault needs a letter right away: an expired certificate or an erroring home page.
// An upcoming expiry is a warning and waits its turn.
export const urgent = fault =>
  ['certificate-expired', 'server-error', 'not-found'].includes(fault?.fault)
