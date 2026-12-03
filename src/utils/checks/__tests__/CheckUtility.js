// The reporter every test uses. A failure prints at once and the run goes on, so one run shows
// every fault; `finish` exits non-zero if anything failed, which is what `npm test` checks.
import { basename } from 'node:path'
import { inspect } from 'node:util'

// Saved at load, because some tests silence console.error and failures must still print.
const print = console.log.bind(console)
const complain = console.error.bind(console)

/** Every check made so far, as `[sentence, decision]`, in the order it was made. */
export const cases = []

let failures = 0

function failed(name, cause) {
  failures += 1
  const said = cause === undefined ? [] : String(cause?.message ?? cause).split('\n')
  complain([`FAIL  ${name}`, ...said.map(line => `      ${line}`)].join('\n'))
}

/** Checks one thing. `decide` is a function run later or a value now; falsy means failure. */
export function check(name, decide) {
  if (typeof name !== 'string') {
    throw new TypeError(
      `a check is named by its sentence, and this one was handed ${inspect(name)}`
    )
  }
  cases.push([name, decide])
  if (typeof decide !== 'function' && !decide) failed(name)
}

/** Records a failure found outside any case. */
export function fail(message) {
  check(message, false)
}

/** Records `complaint` as a failure unless `condition` holds, for checks that name the fault. */
export function expect(condition, complaint) {
  check(complaint, Boolean(condition))
}

const shown = value => inspect(value, { breakLength: Infinity })
const mismatch = (got, want, what) => `${what}: expected ${shown(want)}, got ${shown(got)}`

/** Records a failure unless `got` is `want`, for comparisons made outside any case. */
export function is(where, got, want) {
  check(got === want ? where : mismatch(got, want, where), got === want)
}

/** Ends a case unless `got` is `want`. */
export function same(got, want, what) {
  if (got !== want) throw new Error(mismatch(got, want, what))
}

/** Ends a case unless `condition` holds. */
export function ok(condition, what) {
  if (!condition) throw new Error(what)
}

/** Ends a case with every fault it collected, if it collected any. */
export function report(faults) {
  if (faults.length) throw new Error(faults.join('\n'))
}

/** What `run` threw, or null. Returned as a value so a case can check the error. */
export async function raised(run) {
  try {
    await run()
    return null
  } catch (cause) {
    return cause
  }
}

/** The reason `run` refused, or null when it did not refuse. */
export async function refusal(run) {
  try {
    await run()
  } catch (cause) {
    return cause.message
  }
  return null
}

/** Runs `run` with console.error silenced, so expected error logs don't clutter a passing run. */
export async function quietly(run) {
  const held = console.error
  console.error = () => {}
  try {
    return await run()
  } finally {
    console.error = held
  }
}

/** How many cases have run, so a test can finish one batch and add more without rerunning. */
let ran = 0

// Runs every case not run yet, in order, and returns how many passed. On any failure it prints
// `hint` and ends the process non-zero. `listed` prints each case as it passes.
export function finish({ hint, listed = false } = {}) {
  let passed = 0
  const pass = name => {
    passed += 1
    if (listed) print(`  ok  ${name}`)
  }
  const next = () => {
    while (ran < cases.length) {
      const [name, decide] = cases[ran]
      ran += 1
      if (typeof decide !== 'function') continue
      let outcome
      try {
        outcome = decide()
      } catch (cause) {
        failed(name, cause)
        continue
      }
      if (typeof outcome?.then === 'function') {
        return outcome
          .then(
            () => pass(name),
            cause => failed(name, cause)
          )
          .then(next)
      }
      pass(name)
    }
    if (failures) {
      const script = basename(process.argv[1] ?? 'check', '.js')
      complain(`\n${script}: ${failures} ${failures === 1 ? 'check' : 'checks'} failed`)
      if (hint) complain(hint)
      process.exit(1)
    }
    return passed
  }
  return next()
}
