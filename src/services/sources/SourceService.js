// A source is `{ id, find }`; `find` returns rows shaped `{ source, ref, payload }`.
// Nothing here touches the network: the host writes the sources.

/** What a found row has to carry before it is handed on. */
function usable(row) {
  return (
    Boolean(row) &&
    typeof row === 'object' &&
    typeof row.source === 'string' &&
    row.source.length > 0 &&
    typeof row.ref === 'string' &&
    row.ref.length > 0
  )
}

/** Checks the host's sources (each `{ id, find }`, ids unique) and returns them frozen. */
export function createSources(sources) {
  if (!Array.isArray(sources) || !sources.length) {
    throw new TypeError('createSources needs at least one source')
  }
  const faults = []
  const ids = new Set()
  for (const one of sources) {
    if (!one || typeof one !== 'object') {
      faults.push('a source is not an object')
      continue
    }
    if (typeof one.id !== 'string' || !one.id) faults.push('a source has no id')
    else if (ids.has(one.id)) faults.push(`two sources share the id ${one.id}`)
    else ids.add(one.id)
    if (typeof one.find !== 'function') faults.push(`the ${one.id} source has no \`find\``)
  }
  if (faults.length) throw new Error(`the sources are not usable:\n- ${faults.join('\n- ')}`)
  return Object.freeze({
    ids: Object.freeze(sources.map(one => one.id)),
    all: Object.freeze([...sources]),
  })
}

// Runs `find(context)` on every source (or only the ids named) and returns { found, ran }.
// A failed source is recorded in `ran` and the sweep carries on.
export async function sweep({ sources, only = null, context = {} }) {
  const wanted = only ? sources.all.filter(one => only.includes(one.id)) : sources.all
  const ran = []
  const found = []
  for (const source of wanted) {
    try {
      const rows = (await source.find(context)) ?? []
      const good = rows.filter(usable)
      // A row with no source or ref can't be deduped or claimed by a chain, so it is counted, not kept.
      const dropped = rows.length - good.length
      found.push(...good)
      ran.push({ id: source.id, found: good.length, dropped, error: null })
    } catch (cause) {
      // One source failing says nothing about the others. A sweep that stopped
      // here would be a pipeline a single outage could empty.
      ran.push({ id: source.id, found: 0, dropped: 0, error: String(cause?.message ?? cause) })
    }
  }
  return { found, ran }
}

// Removes rows found twice, keyed on `source:ref`. The first one wins, because sources are
// swept in the order the host registered them.
export function deduped(found) {
  const held = new Map()
  for (const row of found ?? []) {
    const key = `${row.source}:${row.ref}`
    if (!held.has(key)) held.set(key, row)
  }
  return [...held.values()]
}
