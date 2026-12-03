// Picks the address each cold letter leaves from, so no single domain carries every letter's reputation.
// OUTREACH_SENDERS: entries split by `;`, each `address|from name|start date` (or `resting`), plus `|relay` if relayed.

import { readAll } from '../db/RowService.js'
import { localDay } from '../../utils/sending/ScheduleUtility.js'

/** The most letters an address sends a day once it is warm. */
export const SENDER_DAILY = 30

/** A new address's day, by the week it is in, counted from the first. */
export const WARM_UP = [10, 15, 20, SENDER_DAILY]

/** Days an address's health is read over. */
export const SENDER_HEALTH_DAYS = 7

/** The bounce rate, per cent, above which an address rests. */
export const SENDER_BOUNCE_MAX = 5

// The fewest letters a week's bounce rate is judged on. Smaller samples would rest every new
// address in its first week.
export const SENDER_HEALTH_MIN_SENT = 20

/** Towns whose businesses are written to from a Baytown name first. */
export const BAYTOWN_AREA = [
  'baytown',
  'mont belvieu',
  'highlands',
  'channelview',
  'crosby',
  'la porte',
]

// Written after the date in an OUTREACH_SENDERS entry for a mailbox that sends through the
// Workspace relay under the studio's login. It keeps its own Gmail limit.
export const RELAY = 'relay'

/** What OUTREACH_SENDERS says in place of a date for an address set to rest. */
export const RESTING = 'resting'

const DAY_MS = 24 * 60 * 60 * 1000

const domainOf = address => String(address).split('@')[1]?.toLowerCase() ?? ''

// The added addresses from OUTREACH_SENDERS. An entry that isn't an address, a name and a date
// is dropped, not guessed, since Google won't sign for a guessed sender.
export function sendersOf(value = process.env.OUTREACH_SENDERS || '') {
  return value
    .split(';')
    .map(entry => entry.split('|').map(part => part.trim()))
    .filter(
      ([address, name, since]) =>
        /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address ?? '') &&
        Boolean(name) &&
        (/^\d{4}-\d{2}-\d{2}$/.test(since ?? '') || since === RESTING)
    )
    .map(([address, name, since, how]) => ({
      address: address.toLowerCase(),
      name,
      since,
      ...(how === RELAY ? { relay: true } : {}),
    }))
}

// The env var holding an address's app password: OUTREACH_SMTP_PASSWORD_ plus the address's
// domain in upper case, with every non-letter, non-digit written as an underscore.
export const loginKeyOf = address =>
  `OUTREACH_SMTP_PASSWORD_${domainOf(address)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '_')}`

/** The login for an address with its own mailbox, or null for an alias on the studio's login. */
export function loginOf(address, env = process.env) {
  const pass = env[loginKeyOf(address)]
  return pass ? { user: String(address).toLowerCase(), pass } : null
}

/** Logins of the added addresses that have their own mailbox; replies and bounces arrive there. */
export function ownLogins(value = process.env.OUTREACH_SENDERS || '', env = process.env) {
  return sendersOf(value)
    .map(one => loginOf(one.address, env))
    .filter(Boolean)
}

// Whether any added address can send on its own (own login or relay, not resting), and so can
// carry first letters while the studio's mailbox rests.
export function hasOwnSenders(value = process.env.OUTREACH_SENDERS || '', env = process.env) {
  return sendersOf(value).some(
    one => one.since !== RESTING && (one.relay || loginOf(one.address, env))
  )
}

/** Whether a domain is a Baytown name, used first for businesses near Baytown. */
const baytownName = domain => domain.startsWith('baytown')

/** How many letters an address may send on `now`'s day: 0 when resting, WARM_UP while new. */
export function dailyFor(since, now = new Date()) {
  if (since === RESTING) return 0
  if (!since) return SENDER_DAILY
  const started = Date.parse(`${since}T12:00:00Z`)
  const today = Date.parse(`${localDay(now).date}T12:00:00Z`)
  if (Number.isNaN(started) || today < started) return 0
  const week = Math.floor((today - started) / (7 * DAY_MS))
  return WARM_UP[Math.min(week, WARM_UP.length - 1)]
}

// Every address a letter may leave from. The first is `outreach_settings.from_address`
// (or `primary`); the rest come from OUTREACH_SENDERS.
export function rosterOf(settings, { primary, origin }, value) {
  const first = String(settings.from_address || primary || '').toLowerCase()
  const roster = []
  if (first) {
    roster.push({
      address: first,
      name: settings.from_name || 'TaylorURL',
      domain: domainOf(first),
      origin,
      since: null,
    })
  }
  for (const added of sendersOf(value)) {
    const known = roster.find(one => one.address === added.address)
    if (known) {
      Object.assign(known, { name: added.name, since: added.since })
      continue
    }
    roster.push({
      ...added,
      domain: domainOf(added.address),
      origin: `https://${domainOf(added.address)}`,
      login: added.relay ? null : loginOf(added.address),
    })
  }
  return roster
}

// Each address's past week: letters sent, bounced, and sent today. A bounce counts against the
// address that last wrote to the business; a Google refusal counts as both sent and bounced.
export async function senderRecord(db, now = new Date()) {
  const from = new Date(now.getTime() - SENDER_HEALTH_DAYS * DAY_MS).toISOString()
  const today = localDay(now).date
  const sent = await readAll(() =>
    db
      .from('outreach_messages')
      .select('prospect_id, from_address, sent_at, step')
      .eq('direction', 'outbound')
      .eq('status', 'sent')
      .gte('sent_at', from)
      .order('sent_at', { ascending: true })
  )
  const notices = await readAll(() =>
    db
      .from('outreach_messages')
      .select('prospect_id')
      .eq('direction', 'inbound')
      .eq('status', 'bounced')
      .gte('created_at', from)
      .order('id')
  )

  const refusals = await readAll(() =>
    db
      .from('outreach_messages')
      .select('to_address')
      .eq('direction', 'inbound')
      .eq('status', 'failed')
      .gte('created_at', from)
      .order('id')
  )

  const record = new Map()
  const entry = address => {
    if (!record.has(address)) record.set(address, { sent: 0, bounced: 0, today: 0 })
    return record.get(address)
  }
  const lastFrom = new Map()
  for (const row of sent.rows) {
    const address = String(row.from_address ?? '').toLowerCase()
    if (!address) continue
    const one = entry(address)
    one.sent += 1
    // The day's count is of first letters, as the day's cap is.
    if ((row.step ?? 1) === 1 && localDay(new Date(row.sent_at)).date === today) one.today += 1
    lastFrom.set(row.prospect_id, address)
  }
  const bounced = new Set()
  for (const row of notices.rows) {
    const address = lastFrom.get(row.prospect_id)
    if (!address || bounced.has(row.prospect_id)) continue
    bounced.add(row.prospect_id)
    entry(address).bounced += 1
  }
  for (const row of refusals.rows) {
    const address = String(row.to_address ?? '').toLowerCase()
    if (!address) continue
    const one = entry(address)
    one.sent += 1
    one.bounced += 1
  }
  return record
}

/** Why an address is resting on its past week, or null if it may send. */
export function restOf({ sent, bounced }) {
  if (sent < SENDER_HEALTH_MIN_SENT) return null
  const rate = (bounced / sent) * 100
  return rate > SENDER_BOUNCE_MAX
    ? `${bounced} of ${sent} letters bounced in the last ${SENDER_HEALTH_DAYS} days (${rate.toFixed(1)}%)`
    : null
}

// Every address with its room for today. `capacity` is the total across open addresses,
// which limits the day's cap.
export async function readSenders(db, settings, fallback, now = new Date(), value) {
  const record = await senderRecord(db, now)
  const senders = rosterOf(settings, fallback, value).map(one => {
    const week = record.get(one.address) ?? { sent: 0, bounced: 0, today: 0 }
    const daily = dailyFor(one.since, now)
    const rest = one.since === RESTING ? 'set to rest on the deployment' : restOf(week)
    return {
      ...one,
      daily,
      week,
      today: week.today,
      rest,
      open: !rest && daily > 0,
    }
  })
  const capacity = senders
    .filter(one => one.open)
    .reduce((sum, one) => sum + Math.max(one.daily - one.today, 0), 0)
  return { senders, capacity }
}

// The address a first letter to `prospect` goes from, or null if none has room. Reads each
// sender's `today`; the caller adds each sent letter with `noteSent`.
export function pickSender(senders, prospect) {
  const room = one => one.daily - one.today
  const open = senders.filter(one => one.open && room(one) > 0)
  if (!open.length) return null
  const near = BAYTOWN_AREA.includes(String(prospect?.town ?? '').toLowerCase())
  const preferred = open.filter(one => baytownName(one.domain) === near)
  const from = preferred.length ? preferred : open
  return from.reduce((best, one) => (room(one) > room(best) ? one : best))
}

/** Counts one letter onto the address it left from. */
export function noteSent(sender) {
  if (sender) sender.today += 1
}

/** The roster entry for the address a business was already written from, or null. */
export function senderFor(senders, address) {
  const wanted = String(address ?? '').toLowerCase()
  return senders.find(one => one.address === wanted) ?? null
}

// Whether a sender uses the studio's own login, the mailbox MailboxService rests and counts.
// A sender with its own login or the relay has its own daily limit.
export const studioSender = sender => !sender.login && !sender.relay

/** The roster with the studio's own addresses shut while its mailbox rests; the others keep sending. */
export function withMailbox(roster, mailbox) {
  if (mailbox.open) return roster
  const senders = roster.senders.map(one =>
    studioSender(one) ? { ...one, open: false, rest: one.rest ?? 'the mailbox is closed' } : one
  )
  const capacity = senders
    .filter(one => one.open)
    .reduce((sum, one) => sum + Math.max(one.daily - one.today, 0), 0)
  return { senders, capacity }
}

/** What the transport is handed as the From line. */
export const envelopeOf = sender => ({ name: sender.name, address: sender.address })
