/** The map the call screen draws for a business. Pure, so the console and the tests read the same answers. */

// What the map searches for: the business name with its address (or its town), which finds
// its own Google pin. Null if the row says nothing about where it is.
export function mapQuery(row) {
  const where = row?.address || (row?.town ? `${row.town}, TX` : '')
  return where ? [row.name, where].filter(Boolean).join(', ') : null
}

// A map URL that can be shown in a frame. Google's plain embed needs no key,
// so the Places key stays on the server.
export function mapFrameHref(query) {
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`
}
