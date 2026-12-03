// Reads opt-outs and auto-replies from the text a sender actually typed. Replies are the opt-out
// channel, and quoted copies carry the opt-out footer, so quoted text is cut before reading.

/** Characters of a reply read, which is far past where an opt-out is written. */
const TEXT_LIMIT = 20_000

/** Lines an attribution is allowed to wrap across before it stops being one. */
const ATTRIBUTION_LINES = 3

/** A line a mail client marked as quoted. */
const QUOTED_LINE = /^\s*>/

/** The separator a client writes in place of an attribution. */
const ORIGINAL_MESSAGE = /^\s*(?:-{2,}\s*original message\s*-{2,}|_{10,})\s*$/i

/** The opening of the line a client writes above the copy it is quoting. */
const ATTRIBUTION_START = /^\s*on\b/i

/** The close of that same line, which can sit two lines further down. */
const ATTRIBUTION_END = /\bwrote:/i

// Phrases that ask for no more contact. They run on lowercased text with curly quotes made
// straight, and none crosses a line break, so two sentences can't form one phrase.
const OPT_OUT_PATTERNS = [
  /\bun-?subscribe\b/,
  /\bopt[- ]?out\b/,
  /\b(?:please\s+)?(?:remove|delete)\s+(?:me|us|my|our|this)\b/,
  /\btake\s+(?:me|us|my|our)\b[^\n]*\b(?:off|out)\b/,
  /\b(?:off|out\s+of)\s+(?:your|the|this)\s+(?:mailing\s+|email\s+|e-mail\s+|contact\s+)?(?:list|database)\b/,
  /\bstop\s+(?:emailing|e-mailing|emails?|e-mails?|contacting|sending|messaging|reaching|soliciting)\b/,
  /\b(?:do\s*n(?:o|')?t|never|quit|cease)\s+(?:contact|contacting|email|emailing|e-mail|message|messaging|write|writing|reach|solicit|soliciting)\b/,
  /\bno\s+(?:more|further)\s+(?:emails?|e-mails?|messages?|contact|solicitation)\b/,
  /\bnot\s+interested\b/,
  /\bno\s+thank(?:s|\s+you)\b/,
  /\bleave\s+(?:me|us)\s+alone\b/,
  /\blose\s+(?:my|this)\s+(?:address|email|e-mail|number)\b/,
  /\bstop\s+it\b/,
]

// Replies that are a single command, like 'stop'. A phrase pattern can't match these
// without also matching 'stop by the shop next week'.
const BARE_OPT_OUTS = new Set(['stop', 'unsubscribe', 'remove', 'delete', 'opt out'])

/** Text with its case, curly punctuation and invisible characters flattened. */
function normalise(value) {
  return String(value ?? '')
    .slice(0, TEXT_LIMIT)
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .toLowerCase()
}

/** Where the quoted copy begins, or -1 when the reply quotes nothing. */
function quoteStart(lines) {
  for (let index = 0; index < lines.length; index += 1) {
    if (ORIGINAL_MESSAGE.test(lines[index])) return index
    if (!ATTRIBUTION_START.test(lines[index])) continue
    if (ATTRIBUTION_END.test(lines.slice(index, index + ATTRIBUTION_LINES).join(' '))) return index
  }
  return -1
}

/** Every line a client did not mark as quoted. */
const unquoted = lines =>
  lines
    .filter(line => !QUOTED_LINE.test(line))
    .join('\n')
    .trim()

// The part of a reply its sender typed: the text above the quote, or, if the sender wrote
// below the quote, the whole body minus lines marked with '>'.
export function newText(body) {
  const lines = String(body ?? '')
    .slice(0, TEXT_LIMIT)
    .split(/\r?\n/)
  const cut = quoteStart(lines)
  const above = unquoted(cut === -1 ? lines : lines.slice(0, cut))
  return above || unquoted(lines)
}

// What an auto-responder writes in the body when its headers don't say so.
// Counting one as a reply would mark a letter as answered when no one read it.
const AUTO_REPLY_PATTERNS = [
  /\bthank(?:s| you) for (?:choosing|contacting|reaching out|getting in touch|your (?:e-?mail|message|inquiry|enquiry|interest))\b/,
  /\b(?:we|i)(?:'ve| have)? received your (?:e-?mail|message|inquiry|enquiry|request)\b/,
  /\bout of (?:the )?office\b/,
  /\bauto(?:matic|mated)?[- ]?(?:reply|response|responder)\b/,
  /\baway from (?:my|the) (?:desk|office)\b/,
  /\bwill (?:get back|respond|reply|return your \w+) (?:to you )?(?:as soon as|shortly|soon|within|when|during)\b/,
  /\bthis (?:is an? |mailbox is )?(?:automated|automatic|unmonitored)\b/,
  /\bdo not reply to this (?:e-?mail|message)\b/,
]

// Marks ticket desks stamp on everything they send. Desks reply under "Re:" like a person
// does, so these tell them apart.
const TICKET_DESK_MARKS = [
  /-*#{2,}-*\s*please type your reply above this line/,
  /\bplease (?:type|write|enter) your reply above this line\b/,
  /\bthis (?:e-?mail|message) is a service from\b/,
  /\breply (?:to this|above this line)[^\n]{0,60}\badd (?:additional )?comments? to (?:your|the|this) (?:ticket|case|request)\b/,
  /\bdo not (?:modify|change|remove|edit) (?:the )?subject line\b/,
  /\bpowered by (?:zendesk|freshdesk|help ?scout|zoho desk|os ?ticket)\b/,
]

// What a ticket desk's automatic receipt says. Only read once a desk mark is found,
// because desk marks also appear on a real agent's answer.
const TICKET_ACKNOWLEDGEMENTS = [
  /\bhere'?s a summary of your (?:request|ticket|case)\b/,
  /\byour (?:request|ticket|case) (?:number |id |no\.? )?#?\d{3,}\b/,
  /\b(?:a |your |support )?(?:ticket|case|request) (?:has been|was) (?:created|opened|logged|received|registered)\b/,
  /\b(?:someone|somebody|a (?:member|representative|agent))\b[^\n]{0,60}\bwill be in touch\b/,
  /\bwe(?:'ll| will) (?:get back to you|be in touch|respond|review)\b/,
]

/** A subject a mail client puts on an answer a person wrote. */
const ANSWERED = /^\s*(?:re|aw|sv|antw)\s*:/i

/** A subject an auto-responder puts on its own. */
const AUTOMATIC_SUBJECT =
  /^\s*(?:automatic reply|auto(?:matic)?[- ]?(?:reply|response)|out of (?:the )?office|autoreply)\b/i

// Whether a message was sent by a machine on arrival, not by a person. A "Re:" subject means
// a person, unless a ticket desk mark shows up in the body; an opt-out is read before this.
export function readAutoReply(subject, body) {
  const line = String(subject ?? '')
  if (AUTOMATIC_SUBJECT.test(line)) {
    return { auto: true, phrase: line.trim().slice(0, 60) }
  }
  const text = normalise(newText(body))
  const desk = TICKET_DESK_MARKS.some(mark => mark.test(text))
  if (!desk && ANSWERED.test(line)) return { auto: false, phrase: null }
  const patterns = desk ? [...TICKET_ACKNOWLEDGEMENTS, ...AUTO_REPLY_PATTERNS] : AUTO_REPLY_PATTERNS
  for (const pattern of patterns) {
    const found = pattern.exec(text)
    if (found) return { auto: true, phrase: found[0].replace(/\s+/g, ' ').trim() }
  }
  return { auto: false, phrase: null }
}

// Whether a reply asks for no more contact, and the phrase that said so. The phrase is
// the only record of why an address was suppressed.
export function readOptOut(body) {
  const text = normalise(newText(body))
  if (!text) return { optOut: false, phrase: null }

  const bare = text
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (BARE_OPT_OUTS.has(bare)) return { optOut: true, phrase: bare }

  for (const pattern of OPT_OUT_PATTERNS) {
    const found = pattern.exec(text)
    if (found) return { optOut: true, phrase: found[0].replace(/\s+/g, ' ').trim() }
  }

  return { optOut: false, phrase: null }
}
