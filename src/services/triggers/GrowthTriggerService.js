// A business whose reviews have just started climbing, read from the first and current review counts.

/** Reviews gained before the run is worth a letter. */
export const GAINED_ENOUGH = 10

/** The share of its reviews a business has to have gained to read as growing. */
export const GAINED_SHARE = 0.5

const DAY_MS = 24 * 60 * 60 * 1000

// Whether a business is growing. Both tests must pass: 400 to 412 reviews gains 12 but isn't
// growing; 6 to 18 gains 12 and triples. Either test alone calls half the table growing.
export function growthOf(row, now = new Date()) {
  const held = row?.rating_count
  const first = row?.rating_count_first
  if (!Number.isInteger(held) || !Number.isInteger(first)) return null
  const gained = held - first
  if (gained < GAINED_ENOUGH) return null
  // Measured against the starting count, so the share is how much of today's count is new.
  if (first > 0 && gained / first < GAINED_SHARE) return null

  const filed = Date.parse(row?.created_at ?? '')
  const days = Number.isFinite(filed)
    ? Math.max(1, Math.floor((now.getTime() - filed) / DAY_MS))
    : null

  return {
    fault: 'growing',
    says: days
      ? `the business has gained ${gained} Google reviews in the last ${days} days`
      : `the business has gained ${gained} Google reviews since it was first looked at`,
    gained,
    since: days,
  }
}

/** The source that files the businesses whose reviews are moving. */
export function growthSource({ id = 'growing', source = 'growing', rows }) {
  if (typeof rows !== 'function') throw new TypeError('growthSource needs `rows`')
  return {
    id,
    async find(context = {}) {
      const now = context.now instanceof Date ? context.now : new Date()
      const found = []
      for (const row of (await rows(context)) ?? []) {
        const growth = growthOf(row, now)
        if (!growth) continue
        found.push({
          source,
          ref: String(row.id ?? row.place_id ?? ''),
          payload: { ...growth, checked_at: now.toISOString() },
        })
      }
      return found.filter(one => one.ref)
    },
  }
}
