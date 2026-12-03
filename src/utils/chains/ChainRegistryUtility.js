// Every chain the host has, and the letter registry built from them. `chainOf` looks a letter's
// chain up in a map. Only one chain may have no source (the default); a second is refused at load.

import { createLetters, variant } from '../letters/LetterRegistryUtility.js'
import { letterIdFor } from './ChainManifestUtility.js'

/** The letters one chain registers: one per step per segment it is written for. */
function lettersOf(chain, segments) {
  const wanted =
    chain.segments === 'all' ? segments : segments.filter(one => chain.segments.includes(one))
  const made = []
  chain.steps.forEach((step, index) => {
    for (const one of step.variants) {
      for (const segment of wanted) {
        made.push(
          variant({
            id: one.id ?? letterIdFor(chain.id, one, segment),
            name: one.name ?? `${chain.name}${one.slug ? ` ${one.slug}` : ''}`,
            about: one.about ?? chain.about,
            segment,
            needs: one.needs,
            open: one.letter?.kind === 'code' ? one.letter.write : null,
            step: index + 1,
            when: one.when,
            condition: one.condition,
            status: one.status,
            weight: one.weight,
            family: chain.family,
            plain: one.plain,
            repeats: one.repeats,
            unsubscribeLink: one.unsubscribeLink,
            styled: one.styled,
            source: chain.source,
            chain: chain.id,
            at: step.at,
            channel: step.channel,
            letter: one.letter,
          })
        )
      }
    }
  })
  return made
}

// Builds the letter registry from the chain manifests and returns lookups read off both.
// `segments` sets the order letters are registered in; `firstFamily` defaults to the default chain's.
export function createChains({ chains, segments, segmentOf, firstFamily = null }) {
  if (!Array.isArray(chains) || !chains.length) {
    throw new TypeError('createChains needs at least one chain')
  }
  if (!Array.isArray(segments) || !segments.length) {
    throw new TypeError('createChains needs the segment list')
  }

  const ids = new Set()
  const sources = new Set()
  let fallback = null
  for (const chain of chains) {
    if (ids.has(chain.id)) throw new Error(`two chains share the id ${chain.id}`)
    ids.add(chain.id)
    if (chain.source === null) {
      if (fallback) {
        throw new Error(
          `${fallback.id} and ${chain.id} both name no source, so neither can be the chain a ` +
            'business falls to when no other claims it. One of them names a source.'
        )
      }
      fallback = chain
    } else {
      if (sources.has(chain.source)) {
        throw new Error(`two chains claim the source ${chain.source}`)
      }
      sources.add(chain.source)
    }
  }
  if (!fallback) {
    throw new Error(
      'no chain names a source of null, so a business carrying a source nothing claims would ' +
        'be on no chain at all and would sit in the queue unwritten to.'
    )
  }

  const letters = Object.freeze(chains.flatMap(chain => lettersOf(chain, segments)))
  const seen = new Set()
  for (const one of letters) {
    if (seen.has(one.id)) throw new Error(`two letters share the id ${one.id}`)
    seen.add(one.id)
  }

  const byId = new Map(chains.map(chain => [chain.id, chain]))
  const bySource = new Map(
    chains.filter(chain => chain.source !== null).map(chain => [chain.source, chain])
  )
  const byLetter = new Map(letters.map(one => [one.id, byId.get(one.chain)]))
  const byFamily = new Map(chains.map(chain => [chain.family, chain]))

  const bound = createLetters({
    letters,
    segmentOf,
    firstFamily: firstFamily ?? fallback.family,
    ownLetterSources: [...sources],
  })

  /** The chain a letter id belongs to, or null where nothing knows the id. */
  const chainOf = id => byLetter.get(id) ?? null

  // The chain a business is on: its own `chain` column, then the chain claiming its source, then
  // the default. An unknown chain in the column is skipped, so a retired chain falls back.
  const chainFor = prospect =>
    byId.get(prospect?.chain) ?? bySource.get(prospect?.source ?? null) ?? fallback

  /** The chain a family names, which is how a stored family is read back. */
  const chainByFamily = family => byFamily.get(family) ?? null

  /** A chain's step by number (from one), or null past its end, which means the chain has ended. */
  const stepAt = (chain, step) => chain?.steps?.[step - 1] ?? null

  /** Whether a chain has a step at this number. */
  const hasStep = (chain, step) => Boolean(stepAt(chain, step))

  /** The day a step is due, counted from the first letter on the chain; null past the end. */
  const dueAt = (chain, step) => stepAt(chain, step)?.at ?? null

  /** Days between one step and the one before it, which is what a reminder waits. */
  const gapBefore = (chain, step) => {
    const now = dueAt(chain, step)
    const before = dueAt(chain, step - 1)
    return now === null || before === null ? null : now - before
  }

  return Object.freeze({
    ...bound,
    chains: Object.freeze([...chains]),
    letters,
    segments: Object.freeze([...segments]),
    defaultChain: fallback,
    chainOf,
    chainFor,
    chainById: id => byId.get(id) ?? null,
    chainByFamily,
    stepAt,
    hasStep,
    dueAt,
    gapBefore,
  })
}
