// What a PageSpeed score means, said the same way everywhere. Letters argue from the band, since a
// rerun moves the score a few points but rarely the band. Band names are keys elsewhere; keep them.

/** Where Google's good band starts, on every category the report scores. */
export const GOOD_FLOOR = 90

/** Where Google's poor band ends. */
export const FAIR_FLOOR = 50

/** Every category the report scores and the column holding it, in the report's order. */
export const CATEGORIES = [
  { column: 'audit_score', label: 'Performance' },
  { column: 'accessibility_score', label: 'Accessibility' },
  { column: 'best_practices_score', label: 'Best Practices' },
  { column: 'seo_score', label: 'SEO' },
]

/** Which of the three bands a PageSpeed score falls in, or none at all. */
export function bandOf(score) {
  if (typeof score !== 'number') return 'plain'
  if (score < FAIR_FLOOR) return 'poor'
  if (score < GOOD_FLOOR) return 'fair'
  return 'good'
}

/** What one PageSpeed score means, in a sentence the reader can check. */
export function verdict(score) {
  if (typeof score !== 'number') {
    return 'Google has not managed to put a number on it yet, which is usually a sign of its own.'
  }
  if (score < FAIR_FLOOR) {
    return 'Anything under 50 is what Google files as poor, which is where people on a phone start giving up before the page finishes.'
  }
  if (score < GOOD_FLOOR) {
    return 'Google files that as needs improvement, which leaves it short of the good band that starts at 90.'
  }
  return 'That already sits in the band Google calls good, which most small business sites never reach.'
}

// The categories a reading falls short on, leaving out `lead` and any with no score.
// A category in the good band is never shown, since it would undercut the letter.
export function supporting(row, lead = 'audit_score') {
  return CATEGORIES.filter(
    entry =>
      entry.column !== lead &&
      typeof row[entry.column] === 'number' &&
      row[entry.column] < GOOD_FLOOR
  ).map(entry => ({
    label: entry.label,
    value: String(row[entry.column]),
  }))
}

/** Google's own page for the test, which opens on a reading when handed an address. */
const PAGESPEED = 'https://pagespeed.web.dev/analysis'

// A link that reruns Google's PageSpeed test on the reader's own site, with a note that the
// score may move a few points but the band holds. The link text shows its real host.
export function verify(website) {
  const href = `${PAGESPEED}?url=${encodeURIComponent(website)}&form_factor=mobile`
  return {
    label: 'Check It Yourself',
    meta: 'Google PageSpeed Insights',
    lead: "The score is Google's, from its free PageSpeed Insights test. Run it on your own site at",
    href,
    link: 'pagespeed.web.dev',
    tail: "It opens with your address already filled in. The number moves a few points between runs, and the band it lands in doesn't.",
  }
}
