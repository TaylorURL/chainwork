// The send queue's ranking, kept in one place so the read that fetches rows and the sort agree:
// if they disagree, the best leads silently drop out. Pure, so a browser can bundle it.
import { auditScore } from '../prospects/OpportunityUtility.js'
import { isYoung } from '../prospects/YouthUtility.js'
import { LAWSUIT_SOURCE } from '../prospects/LawsuitUtility.js'

// The `source` on a row from someone who ran the speed check on their own business.
// The bridge writes it and the rank reads it, so both import it from here.
export const ASKED_SOURCE = 'speed-check'

// Where a business just sued over its website sorts: ahead of everything,
// since the letter only helps while the defendant is choosing who fixes the site.
export const SUED_RANK = -4

/** Where a business that asked sorts, which is ahead of everything but a lawsuit. */
export const ASKED_RANK = -3

/** Where a listing that reads as young sorts, behind only the ones who asked. */
export const YOUNG_RANK = -2

/** Where a business with no site of its own sorts, which is ahead of every score. */
export const SOCIAL_RANK = -1

/** Where a prospect with no reading sorts, which is behind every real score. */
export const DEFAULT_RANK = 101

// Where one prospect falls in the queue; lower is stronger. The first rule that matches wins.
// Scored sites keep their score (0 to 100); rows with no score get DEFAULT_RANK.
export function rankOf(prospect) {
  if (!prospect) return DEFAULT_RANK
  if (prospect.source === LAWSUIT_SOURCE) return SUED_RANK
  if (prospect.source === ASKED_SOURCE) return ASKED_RANK
  if (isYoung(prospect)) return YOUNG_RANK
  if (prospect.site_kind === 'social') return SOCIAL_RANK
  return auditScore(prospect) ?? DEFAULT_RANK
}

// Whether a row ranks ahead of every scored row. The candidate read orders on `audit_score`,
// which these rows don't have, so it must keep every row this returns true for.
export function ranksAhead(prospect) {
  return rankOf(prospect) < 0
}
