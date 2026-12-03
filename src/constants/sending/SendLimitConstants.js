// Limits on outreach sending, kept in one place so every part reads the same figures.
// There is no daily ceiling: the cap is set by hand in the console or raised by the ramp.

// Messages one run of the send job can deliver inside the function's time limit.
// With no daily ceiling, this times the number of runs is the most a day can send.
export const SEND_PER_RUN_MAX = 20

/** The trailing hard-bounce rate, in percent, the cap may rise under. */
export const BOUNCE_STEPS_UNDER = 2

// The trailing hard-bounce rate, in percent, that takes the cap back down to the last clean
// level and stops the climb until a person restarts it.
export const BOUNCE_ROLLS_BACK_OVER = 5

// Sends the trailing window needs before its rate decides anything. Under 50, one bounce
// already reaches BOUNCE_STEPS_UNDER.
export const RAMP_MIN_SENDS = 50

/** The share of the current cap one step adds (a fixed step is too bold early and too slow later). */
export const RAMP_STEP_SHARE = 0.25

// The smallest step worth a day. daily_cap is a ceiling, not a quota, so a step of one
// can't be told apart from a short queue.
export const RAMP_STEP_MIN = 2

// The highest cap the ramp climbs to on its own. The ramp reads only bounces, not complaints,
// so going past this is a person's decision.
export const RAMP_BLIND_MAX = 20

// The lowest the queue floor goes. Below it the host's sourcing sweeps the map on every run
// instead of on its slower pass.
const QUEUE_FLOOR = 150

/** Days of sending the floor holds: the day going out, plus one day for sourcing to refill. */
const QUEUE_FLOOR_DAYS = 2

// The queue floor in force: the larger of QUEUE_FLOOR and two days at `cap`, so one day's
// sending can't empty the queue. A cap of zero (sending off) gives QUEUE_FLOOR.
export function queueFloorFor(cap) {
  const days = Number.isFinite(cap) && cap > 0 ? Math.ceil(cap) * QUEUE_FLOOR_DAYS : 0
  return Math.max(QUEUE_FLOOR, days)
}

/** Days between one letter to a business and the next, counted from the last letter sent. */
export const FOLLOW_UP_DAYS = 14

// Reminders one run sends after its first letters. Reminders skip the daily cap and the ramp,
// so this is their only limit.
export const FOLLOW_UPS_PER_RUN = 4

/** Businesses due a reminder read in one invocation, ahead of the ones it sends. */
export const FOLLOW_UP_LIMIT = 40
