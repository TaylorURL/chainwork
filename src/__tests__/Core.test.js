// Every module loads, and the Core.js barrel stays browser-safe (no Node built-ins).

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { cases, check, finish, ok, same } from '../utils/checks/__tests__/CheckUtility.js'

const root = new URL('../', import.meta.url).pathname

/** Every .js file under a folder, deepest last, as repo-relative paths. */
function filesUnder(folder) {
  const found = []
  for (const name of readdirSync(folder).sort()) {
    const path = join(folder, name)
    if (name === '__tests__' || name === 'agents') continue
    if (statSync(path).isDirectory()) found.push(...filesUnder(path))
    else if (name.endsWith('.js')) found.push(path)
  }
  return found
}

// Modules allowed a Node built-in, and which one. Neither is in the Core.js barrel, which a browser
// bundles, so a built-in there would break the host's build.
const SERVER_ONLY = new Map([
  ['services/prospects/AddressService.js', 'node:dns/promises'],
  ['services/triggers/SiteHealthVisitService.js', 'node:tls'],
])

const modules = filesUnder(root)

check('there is a core to check', modules.length > 10)

for (const path of modules) {
  const relative = path.slice(root.length)
  check(`${relative} loads`, async () => {
    const loaded = await import(path)
    ok(loaded, `${relative} imported as nothing`)
  })
}

for (const path of modules) {
  const relative = path.slice(root.length)
  const source = readFileSync(path, 'utf8')
  const builtins = [...source.matchAll(/from '(node:[^']+)'/g)].map(one => one[1])
  const allowed = SERVER_ONLY.get(relative)
  check(`${relative} imports no Node built-in it is not allowed`, () => {
    const wrong = builtins.filter(one => one !== allowed)
    same(wrong.join(', '), '', `${relative} reaches for`)
  })
}

check('the core barrel leaves the one server-only module out', async () => {
  const source = readFileSync(join(root, 'Core.js'), 'utf8')
  for (const module of SERVER_ONLY.keys()) {
    const name = `./${module}`
    ok(!source.includes(name), `the barrel exports ${module}, which is not browser-safe`)
  }
})

check('no core module reaches outside the package', () => {
  const faults = []
  for (const path of modules) {
    const source = readFileSync(path, 'utf8')
    for (const [, where] of source.matchAll(/from '([^']+)'/g)) {
      if (where.startsWith('node:')) continue
      if (where.startsWith('.')) {
        if (!resolve(dirname(path), where).startsWith(root))
          faults.push(`${path.slice(root.length)} imports ${where}`)
        continue
      }
      faults.push(`${path.slice(root.length)} imports the package ${where}`)
    }
  }
  same(faults.join('\n'), '', 'imports that leave the package')
})

await finish({
  hint: 'src/ must load standing alone, with no host behind them.',
})

console.log(`core loads: ${cases.length} checks passed`)
