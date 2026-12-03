// Decides whether an address can be written to before anything is sent. A hard bounce hurts the
// sending domain's reputation. A DNS timeout gives 'unknown', so the address is tried next run.

import { Resolver } from 'node:dns/promises'
import { hostOf, platformOf } from '../../utils/prospects/PlatformUtility.js'
import { heldDomainOf } from './ExclusionService.js'

/** The longest address any mail server accepts, from RFC 5321. */
const ADDRESS_MAX = 254

/** Mailboxes that reach nobody (a machine sends from them), even at a business's real domain. */
const UNREACHABLE_BOXES = new Set([
  'noreply',
  'no-reply',
  'donotreply',
  'do-not-reply',
  'postmaster',
  'mailer-daemon',
  'abuse',
  'bounce',
  'bounces',
  'unsubscribe',
  'root',
])

// Mailboxes that reach a department. Ranked below a person, not refused. A box is split on
// . - _ and compared whole; a box with no separators is also matched on DEPARTMENT_STEMS.
const DEPARTMENT_BOXES = new Set([
  'admin',
  'administrator',
  'administration',
  'admissions',
  'accounting',
  'accounts',
  'ap',
  'appointments',
  'ar',
  'assist',
  'assistant',
  'bids',
  'billing',
  'bookings',
  'business',
  'careers',
  'claims',
  'collections',
  'company',
  'compliance',
  'complaints',
  'construction',
  'contracts',
  'corporate',
  'credit',
  'customercare',
  'customerservice',
  'design',
  'dispatch',
  'dispatcher',
  'donations',
  'employment',
  'engineering',
  'enrollment',
  'estimates',
  'estimating',
  'events',
  'facilities',
  'feedback',
  'finance',
  'fleet',
  'frontdesk',
  'help',
  'helpdesk',
  'hostmaster',
  'hr',
  'hse',
  'humanresources',
  'intake',
  'invoices',
  'ir',
  'it',
  'jobs',
  'leasing',
  'legal',
  'logistics',
  'maintenance',
  'marketing',
  'media',
  'membership',
  'news',
  'newsletter',
  'operations',
  'ops',
  'orders',
  'parts',
  'payroll',
  'pr',
  'press',
  'privacy',
  'procurement',
  'projects',
  'proposals',
  'purchasing',
  'qa',
  'qc',
  'quality',
  'quotes',
  'receiving',
  'reception',
  'recruiting',
  'referrals',
  'registrar',
  'rentals',
  'reservations',
  'retail',
  'returns',
  'safety',
  'sales',
  'scheduling',
  'secretary',
  'security',
  'service',
  'services',
  'shipping',
  'staff',
  'support',
  'team',
  'tech',
  'techsupport',
  'training',
  'volunteer',
  'volunteers',
  'warranty',
  'webmaster',
  'wholesale',
])

/** How a department box opens when it is written without a separator. */
const DEPARTMENT_STEMS = [
  'accounting',
  'accounts',
  'appointment',
  'billing',
  'booking',
  'careers',
  'customer',
  'dispatch',
  'estimat',
  'frontdesk',
  'helpdesk',
  'invoice',
  'marketing',
  'newsletter',
  'orders',
  'patient',
  'payroll',
  'purchasing',
  'quotes',
  'reception',
  'recruit',
  'reserv',
  'sales',
  'schedul',
  'service',
  'support',
  'techsupport',
  'warranty',
  'webmaster',
]

/** Inboxes a business publishes for anyone to write to; ranked below a person's own address. */
const GENERAL_BOXES = new Set([
  'info',
  'hello',
  'contact',
  'contactus',
  'office',
  'mail',
  'email',
  'enquiries',
  'enquiry',
  'inquiries',
  'inquiry',
  'general',
])

// Who a mailbox reaches: 'unreachable' (a machine), 'department', 'general' (the shop's open
// inbox) or 'person'. Only 'unreachable' is refused; the enricher prefers person, then general.
export function mailboxKind(box) {
  const value = String(box ?? '')
    .trim()
    .toLowerCase()
  if (UNREACHABLE_BOXES.has(value)) return 'unreachable'

  const parts = value.split(/[._-]+/).filter(Boolean)
  if (parts.some(part => DEPARTMENT_BOXES.has(part))) return 'department'
  if (DEPARTMENT_STEMS.some(stem => value.startsWith(stem))) return 'department'
  if (parts.some(part => GENERAL_BOXES.has(part))) return 'general'
  return 'person'
}

// Domains that hand out throwaway mailboxes. Only the ones seen in practice, not a full register.
export const DISPOSABLE_DOMAINS = new Set([
  '10minutemail.com',
  'discard.email',
  'dispostable.com',
  'fakeinbox.com',
  'getairmail.com',
  'guerrillamail.com',
  'guerrillamail.info',
  'mailcatch.com',
  'maildrop.cc',
  'mailinator.com',
  'mintemail.com',
  'mohmal.com',
  'sharklasers.com',
  'spam4.me',
  'temp-mail.org',
  'tempmail.com',
  'tempmailo.com',
  'throwawaymail.com',
  'trashmail.com',
  'yopmail.com',
  'yopmail.fr',
])

// The address shape a mail server will route; the domain must have a label after its last dot.
const SHAPE = /^[^\s@]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/

/** A domain whose last label is letters, which every mail-carrying suffix is. */
const TLD = /\.[a-z]{2,}$/

/** How long a settled domain reading stands before it is taken again. */
const SETTLED_MS = 30 * 24 * 60 * 60 * 1000
/** How long an unsettled one stands, which is short enough to retry the same day. */
const UNSETTLED_MS = 60 * 60 * 1000
/** How long one DNS query may take, and how many times it is tried. */
const DNS_TIMEOUT_MS = 4000
const DNS_TRIES = 2

/** The refusal raised when a message is handed an address that may not be written to. */
export class Undeliverable extends Error {
  constructor(address, check) {
    super(`${address} did not pass verification: ${check.reason}`)
    this.name = 'Undeliverable'
    this.address = address
    this.verdict = check.verdict
    this.reason = check.reason
  }
}

/** Domain readings taken by this process, which is one invocation's worth. */
const seen = new Map()

/** Drops the process cache, so a check is taken again from scratch. */
export function forgetDomains() {
  seen.clear()
}

/** The address as it is compared and stored: trimmed, lowercased. */
export function normalise(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

/** The part after the at sign, or an empty string where there is not one. */
export function domainOf(address) {
  const at = normalise(address).lastIndexOf('@')
  return at === -1 ? '' : normalise(address).slice(at + 1)
}

/** The part before the at sign, with any plus-tag dropped. */
function mailboxOf(address) {
  const at = normalise(address).lastIndexOf('@')
  const box = at === -1 ? '' : normalise(address).slice(0, at)
  const plus = box.indexOf('+')
  return plus === -1 ? box : box.slice(0, plus)
}

// Everything that can be decided about an address without the network.
// Returns a refusal `{ verdict, reason }`, or null if nothing here refuses it.
export function shapeOf(value) {
  const address = normalise(value)
  const refuse = reason => ({ verdict: 'undeliverable', reason })

  if (!address || address.length > ADDRESS_MAX) return refuse('malformed')
  if (!SHAPE.test(address)) return refuse('malformed')

  const domain = domainOf(address)
  if (!TLD.test(domain)) return refuse('malformed')
  if (domain.includes('..')) return refuse('malformed')

  const kind = mailboxKind(mailboxOf(address))
  if (kind === 'unreachable') return refuse('role_box')
  if (DISPOSABLE_DOMAINS.has(domain)) return refuse('disposable')

  // An address at a booking platform, directory or delivery service reaches that company, not the business.
  if (platformOf(hostOf(`https://${domain}`))) return refuse('platform')

  // A held domain is refused here, before both the queue and the transport.
  if (heldDomainOf(domain)) return refuse('held_domain')

  // Department and general inboxes are allowed: at small businesses the owner often reads them.
  // The enricher prefers a person's name using `mailboxKind`.
  return null
}

/** Whether a stored reading is still current, by verdict and by age. */
function fresh(row, now) {
  if (!row?.checked_at) return false
  const age = now - new Date(row.checked_at).getTime()
  return age < (row.verdict === 'unknown' ? UNSETTLED_MS : SETTLED_MS)
}

let resolver = null

/** The resolver, built once per process and bounded so a query cannot hang. */
function dns() {
  if (!resolver) resolver = new Resolver({ timeout: DNS_TIMEOUT_MS, tries: DNS_TRIES })
  return resolver
}

// Whether a domain has a mail server. "No such name" and "no mail server" are final answers;
// any other resolver error gives 'unknown', since it says nothing about the domain.
export async function mxFor(domain, resolveMx) {
  const lookup = resolveMx ?? (name => dns().resolveMx(name))
  try {
    const records = await lookup(domain)
    const usable = (records ?? []).filter(record => String(record?.exchange ?? '').trim())
    if (!usable.length) return { verdict: 'undeliverable', reason: 'no_mx' }
    return { verdict: 'deliverable', reason: null }
  } catch (cause) {
    const code = cause?.code || ''
    if (code === 'ENOTFOUND' || code === 'ENOENT' || code === 'NXDOMAIN') {
      return { verdict: 'undeliverable', reason: 'no_domain' }
    }
    if (code === 'ENODATA') return { verdict: 'undeliverable', reason: 'no_mx' }
    return { verdict: 'unknown', reason: 'dns_unavailable' }
  }
}

/** The stored reading for a domain, or null where there is not a current one. */
async function storedFor(db, domain, now) {
  if (!db) return null
  const { data, error } = await db
    .from('outreach_domains')
    .select('domain, verdict, reason, checked_at')
    .eq('domain', domain)
    .maybeSingle()
  // A cache that cannot be read is a slower check rather than a failed one.
  if (error) return null
  return fresh(data, now) ? data : null
}

/** Files a domain reading so the next invocation does not resolve it again. */
async function store(db, domain, result, now) {
  if (!db) return
  const { error } = await db.from('outreach_domains').upsert(
    {
      domain,
      verdict: result.verdict,
      reason: result.reason,
      checked_at: new Date(now).toISOString(),
    },
    { onConflict: 'domain' }
  )
  if (error) console.error('outreach address: caching %s: %s', domain, error.message)
}

// Whether one address may be written to: 'deliverable', 'undeliverable' or 'unknown'. Checks
// the shape first (free), then the domain's mail servers, cached in memory and in `outreach_domains`.
export async function checkAddress(db, value, options = {}) {
  const now = options.now ?? Date.now()
  const address = normalise(value)
  const domain = domainOf(address)

  const shape = shapeOf(address)
  if (shape) return { ...shape, domain }

  const held = seen.get(domain)
  if (held && now - held.at < (held.verdict === 'unknown' ? UNSETTLED_MS : SETTLED_MS)) {
    return { verdict: held.verdict, reason: held.reason, domain }
  }

  const stored = await storedFor(db, domain, now)
  if (stored) {
    seen.set(domain, { verdict: stored.verdict, reason: stored.reason, at: now })
    return { verdict: stored.verdict, reason: stored.reason, domain }
  }

  const result = await mxFor(domain, options.resolveMx)
  seen.set(domain, { verdict: result.verdict, reason: result.reason, at: now })
  await store(db, domain, result, now)
  return { ...result, domain }
}

// checkAddress, but throws Undeliverable unless the verdict is 'deliverable'.
// Call it right before sending, so nothing can send to an address that didn't pass.
export async function assertDeliverable(db, value, options = {}) {
  const check = await checkAddress(db, value, options)
  if (check.verdict !== 'deliverable') throw new Undeliverable(normalise(value), check)
  return check
}
