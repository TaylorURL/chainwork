// The package names no customer: no payment processor ids and no mailbox outside reserved domains
// (RFC 2606 example.com, .test and the like). The throwaway blocklist is the one allowed file.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { cases, check, fail, finish } from '../utils/checks/__tests__/CheckUtility.js'

const root = new URL('../../', import.meta.url).pathname

/** Folders a reader never gets, so nothing in them is published. */
const SKIP = new Set(['node_modules', '.git'])

/** Files that are read rather than run, and the only ones worth reading. */
const READABLE = /\.(js|json|md|yml|yaml)$/

/** Hosts a fixture may use because nobody can register them. RFC 2606 and 6761. */
const RESERVED = /(^|\.)(example\.(com|org|net)|example|test|invalid|localhost)$/

/** A payment processor's own id for a customer, a charge or a subscription. */
const STRIPE_ID = /\b(cus|sub|in|pi|cs|prod|price|ch|card|pm)_[A-Za-z0-9]{14,}\b/g

/** Anything shaped like a mailbox. */
const ADDRESS = /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}\b/g

/** The one file allowed to name real mail hosts: the throwaway-domain blocklist. */
const BLOCKLISTS = new Set(['src/services/prospects/AddressService.js'])

// Hosts a mailbox may be at because the host is a company (a vendor or service), not a person.
// Keep it empty: adding one should be a deliberate decision.
const VENDORS = new Set([])

const files = (dir, found = []) => {
  for (const name of readdirSync(dir).sort()) {
    if (SKIP.has(name)) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) files(path, found)
    else if (READABLE.test(name)) found.push(path)
  }
  return found
}

const tree = files(root)

check('there is a tree to read', tree.length > 20)

for (const path of tree) {
  const relative = path.slice(root.length)
  const source = readFileSync(path, 'utf8')

  for (const [id] of source.matchAll(STRIPE_ID)) {
    fail(`${relative} carries ${id}, which names a record in a payment account`)
  }

  if (BLOCKLISTS.has(relative)) continue
  for (const [address, domain] of source.matchAll(ADDRESS)) {
    const host = address.split('@')[1].toLowerCase()
    if (RESERVED.test(host)) continue
    if (VENDORS.has(host)) continue
    void domain
    fail(`${relative} carries ${address}, which is somebody's mailbox`)
  }
}

check('the package holds no held-domain list of its own', () => {
  const source = readFileSync(join(root, 'src/services/prospects/ExclusionService.js'), 'utf8')
  // The host installs the held list; a list written in here would publish it.
  const installed = source.includes('export function installHeldDomains')
  if (!installed) throw new Error('the held list is no longer installed by the host')
})

await finish({
  hint: 'Nothing published may name a customer. A fixture names a reserved domain instead.',
})

console.log(
  `nothing private: ${cases.length} checks passed — ${tree.length} readable files name no ` +
    'customer, no mailbox and no payment record'
)
