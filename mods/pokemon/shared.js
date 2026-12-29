// The save in a versioned document of a Herdr core, this machine's or another's, for several machines to play at once.
import { isObject, newJourney } from './game/travel-regions.js'
import { callOf, loadSave, newId, SAVE_VERSION, UNSURE } from './game/save.js'
import { COLUMNS } from './grid.js'
                                          
import { COPY_MS, fileKeeper, keepCopy, LOCAL, mended, messageOf, parse, safely, sleep, storePath } from './host.js'
                                                     
import { owedIn, takenBack } from './owed.js'

export const FORMAT = 1
// `writers`: each machine's last write, by an id of its own; one that plays the party is there, and pays for the agents
// it runs. `left`: when the others went. `store`: as text, or the core puts its fields in another order.
                   
                
                           
                                 
                               
               
 

// Says no more than the notice on the strip does.
export const UNREACHED = "the shared party can't be used now"
// Then it can be reached again without a new start. The game knows such a one by its name.
const PASSES                 = ['silent', 'unavailable', 'needs_login']
export class Away extends Error {
  kind                                                                                                                
  constructor(kind              , message = `${UNREACHED} (${kind})`) {
    super(message)
    this.kind = kind
    if (message === UNSURE) this.name = 'Unsure'
    else if (PASSES.includes(kind)) this.name = 'Away'
  }
}
const REFUSALS = ['unavailable', 'needs_login', 'machine_unknown', 'needs_update']         

const TIMEOUT_MS = 10_000
// Longer than a request takes: one that Herdr cut off never ends, and must not hold up the next for ever.
const TURN_MS = 15_000

// Another game on this machine may use the request file too: starting apart, neither takes the other's answer for its own.
const FIRST = Date.now() * 1000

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

  let asked = FIRST
  let last                   = Promise.resolve()
  function ask(method        , params        )               {
    const turn = Promise.race([last.catch(() => {}), sleep(io, TURN_MS)])
    const answer = turn.then(async () => {
      const id = ++asked
      await io.write(path, `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`, await io.read(path))
      const { result, error, ...rest } = await run('sh', ['-c', 'exec "$1" connect < "$2"', 'sh', 'herdr-core', path])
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
// How often a write with no answer is asked for again, and till when: the writes after it wait.
const TRIES = 5
const WRITE_MS = 30_000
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
  // By when it was answered; an answer that never comes is asked for again.
  let latest                                                         = null
  const keep = (read               , ms = FRESH_MS) => (latest = { at: io.now(), ms, read })

  // To take the place of store.json by hand one day: then no other party is brought over, and of what the hooks told only
  // what this copy lacks is paid.
  async function keepShared(store       ) {
    const copy = { ...without(store, LOCAL), ...only((await file.load()).store, ['hooks']), imported: true }
    await keepCopy(io, JSON.stringify(copy), `${io.dataDir}/shared.json.last`)
  }

  function read(isFresh = false) {
    if (!isFresh && latest && Math.abs(io.now() - latest.at) < latest.ms) return latest.read
    const mine = keep(core.get(on).then(readDoc), TURN_MS)
    mine.read.then(
      ({ store }) => {
        Object.assign(mine, { at: io.now(), ms: FRESH_MS })
        if (Math.abs(io.now() - copiedAt) < COPY_MS) return
        copiedAt = io.now()
        keepShared(store).catch(err => console.error(`Pokémon: no copy of the shared party: ${messageOf(err)}`))
      },
      err => {
        if (latest === mine) latest = null
        if (err instanceof Away) onAway(err)
      },
    )
    return mine.read
  }

  // Read anew: the machine may have come or gone since the last look.
  async function paysFor(name        , startedAt        ) {
    const machine = (await core.machines()).find(m => m.name === name)
    const { writers, left } = readDoc(await core.get(null)).doc
    // One from before it went it may have paid itself. By the clock of the machine that went.
    return Boolean(machine && !writers[machine.id] && !(left?.[machine.id]  >= startedAt))
  }

  return {
    async load(isFresh) {
      for (let tries = 1; tries <= TRIES; tries++) {
        const now = await read(isFresh && tries === 1)
        const local = await file.load()
        const mark       = { ...now, local }
        const kept = { store: joined(now.store, local.store), mark }
        if (on === null || now.doc.writers?.[me]) return kept
        await this.write(kept.store, kept)
      }
      throw new Away('silent')
    },
    pays: ({ address, isLocal }, startedAt) =>
      isLocal || (on === null && paysFor(address.split('/')[0] , startedAt).catch(() => false)),
    async write(next, over) {
      const { doc, version, local } = over.mark        
      // First, as it can be made again without harm: failing after the document's, it would call that one failed too.
      const isOwn = JSON.stringify(joined({}, next)) !== JSON.stringify(joined({}, over.store))
      // A save made for these alone still has its first starter to choose.
      const own = { save: { journey: newJourney() }, ...local.store }
      if (isOwn && !(await file.write(joined(own, next), local))) return false
      const text = textOf(next)
      if (text === textOf(over.store) && (on === null || doc.writers?.[me])) return true
      const id = newId()
      const end = io.now() + WRITE_MS
      const unsure = (err         ) => new Away(err instanceof Away ? err.kind : 'silent', UNSURE)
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
          // The first one was refused; before a later one, one may have landed.
          if (!(err instanceof Away)) throw tries > 1 ? unsure(err) : err
          lost = err
          if (tries > 1 && io.now() >= end) throw unsure(err)
        }
        // It may have landed all the same: Herdr can run a request twice, and refuses the second.
        try {
          const now = await read(true)
          if (now.doc.writers?.[me] === id) return true
          if (now.version !== version || !lost) return false
        } catch (err) {
          if (!(err instanceof Away) || !PASSES.includes(err.kind)) throw unsure(err)
          lost = err
          if (tries < TRIES) await sleep(io, LOOK_MS)
        }
        // Not seen, but it may be there or land yet. So the very same one again, id and version: only one of the two can.
        if (tries >= TRIES || io.now() >= end) throw unsure(lost)
      }
    },
  }
}

// Where the party is kept. No keeper: in this machine's store.json. `on`: the machine that has it, null for this one.
                                                                              
// Left in store.json by a yes in the palette's dialog, for the next start to carry out. `isOwn`: takes back a wish that
// waited, and waits for no core. `isPlayed`: a start had no answer and played the party in store.json, so a document
// found later is stopped, not taken.
                                                                                                              
                                           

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
  "The shared party can't be read any more. This computer has the one from when you shared it; a later copy may be in data/pokemon/shared.json.last."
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
  async function stop(isPlayed          ) {
    for (let tries = 1; tries <= TRIES; tries++) {
      const { value, version } = await core.get(null)
      if (!isLive(value)) return
      const store = storeIn({ value, version })
      if (!isPlayed)
        await change(own => {
          // Another start at the same time has given up on it, and plays the document; or it has done it.
          if (!own.wish && own.shared === 'here') throw new Error('something else was saved first')
          if (!own.wish) return own
          return unstamped(store ? { ...joined(without(store, LOCAL), own), ...only(own, LOCAL) } : own)
        })
      // Refused: another machine has played on, so once more with what it wrote.
      if ((await core.set(null, { ...value, state: 'stopped' }, version)) !== 'conflict')
        return say(store || isPlayed ? 'Your party is no longer shared: it is on this computer alone.' : OLD)
    }
    throw new Away('silent')
  }

  // Until the document is stopped the others play on in it, and lose what they do there. `mark`: for the next start, if
  // this one never gets an answer.
  async function stopLate(mark      ) {
    for (;;) {
      await sleep(io, ASK_MS)
      try {
        await Promise.race([stop(true), sleep(io, TURN_MS).then(() => Promise.reject(new Away('silent')))])
        return await change(({ wish, ...own }) =>
          !wish || JSON.stringify(wish) === JSON.stringify(mark) ? own : { ...own, wish },
        )
      } catch (err) {
        // It would be the same the next time.
        if (!(err instanceof Away && PASSES.includes(err.kind))) return
      }
    }
  }

  // So that the machine `on` pays for the agents here again, and what its party never got is owed to the next one.
  async function leave(on        ) {
    const me = await core.id()
    for (let tries = 1; tries <= TRIES; tries++) {
      const { value, version } = await core.get(on)
      const { doc, store } = readDoc({ value, version })
      const next = { ...doc, writers: without(doc.writers, [me]), left: { ...doc.left, [me]: io.now() } }
      if (doc.writers?.[me] && (await core.set(on, next, version)) === 'conflict') continue
      return change(own => takenBack(own, on, store))
    }
  }

  const text = await io.read(storePath(io)).catch(() => undefined)
  // Said by the game.
  if (text === undefined) return { on: null, name: null }
  // Not mended, nobody knows whose party this computer plays with.
  const own = (await mended(io, text)).own ?? {}
  const wish = isObject(own.wish) ? (own.wish        ) : null
  let pointer = isObject(own.shared) ? (own.shared           ) : null
  let isStamped = own.shared === 'here'
  let news = ''
  // The wish the next start finds.
  let left                  
  try {
    const asked = core.get(null).then(({ value }) => isLive(value))
    const isNeeded = isStamped || (!pointer && (wish?.do === 'share' || (wish?.do === 'stop' && !wish.isOwn)))
    // null: no answer.
    let isHere = await (isNeeded ? asked : within                (io, asked, null))
    try {
      if (wish?.do === 'share' && !pointer) {
        await share()
        isHere = true
        say('Your party is shared. On each other computer, choose “Pokemon: use a shared party”.')
      } else if (wish?.do === 'use' && !isHere && wish.id) {
        pointer = { id: wish.id, name: wish.name ?? wish.id }
        isStamped = false
      } else if (wish?.do === 'stop') {
        if (isHere) await stop(wish.isPlayed)
        else if (isStamped) say(OLD)
        else if (pointer) {
          await within(io, leave(pointer.id), undefined)
          news = "This computer's own party is back."
          // Nobody can tell till then.
          const inDoubt = owedIn((await file.load()).store).sent[pointer.id]
          if (inDoubt)
            news += ` The party on ${pointer.name} may not have your agents' last ${inDoubt.xp} XP: it gets them when you use it again.`
        } else {
          if (wish.isOwn && !wish.isPlayed) news = 'This computer plays with its own party.'
        }
        // Its own party is played, and nobody can tell whether a document of it is live.
        if (isHere === null) left = { do: 'stop', isOwn: true, isPlayed: true }
        isHere = isStamped = false
        pointer = null
      }
    } catch (err) {
      if (err instanceof Away) throw err
      // The party in store.json was played on since: the document stays to be stopped.
      if (wish?.isPlayed) [isHere, left] = [false, wish]
      const why = messageOf(err)
      const isBig = why.includes('1 MiB')
      say(`Nothing was changed: ${isBig ? 'your party is too big to share, as Herdr takes 1 MiB at most.' : why}`)
    }
    if (pointer) {
      const now = (await core.machines().catch(() => [])).find(({ id }) => id === pointer .id)
      if (now) pointer = { id: now.id, name: now.name }
      if (wish?.do === 'use' && !isHere) news = `This computer now plays with the party on ${pointer.name}.`
    }
    // Not written, the wish is still there for the next start.
    await change(({ wish: found, ...store }) => {
      // Another one by now: the person has chosen again.
      const next = JSON.stringify(found) === JSON.stringify(own.wish) ? left : found
      const rest = next ? { ...store, wish: next } : store
      if (isHere) return stamped(rest)
      if (isStamped) return rest
      const alone = rest.shared === 'here' ? unstamped(rest) : rest
      return pointer ? { ...alone, shared: pointer } : unstamped(alone)
    }).catch(err => {
      // Played without the mark, it could be lost to the document.
      if (left) throw err
      console.error(`Pokémon: ${messageOf(err)}`)
    })
    if (left) void stopLate(left)
    if (news) say(news)
    if (isHere) pointer = null
    else if (!pointer && !isStamped) return { on: null, name: null }
    // Of this machine's own store: a start that finds it damaged goes on with the same party.
    await keepCopy(io, (await file.load()).mark          )
    const [on, name] = [pointer?.id ?? null, pointer?.name ?? null]
    return { keeper: docKeeper(io, core, on, await core.id(), onAway), on, name }
  } catch (err) {
    const why = err instanceof Away ? err : new Away('silent', messageOf(err))
    const no = () => Promise.reject(why)
    // Of an agent on another machine nobody can tell who pays for it.
    const pays                 = ({ isLocal }) => isLocal
    return { keeper: { load: no, write: no, pays }, on: pointer?.id ?? null, name: pointer?.name ?? null }
  }
}

/** Why the game waits, in words for the person. @param name the machine's, null for this one. */
export function noticeOf({ kind }      , name               )         {
  const own = "To play with this computer's own: “Pokemon: stop sharing”."
  if (kind === 'gone')
    return name
      ? `${name} no longer shares a party. ${own}`
      : 'The shared party on this computer is gone. To go back to your own: “Pokemon: stop sharing”.'
  if (kind === 'machine_unknown')
    return `Herdr doesn't know ${name} any more. Add it again, or “Pokemon: stop sharing”.`
  if (kind === 'needs_login') return `${name} needs a login. In a terminal: hc machine login ${name}`
  if (kind === 'needs_update') return `Update Herdr on ${name ? `${name} and here` : 'this computer'}.`
  if (kind === 'too-new') return 'Update the mod on this computer.'
  if (kind === 'damaged')
    return `The party on ${name ?? 'this computer'} can't be read. Nothing there was changed.${name ? ` ${own}` : ''}`
  if (!name) return 'Waiting for Herdr on this computer. Your Pokémon are safe there.'
  return `Waiting for ${name}. Your Pokémon are safe there, and what your agents earn is kept. ${own}`
}

const UNSTOPPED = "Herdr hasn't answered since you stopped sharing. Quit it and open it again, then try again."
const RESTART = 'Yes restarts Herdr: its window closes and comes back. Your agents and terminals keep running.'
// A line each when they don't fit on one.
function linesOf(name        , { save }       ) {
  const { party, box = [] } = loadSave(save)
  const them = party.map(callOf).join(', ') || 'no Pokémon yet'
  const parts = [name, them, ...(box.length ? [`${box.length} in the box`] : [])]
  const line = parts.join(' · ')
  if (line.length <= COLUMNS) return line
  if (them.length > COLUMNS) parts[1] = them.replaceAll(', ', ',\n')
  return parts.join('\n')
}

/** The pages of the dialog for the palette's three entries. Their yes only leaves a wish and restarts Herdr. */
export function sharePages(
  how            ,
  desk                                                                           ,
)         {
  // What waited before the yes: a yes that Herdr cut off before the restart would else come true at the next start,
  // whatever the person answers when asked again.
  let before                         
  const page = (id        , name        , title        , verb        , look              , wish      )       => ({
    id,
    name,
    title,
    verb,
    isLast: true,
    async look(io) {
      try {
        if (before !== undefined) await desk.wish(before)
      } catch {
        return no("Your yes is kept, and can't be taken back just now: it happens when Herdr is opened again.")
      }
      return look(io).catch(err => {
        if (!(err instanceof Away)) throw err
        return no(err.kind === 'silent' ? "Herdr didn't answer. Close this and try again." : noticeOf(err, null))
      })
    },
    async apply(io) {
      before = (await ownOf(io)).wish
      await desk.wish(wish)
      desk.restart()
      return "Herdr restarts now. If it doesn't, quit it and open it again: the change happens then."
    },
  })
  const plan = (entries        , ...notes          ) => ({ file: '', entries, notes: [...notes, RESTART] })
  const no = (refusal        ) => ({ file: '', entries: '', notes: [], refusal })
  async function ownOf(io                             ) {
    const own = parse(await io.read(storePath(io))) ?? {}
    const pointer = isObject(own.shared) ? (own.shared           ) : null
    const wish = isObject(own.wish) ? (own.wish        ) : null
    return { own, pointer, isShared: own.shared === 'here', wish }
  }

  if (how === 'share')
    return [
      page(
        how,
        '',
        'Share this party',
        'share',
        async io => {
          const { own, pointer, isShared, wish } = await ownOf(io)
          if (wish?.isOwn) return no(UNSTOPPED)
          if (pointer)
            return no(
              `This computer plays with the party on ${pointer.name}. To share its own, “Pokemon: stop sharing” first.`,
            )
          if (isShared)
            return no('This party is shared already. On each other computer, choose “Pokemon: use a shared party”.')
          if (!loadSave(own.save).party.length) return no('There is no party on this computer to share yet.')
          // A share waits for it, and the game with it.
          await desk.core().get(null)
          return plan(
            linesOf('This computer', own),
            'Other computers with this mod that are connected to this one can then play with this party, as you do here. This computer keeps it, and has to be on for them.',
            '“Pokemon: stop sharing” ends it, and the party stays here.',
          )
        },
        { do: how },
      ),
    ]

  if (how === 'stop') {
    const taken       = { do: how }
    const pages = [
      page(
        how,
        '',
        'Stop sharing',
        'stop sharing',
        async io => {
          const { own, pointer, isShared, wish } = await ownOf(io)
          if (pointer) {
            Object.assign(pages[0] , { title: "Go back to this computer's own party", verb: 'go back to it' })
            return plan(
              linesOf('This computer', own),
              `This computer's own party comes back, as it was. The party on ${pointer.name} stays there.`,
            )
          }
          if (!isShared && wish && !wish.isOwn) {
            taken.isOwn = true
            return plan(
              linesOf('This computer', own),
              "What you chose last hasn't happened yet. Yes takes it back: this computer plays with its own party.",
            )
          }
          if (!isShared) return no('Nothing is shared: this computer has a party of its own.')
          const store = storeIn(await desk.core().get(null))
          if (!store) return plan(linesOf('This computer', own), OLD)
          return plan(
            linesOf('This computer', store),
            'The party stays here, as it is now. Computers that use it can no longer play with it. “Pokemon: stop sharing” there brings back their own.',
          )
        },
        taken,
      ),
    ]
    return pages
  }

  // The machines aren't known before it looks: their pages then take the place of this one.
  const pages         = [
    page(
      how,
      '',
      'Use a shared party',
      'use it',
      async io => {
        const { pointer, isShared, wish: waiting } = await ownOf(io)
        if (waiting?.isOwn) return no(UNSTOPPED)
        if (isShared) return no('This computer shares its own party. To use another, “Pokemon: stop sharing” first.')
        if (pointer)
          return no(
            `This computer plays with the party on ${pointer.name}. To use another, “Pokemon: stop sharing” first.`,
          )
        const found         = []
        const silent           = []
        const logins           = []
        const needsLogin = (name        ) => logins.push(noticeOf(new Away('needs_login'), name))
        const missing = (how = '') => [
          ...(silent.length
            ? [
                `Can't reach ${silent.join(', ')} just now. Check that ${silent.length > 1 ? 'they are' : 'it is'} on and connected (Settings → Machines), then try again.${how}`,
              ]
            : []),
          ...logins,
        ]
        for (const { id, name, state } of await desk.core().machines()) {
          if (state !== 'connected') {
            if (state === 'needs_login') needsLogin(name)
            else silent.push(name)
            continue
          }
          const title = `Use the party on ${name}`
          const wish       = { do: how, id, name }
          try {
            const { store } = readDoc(await desk.core().get(id))
            const look = async () => {
              const { notes, ...rest } = plan(
                linesOf(name, store),
                `This computer then shows this party and plays with it. ${name} keeps it: when it can't be reached, your Pokémon wait there.`,
                `This computer's own party stays as it is, and comes back with “Pokemon: stop sharing”.`,
              )
              return { ...rest, notes: [...notes, ...missing()] }
            }
            found.push(page(id, name, title, 'use it', look, wish))
          } catch (err) {
            if (!(err instanceof Away) || ['silent', 'unavailable', 'machine_unknown'].includes(err.kind))
              silent.push(name)
            else if (err.kind === 'needs_login') needsLogin(name)
            else if (err.kind !== 'gone') {
              const why = err.kind === 'damaged' ? `The party on ${name} can't be read.` : noticeOf(err, name)
              found.push(page(id, name, title, 'use it', async () => no([why, ...missing()].join('\n')), wish))
            }
          }
        }
        if (!found.length)
          return no(
            missing(' To share one, choose “Pokemon: share this party” on the computer that has it.').join('\n') ||
              'No connected computer shares a party. On the computer that has the party, choose “Pokemon: share this party”. Then add that computer here in Settings → Machines and try again.',
          )
        // Unless a look before this one has put them there.
        if (pages[0] .id === how) pages.splice(0, 1, ...found)
        return pages[0] .look(io)
      },
      { do: how },
    ),
  ]
  return pages
}
