// Whether a listing looks like a newly opened business, read from its review count (reviews only
// pile up over time). A null count means "not read", not zero. Pure, so a browser can bundle it.

// The review count below which a listing counts as young: about a quarter of read rows, or roughly
// a year of trading. It also catches long-running shops with few reviews, which are the same sale.
export const YOUNG_REVIEW_CEILING = 10

/** The readings a listing's age can come to, strongest lead first. */
export const YOUTHS = Object.freeze(['young', 'established', 'unread'])

// Every status Google uses for a closed listing, temporary or permanent. A closed shop is never
// a young lead. Both permanent spellings are kept, since Google's data has used both.
export const CLOSED = Object.freeze([
  'CLOSED_PERMANENTLY',
  'PERMANENTLY_CLOSED',
  'CLOSED_TEMPORARILY',
])

/** The permanent ones alone, for a reading that treats the two differently. */
export const CLOSED_FOR_GOOD = Object.freeze(['CLOSED_PERMANENTLY', 'PERMANENTLY_CLOSED'])

/** The temporary one, which is a listing somebody has stopped looking after. */
export const CLOSED_FOR_NOW = Object.freeze(['CLOSED_TEMPORARILY'])

// A stored count as a whole number, or null. Only numbers and strings are read: JavaScript turns
// [], [5] and true into numbers, which would put an unread row at the front of the queue.
function countOf(raw) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null
  if (raw === '') return null
  const count = Number(raw)
  if (!Number.isFinite(count)) return null
  return Math.max(0, Math.round(count))
}

/** The review count as a whole number, or null if it can't be read as one. */
function reviewCount(prospect) {
  return countOf(prospect?.rating_count)
}

/** Whether the listing is still trading. A missing status counts as trading (it wasn't read). */
export function isOperating(prospect) {
  return !CLOSED.includes(prospect?.business_status)
}

// Reads a listing as 'young', 'established' or 'unread'. A closed listing is 'established' even
// with few reviews; a row with no review count is 'unread', never counted as zero.
export function youthOf(prospect) {
  const count = reviewCount(prospect)
  if (count === null) return 'unread'
  if (count < YOUNG_REVIEW_CEILING && isOperating(prospect)) return 'young'
  return 'established'
}

/** Whether a prospect reads as young, which is the only reading that ranks. */
export function isYoung(prospect) {
  return youthOf(prospect) === 'young'
}
