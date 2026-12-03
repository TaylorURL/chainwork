// The zone every time is read in, by name (the offset moves twice a year). ZONE is a live binding
// set by `installZone` at startup and frozen after the first read, so a schedule never changes zones.
export let ZONE = 'America/Chicago'

/** Whether anything has read a time yet, which is what closes the zone. */
let timeRead = false

/** Sets the zone (an IANA name). Call once at startup; refused after any time has been read. */
export function installZone(name) {
  if (typeof name !== 'string' || !name) {
    throw new TypeError('installZone takes an IANA zone name, such as America/Chicago')
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name })
  } catch {
    throw new RangeError(`${name} is not a zone Intl knows`)
  }
  if (name === ZONE) return
  if (timeRead) {
    throw new Error(
      `the zone is already ${ZONE} and a time has been read in it, so moving it to ${name} ` +
        'now would mean one day laid out in two zones. Install the zone before anything reads a time.'
    )
  }
  ZONE = name
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** The zone, noted as read so it can no longer move under a schedule. */
function zone() {
  timeRead = true
  return ZONE
}

// A value turned into a Date, or null. A bare `YYYY-MM-DD` is refused, because it parses as
// UTC midnight, which is the previous evening in Central.
function instant(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string' && DATE_ONLY.test(value)) return null
  const at = value instanceof Date ? value : new Date(value)
  return Number.isNaN(at.getTime()) ? null : at
}

/** An instant formatted in the zone; `fallback` when there is no readable instant. */
export function formatInstant(value, options = {}, fallback = '—') {
  const at = instant(value)
  if (!at) return fallback
  return at.toLocaleString('en-US', { timeZone: zone(), ...options })
}

// The date an instant fell on in the zone, as `YYYY-MM-DD`: the key for day buckets.
// A UTC date would put evenings under the next day.
export function dayIn(value = new Date()) {
  const at = instant(value)
  if (!at) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)
}

/** The wall clock in the zone at an instant, as numbers (for window checks, not display). */
export function clockIn(value = new Date()) {
  const at = instant(value)
  if (!at) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone(),
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(at)
  const at_ = type => parts.find(part => part.type === type)?.value ?? '0'
  const hour = Number(at_('hour')) % 24
  const minute = Number(at_('minute'))
  return {
    date: `${at_('year')}-${at_('month')}-${at_('day')}`,
    weekday: parts.find(part => part.type === 'weekday')?.value ?? '',
    hour,
    minute,
    minutes: hour * 60 + minute,
  }
}

// How far ahead of UTC the zone was at an instant, in milliseconds. Read from the zone database,
// not the machine, so a laptop in Texas and a server in UTC agree.
function offsetAt(instant) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(instant)
  const at = type => Number(parts.find(part => part.type === type)?.value ?? 0)
  const reading = Date.UTC(
    at('year'),
    at('month') - 1,
    at('day'),
    at('hour') % 24,
    at('minute'),
    at('second')
  )
  return reading - instant.getTime()
}

// The instant a wall-clock time in the zone happens at. Runs twice so the answer lands on the
// right side of a daylight saving change.
export function instantOf(date, time = '00:00:00') {
  const wall = new Date(`${date}T${time}Z`).getTime()
  const first = new Date(wall - offsetAt(new Date(wall)))
  return new Date(wall - offsetAt(first))
}
