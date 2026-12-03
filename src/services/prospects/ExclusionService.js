// The rules for which businesses cold outreach skips. Every rule marks a row and none removes one,
// so a skipped row stays skipped instead of being weighed again from nothing.

import { bareHost, hostOf, platformOf, under } from '../../utils/prospects/PlatformUtility.js'

export { bareHost, hostOf, platformOf } from '../../utils/prospects/PlatformUtility.js'

// Distinct towns one host appears in before it counts as a chain. Two is often a successful
// local business with a second shop, which is the best kind of lead.
const CHAIN_TOWN_MIN = 3

// A brand shorter than this isn't searched for in hosts, since it could be an ordinary syllable.
const BRAND_HOST_MIN = 5

// National franchises, grouped by trade. A name counts only when the row's trade is in the
// brand's group ('Midas' in auto repair, not 'Midas Touch Cleaning'); the host ignores trade.
const CHAIN_BRANDS = [
  {
    trades: [
      'plumber',
      'plumbing',
      'drain',
      'drains',
      'drain cleaning',
      'sewer',
      'septic',
      'rooter',
      'water heater',
      'water treatment',
      'leak detection',
      'well drilling',
    ],
    brands: [
      'Roto-Rooter',
      'Mr. Rooter',
      'Rooter-Man',
      'Benjamin Franklin Plumbing',
      'bluefrog Plumbing',
      'Zoom Drain',
      'Rescue Rooter',
      'ARS Rescue Rooter',
      'Len The Plumber',
      'Culligan',
      'Kinetico',
    ],
  },
  {
    trades: [
      'hvac',
      'hvac contractor',
      'heating',
      'cooling',
      'air conditioning',
      'ac repair',
      'furnace',
      'ductwork',
      'electrician',
      'electrical',
      'electric',
    ],
    brands: [
      'One Hour Heating',
      'One Hour Air Conditioning',
      'Aire Serv',
      'Service Experts',
      'Mr. Electric',
      'Mister Sparky',
      'Horizon Services',
      'Trane Comfort Specialist',
      'Airtron',
    ],
  },
  {
    trades: [
      'auto',
      'auto repair',
      'automotive',
      'car repair',
      'mechanic',
      'tire',
      'tires',
      'tyre',
      'oil change',
      'lube',
      'collision',
      'body shop',
      'muffler',
      'brake',
      'brakes',
      'transmission',
      'towing',
      'towing service',
      'tow truck',
      'wrecker',
      'windshield',
      'auto glass',
      'auto parts',
      'car wash',
      'auto detailing',
    ],
    brands: [
      'Jiffy Lube',
      'Valvoline Instant Oil Change',
      'Take 5 Oil Change',
      'Grease Monkey',
      'Express Oil Change',
      'Kwik Kar',
      'Midas',
      'Meineke',
      'AAMCO',
      'Firestone Complete Auto Care',
      'Goodyear Auto Service',
      'Pep Boys',
      'Monro Auto Service',
      'Mavis Tire',
      'Discount Tire',
      'Tires Plus',
      'Big O Tires',
      'Les Schwab',
      'NTB National Tire',
      'Christian Brothers Automotive',
      'Caliber Collision',
      'Gerber Collision',
      'Service King Collision',
      'Maaco',
      'Ziebart',
      'Precision Tune Auto Care',
      'Brakes Plus',
      'Tuffy Tire',
      'Sun Auto Service',
      'AutoZone',
      "O'Reilly Auto Parts",
      'Advance Auto Parts',
      'NAPA Auto Parts',
      'Batteries Plus',
    ],
  },
  {
    trades: [
      'barber',
      'barber shop',
      'barbershop',
      'hair',
      'hair salon',
      'haircut',
      'haircuts',
      'salon',
      'beauty salon',
      'hair stylist',
      'beauty',
      'nail salon',
      'day spa',
    ],
    brands: [
      'Great Clips',
      'Supercuts',
      'Sport Clips',
      'Fantastic Sams',
      'Cost Cutters',
      'SmartStyle',
      'Hair Cuttery',
      'Master Cuts',
      'Regis Salon',
      "Floyd's 99 Barbershop",
      "Roosters Men's Grooming",
      "V's Barbershop",
      'Bishops Cuts',
      "Sharkey's Cuts",
      'Pigtails and Crewcuts',
      'Drybar',
      'Sola Salon Studios',
      'Ulta Beauty',
      'My Salon Suite',
      'Phenix Salon Suites',
      'Salons by JC',
      'The Barbers',
    ],
  },
  {
    trades: [
      'pest control',
      'pest',
      'exterminator',
      'extermination',
      'termite',
      'mosquito',
      'wildlife removal',
      'lawn care',
      'lawn',
      'landscaping',
      'landscape',
      'tree service',
      'irrigation',
      'sprinkler',
    ],
    brands: [
      'Terminix',
      'Orkin',
      'Truly Nolen',
      'Massey Services',
      'Arrow Exterminators',
      'Aptive Environmental',
      'Mosquito Joe',
      'TruGreen',
      'Weed Man',
      'Lawn Doctor',
      'The Grounds Guys',
      'U.S. Lawns',
    ],
  },
  {
    trades: [
      'cleaning',
      'cleaning service',
      'cleaner',
      'maid service',
      'janitorial',
      'carpet cleaning',
      'pressure washing',
      'restoration',
      'water damage',
      'fire damage',
      'mold remediation',
      'handyman',
      'remodeling',
      'remodeler',
      'home improvement',
      'roofing',
      'roofing contractor',
      'roofer',
      'gutters',
      'siding',
      'window replacement',
      'windows',
      'garage door',
      'foundation repair',
      'painting',
      'painter',
    ],
    brands: [
      'Servpro',
      'Stanley Steemer',
      'Chem-Dry',
      'Rainbow Restoration',
      'Paul Davis Restoration',
      '911 Restoration',
      'Molly Maid',
      'Merry Maids',
      'The Maids',
      'Mr. Handyman',
      'Handyman Connection',
      'Ace Handyman Services',
      'LeafFilter',
      'Leaf Home',
      'Renewal by Andersen',
      'Champion Windows',
      'Bath Fitter',
      'Re-Bath',
      'Power Home Remodeling',
      'Erie Home',
      'Precision Garage Door',
      'Overhead Door',
      'Ram Jack',
      'Olshan Foundation',
      'Groundworks Foundation',
    ],
  },
  {
    trades: [
      'restaurant',
      'cafe',
      'coffee',
      'coffee shop',
      'diner',
      'pizza',
      'pizzeria',
      'bakery',
      'fast food',
      'sandwich shop',
      'taqueria',
      'barbecue',
      'bbq',
      'grill',
      'ice cream',
      'catering',
    ],
    brands: [
      "McDonald's",
      'Subway Sandwiches',
      'Starbucks',
      'Chick-fil-A',
      'Whataburger',
      'Taco Bell',
      'Burger King',
      "Wendy's",
      'Popeyes',
      'Sonic Drive-In',
      'Dairy Queen',
      'Jack in the Box',
      "Domino's",
      'Pizza Hut',
      'Papa Johns',
      'Little Caesars',
      'Chipotle',
      'Panda Express',
      'Panera Bread',
      'Jimmy Johns',
      'Firehouse Subs',
      "Raising Cane's",
      "Dunkin'",
      "Applebee's",
      "Chili's",
      'Olive Garden',
      'Cracker Barrel',
      'Waffle House',
      'Golden Corral',
      'Buffalo Wild Wings',
      'Wingstop',
      "Church's Chicken",
      "Arby's",
      'Del Taco',
      'Baskin-Robbins',
      'Chuck E. Cheese',
      "Bubba's 33",
      'Texas Roadhouse',
      'Panda Express',
      "Rotolo's",
      'Twin Peaks',
      'Torchy',
    ],
  },
  {
    trades: ['dentist', 'dental', 'orthodontist', 'orthodontics', 'dentures', 'oral surgeon'],
    brands: [
      'Aspen Dental',
      'Western Dental',
      'Comfort Dental',
      'Affordable Dentures',
      'Heartland Dental',
      'Ideal Dental',
    ],
  },
  {
    trades: ['chiropractor', 'chiropractic', 'physical therapy', 'massage therapy'],
    brands: [
      'The Joint Chiropractic',
      'HealthSource Chiropractic',
      'Airrosti',
      'ATI Physical Therapy',
      'Massage Envy',
    ],
  },
  {
    trades: ['accountant', 'accounting', 'bookkeeping', 'tax', 'tax preparation', 'cpa', 'payroll'],
    brands: ['H&R Block', 'Jackson Hewitt', 'Liberty Tax'],
  },
  {
    trades: ['law firm', 'lawyer', 'attorney', 'legal', 'law office'],
    brands: ['Morgan and Morgan'],
  },
  {
    trades: ['storage', 'self storage', 'moving', 'movers', 'truck rental', 'warehouse'],
    brands: [
      'Public Storage',
      'Extra Space Storage',
      'CubeSmart',
      'Life Storage',
      'U-Haul',
      'StorQuest',
      'Storage King',
      'Devon Self Storage',
      'Right Move Storage',
      'Anytime Storage',
      'Baytown Secure Spots',
      'Simply Self Storage',
      'iStorage',
      'Lineage',
      'SROA',
      'Storage Rentals of America',
    ],
  },
  {
    trades: ['shipping', 'printing', 'print shop', 'copy shop', 'courier', 'mailbox'],
    brands: ['The UPS Store', 'FedEx Office'],
  },
  {
    trades: ['gym', 'fitness', 'health club', 'personal training'],
    brands: ['Anytime Fitness', 'Planet Fitness'],
  },
]

// Organisations that can't buy a website from a small studio (procurement, public bids, or
// competitors), matched on name, trade and domain suffix. Each rule carries its own reason.
export const UNSELLABLE = [
  {
    reason: 'cannot buy: hospital or medical group',
    terms: [
      'hospital',
      'medical center',
      'medical centre',
      'medical group',
      'medical associates',
      'health system',
      'healthcare system',
      'health network',
      'physicians group',
      'physician group',
      'surgery center',
      'surgical center',
      'cancer center',
      'dialysis',
      'emergency room',
      'freestanding er',
      'memorial hermann',
      'houston methodist',
      'texas children',
      'md anderson',
      'kelsey seybold',
      'harris health',
      'ut health',
      'hca houston',
      'baylor scott and white',
    ],
    suffixes: [],
  },
  {
    // 'college' alone is left out (College Street runs through many towns); .edu covers colleges.
    reason: 'cannot buy: school or university',
    terms: [
      'school district',
      'independent school district',
      'isd',
      'cisd',
      'elementary school',
      'middle school',
      'high school',
      'junior high',
      'charter school',
      'university',
      'community college',
      'junior college',
      'college of',
      'college district',
      'campus police',
      'board of education',
      'head start',
    ],
    suffixes: ['.edu', '.k12.tx.us'],
  },
  {
    reason: 'cannot buy: government office',
    terms: [
      'city of',
      'town of',
      'county of',
      'municipal',
      'city hall',
      'county clerk',
      'district clerk',
      'district court',
      'justice of the peace',
      'police department',
      'fire department',
      'sheriff',
      'public works',
      'public library',
      'housing authority',
      'water authority',
      'navigation district',
      'drainage district',
      'appraisal district',
      'department of',
      'post office',
      'state of texas',
      'texas department',
    ],
    suffixes: ['.gov', '.mil'],
  },
  {
    reason: 'competitor: web or marketing agency',
    terms: [
      'web design',
      'website design',
      'web development',
      'website development',
      'web designer',
      'web developer',
      'web agency',
      'web solutions',
      'website solutions',
      'digital agency',
      'digital marketing',
      'internet marketing',
      'online marketing',
      'marketing agency',
      'marketing firm',
      'advertising agency',
      'ad agency',
      'creative agency',
      'branding agency',
      'design studio',
      'graphic design',
      'seo',
      'search engine optimization',
    ],
    suffixes: [],
  },
]

/** A value as spaced lowercase words, bounded so a term matches whole ones. */
function words(value) {
  return ` ${String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `
}

/** A value lowercased with every separator removed, the way a host writes a name. */
export function squash(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

// The national brand a business belongs to, or null. The name is matched only against brands
// in groups its trade reaches; the host matches a label that starts with a brand.
function chainBrandOf(name, trade, host) {
  const text = words(name)
  const filed = words(trade)
  const labels = host ? String(host).split('.').map(squash) : []

  for (const group of CHAIN_BRANDS) {
    const agrees = group.trades.some(term => filed.includes(words(term)))
    for (const brand of group.brands) {
      if (agrees && text.includes(words(brand))) return brand
      const compact = squash(brand)
      if (compact.length < BRAND_HOST_MIN) continue
      if (labels.some(label => label.startsWith(compact))) return brand
    }
  }
  return null
}

/** The rule that puts a business out of reach of a sale, or null when none does. */
function unsellableReason(name, trade, host) {
  const text = `${words(name)}${words(trade)}`
  for (const rule of UNSELLABLE) {
    if (rule.terms.some(term => text.includes(words(term)))) return rule.reason
    if (host && rule.suffixes.some(suffix => host.endsWith(suffix))) return rule.reason
  }
  return null
}

// Hosts that appear in CHAIN_TOWN_MIN or more distinct towns across the rows, mapped to the town
// count. Counted over stored rows, since one batch rarely covers enough towns.
export function chainDomainsIn(rows) {
  const towns = new Map()
  for (const row of rows) {
    const host = hostOf(row.website)
    if (!host || platformOf(host)) continue
    const town = String(row.town ?? '')
      .trim()
      .toLowerCase()
    if (!town) continue
    if (!towns.has(host)) towns.set(host, new Set())
    towns.get(host).add(town)
  }

  const chains = new Map()
  for (const [host, seen] of towns) {
    if (seen.size >= CHAIN_TOWN_MIN) chains.set(host, seen.size)
  }
  return chains
}

/** What a row skipped by the brand list records. */
export const brandReason = brand => `national chain: ${brand}`

/** What a row skipped by the domain count records. */
export const chainDomainReason = (host, towns) => `chain domain: ${host} across ${towns} towns`

// Domains held off outreach at a business's request, so every mailbox at the domain is covered.
// Read from the database and installed at run start, never written here: this repo is public.
let byRequest = null

/** Installs the domains held at somebody's request. */
export function installHeldDomains(domains) {
  byRequest = Object.freeze([...new Set((domains || []).map(bareHost).filter(Boolean))])
}

// Reads `outreach_held_domains` with a service-role Supabase client and installs it.
// Resolves to whether the list was installed.
export async function loadHeldDomains(db) {
  const { data, error } = await db.from('outreach_held_domains').select('domain')
  if (error) {
    console.error('outreach: the held-domain list could not be read', error.message)
    return false
  }
  installHeldDomains((data || []).map(row => row?.domain))
  return true
}

/** Whether the held list has been installed. */
export function heldDomainsLoaded() {
  return byRequest !== null
}

// The host's own domains and the sites it built: no cold letter goes to a client.
// Installed by the host; empty is a valid state.
let ownDomains = []

/** Sets the domains the host owns or built (bare hosts or full URLs); non-hosts are dropped. */
export function installOwnDomains(domains) {
  ownDomains = [...(domains ?? [])]
    .map(one => String(one ?? '').trim())
    .map(one => hostOf(one) || bareHost(one))
    .filter(Boolean)
}

/** The domains the host said it owns or built, which is what a check reads back. */
export function ownDomainsHeld() {
  return [...ownDomains]
}

const studioDomains = () => ownDomains

// Every held domain, own and requested. Throws if the held list was never installed, because
// an empty list and an unread one are different, and only one is safe.
function heldDomains() {
  if (byRequest === null) {
    throw new Error(
      'outreach: the held-domain list was never loaded, so no domain can be judged free to write to'
    )
  }
  return [...byRequest, ...studioDomains()]
}

/** What a row held at somebody's request records. */
export const HELD_REASON = 'held off outreach by request'

/** What a row held because the studio owns or built the site records. */
export const STUDIO_REASON = 'a site the studio owns or built'

/** The held domain a host or a mail domain falls under, or null when it is free to write to. */
export function heldDomainOf(host) {
  const value = bareHost(host)
  if (!value) return null
  return heldDomains().find(root => under(value, root)) ?? null
}

// Why a host or mail domain is held (HELD_REASON or STUDIO_REASON), or null if it is free.
// The two reasons stay apart so the console doesn't show a request no one made.
export function heldReasonOf(host) {
  const root = heldDomainOf(host)
  if (!root) return null
  return studioDomains().includes(root) ? STUDIO_REASON : HELD_REASON
}

// Words in a business's own name that mean it is too large to sell to (it has departments
// between the website and a decision). Read as whole words; the trade is not read.
export const OVERSIZED_TERMS = [
  'ready mix',
  'ready-mix',
  'readymix',
  'aggregates',
  'quarry',
  'refinery',
  'refineries',
  'petrochemical',
  'petrochemicals',
  'chemical plant',
  'chemical company',
  'chemicals',
  'pipelines',
  'pipeline company',
  'terminal',
  'terminals',
  'offshore',
  'oilfield',
  'oil and gas',
  'oil & gas',
  'power plant',
  'utilities',
  'utility company',
  'industrial services',
  'logistics',
  'distribution',
  'distributors',
  'shipyard',
  'shipyards',
  'staffing',
  'holdings',
  'international',
  'worldwide',
  'credit union',
]

// The size words as a host writes them. Only words long enough not to hide inside other words:
// 'energy' fits in synergyplumbing.com, so it isn't here.
export const OVERSIZED_HOST_TERMS = [
  'readymix',
  'aggregates',
  'refinery',
  'refineries',
  'petrochem',
  'chemicals',
  'terminals',
  'offshore',
  'oilfield',
  'logistics',
  'shipyard',
  'holdings',
  'worldwide',
  'international',
  'utilities',
]

// Size words removed from the lists above, kept so rows they stopped can be revived once.
// Remove a word after one sweep has run with it here.
const RETIRED_TERMS = [
  'manufacturing',
  'manufacturer',
  'manufacturers',
  'industries',
  'corporation',
]

// Wording that says a business belongs to a parent, like "Texas Materials (a CRH Company)".
// Its site and its marketing decisions belong to the parent.
const OWNED_BY = [
  /\((?:an?|the)\s+[\w&.,' -]{2,40}\s+(?:company|group|brand|companies)\)/i,
  /\ba\s+(?:division|subsidiary|brand|company)\s+of\b/i,
  /\b(?:part|member)\s+of\s+the\s+[\w&.' -]{2,40}\s+(?:family|group)\s+of\s+companies\b/i,
]

/** What a row skipped for belonging to a parent records. */
export const ownedReason = 'too large: names a parent company'

/** What a row skipped for a size word in its name records. */
const termReason = term => `too large: ${term}`

/** What a row skipped for a size word in its domain records. */
const hostTermReason = term => `too large: ${term} in the domain`

/** The rule that puts a business out of reach by its size, read off its name and host. */
export function oversizedReason(name, host) {
  const written = String(name ?? '')
  if (OWNED_BY.some(pattern => pattern.test(written))) return ownedReason
  const text = words(name)
  const term = OVERSIZED_TERMS.find(term => text.includes(words(term)))
  if (term) return termReason(term)
  const flat = squash(host)
  const hostTerm = OVERSIZED_HOST_TERMS.find(term => flat.includes(term))
  if (hostTerm) return hostTermReason(hostTerm)
  return null
}

/** Hosts that run a large employer's hiring. A careers link to one means an HR system. */
const HIRING_HOSTS = [
  'myworkdayjobs.com',
  'workday.com',
  'taleo.net',
  'successfactors.com',
  'icims.com',
  'ultipro.com',
  'ukg.com',
  'oraclecloud.com',
  'brassring.com',
  'dayforcehcm.com',
  'greenhouse.io',
  'lever.co',
  'smartrecruiters.com',
  'jobvite.com',
  'phenom.com',
  'eightfold.ai',
]

/** Text a large business's site carries and a shop's never does; one is enough. */
const CORPORATE_MARKS = [
  'investor relations',
  'board of directors',
  'annual report',
  'sustainability report',
  'press releases',
  'newsroom',
  'corporate headquarters',
  'code of conduct',
  'supplier diversity',
  'supplier portal',
  'vendor portal',
  'intranet',
  'safety data sheet',
  'nyse:',
  'nasdaq:',
  'sitecore',
  '/content/dam/',
  'liferay',
  'kentico',
  'episerver',
]

// Hints that lean toward a large business but only count when HINTS_TOGETHER of them appear.
// One alone (a shop's timeclock login, say) proves nothing.
const CORPORATE_HINTS = [
  'leadership team',
  'our locations',
  'sustainability',
  'subsidiar',
  'employee portal',
  'equal opportunity employer',
  'employee benefits',
  'our facilities',
]

// Wordings that are one sign, not two: a timeclock shows both "Employee Login" and
// "Employee Portal". The key is the spelling a reason stores.
const HINT_SPELLINGS = { 'employee portal': ['employee portal', 'employee login'] }

/** Hints found together before they count. */
const HINTS_TOGETHER = 2

// Signs that no longer count, kept so rows skipped for them can be revived once.
// Remove a word after one sweep has run with it here.
const RETIRED_SIGNS = ['careers', 'headquarters']

const HREF = /href\s*=\s*["']([^"']+)["']/gi

// Every sign in a page's HTML that the business is too large to sell to, or an empty list.
// Links are read by host, so a careers link to a hiring system counts whatever its text says.
export function corporateSignsIn(html) {
  const text = String(html ?? '').toLowerCase()
  const signs = []

  const hosts = new Set()
  for (const match of text.matchAll(HREF)) {
    const href = match[1]
    if (!/^(?:https?:)?\/\//.test(href)) continue
    const host = hostOf(href.startsWith('//') ? `https:${href}` : href)
    if (host) hosts.add(host)
  }
  const hiring = HIRING_HOSTS.find(root => [...hosts].some(host => under(host, root)))
  if (hiring) signs.push(`hiring through ${hiring}`)

  for (const mark of CORPORATE_MARKS) if (text.includes(mark)) signs.push(mark)

  if (!signs.length) {
    const hints = CORPORATE_HINTS.filter(hint =>
      (HINT_SPELLINGS[hint] ?? [hint]).some(spelling => text.includes(spelling))
    )
    if (hints.length >= HINTS_TOGETHER) signs.push(...hints)
  }
  return signs
}

/** The words a reason built from the signs on a site opens with. */
const CORPORATE_REASON_OPENS = 'too large: site carries '

// The most signs a reason names. Lower hides evidence from the person reviewing the skip;
// higher fills the column with a paragraph.
const REASON_SIGNS_SHOWN = 3

/** What a row skipped for the signs on its site records. */
export const corporateReason = signs =>
  `${CORPORATE_REASON_OPENS}${signs.slice(0, REASON_SIGNS_SHOWN).join(', ')}`

// Only a permanent closure is read: a temporary one (a move, a refit) reopens.
const CLOSED_FOR_GOOD = 'CLOSED_PERMANENTLY'

/** What a row skipped for having shut records. */
export const closedReason = () => 'closed: the listing says permanently closed'

// The first rule that stops a row, read off the row alone, or null. The held list is checked
// first, against both the site and the email; closure comes next.
export function rowRuleOf({ name, trade, website, email, business_status: status }) {
  const host = hostOf(website)
  const address = String(email ?? '')
  const domain = address.includes('@') ? address.slice(address.lastIndexOf('@') + 1) : ''
  const held = heldReasonOf(host) ?? heldReasonOf(domain)
  if (held) return held

  if (status === CLOSED_FOR_GOOD) return closedReason()

  const unsellable = unsellableReason(name, trade, host)
  if (unsellable) return unsellable

  const brand = chainBrandOf(name, trade, host)
  if (brand) return brandReason(brand)

  return oversizedReason(name, host)
}

// Every reason a row rule writes, spelled exactly as stored. RETIRED_TERMS is included so rows
// stopped by a removed word can come back. corporateReason is left out on purpose (see below).
const ROW_RULE_REASONS = new Set([
  HELD_REASON,
  STUDIO_REASON,
  ownedReason,
  closedReason(),
  ...UNSELLABLE.map(rule => rule.reason),
  ...OVERSIZED_TERMS.map(termReason),
  ...OVERSIZED_HOST_TERMS.map(hostTermReason),
  ...RETIRED_TERMS.map(termReason),
  ...RETIRED_TERMS.map(hostTermReason),
  ...CHAIN_BRANDS.flatMap(group => group.brands.map(brandReason)),
])

// The full shape of a chain-domain reason, matched whole so free text typed in the console's
// Skip is never mistaken for it.
const CHAIN_DOMAIN_REASON = /^chain domain: \S+ across \d+ towns$/

// Whether a site-signs reason names nothing the lists still act on. Refused if it names a mark,
// a hiring host, enough hints to count, or as many signs as a reason shows (one may be hidden).
function corporateReasonSpent(reason) {
  if (!reason.startsWith(CORPORATE_REASON_OPENS)) return false
  const signs = reason.slice(CORPORATE_REASON_OPENS.length).split(', ')
  if (signs.length >= REASON_SIGNS_SHOWN) return false
  const known = sign => CORPORATE_HINTS.includes(sign) || RETIRED_SIGNS.includes(sign)
  if (!signs.every(known)) return false
  return signs.filter(sign => CORPORATE_HINTS.includes(sign)).length < HINTS_TOGETHER
}

// Whether a skip reason was written by a row rule (and so may be checked again). A reason a
// person typed in the console's Skip is never taken back; an unknown reason keeps the row skipped.
export function rowRuleWrote(reason) {
  const value = String(reason ?? '')
  if (!value) return false
  if (ROW_RULE_REASONS.has(value) || CHAIN_DOMAIN_REASON.test(value)) return true
  return corporateReasonSpent(value)
}
