// The segment a prospect is in, which picks the letter it gets. Worked out from the site and its
// score, never stored, so it can't go stale. Pure, so the console can bundle it.
import { hasNoSiteOfItsOwn, opportunityBand } from './OpportunityUtility.js'

/** The segments a prospect can sit in, strongest lead first. */
export const SEGMENTS = Object.freeze([
  'no-site',
  'slow-site',
  'fair-site',
  'sound-site',
  'unmeasured',
])

/** The segment for each opportunity band, for a business with its own site (Google's cut points). */
const BY_BAND = Object.freeze({
  strong: 'slow-site',
  fair: 'fair-site',
  weak: 'sound-site',
  none: 'unmeasured',
})

/** Which segment a prospect is in: one of SEGMENTS, or 'unmeasured' when nothing is known. */
export function segmentOf(prospect) {
  if (hasNoSiteOfItsOwn(prospect)) return 'no-site'
  return BY_BAND[opportunityBand(prospect)] ?? 'unmeasured'
}
