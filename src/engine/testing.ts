// The part of 'claude-code/testing' the game's tests use, on node:test and node:assert. Node only.
import { AssertionError } from 'node:assert'
import { test as nodeTest } from 'node:test'
import { inspect, isDeepStrictEqual } from 'node:util'

import { createClients, createEngine } from './claude-code'
import type { ClientKeyEvent, ClientModule, ClientPointerEvent, Engine, Node, On } from './claude-code'

export { describe } from 'node:test'

type Body = (...args: any[]) => unknown

export function test(name: string, options: { timeoutMs?: number } | Body, body?: Body) {
  const run = typeof options === 'function' ? options : body!
  const timeout = (typeof options === 'function' ? undefined : options.timeoutMs) ?? 5000
  // A body that takes no `$` tests plain functions: no game to load.
  nodeTest(name, { timeout }, async () => {
    const world = run.length ? await kit() : []
    pinDice()
    await run(...world)
  })
}

// The game rolls dice (a shiny, who wanders by, where a party member stands), and a few of its tests lose to a rare
// roll. Every test plays the same rolls, so the suite answers the same each time.
function pinDice() {
  let seed = 123456789
  Math.random = () => {
    seed = (seed * 48271) % 2147483647
    return seed / 2147483647
  }
}

// Everything beneath the game answers from memory, so all that is under way is promises: the event loop turns only once
// every one of them has run as far as it can.
const settled = () => new Promise<void>(resolve => setImmediate(resolve))

const CLIENTS = ['dialog', 'mart', 'shop']
let loads = 0
/** The copy of the game that the test at hand plays. */
export let played: typeof import('../game/register')

// One test's world: `on` puts its hooks beneath the game's, and the first call on `$` loads the game over them.
async function kit() {
  // `register` keeps its state in module variables: each test plays its own copy, apart from the one its file imports.
  const copy = `?test=${++loads}`
  played = await import(`../game/register.ts${copy}`)
  const { register } = played
  const modules: Record<string, ClientModule> = {}
  for (const name of CLIENTS) modules[`./${name}.tsx`] = (await import(`../game/${name}.ts${copy}`)).default
  const beneath: Parameters<On>[] = []
  const redraws: (() => Promise<void>)[] = []
  let engine: Engine | undefined
  const on: On = (...hook) => {
    if (engine) throw new TypeError(`on('${hook[0]}') after the first call on $`)
    beneath.push(hook)
  }
  const load = () =>
    (engine ??= createEngine(
      add => {
        register(add)
        for (const [event, ...rest] of beneath) add(event, ...rest)
      },
      { ui: { invalidate: async () => void redraws.forEach(redraw => void redraw()) } },
    ))

  async function mount({ component, props, ...where }: any) {
    const extra = { requestId: `mount-${redraws.length + 1}`, ...where }
    let tree: Node | null = null
    const clients = createClients(modules, ({ key, module }, data) => {
      const answer = load().call('ui.message', { ...extra, component, element: key, module, data })
      // The engine only logs a post that fails: left unhandled here too, it fails the test.
      void answer.then(() => {})
      return answer
    })
    const draw = async () => {
      tree = await load().render(component, props, extra)
      clients.update(tree)
    }
    const client = (key?: string) => {
      const keys = clients.keys()
      const found = clients.get(key ?? (keys.length === 1 ? keys[0]! : ''))
      if (!found) throw new Error(`no Client ${key ?? 'by itself'} is drawn, only: ${keys.join(', ')}`)
      return found
    }
    const findAll = async ({ type, text, ...unknown }: { type?: string; text?: string | RegExp }) => {
      if (Object.keys(unknown).length) throw new Error(`find takes type and text, not ${Object.keys(unknown)}`)
      await settled()
      return elementsIn(tree).filter(
        n => (!type || n.type === type) && (text === undefined || MATCHERS.toMatch!(n.text, text)),
      )
    }
    redraws.push(draw)
    await draw()
    await settled()
    // Each act resolves once the work it started has gone as far as it can.
    return {
      redraw: async (next = props) => {
        props = next
        await draw()
        await settled()
      },
      drawn: async () => (await settled(), tree),
      findAll,
      find: async (query: object) => (await findAll(query))[0],
      key: async ({ in: key, ...e }: ClientKeyEvent & { in?: string }) => (client(key).key(e), settled()),
      pointer: async ({ in: key, ...e }: ClientPointerEvent & { in?: string }) => (client(key).pointer(e), settled()),
      post: async (data: unknown, scope?: { in?: string }) => (void client(scope?.in).post(data), settled()),
    }
  }

  const nouns: ProxyHandler<object> = {
    get: (_, noun) =>
      new Proxy(
        {},
        {
          get: (_, verb) => {
            const event = `${String(noun)}.${String(verb)}`
            return event === 'ui.mount' ? mount : (e: object) => load().call(event, e)
          },
        },
      ),
  }
  const $ = new Proxy({}, nouns)
  return [$, on]
}

// A tree a test's own hook answers has Claude Code's shape: the children beside the props.
const childrenOf = (node: any): unknown[] => node?.props?.children ?? node?.children ?? []
const textOf = (node: any): string => (typeof node === 'string' ? node : childrenOf(node).map(textOf).join(''))
const elementsIn = (node: any): (Node & { text: string })[] =>
  node?.type ? [{ ...node, text: textOf(node) }, ...childrenOf(node).flatMap(elementsIn)] : []

export const mock = {
  // A clock that moves only when the test moves it: each wait resolves, in the order due, as an advance crosses it.
  clock(on: On, { now = 0 } = {}) {
    let waits: { due: number; wake: () => void }[] = []
    const sleep = (ms: number) => new Promise<void>(wake => waits.push({ due: now + ms, wake }))
    on('clock.now', async () => ({ value: now }))
    on('clock.sleep', async (_$, e) => ({ value: await sleep(e.ms) }))
    const advance = async (ms: number) => {
      const end = now + ms
      await settled()
      for (;;) {
        const due = Math.min(...waits.map(w => w.due))
        if (due > end) break
        const next = waits.find(w => w.due === due)!
        waits = waits.filter(w => w !== next)
        now = due
        next.wake()
        await settled()
      }
      now = end
    }
    return { now: () => now, sleep, advance, settle: () => advance(0) }
  },
}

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
  if (
    [actual, expected].some(
      v => v instanceof Map || v instanceof Set || v instanceof Date || v instanceof RegExp || ArrayBuffer.isView(v),
    )
  )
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
