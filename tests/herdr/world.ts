// Several computers with Herdr on one clock, made up: disks, cores and lines that are slow, fail, or lose an answer, and
// programs that end in the middle of anything. The game on each is the real one.
import { AsyncLocalStorage } from 'node:async_hooks'
import { setImmediate as soon } from 'node:timers/promises'

import { SPECIES } from '../../src/game/species-data'
import type { Seen } from '../../src/herdr/feed'
import type { Outside } from '../../src/herdr/host'
import { ART } from '../game/world'

export const STORE = '/data/store.json'
export const HOOKS = '/home/.local/state/pokemon-herdr/events.jsonl'
const LIST = JSON.stringify(Object.entries(SPECIES).map(([name, { forms }]) => ({ name, forms: Object.keys(forms) })))
const BEAT = 250
const TIMEOUT = 10_000

/** Always the same numbers for the same seed. */
export function seeded(seed: number) {
  let n = seed
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let t = Math.imul(n ^ (n >>> 15), 1 | n)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

export type Doc = { value: any; version: number }
type Game = (typeof import('../../src/herdr/game'))['game']
type Run = { game: Game; isAlive: boolean; copy: number; beatAt: number }
export type Mac = {
  id: string
  files: Map<string, string>
  doc: Doc
  // How far its clock is off.
  skew: number
  // Asleep or off: nothing on it goes on, and nobody reaches it.
  isAsleep: boolean
  isCoreSilent: boolean
  isDiskFull: boolean
  /** Of this share of the writes of its save, half fail and half are refused, as if something else was saved first. */
  flaws: number
  // Without a line to the others.
  isCutOff: boolean
  run: Run | null
  // A second game over the same files, as an update on Windows leaves one until Herdr is opened again.
  twin: Run | null
  agents: Seen[]
  // The full ids of those git has in the agents' folder, and when they were made.
  commits: { id: string; at: number }[]
  // The others' agents as they last were.
  known: Map<string, Seen[]>
  toasts: string[]
  beatAt: number
}

let copies = 0
export function createWorld(ids: string[], start: number) {
  const who = new AsyncLocalStorage<Mac>()
  const world = {
    now: start,
    random: Math.random,
    // The longest wait for a disk and for a core, and how often a request is lost, or answered to nobody, or run twice.
    diskMs: 0,
    lineMs: 0,
    drops: 0,
    twice: 0,
    /** Told of each write that lands, `path` null for the core's document. */
    landed: (_on: Mac, _by: Mac, _path: string | null) => {},
  }
  let waits: { due: number; fn: () => void; mac: Mac | undefined }[] = []
  const after = (ms: number, fn: () => void) => void waits.push({ due: world.now + ms, fn, mac: who.getStore() })
  const sleep = (ms: number) => (ms > 0 ? new Promise<void>(done => after(ms, done)) : Promise.resolve())
  const never = () => new Promise<never>(() => {})
  const macs = ids.map((id): Mac => ({
    id,
    files: new Map(),
    doc: { value: null, version: 0 },
    skew: 0,
    isAsleep: false,
    isCoreSilent: false,
    isDiskFull: false,
    flaws: 0,
    isCutOff: false,
    run: null,
    twin: null,
    agents: [],
    commits: [],
    known: new Map(),
    toasts: [],
    beatAt: 0,
  }))
  const macOf = (id: string) => macs.find(m => m.id === id)
  const nameOf = (m: Mac) => `mac-${m.id}`
  const isReached = (from: Mac, to: Mac) =>
    from === to || !(to.isAsleep || to.isCoreSilent || from.isCutOff || to.isCutOff)

  // What the core of `me` answers to the request in `text`.
  function answer(me: Mac, text: string) {
    const { id, method, params } = JSON.parse(text)
    const said = (it: object) => JSON.stringify({ jsonrpc: '2.0', id, ...it })
    const refuse = (kind: string) => said({ error: { message: 'no', data: { kind } } })
    const on = params.on === undefined ? me : macOf(params.on)
    if (!on) return refuse('machine_unknown')
    if (!isReached(me, on)) return refuse('unavailable')
    if (method === 'doc.get') return said({ result: on.doc })
    if (params.version !== on.doc.version) return refuse('conflict')
    on.doc = { value: params.value, version: on.doc.version + 1 }
    world.landed(on, me, null)
    return said({ result: { version: on.doc.version } })
  }

  async function connect(me: Mac, path: string) {
    await sleep(world.random() * world.lineMs)
    if (me.isCoreSilent) return never()
    const request = me.files.get(path)!
    const lost = world.random() < world.drops ? world.random() : 1
    await sleep(world.random() * world.lineMs)
    if (lost < 0.3) return never()
    const said = answer(me, request)
    if (world.random() < world.twice) after(world.random() * 2000, () => answer(me, me.files.get(path)!))
    await sleep(world.random() * world.lineMs)
    return lost < 1 ? never() : said
  }

  function outsideOf(me: Mac, run: Run): Outside {
    // An answer for a program or a copy of the mod that is gone never comes.
    async function answered<T>(work: () => Promise<T>): Promise<T> {
      const { copy } = run
      const end = () => (run.isAlive && copy === run.copy ? null : never())
      try {
        const it = await work()
        await end()
        return it
      } catch (err) {
        await end()
        throw err
      }
    }
    const disk = () => sleep(world.random() * world.diskMs)
    return {
      read: path =>
        answered(async () => {
          await disk()
          return me.files.get(path) ?? null
        }),
      write: (path, text, expected) =>
        answered(async () => {
          await disk()
          // Ended before it got to it.
          if (!run.isAlive && world.random() < 0.5) return
          if (me.isDiskFull && !path.endsWith('request.json')) throw new Error('No space left on device')
          if (path === STORE && me.flaws && world.random() < me.flaws)
            throw new Error(world.random() < 0.5 ? 'No space left on device' : 'The file changed outside Herdr')
          if ((me.files.get(path) ?? null) !== expected) throw new Error('The file changed outside Herdr')
          me.files.set(path, text)
          world.landed(me, me, path)
          await disk()
        }),
      exec: (cmd, args) =>
        answered(async () => {
          const out = (it: unknown) => ({ code: 0, stdout: typeof it === 'string' ? it : JSON.stringify(it) })
          const late = () =>
            sleep(TIMEOUT).then(() => {
              throw new Error('timed out')
            })
          if (cmd === 'env') {
            const made = me.commits.map(({ id, at }, i) => `${id} HEAD@{${Math.floor(at / 1000)}} ${i}a commit: x`)
            return out(made.reverse().join('\n'))
          }
          if (cmd === 'sh' && args[3] === 'herdr-core') return out(await Promise.race([connect(me, args[4]!), late()]))
          if (cmd !== 'herdr-core') return out('')
          await sleep(world.random() * world.lineMs)
          if (me.isCoreSilent) return late()
          if (args[0] === 'server') return out({ core: { id: me.id } })
          const others = macs.filter(m => m !== me)
          return out({
            machines: others.map(m => ({
              id: m.id,
              name: nameOf(m),
              state: isReached(me, m) ? 'connected' : 'unavailable',
            })),
          })
        }),
      fetch: url =>
        answered(async () => ({
          status: 200,
          text: url.endsWith('pokemon.json') ? LIST : url.includes('colorscripts') ? ART : '{}',
        })),
      agents() {
        const seen = me.agents.map(a => ({ ...a }))
        for (const other of macs) {
          if (other === me) continue
          const isHere = isReached(me, other)
          if (isHere)
            me.known.set(
              other.id,
              other.agents.map(a => ({ ...a, address: `${nameOf(other)}/${a.address}`, isLocal: false })),
            )
          seen.push(...(me.known.get(other.id) ?? []).map(a => ({ ...a, isAway: !isHere })))
        }
        return seen
      },
      now: () => Math.floor(world.now) + me.skew,
      toast: text => (me.toasts.push(text), () => {}),
      fill() {},
      home: '/home',
      dataDir: '/data',
      claudeDir: '/claude',
      codexDir: '/codex',
      piDir: '/pi',
      hook: '/hook.mjs',
    }
  }

  return Object.assign(world, {
    macs,
    macOf,
    nameOf,
    date: () => Math.floor(world.now) + (who.getStore()?.skew ?? 0),
    after,
    on: <T>(me: Mac, work: () => T): T => who.run(me, work),
    /** Herdr opens on it. */
    async open(me: Mac, as: 'run' | 'twin' = 'run') {
      if (me[as]) return
      const run = (me[as] = { isAlive: true, copy: 0, beatAt: world.now } as Run)
      const { game } = (await import(
        `../../src/herdr/game.ts?test=${7000 + ++copies}`
      )) as typeof import('../../src/herdr/game')
      run.game = game
      if (as === 'run') me.beatAt = world.now
      who.run(me, () => game.start(outsideOf(me, run)))
    },
    /** Herdr ends on it, whatever is under way. */
    kill(me: Mac) {
      for (const run of [me.run, me.twin]) if (run) run.isAlive = false
      me.run = me.twin = null
    },
    /** The copy of the mod that did the work closes, and another one goes on. */
    closeCopy(me: Mac) {
      if (!me.run) return
      me.run.copy++
      who.run(me, () => me.run!.game.cutOff())
    },
    async advance(ms: number) {
      const end = world.now + ms
      for (;;) {
        await soon()
        const awake = macs.filter(m => m.run?.game && !m.isAsleep)
        const twins = awake.filter(m => m.twin?.game)
        const beats = [...awake.map(m => m.beatAt), ...twins.map(m => m.twin!.beatAt)]
        const due = Math.min(...waits.filter(w => !w.mac?.isAsleep).map(w => w.due), ...beats)
        if (due > end) break
        world.now = Math.max(world.now, due)
        for (const me of awake)
          if (me.beatAt <= world.now) {
            me.beatAt = world.now + BEAT
            who.run(me, () => me.run!.game.beat())
          }
        for (const me of twins)
          if (me.twin!.beatAt <= world.now) {
            me.twin!.beatAt = world.now + BEAT
            who.run(me, () => me.twin!.game.beat())
          }
        const isOver = (w: (typeof waits)[0]) => w.due <= world.now && !w.mac?.isAsleep
        const over = waits.filter(isOver)
        waits = waits.filter(w => !isOver(w))
        for (const { fn, mac } of over) mac ? who.run(mac, fn) : fn()
      }
      world.now = end
    },
  })
}
export type World = ReturnType<typeof createWorld>
