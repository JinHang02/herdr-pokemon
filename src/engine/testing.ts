// The part of 'claude-code/testing' the game's tests use, on node:test and node:assert.
import { AssertionError } from 'node:assert'
import { test as nodeTest } from 'node:test'
import { inspect, isDeepStrictEqual } from 'node:util'

export { describe } from 'node:test'

type Body = (...args: any[]) => unknown

export function test(name: string, options: { timeoutMs?: number } | Body, body?: Body) {
  const run = typeof options === 'function' ? options : body!
  const timeout = (typeof options === 'function' ? undefined : options.timeoutMs) ?? 5000
  nodeTest(name, { timeout }, () => run())
}

// The world's mocks arrive with the engine: nothing that runs without it calls one.
export const mock: any = {}

class Matcher {
  matches: (value: unknown) => boolean
  text: string
  constructor(text: string, matches: (value: unknown) => boolean) {
    this.text = text
    this.matches = matches
  }
  [inspect.custom]() {
    return this.text
  }
}

// Equality as `toEqual` has it: undefined properties and prototypes don't count. `isPart`: an object may hold more
// than `expected` names, as `toMatchObject` allows.
function equals(actual: any, expected: any, isPart = false): boolean {
  if (expected instanceof Matcher) return expected.matches(actual)
  if (Object.is(actual, expected)) return true
  if (typeof actual !== 'object' || typeof expected !== 'object' || !actual || !expected) return false
  if (Array.isArray(expected))
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      expected.every((v, i) => equals(actual[i], v, isPart))
    )
  if (Array.isArray(actual)) return false
  if ([actual, expected].some(v => v instanceof Map || v instanceof Set || v instanceof Date || v instanceof RegExp || ArrayBuffer.isView(v)))
    return isDeepStrictEqual(actual, expected)
  const keys = Object.keys(isPart ? expected : { ...actual, ...expected })
  return keys.every(k => (!isPart || k in actual) && equals(actual[k], expected[k], isPart))
}

// A matcher given something it can't judge fails under `.not` too.
function need(isUsable: boolean, what: string, received: unknown) {
  if (!isUsable) throw new AssertionError({ message: `expected ${what}, received ${inspect(received)}` })
}

const isNumber = (v: unknown) => typeof v === 'number' || typeof v === 'bigint'
const isIterable = (v: any) => v != null && typeof v[Symbol.iterator] === 'function'

function hasProperty(received: any, path: string | string[], ...value: unknown[]) {
  let at = received
  for (const key of typeof path === 'string' ? path.split('.') : path) {
    if (at == null || !(key in Object(at))) return false
    at = at[key]
  }
  return !value.length || equals(at, value[0])
}

const MATCHERS: Record<string, (received: any, ...args: any[]) => boolean> = {
  toBe: (r, v) => Object.is(r, v),
  toEqual: (r, v) => equals(r, v),
  toMatchObject: (r, v) => equals(r, v, true),
  toBeNull: r => r === null,
  toBeUndefined: r => r === undefined,
  toBeDefined: r => r !== undefined,
  toContain: (r, v) => {
    need(typeof r === 'string' || isIterable(r), 'a string or a list', r)
    return typeof r === 'string' ? r.includes(v) : [...r].includes(v)
  },
  toContainEqual: (r, v) => {
    need(isIterable(r), 'a list', r)
    return [...r].some(x => equals(x, v))
  },
  toHaveLength: (r, n) => {
    need(typeof r?.length === 'number', 'something with a length', r)
    return r.length === n
  },
  toHaveProperty: hasProperty,
  toMatch: (r, pattern) => {
    need(typeof r === 'string', 'a string', r)
    return typeof pattern === 'string' ? r.includes(pattern) : r.search(pattern) >= 0
  },
  toBeGreaterThan: (r, n) => (need(isNumber(r), 'a number', r), r > n),
  toBeGreaterThanOrEqual: (r, n) => (need(isNumber(r), 'a number', r), r >= n),
  toBeLessThan: (r, n) => (need(isNumber(r), 'a number', r), r < n),
  toBeLessThanOrEqual: (r, n) => (need(isNumber(r), 'a number', r), r <= n),
  // The suite only asks that nothing is thrown: a description of the error would be ignored, so it is refused.
  toThrow: (r, ...described) => {
    need(typeof r === 'function' && !described.length, 'a function, and no description of its error', r)
    try {
      r()
      return false
    } catch {
      return true
    }
  },
}

function checks(received: unknown, message: string | undefined, isNot: boolean) {
  return Object.fromEntries(
    Object.entries(MATCHERS).map(([name, passes]) => [
      name,
      (...args: unknown[]) => {
        if (passes(received, ...args) !== isNot) return
        const what = `expected ${inspect(received, { depth: 6 })} ${isNot ? 'not ' : ''}${name}`
        const wanted = args.map(a => inspect(a, { depth: 6 })).join(', ')
        throw new AssertionError({ message: `${message ? `${message}: ` : ''}${what} ${wanted}`.trimEnd() })
      },
    ]),
  )
}

export const expect = Object.assign(
  (received: unknown, message?: string): any => ({
    ...checks(received, message, false),
    not: checks(received, message, true),
  }),
  {
    any: (kind: Function) =>
      new Matcher(`any ${kind.name}`, v => v != null && (v.constructor === kind || v instanceof kind)),
    stringMatching: (pattern: string | RegExp) =>
      new Matcher(`stringMatching ${pattern}`, v => typeof v === 'string' && v.search(pattern) >= 0),
    arrayContaining: (items: unknown[]) =>
      new Matcher(
        `arrayContaining ${inspect(items)}`,
        v => Array.isArray(v) && items.every(item => v.some(x => equals(x, item))),
      ),
  },
)
