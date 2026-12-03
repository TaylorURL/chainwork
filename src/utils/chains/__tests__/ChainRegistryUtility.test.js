// The registry built from the chains, letter for letter. Derived ids must match the ids stored on
// live messages, and a letter's chain is looked up in a map, not guessed from its name.

import { defineChain, fromCode } from '../ChainManifestUtility.js'
import { createChains } from '../ChainRegistryUtility.js'
import {
  BROKEN_SITE,
  FIVE,
  FOUR,
  INTRODUCTION,
  LAWSUIT,
  SEGMENTS,
  segmentOf,
} from '../../../constants/chains/__tests__/ChainFixtureConstants.js'
import {
  cases,
  check,
  finish,
  ok,
  refusal,
  same,
} from '../../checks/__tests__/CheckUtility.js'

const words = fromCode(() => ({ subject: 's', paragraphs: ['p'] }))
const built = createChains({ chains: FOUR, segments: SEGMENTS, segmentOf })

/** The ids already stored on live messages, in registry order. */
const STUDIO_IDS = [
  'scored-intro',
  'social-intro',
  'unmeasured-intro',
  'scored-intro-meeting',
  'social-intro-meeting',
  'unmeasured-intro-meeting',
  'scored-lawsuit',
  'social-lawsuit',
  'unmeasured-lawsuit',
  'scored-lawsuit-follow-up',
  'social-lawsuit-follow-up',
  'unmeasured-lawsuit-follow-up',
]

check("the two cold chains derive the studio's own ids, in its own order", () => {
  const cold = createChains({
    chains: [INTRODUCTION, LAWSUIT],
    segments: SEGMENTS,
    segmentOf,
  })
  same(cold.letters.map(one => one.id).join('\n'), STUDIO_IDS.join('\n'), 'ids')
})

check('a step is registered once per segment', () => {
  const perStep = FOUR.reduce((sum, chain) => sum + chain.steps.length, 0)
  same(built.letters.length, perStep * SEGMENTS.length, 'letters')
})

check('every letter carries the chain it came from', () =>
  same(
    built.letters.every(one => built.chainById(one.chain) !== null),
    true,
    'letters with a known chain'
  )
)

check("every letter carries its step's day and channel", () => {
  const meeting = built.letters.find(one => one.id === 'scored-intro-meeting')
  same(meeting.at, 14, 'at')
  same(meeting.channel, 'email', 'channel')
  same(meeting.step, 2, 'step')
})

check("a letter takes its chain's family, not its chain's id", () => {
  const intro = built.letters.find(one => one.id === 'scored-intro')
  same(intro.family, 'introduction', 'family')
  same(built.familyOf(intro), 'introduction', 'familyOf')
})

check("a letter takes its chain's source", () => {
  same(built.letters.find(one => one.id === 'scored-intro').source, null, 'intro source')
  same(built.letters.find(one => one.id === 'scored-lawsuit').source, 'lawsuits', 'lawsuit source')
})

check('a step that needs a column passes that need to its letters', () =>
  same(
    built.letters.find(one => one.id === 'scored-lawsuit').needs.join(','),
    'case_filed_on',
    'needs'
  )
)

check('a step that drops the unsubscribe line passes that to its letters', () =>
  same(
    built.letters.find(one => one.id === 'scored-intro-meeting').unsubscribeLink,
    false,
    'unsubscribeLink'
  )
)

check('a letter id answers with its own chain', () => {
  same(built.chainOf('scored-intro').id, 'intro', 'intro')
  same(built.chainOf('unmeasured-lawsuit-follow-up').id, 'lawsuit', 'lawsuit')
})

check('an id nothing knows answers with nothing, rather than with a guess', () =>
  same(built.chainOf('retired-letter-from-before'), null, 'chainOf')
)

check('a chain that shares a word with another is told apart from it', () => {
  // Both ids contain 'lawsuit', but they belong to two different chains.
  const appeal = defineChain({
    id: 'lawsuit-appeal',
    name: 'Lawsuit appeal',
    source: 'appeals',
    steps: [{ at: 0, channel: 'email', letter: words }],
  })
  const two = createChains({
    chains: [INTRODUCTION, LAWSUIT, appeal],
    segments: SEGMENTS,
    segmentOf,
  })
  same(two.chainOf('scored-lawsuit').id, 'lawsuit', 'the suit letter')
  same(two.chainOf('scored-lawsuit-appeal').id, 'lawsuit-appeal', 'the appeal letter')
})

check('a business is on the chain claiming its source', () => {
  same(built.chainFor({ source: 'lawsuits' }).id, 'lawsuit', 'a sued business')
  same(built.chainFor({ source: 'filings' }).id, 'new-business', 'a new business')
  same(built.chainFor({ source: 'preview' }).id, 'preview', 'a preview')
})

check('a business whose source nothing claims is on the default chain', () => {
  same(built.chainFor({ source: 'places' }).id, 'intro', 'from the map')
  same(built.chainFor({ source: null }).id, 'intro', 'from nowhere')
  same(built.chainFor({}).id, 'intro', 'from a row with no source at all')
})

check('the default chain is the one naming no source', () =>
  same(built.defaultChain.id, 'intro', 'defaultChain')
)

check('each chain states its own days', () => {
  same(built.dueAt(built.chainById('intro'), 2), 14, 'the cold intro reminder')
  same(built.dueAt(built.chainById('preview'), 2), 3, "the preview's first follow-up")
  same(built.dueAt(built.chainById('preview'), 4), 18, "the preview's last")
})

check('a step the chain does not have has no day', () => {
  same(built.dueAt(built.chainById('new-business'), 2), null, 'a second new-business letter')
  same(built.hasStep(built.chainById('new-business'), 2), false, 'hasStep')
})

check('the gap before a step is the days between it and the one before', () => {
  same(built.gapBefore(built.chainById('preview'), 3), 5, 'day 8 after day 3')
  same(built.gapBefore(built.chainById('intro'), 2), 14, 'the fortnight')
  same(built.gapBefore(built.chainById('intro'), 1), null, 'before the first')
})

const refuses = (what, chains, saying) =>
  check(`${what} is refused`, async () => {
    const said = await refusal(() => createChains({ chains, segments: SEGMENTS, segmentOf }))
    ok(said, 'it was accepted')
    ok(
      said.includes(saying),
      `the refusal said ${JSON.stringify(said)}, which does not mention ${JSON.stringify(saying)}`
    )
  })

refuses(
  'two chains with no source between them',
  [
    INTRODUCTION,
    defineChain({
      id: 'other',
      name: 'Other',
      steps: [{ at: 0, channel: 'email', letter: words }],
    }),
  ],
  'both name no source'
)

refuses('no chain with no source at all', [LAWSUIT], 'no chain names a source of null')

refuses(
  'two chains claiming one source',
  [
    INTRODUCTION,
    LAWSUIT,
    defineChain({
      id: 'suits-again',
      name: 'Again',
      source: 'lawsuits',
      steps: [{ at: 0, channel: 'email', letter: words }],
    }),
  ],
  'claim the source lawsuits'
)

refuses(
  'two letters with one id',
  [
    INTRODUCTION,
    defineChain({
      id: 'clash',
      name: 'Clash',
      source: 'clash',
      steps: [{ at: 0, channel: 'email', letter: words, id: 'scored-intro' }],
    }),
  ],
  'share the id scored-intro'
)

check('a registry with no chains is refused', async () =>
  ok(
    await refusal(() => createChains({ chains: [], segments: SEGMENTS, segmentOf })),
    'an empty list was accepted'
  )
)

check('a registry with no segments is refused', async () =>
  ok(
    await refusal(() => createChains({ chains: FOUR, segments: [], segmentOf })),
    'an empty segment list was accepted'
  )
)

check('a chain written for one segment registers for that one alone', () => {
  const scoredOnly = defineChain({
    id: 'scored-only',
    name: 'Scored only',
    source: 'scored-only',
    segments: ['scored'],
    steps: [{ at: 0, channel: 'email', letter: words }],
  })
  const narrowed = createChains({
    chains: [INTRODUCTION, scoredOnly],
    segments: SEGMENTS,
    segmentOf,
  })
  const its = narrowed.letters.filter(one => one.chain === 'scored-only')
  same(its.length, 1, 'letters')
  same(its[0].segment, 'scored', 'segment')
})

check('a chain can reach somebody by something other than a letter', () => {
  const five = createChains({ chains: FIVE, segments: SEGMENTS, segmentOf })
  const call = five.letters.find(one => one.id === 'scored-broken-site-call')
  same(call.channel, 'call', 'channel')
  same(call.open, null, 'the call carries no words')
  same(five.chainOf(call.id).id, 'broken-site', 'its chain')
})

check("a chain's own exit is carried onto the chain", () =>
  ok(BROKEN_SITE.exits.includes('cert_fixed'), 'the exit was dropped')
)

await finish({ hint: 'src/utils/chains/ChainRegistryUtility.js derives all of this from the manifests.' })

console.log(`chain registry: ${cases.length} checks passed`)
