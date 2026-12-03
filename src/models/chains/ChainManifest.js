// A chain as one declaration. defineChain checks it when the file loads, not at send time.
// `at` counts days from the first letter on the chain, so a late step doesn't push later ones back.

/** The ways a step can reach somebody. A host registers an adapter per channel. */
export const CHANNELS = Object.freeze(['email', 'call', 'sms', 'post', 'retarget'])

/** What a chain says about whether its steps spend the day's sending cap. */
export const CAP_POLICIES = Object.freeze(['first-step-only', 'every-step', 'never'])

/** The exits every chain has whether it names them or not. */
export const STANDING_EXITS = Object.freeze(['replied', 'unsubscribed', 'bounced'])

/** Words written in code: `write(prospect, context)` returns the subject and paragraphs. */
export function fromCode(write) {
  if (typeof write !== 'function') throw new TypeError('fromCode needs a function')
  return Object.freeze({ kind: 'code', write })
}

// Words written ahead of time for one business, stored in `column` on its row.
// If `ready(held)` is given and fails, the step is held instead of sent.
export function fromRow(column, { version = null, ready = null } = {}) {
  if (typeof column !== 'string' || !column) throw new TypeError('fromRow needs a column name')
  if (ready !== null && typeof ready !== 'function') {
    throw new TypeError('fromRow ready, where given, is a function')
  }
  return Object.freeze({ kind: 'row', column, version, ready })
}

/** The slug a step's derived id is built on. */
const slugOf = step => (step.slug ?? '').trim()

// Step one's id is `segment-chain`, and each later step adds `-slug`.
// Ids are stored on every sent message, so never change this rule.
export function letterIdFor(chain, step, segment) {
  const slug = slugOf(step)
  return slug ? `${segment}-${chain}-${slug}` : `${segment}-${chain}`
}

const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function checkStep(step, index, chain, faults) {
  const where = `${chain.id} step ${index + 1}`
  if (!isPlainObject(step)) {
    faults.push(`${where} is not an object`)
    return
  }
  if (!Number.isInteger(step.at) || step.at < 0) {
    faults.push(`${where} needs \`at\`, whole days after the first letter, and nought or more`)
  }
  if (index === 0 && step.at !== 0) {
    faults.push(`${where} is the first step, so its \`at\` is nought`)
  }
  if (!CHANNELS.includes(step.channel)) {
    faults.push(
      `${where} names channel ${JSON.stringify(step.channel)}, which is not one of ${CHANNELS.join(', ')}`
    )
  }
  if (index > 0 && !slugOf(step)) {
    faults.push(
      `${where} needs a \`slug\`, since its id is built from it and step one took the bare chain id`
    )
  }
  const alternatives = Array.isArray(step.variants) && step.variants.length ? step.variants : [step]
  if (step.variants != null && !Array.isArray(step.variants)) {
    faults.push(`${where} has \`variants\` that is not a list of letters`)
  }
  alternatives.forEach((one, nth) => {
    const which = alternatives.length > 1 ? `${where} variant ${nth + 1}` : where
    if (one.letter != null && !['code', 'row'].includes(one.letter.kind)) {
      faults.push(`${which} has a \`letter\` that is neither fromCode nor fromRow`)
    }
    if (step.channel === 'email' && one.letter == null) {
      faults.push(`${which} sends email and names no \`letter\`, so it has no words`)
    }
    if (nth > 0 && !slugOf(one)) {
      faults.push(
        `${which} is a second letter at the same step and names no \`slug\`, so it would take ` +
          'the id of the first'
      )
    }
    if (one.weight != null && (!Number.isInteger(one.weight) || one.weight < 0)) {
      faults.push(`${which} has a \`weight\` that is not nought or a positive whole number`)
    }
  })
  if (step.needs != null && !Array.isArray(step.needs)) {
    faults.push(`${where} has \`needs\` that is not a list of column names`)
  }
  if (step.when != null && typeof step.when !== 'function') {
    faults.push(`${where} has a \`when\` that is not a function`)
  }
  if (step.weight != null && (!Number.isInteger(step.weight) || step.weight < 0)) {
    faults.push(`${where} has a \`weight\` that is not nought or a positive whole number`)
  }
}

/** One letter at a step, frozen. */
function alternative(one, step) {
  return Object.freeze({
    slug: one.slug ?? step.slug ?? '',
    id: one.id ?? null,
    name: one.name ?? step.name ?? null,
    about: one.about ?? step.about ?? null,
    letter: one.letter ?? null,
    needs: Object.freeze([...(one.needs ?? step.needs ?? [])]),
    when: one.when ?? step.when ?? null,
    condition: one.condition ?? step.condition ?? null,
    weight: one.weight ?? step.weight ?? 1,
    status: one.status ?? step.status ?? 'live',
    repeats: one.repeats ?? step.repeats ?? false,
    plain: one.plain ?? step.plain ?? true,
    styled: one.styled ?? step.styled ?? false,
    unsubscribeLink: one.unsubscribeLink ?? step.unsubscribeLink ?? true,
  })
}

/** One step, frozen, with the defaults a step ships with filled in. */
function step({
  at,
  channel,
  slug = '',
  id = null,
  letter = null,
  needs = [],
  when = null,
  weight = 1,
  status = 'live',
  repeats = false,
  plain = true,
  styled = false,
  unsubscribeLink = true,
  name = null,
  about = null,
  condition = null,
  variants = null,
}) {
  const shape = {
    at,
    channel,
    slug,
    id,
    name,
    about,
    letter,
    needs,
    when,
    condition,
    weight,
    status,
    repeats,
    plain,
    styled,
    unsubscribeLink,
  }
  const letters = (Array.isArray(variants) && variants.length ? variants : [shape]).map(one =>
    alternative(one, shape)
  )
  return Object.freeze({
    ...shape,
    needs: Object.freeze([...needs]),
    // Every letter this step may send. One, unless the step is testing two
    // against each other; the registry draws between them by weight.
    variants: Object.freeze(letters),
  })
}

// Checks a chain spec and returns it frozen, or throws one error listing every fault.
// `source: null` makes it the default chain (only one may be); `family` defaults to `id`.
export function defineChain(spec) {
  const faults = []
  if (!isPlainObject(spec)) throw new TypeError('defineChain takes an object')
  const { id, name } = spec
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)) {
    faults.push(
      `a chain id is lower case, starts with a letter, and holds only letters, digits and hyphens; this one is ${JSON.stringify(id)}`
    )
  }
  if (typeof name !== 'string' || !name) faults.push(`chain ${id} needs a name`)
  const steps = Array.isArray(spec.steps) ? spec.steps : null
  if (!steps || !steps.length) {
    faults.push(`chain ${id} needs at least one step`)
  } else {
    steps.forEach((one, index) => checkStep(one, index, { id }, faults))
    const days = steps.map(one => one?.at)
    for (let i = 1; i < days.length; i += 1) {
      if (!(days[i] > days[i - 1])) {
        faults.push(
          `chain ${id} has step ${i + 1} on day ${days[i]}, which is not after step ${i} on day ${days[i - 1]}`
        )
      }
    }
    const slugs = steps.flatMap((one, index) => {
      const alternatives =
        Array.isArray(one?.variants) && one.variants.length ? one.variants : [one]
      return alternatives.map((each, nth) =>
        index === 0 && nth === 0 ? '' : slugOf(each) || slugOf(one)
      )
    })
    if (new Set(slugs).size !== slugs.length) {
      faults.push(`chain ${id} uses one slug for two letters, which would give them one id`)
    }
  }
  if (spec.spendsDailyCap != null && !CAP_POLICIES.includes(spec.spendsDailyCap)) {
    faults.push(
      `chain ${id} has spendsDailyCap ${JSON.stringify(spec.spendsDailyCap)}, which is not one of ${CAP_POLICIES.join(', ')}`
    )
  }
  if (
    spec.expiresAfter != null &&
    (!Number.isInteger(spec.expiresAfter) || spec.expiresAfter <= 0)
  ) {
    faults.push(
      `chain ${id} has expiresAfter ${JSON.stringify(spec.expiresAfter)}, which is not a positive whole number of days`
    )
  }
  if (spec.segments != null && spec.segments !== 'all' && !Array.isArray(spec.segments)) {
    faults.push(`chain ${id} has segments that are neither 'all' nor a list`)
  }
  if (faults.length)
    throw new Error(`chain ${id ?? '(unnamed)'} is not valid:\n- ${faults.join('\n- ')}`)

  return Object.freeze({
    id,
    name,
    about: spec.about ?? '',
    family: spec.family ?? id,
    source: spec.source ?? null,
    segments:
      spec.segments === 'all' || spec.segments == null ? 'all' : Object.freeze([...spec.segments]),
    sender: Object.freeze({ ...(spec.sender ?? {}) }),
    spendsDailyCap: spec.spendsDailyCap ?? 'first-step-only',
    exits: Object.freeze([...STANDING_EXITS, ...(spec.exits ?? [])]),
    expiresAfter: spec.expiresAfter ?? null,
    steps: Object.freeze(steps.map(step)),
  })
}
