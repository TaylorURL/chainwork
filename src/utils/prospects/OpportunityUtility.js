// What an audit score means as a sales lead: a slow site (low score) is a strong lead. Bands use
// Google's cut points. A business with no site of its own is the strongest lead of all.
import { FAIR_FLOOR, GOOD_FLOOR } from '../audits/AuditBandUtility.js'
import { hostOf, platformOf } from './PlatformUtility.js'

/** The bands a prospect can sit in, strongest lead first. */
export const OPPORTUNITY_BANDS = ['strong', 'fair', 'weak', 'none']

/** Where a prospect nothing has been measured on sorts: after every scored one. */
const UNMEASURED_RANK = 1000

// Whether a business has no site of its own to score: `site_kind` 'none' or 'social', or (when
// unset) a listed host on the platform list. A row with neither is unread, so it returns false.
export function hasNoSiteOfItsOwn(prospect) {
  if (prospect?.site_kind) return prospect.site_kind === 'social' || prospect.site_kind === 'none'
  return Boolean(platformOf(hostOf(prospect?.website)))
}

/** The score as a whole number inside the scale, or null where nothing was measured. */
export function auditScore(prospect) {
  const raw = prospect?.audit_score
  if (raw === null || raw === undefined || raw === '') return null
  const score = Number(raw)
  if (!Number.isFinite(score)) return null
  return Math.min(100, Math.max(0, Math.round(score)))
}

/** Which band a prospect sits in: `strong`, `fair`, `weak`, or `none`. */
export function opportunityBand(prospect) {
  if (hasNoSiteOfItsOwn(prospect)) return 'strong'
  const score = auditScore(prospect)
  if (score === null) return 'none'
  if (score >= GOOD_FLOOR) return 'weak'
  if (score >= FAIR_FLOOR) return 'fair'
  return 'strong'
}

// Where a prospect falls, best lead first: no site of its own, then scored sites,
// then rows with no score at all.
export function opportunityRank(prospect) {
  if (hasNoSiteOfItsOwn(prospect)) return 0
  const score = auditScore(prospect)
  return score === null ? UNMEASURED_RANK : score + 1
}
