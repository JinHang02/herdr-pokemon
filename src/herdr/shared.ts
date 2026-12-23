// The save in a versioned document of a Herdr core, this machine's or another's, for several machines to play at once.
import { isObject } from '../game/travel-regions'
import { newId } from '../game/save'
import { fileKeeper, parse, sleep } from './host'
import type { Io, Keeper, Kept, Store } from './host'

export const FORMAT = 1
// `writers`: each machine's last write, by an id of its own. `store`: as text, or the core puts its fields in another
// order.
export type Doc = { format: number; state: 'live' | 'stopped'; writers: Record<string, string>; store: string }

export class Away extends Error {
  kind: 'unavailable' | 'machine_unknown' | 'needs_update' | 'gone' | 'too-new' | 'silent'
  constructor(kind: Away['kind'], message = `the shared party can't be used now (${kind})`) {
    super(message)
    this.kind = kind
  }
}
const REFUSALS = ['unavailable', 'machine_unknown', 'needs_update'] as const

const TIMEOUT_MS = 10_000
// Longer than a request takes: one that Herdr cut off never ends, and must not hold up the next for ever.
const TURN_MS = 15_000

export function createCore(io: Io) {
  // shortcut: two Herdr apps on one Mac share this file and one id in `writers`: one can send the other's request, and a
  // write with no answer isn't known again once the other has written. Give each its own of both if people run two.
  const path = `${io.dataDir}/request.json`
  // What the core printed, or 'silent': the program is missing, too slow or cut off.
  async function run(cmd: string, args: string[]): Promise<any> {
    try {
      const answer: unknown = JSON.parse((await io.exec(cmd, args, { timeout: TIMEOUT_MS })).stdout)
      if (isObject(answer)) return answer
    } catch {
      // Not told why: the output may hold the party.
    }
    throw new Away('silent')
  }

  let asked = 0
  let last: Promise<unknown> = Promise.resolve()
  function ask(method: string, params: object): Promise<any> {
    const turn = Promise.race([last.catch(() => {}), sleep(io, TURN_MS)])
    const answer = turn.then(async () => {
      const id = ++asked
      await io.write(path, `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`, await io.read(path))
      const { result, error, ...rest } = await run('sh', ['-c', '"$1" connect < "$2"', 'sh', 'herdr-core', path])
      // Run a second time by Herdr, a call may find the next request in the file.
      if ((rest.id ?? id) !== id) throw new Away('silent')
      if (isObject(result) && typeof result.version === 'number') return result
      const kind = error?.data?.kind
      if (kind === 'conflict') return kind
      const known = REFUSALS.find(k => k === kind)
      if (known || !error) throw new Away(known ?? 'silent')
      throw new Error(`Herdr's core refused ${method}: ${kind}`)
    })
    last = answer
    return answer
  }
  const named = (on: string | null) => ({ name: 'pokemon', ...(on === null ? {} : { on }) })

  return {
    async id(): Promise<string> {
      const id = (await run('herdr-core', ['server', 'status', '--json'])).core?.id
      if (typeof id !== 'string') throw new Away('silent')
      return id
    },
    async machines(): Promise<{ id: string; name: string; state: string }[]> {
      const { machines } = await run('herdr-core', ['machine', 'ls', '--json'])
      if (!Array.isArray(machines)) throw new Away('silent')
      return machines.map(({ id, name, state }) => ({ id, name, state }))
    },
    /** @param on the machine's id; null for this one. */
    get: (on: string | null): Promise<{ value: unknown; version: number }> => ask('doc.get', named(on)),
    /** Written only over `version`. */
    async set(on: string | null, value: unknown, version: number): Promise<number | 'conflict'> {
      const answer = await ask('doc.set', { ...named(on), version, value })
      return answer === 'conflict' ? answer : answer.version
    },
  }
}

type Read = { doc: Doc; store: Store; version: number }

// A missing, stopped or unreadable document is never an empty store: that would offer a starter.
function readDoc({ value, version }: { value: unknown; version: number }): Read {
  if (!isObject(value) || typeof value.format !== 'number') throw new Away('gone')
  if (value.format > FORMAT) throw new Away('too-new')
  const store = value.state === 'live' && typeof value.store === 'string' ? parse(value.store) : null
  if (!store) throw new Away('gone')
  return { doc: value as Doc, store, version }
}

// What stays with each machine, in its store.json: these keys, and these fields of the save.
const LOCAL = ['hooks', 'imported', 'shared', 'wish']
const LOCAL_SAVE = ['size', 'isOff']
const without = (from: Store, keys: string[]) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)))
const only = (from: Store, keys: string[]) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => keys.includes(key)))
const saveOf = (store: Store) => (isObject(store.save) ? store.save : {})
// `ours`, with what stays with each machine taken from `local`.
const joined = (ours: Store, local: Store): Store => ({
  ...without(ours, LOCAL),
  ...only(local, LOCAL),
  ...(ours.save || local.save
    ? { save: { ...without(saveOf(ours), LOCAL_SAVE), ...only(saveOf(local), LOCAL_SAVE) } }
    : {}),
})

// The game reads every key in turn, every few seconds: one request answers them all.
const FRESH_MS = 5000
// How often a write with no answer is asked for again.
const TRIES = 5
// How long after a look for it that failed.
const LOOK_MS = 1000

/**
 * Keeps the store in the document of machine `on` (null: this one), and what stays with each machine in store.json.
 * @param me this machine's id, for its last write's.
 * @param onAway told each time the document can't be read, and why.
 */
export function docKeeper(
  io: Io,
  core: ReturnType<typeof createCore>,
  on: string | null,
  me: string,
  onAway: (why: Away) => void,
): Keeper {
  type Mark = Read & { local: Kept }
  const file = fileKeeper(io)
  // By when it was asked for: an answer that never comes is asked for again.
  let latest: { at: number; read: Promise<Read> } | null = null
  const keep = (read: Promise<Read>) => (latest = { at: io.now(), read })

  function read(isFresh = false) {
    if (!isFresh && latest && Math.abs(io.now() - latest.at) < FRESH_MS) return latest.read
    const mine = keep(core.get(on).then(readDoc))
    mine.read.catch(err => {
      if (latest === mine) latest = null
      if (err instanceof Away) onAway(err)
    })
    return mine.read
  }

  return {
    async load(isFresh) {
      const now = await read(isFresh)
      const local = await file.load()
      const mark: Mark = { ...now, local }
      return { store: joined(now.store, local.store), mark }
    },
    async write(next, over) {
      const { doc, version, local } = over.mark as Mark
      // First, as it can be made again without harm: failing after the document's, it would call that one failed too.
      const isOwn = JSON.stringify(joined({}, next)) !== JSON.stringify(joined({}, over.store))
      if (isOwn && !(await file.write(joined(local.store, next), local))) return false
      const store = joined(next, {})
      const text = JSON.stringify(store)
      if (text === JSON.stringify(joined(over.store, {}))) return true
      const id = newId()
      const written: Doc = { ...doc, writers: { ...doc.writers, [me]: id }, store: text }
      for (let tries = 1; ; tries++) {
        let lost: Away | undefined
        try {
          const answer = await core.set(on, written, version)
          if (answer !== 'conflict') {
            keep(Promise.resolve({ doc: written, store, version: answer }))
            return true
          }
        } catch (err) {
          if (!(err instanceof Away)) throw err
          lost = err
        }
        // It may have landed all the same: Herdr can run a request twice, and refuses the second.
        try {
          const now = await read(true)
          if (now.doc.writers?.[me] === id) return true
          if (now.version !== version || !lost) return false
        } catch (err) {
          if (!(err instanceof Away) || !['silent', 'unavailable'].includes(err.kind)) throw err
          lost = err
          if (tries < TRIES) await sleep(io, LOOK_MS)
        }
        // Not seen, but it may be there or land yet. So the very same one again, id and version: only one of the two can.
        if (tries >= TRIES)
          throw new Away(lost.kind, 'it may have been saved, but no answer came. Look before you do it again')
      }
    },
  }
}
