// Which letter a business gets at each step, and when a chain has nothing left to send.
// Pure code with no database, clock or network, because a browser bundles it.

/** The states a variant can be in. Only a live one is ever chosen. */
export const VARIANT_STATUSES = Object.freeze(['live', 'paused', 'draft'])

/** One descriptor, frozen, with the defaults a letter ships with filled in. */
export function variant({
  id,
  name,
  about,
  segment,
  needs,
  open,
  step = 1,
  when = null,
  condition = null,
  status = 'live',
  weight = 1,
  // Null here; `familyOf` fills in the registry's first family when asked.
  family = null,
  plain = false,
  repeats = false,
  unsubscribeLink = true,
  styled = false,
  source = null,
  // Set by chain manifests: the chain, the day, the channel and the words.
  // A letter registered by hand leaves these unset.
  chain = null,
  at = null,
  channel = 'email',
  letter = null,
}) {
  return Object.freeze({
    id,
    name,
    about,
    segment,
    step,
    status,
    weight,
    family,
    plain,
    repeats,
    unsubscribeLink,
    styled,
    source,
    needs: Object.freeze([...needs]),
    when,
    condition,
    open,
    chain,
    at,
    channel,
    letter,
  })
}

/** The step a registry entry sends at, which is the first where it says nothing. */
export const stepOf = entry => entry.step ?? 1

// Whether a letter stands at `step`: its own step, or any later step if it repeats.
// Standing there doesn't mean it is sent: `drawn` prefers letters written for the step.
export const sendsAt = (entry, step) =>
  entry?.repeats ? step >= stepOf(entry) : stepOf(entry) === step

/** The most a variant may weigh, which is plenty for a ratio between a few of them. */
export const WEIGHT_MAX = 100

/** Picks one slice in proportion to its weight. A `roll` outside [0, 1) is clamped. */
function weighted(slices, roll) {
  const total = slices.reduce((sum, entry) => sum + entry.weight, 0)
  const point = (Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 1) : 0) * total
  let passed = 0
  for (const entry of slices) {
    passed += entry.weight
    if (point < passed) return entry
  }
  return slices[slices.length - 1]
}

// Whether a change would leave a segment with no live first letter. The console refuses such
// a change, since that segment's businesses would be skipped every run with no warning.
export function wouldEmptySegment(variants, id, change) {
  const target = variants.find(entry => entry.id === id)
  if (!target || stepOf(target) !== 1) return false
  const sends = entry =>
    entry.segment === target.segment &&
    (entry.source ?? null) === (target.source ?? null) &&
    stepOf(entry) === 1 &&
    entry.status === 'live' &&
    entry.weight > 0
  if (!variants.some(sends)) return false
  const after = variants.map(entry => (entry.id === id ? { ...entry, ...change } : entry))
  return !after.some(sends)
}

// Binds the registry to one list of letters (from `variant` or `registryOf`) and returns its
// functions. Businesses from `ownLetterSources` only ever get their own source's letters.
export function createLetters({ letters, segmentOf, firstFamily, ownLetterSources = [] }) {
  if (!Array.isArray(letters)) {
    throw new TypeError('createLetters needs a list of letters')
  }
  if (typeof segmentOf !== 'function') {
    throw new TypeError("createLetters needs segmentOf, which reads a row's segment")
  }
  if (typeof firstFamily !== 'string' || !firstFamily) {
    throw new TypeError('createLetters needs firstFamily, the family a letter naming none is in')
  }
  const VARIANTS = Object.freeze([...letters])
  const OWN_LETTER_SOURCES = Object.freeze([...ownLetterSources])
  const FIRST_FAMILY = firstFamily

  /** The source a row's letters are written for: its own where it has letters, null otherwise. */
  function letterSourceOf(prospect) {
    const source = prospect?.source ?? null
    return OWN_LETTER_SOURCES.includes(source) ? source : null
  }

  /** The family a registry entry belongs to, which is the first where it names none. */
  const familyOf = entry => entry?.family ?? FIRST_FAMILY

  /** The family of the first letter a business holds, or null if the registry doesn't know it. */
  function familyHeld(prospect, variants = VARIANTS) {
    const id = prospect?.variant_id
    const held = id ? variants.find(entry => entry.id === id) : null
    return held ? familyOf(held) : null
  }

  // The family a business continues in at `step`: the one it started in while that family has
  // live letters, otherwise null (any family), so it isn't left owed a letter no one sends.
  function familyAhead(prospect, variants = VARIANTS, step = 2) {
    const held = familyHeld(prospect, variants)
    const source = letterSourceOf(prospect)
    return liveAhead(variants, segmentOf(prospect ?? {}), step, held, source) ? held : null
  }

  // Whether a letter fits a business: same segment, every column it `needs`, and its own `when`
  // test. The picker and the console preview both use this.
  function fits(variant, prospect) {
    const row = prospect ?? {}
    return (
      variant.segment === segmentOf(row) &&
      (variant.source ?? null) === letterSourceOf(row) &&
      variant.needs.every(column => row[column] !== null && row[column] !== undefined) &&
      (typeof variant.when !== 'function' || Boolean(variant.when(row)))
    )
  }

  // The letter one business gets at `step`, or null. `roll` is a number in [0, 1) the caller draws;
  // `variants` is the registry with console settings applied (see withSettings).
  function pickVariant(prospect, variants = VARIANTS, roll = 0, step = 1) {
    const row = prospect ?? {}
    const segment = segmentOf(row)

    // A business keeps the letter already on its row while that letter's family still sends.
    // If the family is retired, nothing was sent yet, so a new letter is drawn.
    if (step === 1 && row.variant_id) {
      const kept = variants.find(entry => entry.id === row.variant_id)
      if (kept && liveAhead(variants, segment, 1, familyOf(kept), letterSourceOf(row))) return kept
    }

    // A first letter is drawn from every family; later letters stay in the first letter's family
    // while it still sends.
    return drawn(variants, row, roll, step, step === 1 ? null : familyAhead(row, variants, step))
  }

  // The live letters that fit a row at a step (in one family if named), drawn by weight.
  // Letters written for the step win over repeating letters that also stand at it.
  function drawn(variants, row, roll, step, family = null) {
    const eligible = variants.filter(
      entry =>
        sendsAt(entry, step) &&
        entry.status === 'live' &&
        entry.weight > 0 &&
        (family === null || familyOf(entry) === family) &&
        fits(entry, row)
    )
    const own = eligible.filter(entry => stepOf(entry) === step)
    const pool = own.length ? own : eligible
    return pool.length ? weighted(pool, roll) : null
  }

  // Whether the chain has any live letter left at `step` or later. A business not yet written to
  // needs a live first letter, so pausing a chain's first letters stops it for new businesses.
  function liveAhead(variants, segment, step, family = null, source = null) {
    return variants.some(
      entry =>
        entry.segment === segment &&
        (entry.source ?? null) === source &&
        (sendsAt(entry, step) || (step > 1 && stepOf(entry) > step)) &&
        entry.status === 'live' &&
        entry.weight > 0 &&
        (family === null || familyOf(entry) === family)
    )
  }

  // The registry with the console's stored settings (`outreach_variants` rows) applied on top.
  // Unknown ids and values the sender can't use are ignored, so a bad row can't empty a segment.
  function withSettings(variants = VARIANTS, rows = []) {
    const stored = new Map((rows ?? []).filter(row => row?.id).map(row => [row.id, row]))
    return Object.freeze(
      variants.map(entry => {
        const row = stored.get(entry.id)
        if (!row) return entry
        const status = VARIANT_STATUSES.includes(row.status) ? row.status : entry.status
        const weight =
          Number.isInteger(row.weight) && row.weight >= 0 && row.weight <= WEIGHT_MAX
            ? row.weight
            : entry.weight
        return Object.freeze({ ...entry, status, weight })
      })
    )
  }

  /** The variant an id names, or null where nothing does. */
  function variantById(id) {
    return VARIANTS.find(entry => entry.id === id) ?? null
  }

  return {
    VARIANTS,
    FIRST_FAMILY,
    OWN_LETTER_SOURCES,
    letterSourceOf,
    familyOf,
    familyHeld,
    familyAhead,
    fits,
    pickVariant,
    liveAhead,
    withSettings,
    variantById,
    /** Re-exported so a bound registry offers every function from one place. */
    stepOf,
    sendsAt,
    wouldEmptySegment: (variants = VARIANTS, id, change) => wouldEmptySegment(variants, id, change),
    VARIANT_STATUSES,
    WEIGHT_MAX,
  }
}
