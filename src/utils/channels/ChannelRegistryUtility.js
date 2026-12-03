// A channel is an object with a `send(link)` that the host registers under a step's channel name.
// It is the only part of a run that reaches outside the process. Throwing with `stop: true` ends the run.

import { CHANNELS } from '../chains/ChainManifestUtility.js'

/** What a channel has to be before it is registered. */
function checkChannel(id, channel, faults) {
  if (!CHANNELS.includes(id)) {
    faults.push(`${id} is not a channel a step can name; those are ${CHANNELS.join(', ')}`)
  }
  if (!channel || typeof channel !== 'object') {
    faults.push(`the ${id} channel is not an object`)
    return
  }
  if (typeof channel.send !== 'function') {
    faults.push(`the ${id} channel has no \`send\`, so nothing can be handed to it`)
  }
}

/** Checks the host's channels (each with a `send`) and returns them frozen. */
export function createChannels(channels) {
  const faults = []
  if (!channels || typeof channels !== 'object') {
    throw new TypeError('createChannels takes an object of channels, keyed by their id')
  }
  const held = new Map()
  for (const [id, channel] of Object.entries(channels)) {
    checkChannel(id, channel, faults)
    held.set(id, channel)
  }
  if (!held.size) faults.push('no channel was registered, so no step could be sent at all')
  if (faults.length) {
    throw new Error(`the channels are not usable:\n- ${faults.join('\n- ')}`)
  }
  return Object.freeze({
    ids: Object.freeze([...held.keys()]),
    has: id => held.has(id),
    /** The channel a step names, or a refusal naming what is missing. */
    for(id) {
      const found = held.get(id)
      if (!found) {
        throw new Error(
          `nothing is registered to send on the ${id} channel, so a step naming it cannot go`
        )
      }
      return found
    },
  })
}

// Throws if any chain names a channel the host hasn't registered, naming the chain, step and
// channel. Call it at host startup so the fault shows then, not when a business is due.
export function assertChannelsFor(chains, channels) {
  const faults = []
  for (const chain of chains ?? []) {
    chain.steps.forEach((step, index) => {
      if (!channels.has(step.channel)) {
        faults.push(
          `${chain.id} step ${index + 1} sends on the ${step.channel} channel, which is not registered`
        )
      }
    })
  }
  if (faults.length) {
    throw new Error(
      'a chain names a channel nothing can send, so it is refused now rather than per business:\n' +
        `- ${faults.join('\n- ')}`
    )
  }
}

// Thrown by a channel that refuses this link and every link after it (a closed mailbox, an offline
// desk). The run stops, and the link goes back to waiting instead of being marked failed.
export class ChannelClosed extends Error {
  constructor(reason, { until = null } = {}) {
    super(`the channel is closed: ${reason}`)
    this.name = 'ChannelClosed'
    this.reason = reason
    this.until = until
    this.stop = true
  }
}

/** Whether a refusal closes the channel for the rest of the run. */
export const closesChannel = cause => Boolean(cause?.stop)
