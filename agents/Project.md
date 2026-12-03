# chainwork

A library of outreach chains: one file describes a chain, and one engine runs every chain. Node 22, no runtime dependencies.

## Commands

- `npm test` runs every `src/**/__tests__/*.test.js` with `node --test`. Each file runs in its own process, because some tests install a zone or a held-domain list at module level, and a test that shares a process with one of those reads a module another test set up.
- `npm run format:check` checks formatting with Prettier.

## Layout and layers

- `src/Core.js` is the `chainwork/core` barrel: pure code with no database, no network and no clock of its own. Keep it browser-safe, because hosts bundle it into a browser console. `services/prospects/AddressService.js` (DNS) and `services/prospects/ExclusionService.js` (database) stay out of it. `src/__tests__/Core.test.js` guards this.
- `src/Engine.js` is the `chainwork/engine` barrel: what a chain is owed next, plus the contracts a host fills in.
- `services/triggers/` holds the trigger sources. Only `SiteHealthVisitService.js` opens a socket.
- A caller imports only from the layer beneath it: the triggers use the engine and the core, the engine uses the core, and the core uses nothing outside itself.
- Hosts import files by the old subpaths in package.json `exports` (for example `chainwork/core/prospects/address.js`). When a file moves, map its old subpath to the new file in the same commit, or the host breaks on its next version bump.
- Tests and these notes don't ship: package.json `files` leaves out `__tests__` and does not list `agents`.

## A chain

```js
import { defineChain, fromCode } from 'chainwork/core'

export default defineChain({
  id: 'broken-site',
  name: 'Broken site',
  source: 'broken-site',
  exits: ['cert_fixed'],
  steps: [
    { at: 0, channel: 'email', letter: fromCode(openingLetter), needs: ['cert_expires_at'] },
    { at: 5, slug: 'call', channel: 'call' },
    { at: 14, slug: 'last', channel: 'email', letter: fromCode(lastLetter) },
  ],
})
```

- `letter` is `fromCode(fn)` for words written in code, or `fromRow(...)` for words stored in a table row.
- `at` counts days from the business's first letter on the chain, not from the step before. A step held back (over a weekend, say) then catches up instead of pushing every later step back.
- `channel` is `email`, `call`, `sms`, `post` or `retarget`. A step that isn't a letter falls due on its own day and is recorded on the same timeline as any other.
- `variants` are two or more letters for the same day, drawn by weight (this is how a subject line is tested). The first keeps the id already stored; each later one names its own slug.

## Putting chains together

```js
import { createChains } from 'chainwork/core'
import { readyNow } from 'chainwork/engine'

const registry = createChains({ chains, segments, segmentOf })
const due = readyNow({ registry, prospects, sent, now: new Date() })
```

- `createChains` and `readyNow` send nothing. The host sends through its own adapters, so importing the package can never send mail.
- `readyNow` returns who is owed what, oldest first, with first letters last.

## Channels and sources

- A channel is an object with a `send`, registered under the name a step uses. The host calls `assertChannelsFor` at startup; it refuses any chain that names a channel nothing can send, so the fault shows at start and not when a business is due a call.
- A source is `{ id, find }`, and `find` returns rows shaped `{ source, ref, payload }`. `sweep` runs every source and carries on past one that fails, so one outage can't empty the pipeline.

## Triggers

Each trigger is a pure judge that decides from one row, plus a thin source that walks the rows and files what the judge marks. Keep the deciding in the judge so it can be tested without a network. What each one must refuse to file:

- site-health: never file a redirect, a slow answer or a page that refuses a robot as a broken site. Each would mean telling the owner of a working site that it is down. Stop the sweep with one visit's worth of budget left, so it ends itself instead of being killed halfway.
- builder: never file a builder on `LEFT_ALONE` in `BuilderTriggerService.js`. That list stops a letter that argues with a choice the owner made on purpose; add to it when a fine builder is read as old.
- listing: read faults in the order an owner would fix them: marked closed, then no site, then no photos, then too few reviews. A business that has closed for good is not a lead. A row with no review count at all hasn't been read yet, so it is not "no reviews".
- growth: both a gain of at least ten reviews and a gain of at least half the starting count must hold. Either test alone calls half the table growing.
- reactivation: only rows left alone for 180 days. Never a business that asked to stop, and never one a person took out by hand.

Keep both spellings of a permanently closed listing (`CLOSED_PERMANENTLY` and `PERMANENTLY_CLOSED`) in one place, `CLOSED_FOR_GOOD` in `utils/prospects/YouthUtility.js`. Google's data has used both, and a judge that knows only one reads the other as still open.

A business a trigger finds keeps the source it was found under and carries its chain in a column of its own, which `chainFor` reads first. Never write the chain over the source: both facts are needed.

## Letter ids never change

A letter's id is stored on every message sent under it, so renaming one cuts that history off from the letter. An id is the segment, the chain id and the step's slug. Step one leaves the slug off, and every later step carries its own. A step may state an id outright, which is how a chain takes over letters registered by hand before it existed.

## What the sending code guards

- `utils/sending/RampUtility.js` raises the daily cap on its own while the trailing bounce rate stays clean, and rolls back and stops on a breach.
- `services/sending/MailboxService.js` tells a refusal of one recipient from a refusal of the whole mailbox, and rests the mailbox on the second.
- `utils/sending/RankUtility.js` holds the queue's whole ordering in one place, so the read that pages the queue and the sort can't disagree.
- `services/prospects/ExclusionService.js` marks the rows cold outreach skips. Every rule marks and none removes, so a skipped row stays skipped next week instead of being weighed again from nothing.
