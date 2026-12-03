// Businesses already on file and left alone for RESTS_FOR_DAYS, worth asking again. Never one that
// asked to stop or that a person took out by hand.

const DAY_MS = 24 * 60 * 60 * 1000

/** How long a business is left alone before it is worth asking again. */
export const RESTS_FOR_DAYS = 180

/** The stages a business can be picked back up from, and what each one says. */
export const PICKED_UP_FROM = Object.freeze({
  unreachable: 'the site would not answer and no address was found',
  skipped: 'a rule put the business aside',
  contacted: 'the business was written to and never replied',
})

/** Whether a business is worth asking again (`{ fault, says, stage, days }`), or null. */
export function reactivationOf(row, now = new Date()) {
  // A person's own decision, and a request to stop, are both off limits.
  if (row?.replied_at || row?.unsubscribed_at || row?.suppressed) return null
  if (row?.bounced_at) return null
  if (row?.skip_reason && !row?.skip_rule) return null

  const stage = String(row?.stage ?? '')
  const says = PICKED_UP_FROM[stage]
  if (!says) return null

  const last = Date.parse(row?.contacted_at ?? row?.updated_at ?? row?.created_at ?? '')
  if (!Number.isFinite(last)) return null
  const days = Math.floor((now.getTime() - last) / DAY_MS)
  if (days < RESTS_FOR_DAYS) return null

  return { fault: 'reactivation', says, stage, days }
}

/** The source that files the businesses worth asking again. */
export function reactivationSource({ id = 'reactivation', source = 'reactivation', rows }) {
  if (typeof rows !== 'function') throw new TypeError('reactivationSource needs `rows`')
  return {
    id,
    async find(context = {}) {
      const now = context.now instanceof Date ? context.now : new Date()
      const found = []
      for (const row of (await rows(context)) ?? []) {
        const again = reactivationOf(row, now)
        if (!again) continue
        found.push({
          source,
          ref: String(row.id ?? ''),
          payload: { ...again, checked_at: now.toISOString() },
        })
      }
      return found.filter(one => one.ref)
    },
  }
}
