// Reads which builder made a site from the page it serves. Only builders worth replacing are leads.

/** The builders a letter is worth writing about, and how a page gives each away. */
export const BUILDERS = Object.freeze([
  { id: 'wix', name: 'Wix', marks: ['wix.com', 'X-Wix-', 'wixstatic.com', '_wixCIDX'] },
  { id: 'weebly', name: 'Weebly', marks: ['weebly.com', 'weeblycloud', '__weebly'] },
  { id: 'godaddy', name: 'GoDaddy Website Builder', marks: ['godaddysites.com', 'wsimg.com'] },
  {
    id: 'squarespace-5',
    name: 'Squarespace 5',
    marks: ['squarespace.com/universal/scripts-compressed/sqs-5'],
  },
  { id: 'homestead', name: 'Homestead', marks: ['homestead.com', 'homesteadcloud.com'] },
  { id: 'yola', name: 'Yola', marks: ['yolasite.com'] },
  { id: 'webs', name: 'Webs.com', marks: ['webs.com', 'websimages.com'] },
  { id: 'sitebuilder', name: 'SiteBuilder', marks: ['sitebuilder.com', 'sitelio.com'] },
  { id: 'frontpage', name: 'Microsoft FrontPage', marks: ['FrontPage', '_vti_bin'] },
  { id: 'dreamweaver', name: 'Adobe Dreamweaver', marks: ['Adobe Dreamweaver', 'Adobe GoLive'] },
])

// Builders that are fine for a small business, so their sites aren't leads.
// Page builders count too: missing 'Elementor' once marked a good WordPress site as old.
export const LEFT_ALONE = Object.freeze([
  'Squarespace',
  'Shopify',
  'Webflow',
  'WordPress',
  'WooCommerce',
  'Elementor',
  'Divi',
  'Beaver Builder',
  'WPBakery',
  'Oxygen',
  'Bricks',
  'Drupal',
  'Ghost',
  'Hugo',
  'Next.js',
  'Astro',
  'Gatsby',
])

/** Whose mark is in a page, or null where none is. */
export function builderIn(html) {
  const page = String(html ?? '')
  if (!page) return null
  for (const builder of BUILDERS) {
    if (builder.marks.some(mark => page.includes(mark))) return builder
  }
  return null
}

/** How much of a generator tag is the product's name, before its own notes. */
const GENERATOR_MAX = 40

// The product and version from the generator tag, or null. Notes after a semicolon are cut,
// so a letter never quotes page settings back at the reader.
export function generatorIn(html) {
  const found = String(html ?? '').match(
    /<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)["']/i
  )
  if (!found) return null
  const said = found[1].split(';')[0].trim()
  return said ? said.slice(0, GENERATOR_MAX).trim() : null
}

/** The studio named in the footer credit, or null. A closed studio leaves nobody looking after the site. */
export function creditIn(html) {
  const page = String(html ?? '')
  // Credit words, then a name starting with a capital, which keeps "site by the owner" out.
  const found = page.match(
    /\b(?:site|website|design(?:ed)?|develop(?:ed)?|built|made|created)\s+(?:and\s+\w+\s+)?(?:by|:)\s*(?:<[^>]*>\s*)*([A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,3})/i
  )
  if (!found) return null
  const name = found[1].trim()
  // A single lower-case word after "by" is a sentence rather than a studio.
  return /^[A-Z]/.test(name) ? name : null
}

/**
 * What is worth writing to this business about, or null where nothing is.
 *
 * @param {string} html The page it serves.
 * @returns {{fault: string, says: string, builder: string|null, credit: string|null}|null}
 */
export function builderFaultOf(html) {
  const builder = builderIn(html)
  const generator = generatorIn(html)
  const credit = creditIn(html)

  if (builder) {
    return {
      fault: 'old-builder',
      says: `the site is built on ${builder.name}`,
      builder: builder.name,
      credit,
    }
  }
  if (generator && !LEFT_ALONE.some(one => generator.toLowerCase().includes(one.toLowerCase()))) {
    return {
      fault: 'old-builder',
      says: `the site says it was built with ${generator}`,
      builder: generator,
      credit,
    }
  }
  return null
}

// The source that files sites built on something worth replacing. `read(website)` returns the
// page, so this can be tested without a network.
export function builderSource({ id = 'builder', source = 'builder', rows, read }) {
  if (typeof rows !== 'function') throw new TypeError('builderSource needs `rows`')
  if (typeof read !== 'function') throw new TypeError('builderSource needs `read`')
  return {
    id,
    async find(context = {}) {
      const now = context.now instanceof Date ? context.now : new Date()
      const found = []
      for (const row of (await rows(context)) ?? []) {
        if (!row?.website) continue
        let page = null
        try {
          page = await read(row.website, context)
        } catch {
          // A site that won't answer belongs to the broken-site chain, not this one.
          continue
        }
        const fault = builderFaultOf(page)
        if (!fault) continue
        found.push({
          source,
          ref: String(row.id ?? row.website),
          payload: { ...fault, website: row.website, checked_at: now.toISOString() },
        })
      }
      return found
    },
  }
}
