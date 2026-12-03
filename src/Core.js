/**
 * The core: everything that decides something without reaching a database, a
 * mail server or a clock of its own.
 *
 * It is one barrel rather than a dozen imports, and every name here is the
 * name TaylorURL already called it by. A caller that wants one module imports
 * it directly - `chainwork/core/sending/limits.js` - which is what a browser
 * bundle should do; the barrel is for a server that wants the lot.
 *
 * Browser-safe, with one exception stated out loud: `prospects/address.js`
 * asks DNS whether a domain can receive mail, so it imports Node's resolver
 * and is not part of this barrel. A console that needs the address *rules*
 * imports the shape half from that file on a server, or asks the engine.
 */

export * from './utils/time/ZoneUtility.js'
export * from './services/db/RowService.js'
export * from './services/http/TimedFetchService.js'
export * from './utils/prospects/FirstNameUtility.js'

export * from './utils/audits/AuditBandUtility.js'

export * from './utils/prospects/OpportunityUtility.js'
export * from './utils/prospects/SegmentUtility.js'
export * from './utils/prospects/PlatformUtility.js'
export * from './utils/prospects/YouthUtility.js'
export * from './constants/prospects/StageConstants.js'
export * from './utils/prospects/MapUtility.js'
export * from './utils/prospects/LawsuitUtility.js'

export * from './constants/sending/SendLimitConstants.js'
export * from './utils/sending/ScheduleUtility.js'
export * from './utils/sending/RampUtility.js'
export * from './utils/sending/RankUtility.js'
export * from './utils/sending/ReplyUtility.js'

export * from './models/letters/LetterRegistry.js'
export * from './models/chains/ChainManifest.js'
export * from './models/chains/ChainRegistry.js'
