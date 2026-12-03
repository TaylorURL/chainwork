// What a business is owed next on a chain, and whether it is due. Steps count from the first letter,
// so a late step catches up instead of pushing the rest back. The caller passes the time.

const DAY_MS = 24 * 60 * 60 * 1000

/** The reasons a chain ends, in the order they are read. */
export const ENDINGS = Object.freeze({
  REPLIED: 'replied',
  UNSUBSCRIBED: 'unsubscribed',
  BOUNCED: 'bounced',
  EXPIRED: 'expired',
  COMPLETE: 'complete',
  EXITED: 'exited',
})

const instantOf = value => {
  const at = value instanceof Date ? value.getTime() : Date.parse(value ?? '')
  return Number.isFinite(at) ? at : null
}

// Replied, unsubscribed and bounced end every chain, so they are checked here,
// not left to each chain file.
function standingEnd(prospect) {
  if (prospect?.replied_at) return ENDINGS.REPLIED
  if (prospect?.unsubscribed_at || prospect?.suppressed) return ENDINGS.UNSUBSCRIBED
  if (prospect?.bounced_at) return ENDINGS.BOUNCED
  return null
}

/** The chain's own exits: a string names a column that ends the chain when set; a function is asked. */
function ownEnd(chain, prospect) {
  for (const exit of chain.exits) {
    if (typeof exit === 'function') {
      if (exit(prospect)) return ENDINGS.EXITED
      continue
    }
    // The standing exits were already read above from their real columns, so skip them here.
    if (['replied', 'unsubscribed', 'bounced'].includes(exit)) continue
    if (prospect?.[exit]) return ENDINGS.EXITED
  }
  return null
}

// What a business is owed on one chain: the next step (`owed`), when it is due, whether it is
// ready, and why the chain ended, if it did. `sent` lists `{ step, sent_at }`.
export function dueOn({ chain, prospect, sent = [], now }) {
  const at = instantOf(now)
  if (at === null) throw new TypeError('dueOn needs the moment it is being asked about')

  const steps = new Map()
  for (const row of sent) {
    const step = Number.isInteger(row?.step) ? row.step : 1
    const when = instantOf(row?.sent_at)
    if (when === null) continue
    /** The earliest send of a step is the one counted, since a step sent twice was owed once. */
    if (!steps.has(step) || when < steps.get(step)) steps.set(step, when)
  }
  const sentSteps = [...steps.keys()].sort((a, b) => a - b)
  const started = steps.has(1) ? steps.get(1) : sentSteps.length ? steps.get(sentSteps[0]) : null
  const startedAt = started === null ? null : new Date(started).toISOString()

  const nothing = ended => ({
    owed: null,
    dueAt: null,
    ready: false,
    ended,
    step: null,
    sentSteps,
    startedAt,
  })

  const stopped = standingEnd(prospect) ?? ownEnd(chain, prospect)
  if (stopped) return nothing(stopped)

  // Whatever the chain built comes down on its `expiresAfter` day, whatever step it reached.
  if (chain.expiresAfter !== null && started !== null) {
    if (at >= started + chain.expiresAfter * DAY_MS) return nothing(ENDINGS.EXPIRED)
  }

  const owed = (sentSteps.length ? Math.max(...sentSteps) : 0) + 1
  const step = chain.steps[owed - 1] ?? null
  if (!step) return nothing(ENDINGS.COMPLETE)

  // Nothing sent yet: the first step is due as soon as the queue picks the business.
  if (started === null) {
    return {
      owed,
      dueAt: null,
      ready: true,
      ended: null,
      step,
      sentSteps,
      startedAt,
    }
  }

  const due = started + step.at * DAY_MS
  return {
    owed,
    dueAt: new Date(due).toISOString(),
    ready: at >= due,
    ended: null,
    step,
    sentSteps,
    startedAt,
  }
}

// Every business ready for its next step, oldest due first. `step`, if given, keeps only
// businesses owed that step (the send job asks for first letters and reminders separately).
export function readyNow({ registry, prospects, sent, now, step = null }) {
  const found = []
  for (const prospect of prospects ?? []) {
    const chain = registry.chainFor(prospect)
    if (!chain) continue
    const answer = dueOn({
      chain,
      prospect,
      sent: sent?.get?.(prospect.id) ?? [],
      now,
    })
    if (!answer.ready || answer.ended) continue
    if (step !== null && answer.owed !== step) continue
    found.push({
      prospect,
      chain,
      owed: answer.owed,
      step: answer.step,
      dueAt: answer.dueAt,
    })
  }
  // Oldest due first; businesses owed their first step go last, so chains already running aren't
  // crowded out by new leads. Ties sort by id, so two runs give the same order.
  return found.sort((a, b) => {
    if (a.dueAt === null || b.dueAt === null) {
      if (a.dueAt === b.dueAt) return String(a.prospect.id).localeCompare(String(b.prospect.id))
      return a.dueAt === null ? 1 : -1
    }
    if (a.dueAt === b.dueAt) return String(a.prospect.id).localeCompare(String(b.prospect.id))
    return a.dueAt < b.dueAt ? -1 : 1
  })
}
