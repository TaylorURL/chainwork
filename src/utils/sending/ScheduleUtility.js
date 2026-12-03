// Spreads the day's messages across the send window. Messages sent in the same second share a
// timestamp, which spam filters look for. The caller passes the time; nothing reads a clock here.

import { clockIn, instantOf, ZONE } from '../time/ZoneUtility.js'
import { SEND_PER_RUN_MAX } from '../../constants/sending/SendLimitConstants.js'

/** Re-exported so a caller reads the window and its zone from one module. */
export { ZONE }

// The send window in minutes from midnight in ZONE. Mail arriving at night reads as spam,
// and the send job refuses a message outside it.
export const OPENS = 8 * 60
export const CLOSES = 17 * 60

/** Weekdays no message leaves on, spelled the way `Intl` spells them. */
const CLOSED_DAYS = new Set(['Sat', 'Sun'])

// How far a slot may move from its even position, as a share of the gap.
// Under half a gap, so slots never swap order or land together.
const DRIFT = 0.33

// Minutes between runs of the send job; must match the cron in the host's vercel.json.
const RUNS_EVERY = 10

// Minutes at the end of the window with no slots. It is wider than RUNS_EVERY, so every slot
// still has a run after it.
const TAIL = 40

// The most the day's runs can send between them. A higher cap lays out slots no run reaches,
// and the day ends short with no error.
export const DELIVERS_A_DAY = ((CLOSES - OPENS) / RUNS_EVERY) * SEND_PER_RUN_MAX

/** Minutes since midnight in `ZONE`, and the calendar date there. */
export function localDay(now) {
  const { date, minutes } = clockIn(now)
  return { date, minutes }
}

/** Whether messages leave at all on the day `now` falls on (asks about the day, not the hour). */
export function sendsOn(now = new Date()) {
  return !CLOSED_DAYS.has(clockIn(now).weekday)
}

/** Whether a message can still leave today: a run is left inside the window to send it. */
export function reachesMore(now = new Date()) {
  return sendsOn(now) && localDay(now).minutes <= CLOSES - RUNS_EVERY
}

// A number in [0, 1) that depends only on `seed`. Every run recomputes the day's slots,
// so the drift can't be random.
function seeded(seed) {
  let hash = 2166136261
  for (const character of seed) {
    hash ^= character.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0) % 100000) / 100000
}

// Minutes past midnight each message is due at, ascending. Capped at DELIVERS_A_DAY, because
// the cap is typed by hand and a huge value would otherwise fill memory.
function slotsFor(cap, date) {
  if (!Number.isFinite(cap) || cap <= 0) return []
  const laid = Math.min(Math.floor(cap), DELIVERS_A_DAY)
  const step = (CLOSES - TAIL - OPENS) / laid
  return Array.from({ length: laid }, (_, index) => {
    const even = OPENS + step * (index + 0.5)
    const drift = (seeded(`${date}:${index}`) - 0.5) * 2 * DRIFT * step
    return Math.round(even + drift)
  })
}

/** Midnight in `ZONE`, as an ISO timestamp. Both the cap and the slots count from here. */
export function dayStartsAt(now = new Date()) {
  return instantOf(localDay(now).date).toISOString()
}

/** The day's slots as ISO timestamps, ascending. */
export function slotsAt(cap, now = new Date()) {
  const { date } = localDay(now)
  const midnight = new Date(dayStartsAt(now)).getTime()
  return slotsFor(cap, date).map(minutes => new Date(midnight + minutes * 60000).toISOString())
}

// How many of the day's messages are due by `now`. The job sends the difference from what it has
// sent, so a missed run catches up and a double run sends nothing extra.
export function dueBy(cap, now) {
  const { date, minutes } = localDay(now)
  return slotsFor(cap, date).filter(slot => slot <= minutes).length
}
