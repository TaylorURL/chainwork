// The stages a prospect moves through, in order; the last six are where one stops. No job may move
// a prospect out of `unsubscribed`, because a person asked. Strings only, for the console's bundle.
export const STAGES = Object.freeze([
  'found',
  'enriched',
  'audited',
  'queued',
  'contacted',
  'replied',
  'unsubscribed',
  'bounced',
  'unreachable',
  'undeliverable',
  'skipped',
])
