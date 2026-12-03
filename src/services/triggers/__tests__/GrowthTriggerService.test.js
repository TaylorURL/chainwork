/** When the growth trigger calls a business's reviews moving, and when it does not. */

import { growthOf, growthSource } from '../GrowthTriggerService.js'
import { cases, check, finish, same } from '../../../utils/checks/__tests__/CheckUtility.js'

const NOW = new Date('2026-10-28T12:00:00Z')
const ago = days => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString()

check('a business that has gained reviews quickly is a lead, and says how many', () => {
  const growth = growthOf({ rating_count: 18, rating_count_first: 6, created_at: ago(92) }, NOW)
  same(growth.gained, 12, 'the reviews gained')
  same(growth.says, 'the business has gained 12 Google reviews in the last 92 days', 'what it says')
})

check('a large business that gained the same number is not growing', () =>
  same(
    growthOf({ rating_count: 412, rating_count_first: 400, created_at: ago(92) }, NOW),
    null,
    'the growth'
  )
)

check('a business that gained a handful is not growing', () =>
  same(
    growthOf({ rating_count: 9, rating_count_first: 1, created_at: ago(92) }, NOW),
    null,
    'the growth'
  )
)

check('a business with only one count has not been read twice', () => {
  same(growthOf({ rating_count: 40, rating_count_first: null }, NOW), null, 'no first count')
  same(growthOf({ rating_count: null, rating_count_first: 6 }, NOW), null, 'no count now')
})

check('a business filed with no reviews and now with plenty is growing', () =>
  same(
    growthOf({ rating_count: 14, rating_count_first: 0, created_at: ago(40) }, NOW).gained,
    14,
    'gained'
  )
)

check('the growth source files only the businesses that are moving', async () => {
  const source = growthSource({
    rows: async () => [
      { id: 'moving', rating_count: 18, rating_count_first: 6, created_at: ago(92) },
      { id: 'still', rating_count: 412, rating_count_first: 400, created_at: ago(92) },
    ],
  })
  same((await source.find({ now: NOW })).map(one => one.ref).join(' '), 'moving', 'filed')
})

await finish({ hint: 'src/services/triggers holds the triggers; a chain file holds the words.' })

console.log(`growth trigger: ${cases.length} checks passed`)
