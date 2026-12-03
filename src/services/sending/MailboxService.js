// Whether Gmail lets the one cold mailbox send. A refusal of the mailbox (550 5.4.5, 421, 454, 4.7.x,
// 535, 5.7.8) rests it in `outreach_settings`: a day for the daily limit, an hour for anything else.

import { Undeliverable } from '../prospects/AddressService.js'

const HOUR_MS = 60 * 60 * 1000

/** The day Gmail counts a mailbox's sending over, and the rest a spent one gets. */
export const MAILBOX_DAY_MS = 24 * HOUR_MS

/** The rest any other refusal of the mailbox gets. */
export const MAILBOX_PAUSE_MS = HOUR_MS

/** How long one reading is reused, so a rest set by another sender is seen within a minute. */
const READING_HOLDS_MS = 60_000

/** Room in the reason column for what Gmail said, and no room for a page. */
const REASON_MAX = 500

/** The columns the mailbox is read from. */
export const MAILBOX_COLUMNS = 'mailbox_rests_until, mailbox_rest_reason, mailbox_daily_cap'

// Thrown before sending when the mailbox is resting or full. Nothing reached the mail server,
// so the letter isn't failed: it waits in the queue until the mailbox opens.
export class MailboxClosed extends Error {
  constructor(state) {
    super(`the mailbox is closed: ${state.reason}`)
    this.name = 'MailboxClosed'
    this.reason = state.reason
    this.until = state.until ?? null
  }
}

const instantOf = value => {
  const parsed = value ? Date.parse(value) : Number.NaN
  return Number.isFinite(parsed) ? parsed : null
}

/** The first line of what the server said, without the continuation lines' codes. */
const firstLineOf = text =>
  String(text ?? '')
    .split('\n')[0]
    .trim()

// Whether a transport error refuses the mailbox itself (daily limit, throttle or login), and how
// long to rest it. A bounce for one recipient (like 5.1.1) returns null.
export function mailboxRefusalOf(cause) {
  if (!cause || cause instanceof Undeliverable || cause instanceof MailboxClosed) return null
  const said = [cause.response, cause.message]
    .filter(Boolean)
    .map(String)
    .find(text => text.trim())
  if (!said && !cause.responseCode && cause.code !== 'EAUTH') return null
  const text = said ?? ''
  const status = /\b([245]\.\d{1,3}\.\d{1,3})\b/.exec(text)?.[1] ?? null
  // The reply code starts the server's line or follows nodemailer's colon; it is read nowhere else.
  const reply = Number(cause.responseCode) || Number(/(?:^|:\s)([245]\d\d)[\s-]/.exec(text)?.[1])
  const words = firstLineOf(text) || `the server answered ${reply || cause.code}`

  if (status === '5.4.5') return { kind: 'daily-limit', restMs: MAILBOX_DAY_MS, said: words }
  // Check for a throttle before a refused login: Gmail's 454 4.7.0 looks like a login failure.
  if (reply === 421 || reply === 454 || status?.startsWith('4.7.')) {
    return { kind: 'throttled', restMs: MAILBOX_PAUSE_MS, said: words }
  }
  if (reply === 535 || status === '5.7.8' || cause.code === 'EAUTH') {
    return { kind: 'login', restMs: MAILBOX_PAUSE_MS, said: words }
  }
  return null
}

/** What each kind of refusal is called where the console says why the mailbox is resting. */
const KIND_NAMES = {
  'daily-limit': 'Gmail refused the mailbox for its daily sending limit',
  throttled: 'Gmail is throttling the mailbox',
  login: 'Gmail refused the mailbox login',
}

// What this process knows about the mailbox, per database client: the last reading, its time,
// letters sent since, and any rest it couldn't save.
const readings = new WeakMap()

function entryOf(db) {
  let entry = readings.get(db)
  if (!entry) {
    entry = { state: null, readAt: 0, carried: 0, rest: null }
    readings.set(db, entry)
  }
  return entry
}

/** The rest that ends later of two, either of which may be missing. */
const laterOf = (one, other) => {
  if (!one) return other ?? null
  if (!other) return one
  return Date.parse(other.until) > Date.parse(one.until) ? other : one
}

/** The rest the settings row holds, or null where it holds none. */
function restOf(settings) {
  const until = instantOf(settings?.mailbox_rests_until)
  if (until === null) return null
  return {
    until: new Date(until).toISOString(),
    reason: settings?.mailbox_rest_reason || 'the mail server refused the mailbox',
  }
}

/** The cap the settings row holds, or null for no ceiling. */
function capOf(settings) {
  const cap = settings?.mailbox_daily_cap
  if (cap === null || cap === undefined || cap === '') return null
  const figure = Number(cap)
  return Number.isFinite(figure) ? Math.max(Math.floor(figure), 0) : null
}

const resting = rest => ({
  open: false,
  resting: true,
  until: rest.until,
  reason: `it is resting until ${rest.until}: ${rest.reason}`,
})

/** The mailbox as closed by a rest at `now`, or null. Runs no query. */
export function restingNow(db, settings, now = new Date()) {
  const rest = laterOf(restOf(settings), entryOf(db).rest)
  return rest && Date.parse(rest.until) > now.getTime() ? resting(rest) : null
}

/** A reading with the letters carried since counted out of its room. */
function withRoom(cap, sent) {
  const room = Math.max(cap - sent, 0)
  if (room > 0) return { open: true, cap, sent, room }
  return {
    open: false,
    full: true,
    cap,
    sent,
    room: 0,
    reason: `it has carried ${sent} letters in the last 24 hours, and its cap is ${cap}`,
  }
}

async function settingsOf(db) {
  const { data, error } = await db
    .from('outreach_settings')
    .select(MAILBOX_COLUMNS)
    .eq('id', 1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data && !Array.isArray(data) ? data : {}
}

/** Every letter sent from the mailbox in the 24 hours before `now`, from both message tables. */
async function carriedSince(db, now) {
  const since = new Date(now.getTime() - MAILBOX_DAY_MS).toISOString()
  const [cold, fresh] = await Promise.all([
    db
      .from('outreach_messages')
      .select('id', { count: 'exact', head: true })
      .eq('direction', 'outbound')
      .eq('status', 'sent')
      .gte('sent_at', since),
    db
      .from('new_business_messages')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')
      .gte('sent_at', since),
  ])
  if (cold.error) throw new Error(cold.error.message)
  if (fresh.error) throw new Error(fresh.error.message)
  return (cold.count ?? 0) + (fresh.count ?? 0)
}

// The mailbox at `now`, read fresh: closed while a rest runs, otherwise open with the room
// left under its cap for the past 24 hours. The reading is reused for one minute.
export async function readMailbox(db, now = new Date(), settings = null) {
  const row = settings ?? (await settingsOf(db))
  const entry = entryOf(db)
  const rest = laterOf(restOf(row), entry.rest)

  let state
  if (rest && Date.parse(rest.until) > now.getTime()) state = resting(rest)
  else {
    const cap = capOf(row)
    state =
      cap === null
        ? { open: true, cap: null, sent: null, room: null }
        : withRoom(cap, await carriedSince(db, now))
  }

  entry.state = state
  entry.readAt = Date.now()
  entry.carried = 0
  return state
}

/** The held reading while it holds, with the letters carried since counted out of its room. */
function heldReading(entry) {
  const age = Date.now() - entry.readAt
  if (!entry.state || age < 0 || age >= READING_HOLDS_MS) return null
  if (!entry.state.open || entry.state.cap === null) return entry.state
  return withRoom(entry.state.cap, entry.state.sent + entry.carried)
}

// Throws MailboxClosed unless the mailbox may take a letter now. If its state can't be read,
// it counts as closed: an unsent letter goes next run, but one sent past a limit can't be undone.
export async function assertMailboxOpen(db, now = new Date()) {
  const entry = entryOf(db)
  if (entry.rest && Date.parse(entry.rest.until) > now.getTime()) {
    throw new MailboxClosed(resting(entry.rest))
  }
  let state = heldReading(entry)
  if (!state) {
    try {
      state = await readMailbox(db, now)
    } catch (cause) {
      throw new MailboxClosed({
        reason: `its state could not be read: ${cause?.message || cause}`,
      })
    }
  }
  if (!state.open) throw new MailboxClosed(state)
  return state
}

/** Why the mailbox would turn a letter away now, or null. Same check as assertMailboxOpen. */
export async function mailboxClosedReason(db, now = new Date()) {
  try {
    await assertMailboxOpen(db, now)
    return null
  } catch (cause) {
    if (cause instanceof MailboxClosed) return cause.reason
    throw cause
  }
}

/** Counts a letter the mailbox carried against the held reading's room. */
export function noteCarried(db) {
  const entry = readings.get(db)
  if (entry) entry.carried += 1
}

// Rests the mailbox after Gmail refuses it: closes it in this process at once, then writes the rest
// to the settings row. The rest only moves later; a failed write is logged, not thrown.
export async function restMailbox(db, refusal, now = new Date()) {
  const until = new Date(now.getTime() + refusal.restMs).toISOString()
  const reason =
    `${now.toISOString()}: ${KIND_NAMES[refusal.kind] ?? 'Gmail refused the mailbox'}: ${refusal.said}`.slice(
      0,
      REASON_MAX
    )
  const entry = entryOf(db)
  const held = entry.state?.resting
    ? { until: entry.state.until, reason: entry.state.reason }
    : null
  const rest = laterOf(held, { until, reason })
  entry.state = held === rest ? entry.state : resting(rest)
  entry.readAt = Date.now()
  entry.carried = 0

  const { error } = await db
    .from('outreach_settings')
    .update({ mailbox_rests_until: until, mailbox_rest_reason: reason })
    .eq('id', 1)
    .or(`mailbox_rests_until.is.null,mailbox_rests_until.lt.${until}`)
  if (error) {
    console.error('outreach mailbox: could not record its rest: %s', error.message)
    entry.rest = laterOf(entry.rest, { until, reason })
  }
  return { until, reason }
}

/** Rests the mailbox if `cause` refused the mailbox itself; returns the refusal, or null. */
export async function restIfRefused(db, cause, now = new Date()) {
  const refusal = mailboxRefusalOf(cause)
  if (!refusal) return null
  await restMailbox(db, refusal, now)
  return refusal
}

/** Why a sender's loop should stop on this error (mailbox closed or refused), or null to go on. */
export function mailboxStopOf(cause) {
  if (cause instanceof MailboxClosed) return `the mailbox is closed: ${cause.reason}`
  const refusal = mailboxRefusalOf(cause)
  return refusal ? `${KIND_NAMES[refusal.kind]}: ${refusal.said}` : null
}
