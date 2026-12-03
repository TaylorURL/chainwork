// Reads every row of a query a page at a time. A plain select silently stops at the row limit.
// `build` is a function returning a fresh query, since a query can't be ranged twice.

/** Rows one page carries, which is the ceiling a single answer stops at. */
export const PAGE_ROWS = 1000

// One page of a read: its rows, whether the set ended in it, and the total count
// if the query was built with `{ count: 'exact' }`.
async function pageOf(build, from, size) {
  const { data, error, count } = await build().range(from, from + size - 1)
  if (error) throw error
  const rows = data || []
  return { rows, short: rows.length < size, count: Number.isInteger(count) ? count : null }
}

// Every row a query selects, up to `max`. Uses the count, when given, to request pages in parallel,
// but keeps reading until a page comes back short. `complete` is false if `max` cut it off.
export async function readAll(build, { max = 50_000, pageSize = PAGE_ROWS } = {}) {
  const rows = []
  let from = 0

  const first = await pageOf(build, 0, Math.min(pageSize, max))
  rows.push(...first.rows)
  if (first.short) return { rows, complete: true }
  from = rows.length

  if (first.count !== null && first.count > from && from < max) {
    const until = Math.min(first.count, max)
    const asks = []
    // Ask for whole pages, not pages cut to the count: the read only knows the set ended when a page
    // comes back short.
    for (let at = from; at < until; at += pageSize) {
      const size = Math.min(pageSize, max - at)
      asks.push(pageOf(build, at, size))
      from = at + size
    }
    const pages = await Promise.all(asks)
    for (const page of pages) rows.push(...page.rows)
    if (pages[pages.length - 1].short) return { rows, complete: true }
  }

  for (; from < max; from += pageSize) {
    const page = await pageOf(build, from, Math.min(pageSize, max - from))
    rows.push(...page.rows)
    if (page.short) return { rows, complete: true }
  }
  return { rows, complete: false }
}

/** Whether an error says a table doesn't exist (Postgres or PostgREST wording). */
export function tableMissing(error) {
  const code = error?.code || ''
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST106') return true
  return /does not exist|could not find the table/i.test(error?.message || '')
}

/** Whether an error says a column isn't in the table (Postgres or PostgREST wording). */
export function columnMissing(error) {
  const code = error?.code || ''
  if (code === '42703' || code === 'PGRST204') return true
  return /column .* does not exist|could not find the .* column/i.test(error?.message || '')
}

export async function countOf(query) {
  const { count, error } = await query
  if (error) throw error
  return count ?? 0
}
