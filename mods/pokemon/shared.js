// The save in a versioned document of a Herdr core, this machine's or another's, for several machines to play at once.
import { isObject } from './game/travel-regions.js'
import { callOf, loadSave, newId, SAVE_VERSION } from './game/save.js'
                                          
import { COPY_MS, fileKeeper, keepCopy, LOCAL, mended, messageOf, parse, safely, sleep, storePath } from './host.js'
                                                     

export const FORMAT = 1
// `writers`: each machine's last write, by an id of its own. `store`: as text, or the core puts its fields in another
// order.
                                                                                                               

// Says no more than the notice on the strip does.
export const UNREACHED = "the shared party can't be used now"
export class Away extends Error {
  kind                                                                                                
  constructor(kind              , message = `${UNREACHED} (${kind})`) {
    super(message)
    this.kind = kind
  }
}
const REFUSALS = ['unavailable', 'machine_unknown', 'needs_update']         

const TIMEOUT_MS = 10_000
// Longer than a request takes: one that Herdr cut off never ends, and must not hold up the next for ever.
const TURN_MS = 15_000

export function createCore(io    ) {
  // shortcut: two Herdr apps on one Mac share this file and one id in `writers`: one can send the other's request, and a
  // write with no answer isn't known again once the other has written. Give each its own of both if people run two.
  const path = `${io.dataDir}/request.json`
  // What the core printed, or 'silent': the program is missing, too slow or cut off.
  async function run(cmd        , args          )               {
    try {
      const answer          = JSON.parse((await io.exec(cmd, args, { timeout: TIMEOUT_MS })).stdout)
      if (isObject(answer)) return answer
    } catch {
      // Not told why: the output may hold the party.
    }
    throw new Away('silent')
  }

  let asked = 0
  let last                   = Promise.resolve()
  function ask(method        , params        )               {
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
  const named = (on               ) => ({ name: 'pokemon', ...(on === null ? {} : { on }) })

  return {
    async id()                  {
      const id = (await run('herdr-core', ['server', 'status', '--json'])).core?.id
      if (typeof id !== 'string') throw new Away('silent')
      return id
    },
    async machines()                                                         {
      const { machines } = await run('herdr-core', ['machine', 'ls', '--json'])
      if (!Array.isArray(machines)) throw new Away('silent')
      return machines.map(({ id, name, state }) => ({ id, name, state }))
    },
    /** @param on the machine's id; null for this one. */
    get: (on               )                                               => ask('doc.get', named(on)),
    /** Written only over `version`. */
    async set(on               , value         , version        )                               {
      const answer = await ask('doc.set', { ...named(on), version, value })
      return answer === 'conflict' ? answer : answer.version
    },
  }
}

                                                

                                                       

// A missing, stopped or unreadable document is never an empty store: that would offer a starter.
function readDoc({ value, version }                                     )       {
  if (!isObject(value) || typeof value.format !== 'number') throw new Away('gone')
  if (value.format > FORMAT) throw new Away('too-new')
  if (value.state !== 'live' || typeof value.store !== 'string') throw new Away('gone')
  const store = parse(value.store)
  if (!store) throw new Away('damaged')
  return { doc: value       , store, version }
}

// Of the save, what stays with each machine too.
const LOCAL_SAVE = ['size', 'isOff']
const without = (from       , keys          ) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)))
const only = (from       , keys          ) =>
  Object.fromEntries(Object.entries(from).filter(([key]) => keys.includes(key)))
const saveOf = (store       ) => (isObject(store.save) ? store.save : {})
// `ours`, its save with what stays with each machine taken from `local`.
const joined = (ours       , local       )        =>
  ours.save || local.save
    ? { ...ours, save: { ...without(saveOf(ours), LOCAL_SAVE), ...only(saveOf(local), LOCAL_SAVE) } }
    : ours
// What of a store.json goes into the document, as text.
const textOf = (store       ) => JSON.stringify(joined(without(store, LOCAL), {}))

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
export function docKeeper(io    , core      , on               , me        , onAway                     )         {
                                    
  // The copy there stays one of this machine's own party.
  const file = fileKeeper(io, false)
  let copiedAt = -Infinity
  // By when it was asked for: an answer that never comes is asked for again.
  let latest                                             = null
  const keep = (read               ) => (latest = { at: io.now(), read })

  function read(isFresh = false) {
    if (!isFresh && latest && Math.abs(io.now() - latest.at) < FRESH_MS) return latest.read
    const mine = keep(core.get(on).then(readDoc))
    mine.read.then(
      ({ doc }) => {
        if (Math.abs(io.now() - copiedAt) < COPY_MS) return
        copiedAt = io.now()
        void keepCopy(io, doc.store, `${io.dataDir}/shared.json.last`)
      },
      err => {
        if (latest === mine) latest = null
        if (err instanceof Away) onAway(err)
      },
    )
    return mine.read
  }

  return {
    local: file,
    async load(isFresh) {
      const now = await read(isFresh)
      const local = await file.load()
      const mark       = { ...now, local }
      return { store: joined(now.store, local.store), mark }
    },
    async write(next, over) {
      const { doc, version, local } = over.mark        
      // First, as it can be made again without harm: failing after the document's, it would call that one failed too.
      const isOwn = JSON.stringify(joined({}, next)) !== JSON.stringify(joined({}, over.store))
      if (isOwn && !(await file.write(joined(local.store, next), local))) return false
      const text = textOf(next)
      if (text === textOf(over.store)) return true
      const id = newId()
      const written      = { ...doc, writers: { ...doc.writers, [me]: id }, store: text }
      for (let tries = 1; ; tries++) {
        let lost                  
        try {
          const answer = await core.set(on, written, version)
          if (answer !== 'conflict') {
            keep(Promise.resolve({ doc: written, store: joined(next, {}), version: answer }))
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

// Where the party is kept. No keeper: in this machine's store.json. `on`: the machine that has it, null for this one;
// `me`: this one's id.
                                                                                                 
// Left in store.json by a yes in the palette's dialog, for the next start to carry out.
                                                                               
                                           

// What a start without a shared party waits for the core at most.
const ASK_MS = 5000
// An older mod leaves a save of this version as it is, and says that a newer one wrote it.
const STAMP = 1000
const stamped = (store       )        => ({ ...store, shared: 'here', save: { ...saveOf(store), version: STAMP } })
const unstamped = ({ shared: _, ...store }       )        =>
  saveOf(store).version === STAMP ? { ...store, save: { ...saveOf(store), version: SAVE_VERSION } } : store
const isLive = (value         )               => isObject(value) && value.state === 'live'
// null for one that is damaged; one of a newer mod is left alone.
function storeIn(kept                                     )               {
  try {
    return readDoc(kept).store
  } catch (err) {
    if (!(err instanceof Away) || err.kind === 'too-new') throw err
    return null
  }
}
const OLD =
  "The shared party can't be read any more. This Mac has the one from when you shared it; a later copy may be in data/pokemon/shared.json.last."
const within =    (io    , work            , other   ) =>
  Promise.race([work.catch(() => other), sleep(io, ASK_MS).then(() => other)])

/**
 * Finds where the party is kept, and carries out a wish first. Runs before the game exists, so nothing of one party gets
 * into another. Each wish can be ended between any two steps: it is still there at the next start, which goes on from
 * what it finds.
 * @returns for a party that can't be reached now, a keeper that says so.
 */
export async function findHome(io    , onAway                     , core = createCore(io))                {
  const file = fileKeeper(io, false)
  const change = async (to                         ) => {
    const was = await file.load()
    const next = to(was.store)
    if (JSON.stringify(next) !== JSON.stringify(was.store) && !(await file.write(next, was)))
      throw new Error('something else was saved first')
  }
  const say = (text        ) => safely(() => io.toast(text, 10_000))

  // The document live, with this party in it.
  async function share() {
    const { value, version } = await core.get(null)
    // By a start that was ended; it may have been played on since.
    if (isLive(value) && storeIn({ value, version })) return
    const doc      = { format: FORMAT, state: 'live', writers: {}, store: textOf(unstamped((await file.load()).store)) }
    const written = await core.set(null, doc, version)
    if (written === 'conflict') throw new Away('silent')
    const now = await core.get(null)
    if (now.version === written && (now.value              )?.store !== doc.store) {
      await core.set(null, { ...doc, state: 'stopped' }, written)
      throw new Error("Herdr didn't keep it as it was")
    }
  }

  // The document's store in store.json, then the document stopped.
  async function stop() {
    for (let tries = 1; tries <= TRIES; tries++) {
      const { value, version } = await core.get(null)
      if (!isLive(value)) return
      const store = storeIn({ value, version })
      await change(own => unstamped(store ? { ...joined(without(store, LOCAL), own), ...only(own, LOCAL) } : own))
      // Refused: another machine has played on, so once more with what it wrote.
      if ((await core.set(null, { ...value, state: 'stopped' }, version)) !== 'conflict')
        return say(store ? 'Your party is no longer shared: it is on this Mac alone.' : OLD)
    }
    throw new Away('silent')
  }

  // So that the machine `on` pays for the agents here again.
  async function leave(on        ) {
    const me = await core.id()
    for (let tries = 1; tries <= TRIES; tries++) {
      const { value, version } = await core.get(on)
      const { doc } = readDoc({ value, version })
      if (!doc.writers?.[me]) return
      if ((await core.set(on, { ...doc, writers: without(doc.writers, [me]) }, version)) !== 'conflict') return
    }
  }

  let own       
  try {
    await mended(io, await io.read(storePath(io)))
    own = (await file.load()).store
  } catch {
    // Said by the import or the game.
    return { on: null, name: null, me: null }
  }
  const wish = isObject(own.wish) ? (own.wish        ) : null
  let pointer = isObject(own.shared) ? (own.shared           ) : null
  let isStamped = own.shared === 'here'
  try {
    const asked = core.get(null).then(({ value }) => isLive(value))
    const isNeeded = isStamped || (!pointer && (wish?.do === 'share' || wish?.do === 'stop'))
    let isHere = await (isNeeded ? asked : within(io, asked, false))
    try {
      if (wish?.do === 'share' && !pointer) {
        await share()
        isHere = true
        say('Your party is shared. On each other Mac, choose “Pokémon: use a shared party”.')
      } else if (wish?.do === 'use' && !isHere && wish.id) {
        pointer = { id: wish.id, name: wish.name ?? wish.id }
        isStamped = false
      } else if (wish?.do === 'stop') {
        if (isHere) await stop()
        else if (isStamped) say(OLD)
        else if (pointer) await within(io, leave(pointer.id), undefined)
        isHere = isStamped = false
        pointer = null
      }
    } catch (err) {
      if (err instanceof Away) throw err
      const why = messageOf(err)
      const isBig = why.includes('1 MiB')
      say(`Nothing was changed: ${isBig ? 'your party is too big to share, as Herdr takes 1 MiB at most.' : why}`)
    }
    if (pointer) {
      const now = (await core.machines().catch(() => [])).find(({ id }) => id === pointer .id)
      if (now) pointer = { id: now.id, name: now.name }
    }
    // Not written, the wish is still there for the next start.
    await change(({ wish: _, ...store }) => {
      if (isHere) return stamped(store)
      if (isStamped) return store
      const alone = store.shared === 'here' ? unstamped(store) : store
      return pointer ? { ...alone, shared: pointer } : unstamped(alone)
    }).catch(err => console.error(`Pokémon: ${messageOf(err)}`))
    if (isHere) pointer = null
    else if (!pointer && !isStamped) return { on: null, name: null, me: null }
    const [on, name] = [pointer?.id ?? null, pointer?.name ?? null]
    const me = await core.id()
    return { keeper: docKeeper(io, core, on, me, onAway), on, name, me }
  } catch (err) {
    const why = err instanceof Away ? err : new Away('silent', messageOf(err))
    const no = () => Promise.reject(why)
    return { keeper: { load: no, write: no }, on: pointer?.id ?? null, name: pointer?.name ?? null, me: null }
  }
}

/** Why the game waits, in words for the person. @param name the machine's, null for this one. */
export function noticeOf({ kind }      , name               )         {
  const who = name ?? 'This Mac'
  if (kind === 'gone') return `${who} no longer shares a party. To play with this Mac's own: "Pokémon: stop sharing".`
  if (kind === 'machine_unknown') return `Herdr doesn't know ${who} any more. Add it again, or "Pokémon: stop sharing".`
  if (kind === 'needs_update') return `Update Herdr on ${who} and here.`
  if (kind === 'too-new') return 'Update the mod on this Mac.'
  if (kind === 'damaged') return `The party on ${name ?? 'this Mac'} can't be read. Nothing there was changed.`
  return `Waiting for ${name ?? 'Herdr on this Mac'}. Your Pokémon are safe there.`
}

const RESTART = 'Yes restarts Herdr: its window closes and comes back. Your agents and terminals keep running.'
function lineOf(name        , { save }       ) {
  const { party, box = [] } = loadSave(save)
  return `${name} · ${party.map(callOf).join(', ') || 'no Pokémon yet'} · ${box.length} in the box`
}

/** The pages of the dialog for the palette's three entries. Their yes only leaves a wish and restarts Herdr. */
export function sharePages(
  how            ,
  desk                                                                    ,
)         {
  const page = (id        , name        , title        , verb        , look              , wish      )       => ({
    id,
    name,
    title,
    verb,
    look,
    async apply() {
      await desk.wish(wish)
      desk.restart()
      return "Herdr restarts now. If it doesn't, quit it and open it again."
    },
  })
  const plan = (entries        , ...notes          ) => ({ file: '', entries, notes: [...notes, RESTART] })
  const no = (refusal        ) => ({ file: '', entries: '', notes: [], refusal })
  async function ownOf(io                             ) {
    const own = parse(await io.read(storePath(io))) ?? {}
    const pointer = isObject(own.shared) ? (own.shared           ) : null
    return { own, pointer, isShared: own.shared === 'here' }
  }

  if (how === 'share')
    return [
      page(
        how,
        '',
        'Share this party',
        'share',
        async io => {
          const { own, pointer, isShared } = await ownOf(io)
          if (pointer)
            return no(
              `This Mac plays with the party on ${pointer.name}. To share its own, “Pokémon: stop sharing” first.`,
            )
          if (isShared)
            return no('This party is shared already. On each other Mac, choose “Pokémon: use a shared party”.')
          if (!loadSave(own.save).party.length) return no('There is no party on this Mac to share yet.')
          return plan(
            lineOf('This Mac', own),
            'Other Macs with this mod that are connected to this one can then play with this party, as you do here. This Mac keeps it, and has to be on for them.',
            '“Pokémon: stop sharing” ends it, and the party stays here.',
          )
        },
        { do: how },
      ),
    ]

  if (how === 'stop')
    return [
      page(
        how,
        '',
        'Stop sharing',
        'stop sharing',
        async io => {
          const { own, pointer, isShared } = await ownOf(io)
          if (pointer)
            return plan(
              lineOf('This Mac', own),
              `This Mac's own party comes back, as it was. The party on ${pointer.name} stays there.`,
            )
          if (!isShared) return no('Nothing is shared: this Mac has a party of its own.')
          const store = storeIn(await desk.core().get(null))
          if (!store) return plan(lineOf('This Mac', own), OLD)
          return plan(
            lineOf('This Mac', store),
            'The party stays here, as it is now. Macs that use it can no longer play with it. “Pokémon: stop sharing” there brings back their own.',
          )
        },
        { do: how },
      ),
    ]

  // The machines aren't known before it looks: their pages then take the place of this one.
  const pages = [
    page(
      how,
      '',
      'Use a shared party',
      'use it',
      async io => {
        const { pointer, isShared } = await ownOf(io)
        if (isShared) return no('This Mac shares its own party. To use another, “Pokémon: stop sharing” first.')
        if (pointer)
          return no(`This Mac plays with the party on ${pointer.name}. To use another, “Pokémon: stop sharing” first.`)
        const found         = []
        for (const { id, name, state } of await desk.core().machines()) {
          if (state !== 'connected') continue
          const title = `Use the party on ${name}`
          const wish       = { do: how, id, name }
          try {
            const { store } = readDoc(await desk.core().get(id))
            const look = async () =>
              plan(
                lineOf(name, store),
                `This Mac then shows this party and plays with it. ${name} keeps it: when it can't be reached, your Pokémon wait there.`,
                `This Mac's own party stays as it is, and comes back with “Pokémon: stop sharing”.`,
              )
            found.push(page(id, name, title, 'use it', look, wish))
          } catch (err) {
            if (!(err instanceof Away) || !['damaged', 'too-new', 'needs_update'].includes(err.kind)) continue
            found.push(page(id, name, title, 'use it', async () => no(noticeOf(err, name)), wish))
          }
        }
        if (!found.length)
          return no(
            'No connected Mac shares a party. On the Mac that has it, choose “Pokémon: share this party”. Connect it here in Settings → Machines, then try again.',
          )
        pages.splice(0, 1, ...found)
        return found[0] .look(io)
      },
      { do: how },
    ),
  ]
  return pages
}
