// Decides the day's sending cap: up while the trailing bounce rate is clean, back down and stopped on a
// breach. Only hard bounces can be read (no complaint signal), so the climb stops at RAMP_BLIND_MAX.

import {
  BOUNCE_ROLLS_BACK_OVER,
  BOUNCE_STEPS_UNDER,
  RAMP_BLIND_MAX,
  RAMP_MIN_SENDS,
  RAMP_STEP_MIN,
  RAMP_STEP_SHARE,
} from '../../constants/sending/SendLimitConstants.js'
import { localDay, sendsOn } from './ScheduleUtility.js'
import { dayIn } from '../time/ZoneUtility.js'

/** The highest cap the ramp will move to unattended. */
export const RAMP_CEILING = RAMP_BLIND_MAX

/** The cap after one step up, never past RAMP_CEILING. */
export function stepTo(cap) {
  const step = Math.max(RAMP_STEP_MIN, Math.round(cap * RAMP_STEP_SHARE))
  return Math.min(cap + step, RAMP_CEILING)
}

/** A percentage as it is written into a run's note. */
const pct = rate => `${rate.toFixed(1)}%`

/** Every closed sending day; today is left out because its bounces aren't in yet. */
function closedDays(days, today) {
  return (days || []).filter(day => day.date < today)
}

// What to do with the cap: 'step', 'hold' or 'roll-back', with the new cap and a note.
// `record` is the host's bounce record; `reading.today` is the date a step is recorded under.
export function decide({
  cap,
  floor,
  steppedOn,
  haltedAt,
  sending,
  enabled,
  record,
  now = new Date(),
}) {
  const { date: today } = localDay(now)
  const days = closedDays(record?.days, today)
  const sent = days.reduce((total, day) => total + day.sent, 0)
  const bounced = days.reduce((total, day) => total + day.bounced, 0)
  const rate = sent ? (bounced / sent) * 100 : null

  // Named cap_before because the caller puts this next to the new cap.
  const reading = {
    today,
    days: days.length,
    sent,
    bounced,
    rate,
    cap_before: cap,
    floor,
    ceiling: RAMP_CEILING,
  }
  const hold = note => ({ action: 'hold', cap, floor, note, reading, halt: false })

  if (!enabled) {
    return hold('The ramp is switched off. The cap stays where it is set.')
  }
  if (haltedAt) {
    return hold(
      `The ramp stopped on ${dayIn(haltedAt)} and has not been restarted. ` +
        'The cap moves by hand until it is.'
    )
  }

  // A breach is handled first, even when there are too few sends to step on.
  if (rate !== null && rate > BOUNCE_ROLLS_BACK_OVER) {
    // Never upward: a cap set below the floor by hand was set there on purpose.
    const back = Math.min(cap, floor)
    return {
      action: 'roll-back',
      cap: back,
      floor: back,
      note:
        `${pct(rate)} of ${sent} sends bounced across ${days.length} days, over the ` +
        `${BOUNCE_ROLLS_BACK_OVER}% the cap comes down at. ` +
        (back === cap
          ? `The cap is already at ${back} and the climb has stopped.`
          : `The cap is back to ${back}, the last level a clean day was read at.`) +
        ' Restart the ramp in the console once the bounces have been read.',
      reading,
      halt: true,
    }
  }

  if (!sending) {
    return hold('Sending is closed, so no day is adding to the record. The cap stays where it is.')
  }
  if (!sendsOn(now)) {
    return hold(
      'Nothing goes out on a Sunday, so today adds nothing to the record either. A step taken ' +
        'now would be a cap the week has not read a clean day at.'
    )
  }
  if (cap >= RAMP_CEILING) {
    return hold(
      `The cap is at ${cap}, which is as far as the ramp climbs on hard bounces alone. ` +
        'Going past it needs a complaint rate, and Gmail SMTP reports none. ' +
        'Set up Google Postmaster Tools and the ramp can be given that gate.'
    )
  }
  if (steppedOn === today) {
    return hold('The cap already moved today. One step a day, so the new one gets a full day.')
  }
  if (sent < RAMP_MIN_SENDS) {
    return hold(
      `${sent} sends across ${days.length} closed days is under the ${RAMP_MIN_SENDS} a rate ` +
        'means anything at. Below that a single bounce is already over the step threshold, ' +
        'so a clean reading would only be saying nothing has gone wrong yet.'
    )
  }
  if (rate >= BOUNCE_STEPS_UNDER) {
    return hold(
      `${pct(rate)} of ${sent} sends bounced, at or over the ${BOUNCE_STEPS_UNDER}% a step ` +
        `needs to be under and inside the ${BOUNCE_ROLLS_BACK_OVER}% the cap comes down at. ` +
        'The cap holds while the rate is in between.'
    )
  }

  const next = stepTo(cap)
  return {
    action: 'step',
    cap: next,
    // The cap a clean day was read at becomes the floor a later breach rolls back to.
    floor: cap,
    note:
      `${pct(rate)} of ${sent} sends bounced across ${days.length} days, under the ` +
      `${BOUNCE_STEPS_UNDER}% a step needs. The cap goes from ${cap} to ${next}` +
      (next === RAMP_CEILING ? `, which is where the climb stops.` : '.'),
    reading,
    halt: false,
  }
}
