/** What the builder trigger files as a site worth replacing, and what it leaves alone. */

import {
  builderFaultOf,
  builderIn,
  builderSource,
  creditIn,
  generatorIn,
} from '../BuilderTriggerService.js'
import {
  cases,
  check,
  finish,
  ok,
  refusal,
  same,
} from '../../../utils/checks/__tests__/CheckUtility.js'

const NOW = new Date('2026-10-28T12:00:00Z')

check('a builder is found by the mark it leaves in the page', () => {
  same(builderIn('<script src="//static.wixstatic.com/a.js">').name, 'Wix', 'Wix')
  same(builderIn('<link href="//cdn2.editmysite.com/weebly.com/x.css">').name, 'Weebly', 'Weebly')
  same(builderIn('<img src="//img1.wsimg.com/x.png">').name, 'GoDaddy Website Builder', 'GoDaddy')
  same(builderIn('<p>a plain hand-written page</p>'), null, 'nothing')
})

check('a page that says what made it is read', () =>
  same(
    generatorIn('<meta name="generator" content="Joomla! 1.5" />'),
    'Joomla! 1.5',
    'the generator'
  )
)

check('a builder a small business is fine on is left alone', () => {
  for (const one of [
    'WordPress 6.4',
    'Squarespace',
    'Shopify',
    'Webflow',
    'WooCommerce 9.1',
    // A real run over the studio's own rows read this one and called the site
    // worth replacing, which would have been a letter telling somebody on a
    // perfectly good setup that their site was old.
    'Elementor 3.33.4; features: additional_custom_breakpoints; settings: css_print_method-external',
    'Divi v.4.27',
    'Bricks 1.9',
  ]) {
    same(builderFaultOf(`<meta name="generator" content="${one}">`), null, one)
  }
})

check('a generator tag is read down to the product, not its own notes', () => {
  same(
    generatorIn('<meta name="generator" content="Joomla! 1.5; features: a, b; settings: c">'),
    'Joomla! 1.5',
    'the product'
  )
  const long = 'A'.repeat(200)
  ok(
    generatorIn(`<meta name="generator" content="${long}">`).length <= 40,
    'a very long generator tag was quoted whole'
  )
})

check('a builder worth replacing is a fault, and says which', () => {
  const fault = builderFaultOf('<script src="//static.wixstatic.com/a.js">')
  same(fault.fault, 'old-builder', 'the fault')
  same(fault.says, 'the site is built on Wix', 'what it says')
})

check('who built the site is read off the footer where it is printed', () =>
  same(creditIn('<footer>Site by Harbor Creative</footer>'), 'Harbor Creative', 'the credit')
)

check('a page that says nothing about what made it is no fault', () =>
  same(builderFaultOf('<html><body><h1>A Shop</h1></body></html>'), null, 'the fault')
)

check('the builder source skips a site that would not answer', async () => {
  const source = builderSource({
    rows: async () => [
      { id: 'wix', website: 'wix.test' },
      { id: 'down', website: 'down.test' },
    ],
    read: async url => {
      if (url.includes('down')) throw new Error('socket hang up')
      return '<script src="//static.wixstatic.com/a.js">'
    },
  })
  const found = await source.find({ now: NOW })
  // A site that will not answer is the broken-site chain's business, not this one's.
  same(found.map(one => one.ref).join(' '), 'wix', 'the sites filed')
})

check('the builder source needs to be told how to read a page', async () =>
  ok(await refusal(() => builderSource({ rows: async () => [] })), 'it was built with no reader')
)

await finish({ hint: 'src/services/triggers holds the triggers; a chain file holds the words.' })

console.log(`builder trigger: ${cases.length} checks passed`)
