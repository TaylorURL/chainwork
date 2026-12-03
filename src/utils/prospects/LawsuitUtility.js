// Businesses just sued in federal court over website accessibility (nature of suit 446), read from
// CourtListener. Only suits whose complaint names the website are filed. Pure apart from the fetch passed in.

/** What `outreach_prospects.source` says on a row filed from a lawsuit. */
export const LAWSUIT_SOURCE = 'courtlistener'

export const SEARCH_ENDPOINT = 'https://www.courtlistener.com/api/rest/v4/search/'
const SITE = 'https://www.courtlistener.com'

/** Americans with Disabilities - Other, the nature of suit a Title III website case files under. */
export const NATURE_OF_SUIT = '446'

// A 446 suit is a website suit when its complaint mentions a screen reader (or WCAG) and a website.
// Requiring both leaves out building suits that mention a site in passing.
export const WEBSITE_SUIT_QUERY =
  '("screen reader" OR "screen-reader" OR "screen-reading" OR "screen reading" OR WCAG) AND (website OR "web site")'

/** Hosts a complaint names that are never the defendant's: standards, guidance, courts, tools. */
const NOT_THE_DEFENDANT = [
  'w3.org',
  'ada.gov',
  'justice.gov',
  'uscourts.gov',
  'courtlistener.com',
  'pacer.gov',
  'section508.gov',
  'nvaccess.org',
  'freedomscientific.com',
  'apple.com',
  'microsoft.com',
  'google.com',
  'webaim.org',
]

/** The search URL for website suits filed on or after a day. */
export function suitsUrl(filedAfter) {
  const params = new URLSearchParams({
    type: 'r',
    nature_of_suit: NATURE_OF_SUIT,
    q: WEBSITE_SUIT_QUERY,
    filed_after: filedAfter,
    order_by: 'dateFiled desc',
  })
  return `${SEARCH_ENDPOINT}?${params}`
}

// The search URL asking one docket for the text around the site's address.
// Searches `www` and schemes first, since a bare domain also matches words like "e-commerce".
export function siteUrl(docketId, terms = '(www OR https OR http)') {
  const params = new URLSearchParams({
    type: 'r',
    q: `docket_id:${docketId} AND ${terms}`,
    highlight: 'on',
  })
  return `${SEARCH_ENDPOINT}?${params}`
}

/** The fallback terms for a complaint that wrote the address bare. */
export const BARE_DOMAIN_TERMS = '(com OR org OR net OR co OR us)'

// The defendant named first in a caption ("Doe v. Riverside Dance Studio, Inc."),
// with any "et al." dropped.
export function defendantOf(caseName) {
  const caption = String(caseName ?? '')
  const at = caption.search(/\s+v\.?\s+/i)
  if (at < 0) return null
  const rest = caption.slice(at).replace(/^\s+v\.?\s+/i, '')
  const name = rest
    .replace(/[,\s]*et[,.\s]*al\.?\s*$/i, '')
    .replace(/[\s,]+$/, '')
    // Keep the full stop on an abbreviation (Inc.); drop one left from the caption's punctuation.
    .replace(/(?<!\b(?:Inc|Co|Corp|Ltd|Bros))\.$/, '')
    .trim()
  return name || null
}

// The defendant's site from a highlighted complaint snippet, as an https origin. The <mark> tags
// are removed first; hosts the complaint cites as references (NOT_THE_DEFENDANT) are skipped.
export function websiteIn(snippet) {
  const text = String(snippet ?? '')
    .replace(/<\/?mark>/gi, '')
    .replace(/\s+/g, ' ')
  const hosts = text.matchAll(
    /(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?![a-z0-9-])/gi
  )
  for (const match of hosts) {
    const host = match[1].toLowerCase()
    // "Defendant.The" looks like a host, so a host must have a scheme, a www, or a known ending.
    const written =
      /^(?:https?:\/\/|www\.)/i.test(match[0]) ||
      /\.(?:com|org|net|co|us|shop|store|biz|info|nyc|io)$/.test(host)
    if (!written) continue
    if (NOT_THE_DEFENDANT.some(known => host === known || host.endsWith(`.${known}`))) continue
    return `https://${host}`
  }
  return null
}

/** The first snippet on a docket's matched documents that names a site. */
export function websiteOfResult(result) {
  for (const document of result?.recap_documents ?? []) {
    const site = websiteIn(document?.snippet)
    if (site) return site
  }
  return null
}

// Whether a home page is a Shopify store. A store's fix lives in its theme, not a rebuild,
// so stores are skipped.
export function isShopify(html) {
  return /cdn\.shopify\.com|shopify\.theme|window\.Shopify\b|myshopify\.com/i.test(
    String(html ?? '')
  )
}

// Whether a host's DNS answer is Shopify's (a myshopify.com CNAME or 23.227.38.0/24).
// Needed because Shopify often shows strangers a rate-limit page with no Shopify markers.
export function isShopifyDns({ cnames = [], addresses = [] } = {}) {
  return (
    cnames.some(name => /(?:^|\.)myshopify\.com\.?$/i.test(String(name))) ||
    addresses.some(address => String(address).startsWith('23.227.38.'))
  )
}

/** Whether a site's `/cart.js` body is a Shopify cart (works even behind Cloudflare). */
export function isShopifyCart(body) {
  try {
    const cart = JSON.parse(String(body ?? ''))
    return Boolean(cart && typeof cart.token === 'string' && 'item_count' in cart)
  } catch {
    return false
  }
}

/** Why a store is skipped, in the words the console shows. */
export const SHOPIFY_REASON = 'Runs on Shopify, so the fix is in its theme rather than a rebuild.'

// One suit as a prospect row, or null if the caption names no defendant.
// The docket id is `source_ref`, so a suit read again next run is the same row.
export function prospectOfSuit(result, website) {
  const name = defendantOf(result?.caseName)
  if (!result?.docket_id || !name) return null
  const path = result.docket_absolute_url ?? `/docket/${result.docket_id}/`
  return {
    source: LAWSUIT_SOURCE,
    source_ref: String(result.docket_id),
    name,
    website: website ?? null,
    case_name: result.caseName ?? null,
    case_number: result.docketNumber ?? null,
    case_court: result.court ?? null,
    case_filed_on: result.dateFiled ?? null,
    case_url: `${SITE}${path}`,
  }
}

/** The court as a letter names it: "the Southern District of New York", not "District Court, S.D. New York". */
export function courtPhrase(court) {
  const text = String(court ?? '').trim()
  const sided = text.match(/^District Court,\s*([NSEWCM])\.\s*D\.\s*(.+)$/i)
  if (sided) {
    const sides = {
      N: 'Northern',
      S: 'Southern',
      E: 'Eastern',
      W: 'Western',
      C: 'Central',
      M: 'Middle',
    }
    return `the ${sides[sided[1].toUpperCase()]} District of ${sided[2].trim()}`
  }
  const whole = text.match(/^District Court,\s*D\.\s*(.+)$/i)
  if (whole) return `the District of ${whole[1].trim()}`
  return 'federal court'
}
