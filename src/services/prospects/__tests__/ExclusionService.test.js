// The host installs its own domains and the sites it built; no cold letter may reach them.
// They stay apart from the held list so the console shows the right reason for each.

import {
  HELD_REASON,
  STUDIO_REASON,
  heldDomainOf,
  heldReasonOf,
  installHeldDomains,
  installOwnDomains,
  ownDomainsHeld,
} from '../ExclusionService.js'
import {
  cases,
  check,
  finish,
  ok,
  refusal,
  same,
} from '../../../utils/checks/__tests__/CheckUtility.js'

// Checked right away, not deferred: the installs below run when this file loads.
const beforeLoading = await refusal(() => heldDomainOf('example.com'))
check('nothing can be judged before the held list has been read', () => {
  ok(beforeLoading, 'it answered with no list loaded')
  ok(beforeLoading.includes('never loaded'), `the refusal said ${JSON.stringify(beforeLoading)}`)
})

installHeldDomains(['asked-to-stop.example'])
installOwnDomains([
  'taylorurl.com',
  'baytownwebdevelopment.com',
  // As a full address, which is how a portfolio entry gives one.
  'https://www.a-client.example/work',
])

check('a domain nobody held is free to write to', () =>
  same(heldDomainOf('a-stranger.example'), null, 'heldDomainOf')
)

check('a domain held at somebody’s request is held', () =>
  same(heldDomainOf('asked-to-stop.example'), 'asked-to-stop.example', 'heldDomainOf')
)

check('a domain the host owns is held', () =>
  same(heldDomainOf('taylorurl.com'), 'taylorurl.com', 'heldDomainOf')
)

check('a site the host built is held', () =>
  same(heldDomainOf('a-client.example'), 'a-client.example', 'heldDomainOf')
)

check('a subdomain of a held domain is held', () =>
  same(heldDomainOf('shop.a-client.example'), 'a-client.example', 'heldDomainOf')
)

check('the two lists keep their own reasons apart', () => {
  same(heldReasonOf('asked-to-stop.example'), HELD_REASON, 'a domain held by request')
  same(heldReasonOf('a-client.example'), STUDIO_REASON, 'a site the host built')
  same(heldReasonOf('taylorurl.com'), STUDIO_REASON, 'a domain the host owns')
})

check('an address is read down to its host', () =>
  ok(ownDomainsHeld().includes('a-client.example'), `the list holds ${ownDomainsHeld().join(', ')}`)
)

check('anything that does not read as a host is left out rather than guessed at', () => {
  installOwnDomains(['taylorurl.com', '', null, undefined, '   '])
  same(ownDomainsHeld().join(' '), 'taylorurl.com', 'the list')
})

check('a host that owns nothing is an ordinary state', () => {
  installOwnDomains([])
  same(ownDomainsHeld().length, 0, 'the list')
  same(heldDomainOf('taylorurl.com'), null, 'a domain nothing holds any more')
  same(heldDomainOf('asked-to-stop.example'), 'asked-to-stop.example', 'the requested list stands')
})

await finish({ hint: 'src/services/prospects/ExclusionService.js holds both lists.' })

console.log(`own domains: ${cases.length} checks passed`)
