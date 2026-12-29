                                                 
import { itemById } from './game/items.js'
import { LEDGER, loadSave, UNSURE } from './game/save.js'
                                        
import { isObject } from './game/travel-regions.js'
import { restored } from './owed.js'
                                  

                  
                                                                   
                                            
                                                                                                
                                                                           
       
                
                   
                                
                                                               
                                                               
                  
               
                                                       
                                                         
                
                                                                          
                          
              
                 
                   
                  
               
                                      
              
                                           
                 
 
                                           

// The key changed since the game read it. The game knows it by its name, as an error called 'Unsure', of a write that
// may have landed: it imports nothing from here.
export class Conflict extends Error {
  name = 'Conflict'
}
const unsure = () => Object.assign(new Error(UNSURE), { name: 'Unsure' })
// `mark`: what a write over it is compared with.
                                                  
                      
                                                                  
                                        
                                                                                                         
                                                  
     
                                                                                                           
                                                        
     
                                                                                                
                                                                    
                
 
// What stays with each machine, in its store.json, whoever keeps the party.
export const LOCAL = ['hooks', 'imported', 'owed', 'shared', 'wish', 'ball', 'fought']

export const messageOf = (err         ) => (err instanceof Error ? err.message : String(err))

// What a copy of the mod can do for the game. The game brings the rest: it outlives the copy.
                                                                
     
                                                  
                                  
     
                                                               
 

// Herdr calls it `windows`, Node `win32`.
export const isWindows = () => typeof process !== 'undefined' && /^win/.test(process.platform)
export const isMac = () => typeof process !== 'undefined' && /^(darwin|mac)/.test(process.platform)

const NEEDS_GIT =
  "it needs Git for Windows (https://gitforwindows.org). Install it, then quit Herdr and open it again. With Herdr set to use WSL it doesn't work."
async function gitsSh(exec            ) {
  const { code, stdout, stderr } = await exec('git', ['--exec-path'], { timeout: 5000 }).catch(err => {
    throw new Error(/not found/.test(messageOf(err)) ? NEEDS_GIT : `Git didn't answer: ${messageOf(err)}`)
  })
  if (code) throw new Error(`Git didn't answer: ${stderr?.trim()}`)
  // Another Git, WSL's or MSYS2's, has its programs elsewhere.
  const [, root] = /^(.+)\/[^/]+\/libexec\/git-core$/.exec(stdout.trim()) ?? []
  if (!root) throw new Error(NEEDS_GIT)
  return `${root}/bin/sh.exe`
}

/** `exec` as the mod's commands need it: Windows has no sh, env, date or printenv, but Git for Windows brings them all. */
function execOn(exec                                  )             {
  if (!isWindows()) return (cmd, args, opts) => exec(cmd, args, opts)
  const sh = gitsSh(exec)
  return async (cmd, args, opts) => {
    const [script, words] = cmd === 'sh' ? [args[1], args.slice(3)] : ['exec "$@"', [cmd, ...args]]
    // All in the one script: in an argument with no space that sh takes a ' for a quote, as in C:\Users\O'Brien, and it
    // reads two \ of one with a space as one.
    const text = `set -- ${words.map(word => `'${word.replaceAll("'", "'\\''")}'`).join(' ')}\n${script}`
    return exec(await sh, ['-c', text.replace(/\\+(?![\\"]|$)/g, '$&$&')], opts)
  }
}

export async function createIo(
  herdr       
                           
                    
                     
            
              
                    
              
                
             
                 
            
               
   ,
  fill            ,
)                   {
  const exec = execOn((...all) => herdr.exec(...all))
  const env = async (name        ) => (await exec('printenv', [name], { timeout: 5000 })).stdout.trim()
  const [claudeDir, codexDir] = [await env('CLAUDE_CONFIG_DIR'), await env('CODEX_HOME')]
  // Pi itself reads a `~` in it.
  const piDir = (await env('PI_CODING_AGENT_DIR')).replace(/^~(?=$|[\\/])/, () => herdr.home())
  return {
    async read(path) {
      try {
        return await herdr.readTextFile(path)
      } catch (err) {
        throw new Error(`can't read it (${messageOf(err)}): ${path}`)
      }
    },
    write: async (path, text, expected) => void (await herdr.writeTextFile(path, text, expected)),
    exec,
    async fetch(url) {
      try {
        const res = await fetch(url)
        return { status: res.status, text: await res.text() }
      } catch {
        // Herdr's own words name the whole address, so the game would tell each download's failure in a toast of its own.
        throw new Error(`${new URL(url).host} doesn't answer`)
      }
    },
    agents: () =>
      herdr.agents().map(({ address, pane, status, focused, app }) => ({
        address,
        // Herdr counts an agent that failed as one that needs the person: only its terminal tells the two apart.
        status:
          status === 'blocked' && herdr.terminals().find(t => t.address === address)?.status === 'error'
            ? 'error'
            : status,
        focused,
        // Another machine's: `machine/t1`.
        isLocal: !address.includes('/'),
        isCodex: app === 'codex',
        // Herdr goes on listing the agents of a machine it can't reach, as they last were.
        get isAway() {
          return herdr.machines().some(m => m.layout === 'unavailable' && address.startsWith(`${m.name}/`))
        },
        get folder() {
          return herdr.panes().find(p => p.pane === pane)?.cwd ?? null
        },
      })),
    now: () => Date.now(),
    toast(title, timeout, action) {
      const id = herdr.notify({ title, timeout, ...(action && { action: { name: action } }) })
      return () => void herdr.closeOverlay(id)
    },
    fill,
    home: herdr.home(),
    dataDir: `${herdr.appHome()}/data/pokemon`,
    claudeDir: claudeDir || `${herdr.home()}/.claude`,
    codexDir: codexDir || `${herdr.home()}/.codex`,
    piDir: piDir || `${herdr.home()}/.pi/agent`,
    hook: `${herdr.appHome()}/mods/pokemon/hook.mjs`,
    version: `${herdr.appHome()}/mods/pokemon/version.txt`,
  }
}

export const storePath = (io                     ) => `${io.dataDir}/store.json`

// What a store kept as text holds, or null when it is damaged.
export function parse(text               )               {
  try {
    const store          = JSON.parse(text ?? '')
    return isObject(store) && (store.save === undefined || isObject(store.save)) ? store : null
  } catch {
    return null
  }
}

// The game stores a save before anyone is in it (a setting, folded ₽): only one with a party or a PC box is progress.
const hasSomeone = ({ save }       ) =>
  isObject(save) && [save.party, save.box].some(list => Array.isArray(list) && list.length > 0)

// What no one can answer for: logged as an error, which is all of it Herdr's log shows, and its caller goes on.
export function safely(work               ) {
  try {
    work()
  } catch (err) {
    console.error(`Pokémon: ${err}`)
  }
}
// The last good save, for a start that finds the save damaged: a power cut can leave an empty file. The copy is not worth
// failing a start or a save for.
export const COPY_MS = 60 * 60_000
const copyPath = (io    ) => `${storePath(io)}.last`
export async function keepCopy(io    , text        , path = copyPath(io)) {
  try {
    const was = await io.read(path)
    if (was !== text) await io.write(path, text, was)
  } catch (err) {
    console.error(`Pokémon: no copy of the save: ${messageOf(err)}`)
  }
}
/** `now` for what waits: with the clock set back it goes on from where it was, or a wait would last until that has caught up. */
export function steady(now              )               {
  let [last, back] = [-Infinity, 0]
  return () => {
    const at = now()
    back += Math.max(0, last - at)
    last = at
    return at + back
  }
}
export const sleep = (io    , ms        ) => new Promise      (resolve => safely(() => io.after(ms, resolve)))

/** @param hasCopy whether it keeps the copy of the last good save up to date. */
export function fileKeeper(io    , hasCopy = true)         {
  const path = storePath(io)
  // Parsed again only when the file differs: the game reads every key in turn, every few seconds. Never changed.
  let loaded       = { store: {}, mark: null }
  let copiedAt = io.now()
  return {
    async load() {
      const text = await io.read(path)
      if (text === loaded.mark) return loaded
      const store = text === null ? {} : parse(text)
      if (!store) throw new Error(`${path} is damaged: restart Herdr to set it aside`)
      return (loaded = { store, mark: text })
    },
    async write(store, over) {
      const next = JSON.stringify(store)
      try {
        await io.write(path, next, over.mark                 )
      } catch (err) {
        const now = await io.read(path).catch(() => {
          throw unsure()
        })
        // With the file as it was, the write itself failed; and it can fail once the file is there.
        if (now === over.mark) throw err
        if (now !== next) return false
      }
      loaded = { store, mark: next }
      // Started over, or a first party chosen: an older copy would undo that.
      const isOther = hasSomeone(store) !== hasSomeone(over.store) || store.imported !== over.store.imported
      if (hasCopy && (isOther || Math.abs(io.now() - copiedAt) >= COPY_MS)) {
        copiedAt = io.now()
        await keepCopy(io, next)
      }
      return true
    },
  }
}

// The Bag's balls once more, in the same write as the save: an older version drops from the Bag what it doesn't know, and
// leaves other keys alone. So may this one be the older: what it doesn't know goes along. `spent` grows for as long as a
// game goes on: one started over has less, until as much is spent in it.
                                                           
const spentOf = (save               ) => save.spent ?? 0
function aside(save      )                    {
  const bag = Object.fromEntries(
    Object.entries(save.bag ?? {}).filter(([id]) => (itemById(id)?.kind ?? 'ball') === 'ball'),
  )
  return Object.keys(bag).length ? { spent: spentOf(save), bag } : undefined
}
// The save of `store`, with the balls an older version left out.
function wholeSave({ save, balls }       )          {
  if (!isObject(save) || !isObject(balls) || !isObject(balls.bag)) return save
  const of = save        
  return aside(of) || spentOf(of) < Number(balls.spent) ? save : { ...of, bag: { ...of.bag, ...balls.bag } }
}

const WRITES = 5

/** @param keeper where the store is kept: in store.json without one. */
export function createHost(io    , keeper = fileKeeper(io)) {
  let latest                   
  // What `get` last answered for each key, until it is written.
  const seen = new Map               ()
  let starts = 0
  const keeperOf = (key        ) => (LOCAL.includes(key) && keeper.local) || keeper
  /** @param to asked again when something else was saved first; it answers null when it doesn't fit that any more. */
  async function write(at        , to                                , start        ) {
    for (let tries = 1; ; tries++) {
      const kept = await at.load()
      const store = tries > WRITES ? null : to(kept.store)
      if (!store) {
        // From before a new start, it may be its own write that it finds: the game must not make that one again.
        if (start !== starts) throw unsure()
        throw new Conflict('it could not be saved: something else was saved first. Look before you do it again')
      }
      if (store === kept.store) return store
      if (await at.write(store, kept)) {
        if (at === keeper) latest = store
        return store
      }
      // What was saved first may be the new start's, over this very write; and the next look may fail.
      if (start !== starts) throw unsure()
    }
  }
  // One at a time: whether Herdr's compare and its write are one step for two writes at once isn't promised. But one that
  // waits for another machine holds up none of this one's own.
  const last = new Map                          ()
  function inTurn(at        , to                                ) {
    const start = starts
    const run = (last.get(at) ?? Promise.resolve()).catch(() => {}).then(() => write(at, to, start))
    last.set(at, run)
    return run
  }
  async function change(key        , value          ) {
    const read = seen.get(key) ?? latest
    seen.delete(key)
    await inTurn(keeperOf(key), store => {
      // Worked out from what the key held when last read: written now, it would undo what has come since. That is a
      // command going on over a new start (`letGo`), another machine's or process's change, or a read answered after a
      // newer write.
      if (read && JSON.stringify(read[key]) !== JSON.stringify(store[key])) return null
      const next        = { ...store, [key]: value, ...(key === 'save' && { balls: aside(value        ) }) }
      if (value === undefined) delete next[key]
      return next
    })
  }
  const pass = async () => ({})
  return {
    ui: {
      toast: async e => safely(() => io.toast(e.text, e.timeoutMs)),
      invalidate: async () => safely(() => io.redraw()),
      message: pass,
    },
    store: {
      async get(e) {
        const at = keeperOf(e.key)
        const { store } = await at.load(e.isFresh)
        if (at === keeper) latest = store
        const value = store[e.key]
        seen.set(e.key, { [e.key]: value })
        return value === undefined ? undefined : JSON.parse(JSON.stringify(e.key === 'save' ? wholeSave(store) : value))
      },
      keys: async () => Object.keys((latest = (await keeper.load()).store)),
      // As it is now: it may wait its turn.
      set: e => change(e.key, JSON.parse(JSON.stringify(e.value))),
      delete: e => change(e.key),
      /** Changes what stays with this machine (LOCAL), several keys in one write; none if it is given back as it was. */
      own: (to                         ) => inTurn(keeperOf('owed'), to),
      // For a new start: one of the writes may never end.
      async letGo() {
        last.clear()
        starts++
      },
      /** Once no write is under way. */
      settled: () => Promise.allSettled(last.values()),
    },
    clock: { now: async () => io.now(), sleep: e => sleep(io, e.ms) },
    // The game keeps its downloads in the cache folder this names.
    env: { get: async () => io.dataDir },
    fs: {
      async stat(e) {
        const { code, stdout } = await io.exec('date', ['-r', e.path, '+%s'], { timeout: 5000 })
        if (code) throw new Error(`no ${e.path}`)
        return { mtimeMs: Number(stdout) * 1000 }
      },
      async read(e) {
        const text = await io.read(e.path)
        if (text === null) throw new Error(`no ${e.path}`)
        return text
      },
      write: async e => io.write(e.path, e.text, await io.read(e.path)),
    },
    http: {
      async fetch(e) {
        const { status, text } = await io.fetch(e.url)
        return { ok: status >= 200 && status < 300, status, text }
      },
    },
    process: { run: ({ argv: [cmd, ...args], init }) => io.exec(cmd, args, { timeout: init?.timeoutMs }) },
    session: { start: pass },
    command: { run: pass },
    prompt: {
      autocomplete: async () => ({ suggestions: [] }),
      fill: async e => io.fill(e.text),
    },
  }               
}

// The newest store of the released Claude Code mod that holds a party, or null. One that can't be read is an error, not
// a reason to take an older one: its progress would be gone for good once the game saves over the import.
async function claudeStore(io    )                        {
  const dir = `${io.claudeDir}/plugins/store`
  const list = await io.exec('sh', ['-c', '[ ! -e "$1" ] || ls -t "$1"', 'sh', dir], { timeout: 5000 })
  if (list.code) throw new Error(`can't list the folder: ${dir}`)
  for (const name of list.stdout.split('\n').filter(n => /^pokemon_claude-code-pokemon-.*\.json$/.test(n))) {
    const path = `${dir}/${name}`
    let store = parse(await io.read(path))
    // Claude Code may be writing it at this moment.
    for (let tries = 1; !store && tries < 3; tries++) {
      await sleep(io, 200)
      store = parse(await io.read(path))
    }
    if (!store) throw new Error(`the save there is damaged: ${path}`)
    if (hasSomeone(store)) return store
  }
  return null
}

// store.json as `text` has it. A damaged one is set aside, and the copy of the last good one takes its place.
export async function mended(io    , text               )                                                      {
  const own = parse(text)
  if (text === null || own) return { text, own }
  const copy = await io.read(copyPath(io))
  const last = parse(copy)
  const bad = `${storePath(io)}.bad-${io.now()}`
  await io.write(bad, text, null)
  const used = last && restored(last)
  const next = used ? JSON.stringify(used) : '{}'
  await io.write(storePath(io), next, text)
  const lost = used?.shared ? ' What your agents earned lately may be missing.' : ''
  const what = used ? `, so an earlier copy of it is used.${lost} The damaged one` : '. It'
  safely(() => io.toast(`Pokémon: your save was damaged${what} is kept as ${bad}`, 10_000))
  return { text: next, own: used }
}

/**
 * Brings the party over from Claude Code while there is none here, before the game starts. Claude Code's files are
 * only read.
 * A store marked `imported` is never imported into again: starting over leaves no party for a while, by choice. A new
 * game chosen after a failed import is marked the same way, with the host's `store.set`.
 * A damaged store.json is set aside, and the copy of the last good one comes before Claude Code's.
 * @param onFail told why, in words for the person, when the answer is 'failed'.
 * @returns 'kept': there is a party or that mark here already, or a store.json that can't be read now and may hold one;
 *   'failed': there may be a party to bring over or in the copy, and it couldn't be read. Starting the game then offers a
 *   starter, and once one is chosen nothing is brought over.
 */
export async function importSave(
  io    ,
  onFail                          ,
)                                                   {
  const path = storePath(io)
  const found = await io.read(path).catch(() => undefined)
  if (found === undefined) return 'kept'
  try {
    const { text, own } = await mended(io, found)
    if (own && (hasSomeone(own) || own.imported)) {
      await keepCopy(io, text )
      return 'kept'
    }
    const theirs = await claudeStore(io)
    if (!theirs) return 'none'
    const next = JSON.stringify(withEarned(theirs, own ?? {}))
    await io.write(path, next, text)
    await keepCopy(io, next)
    safely(() => io.toast('Brought your party over from Claude Code. The two saves are separate from now on.'))
    return 'imported'
  } catch (err) {
    onFail(messageOf(err))
    return 'failed'
  }
}

// `theirs` with the ₽ agents earned here before the party came. Our ledgers come along, and count anew in a save that
// doesn't mark them folded; what our save holds from ledgers since gone is added to theirs. What stays with this
// computer does too; our other keys would only hide theirs.
function withEarned(theirs       , own       )        {
  const ledgers = Object.entries(own).filter(([key]) => key.startsWith(LEDGER))
  const { earned = 0, foldedMoney = {} } = loadSave(own.save)
  const gone = ledgers.reduce((left, [key]) => left - (foldedMoney[key] ?? 0), earned)
  const local = Object.entries(own).filter(([key]) => LOCAL.includes(key))
  const store        = { ...Object.fromEntries([...ledgers, ...local]), ...theirs, imported: true }
  if (gone > 0) store.save = { ...(theirs.save         ), earned: (loadSave(theirs.save).earned ?? 0) + gone }
  return store
}
