/** What the listing trigger files as a fault, and what it refuses to. */

import { listingFaultOf, listingSource } from '../ListingTriggerService.js'
import { cases, check, finish, same } from '../../../utils/checks/__tests__/CheckUtility.js'

const NOW = new Date('2026-10-28T12:00:00Z')
const sound = { id: 'a', website: 'a.test', place_photos: [1, 2, 3], rating_count: 40 }

check('a listing with no website is the strongest of these', () =>
  same(listingFaultOf({ ...sound, website: null }).fault, 'no-site', 'the fault')
)

check('a listing with too few photographs is a fault, and counts them', () => {
  same(
    listingFaultOf({ ...sound, place_photos: [] }).says,
    'the Google listing has no photographs on it',
    'none'
  )
  same(
    listingFaultOf({ ...sound, place_photos: [1] }).says,
    'the Google listing has 1 photograph on it',
    'one'
  )
})

check('a listing with too few reviews is a fault, and counts them', () => {
  same(
    listingFaultOf({ ...sound, rating_count: 0 }).says,
    'the Google listing has no reviews on it',
    'none'
  )
  same(
    listingFaultOf({ ...sound, rating_count: 1 }).says,
    'the Google listing has 1 review on it',
    'one'
  )
})

check('a listing marked temporarily closed is read first of all', () =>
  same(
    listingFaultOf({ ...sound, website: null, business_status: 'CLOSED_TEMPORARILY' }).fault,
    'marked-closed',
    'the fault'
  )
)

check('a sound listing is no fault', () => same(listingFaultOf(sound), null, 'the fault'))

check('a business that is genuinely closed is not a lead', () =>
  same(
    listingFaultOf({ ...sound, website: null, business_status: 'PERMANENTLY_CLOSED' }),
    null,
    'the fault'
  )
)

check('a listing nobody has read properly is not called empty', () => {
  // No review count at all means the sweep has not read it, which is a
  // different thing from a business with no reviews.
  same(listingFaultOf({ ...sound, rating_count: null }), null, 'no count at all')
  same(
    listingFaultOf({ ...sound, place_photos: null, rating_count: 40 }),
    null,
    'no photo list at all'
  )
})

check('the listing source files only the listings with something missing', async () => {
  const source = listingSource({ rows: async () => [sound, { ...sound, id: 'b', website: null }] })
  const found = await source.find({ now: NOW })
  same(found.map(one => one.ref).join(' '), 'b', 'the listings filed')
  same(found[0].source, 'listing', 'the source')
})

await finish({ hint: 'src/services/triggers holds the triggers; a chain file holds the words.' })

console.log(`listing trigger: ${cases.length} checks passed`)
