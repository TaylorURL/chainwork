/** Who the reactivation trigger asks again, who it never does, and that all four triggers share one sweep. */

import { builderSource } from '../../../adapters/builder/judge.js'
import { growthSource } from '../../../adapters/growth/judge.js'
import { listingSource } from '../../../adapters/listing/judge.js'
import {
  RESTS_FOR_DAYS,
  reactivationOf,
  reactivationSource,
} from '../../../adapters/reactivation/judge.js'
import { createSources, sweep } from '../../sources/SourceService.js'
import { cases, check, finish, ok, same } from '../../../utils/checks/__tests__/CheckUtility.js'

const NOW = new Date('2026-10-28T12:00:00Z')
const ago = days => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString()

check('a business put aside long enough ago is worth asking again, and says why', () => {
  const again = reactivationOf({ id: 'a', stage: 'unreachable', updated_at: ago(300) }, NOW)
  same(again.says, 'the site would not answer and no address was found', 'what it says')
  same(again.days, 300, 'the days')
})

check('each reason a business was put aside has its own words', () => {
  same(
    reactivationOf({ stage: 'skipped', updated_at: ago(300), skip_rule: 'a rule' }, NOW).says,
    'a rule put the business aside',
    'skipped'
  )
  same(
    reactivationOf({ stage: 'contacted', contacted_at: ago(300) }, NOW).says,
    'the business was written to and never replied',
    'contacted'
  )
})

check('a business put aside recently is left alone', () =>
  same(
    reactivationOf({ stage: 'unreachable', updated_at: ago(RESTS_FOR_DAYS - 10) }, NOW),
    null,
    'the answer'
  )
)

check('a business that replied is never asked again', () =>
  same(
    reactivationOf({ stage: 'contacted', contacted_at: ago(300), replied_at: ago(290) }, NOW),
    null,
    'the answer'
  )
)

check('a business that asked to stop is never asked again', () => {
  same(
    reactivationOf({ stage: 'contacted', contacted_at: ago(300), unsubscribed_at: ago(290) }, NOW),
    null,
    'unsubscribed'
  )
  same(
    reactivationOf({ stage: 'contacted', contacted_at: ago(300), suppressed: true }, NOW),
    null,
    'suppressed'
  )
})

check('a business whose address does not exist is never asked again', () =>
  same(
    reactivationOf({ stage: 'contacted', contacted_at: ago(300), bounced_at: ago(290) }, NOW),
    null,
    'the answer'
  )
)

check('a business somebody took out by hand stays out', () => {
  // A reason a rule composed can be revisited; a person's own sentence cannot.
  same(
    reactivationOf(
      { stage: 'skipped', updated_at: ago(300), skip_reason: 'owner is a friend' },
      NOW
    ),
    null,
    'by hand'
  )
  ok(
    reactivationOf(
      { stage: 'skipped', updated_at: ago(300), skip_reason: 'a chain', skip_rule: 'chain_domain' },
      NOW
    ),
    'a rule’s own reason was not revisited'
  )
})

check('a business at a stage this does not pick up from is left alone', () => {
  for (const stage of ['found', 'enriched', 'replied', 'anything-else']) {
    same(reactivationOf({ stage, updated_at: ago(300) }, NOW), null, stage)
  }
})

check('every trigger plugs into one sweep', async () => {
  const sources = createSources([
    listingSource({ rows: async () => [{ id: 'l', website: null }] }),
    builderSource({
      rows: async () => [{ id: 'b', website: 'b.test' }],
      read: async () => '<script src="//static.wixstatic.com/a.js">',
    }),
    growthSource({
      rows: async () => [{ id: 'g', rating_count: 18, rating_count_first: 6, created_at: ago(92) }],
    }),
    reactivationSource({
      rows: async () => [{ id: 'r', stage: 'unreachable', updated_at: ago(300) }],
    }),
  ])
  const swept = await sweep({ sources, context: { now: NOW } })
  same(
    swept.found.map(one => one.source).join(' '),
    'listing builder growing reactivation',
    'the sources'
  )
  same(swept.ran.filter(one => one.error).length, 0, 'the sources that failed')
})

await finish({ hint: 'src/adapters holds the triggers; a chain file holds the words.' })

console.log(`reactivation trigger: ${cases.length} checks passed`)
