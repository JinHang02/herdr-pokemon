// What the agents' hooks (src/hook/) wrote down, read for the game. The file is input from outside: a line says what
// happened, never what it is worth.
                                              
import { XP } from './game/save.js'
import { folderKey } from './hook/folder.js'
                                                     
                                  
import { isSameCommit, KEPT } from './owed.js'

const FILE = 'events.jsonl'
// Where a hook puts the full one.
const OLD = 'events.old.jsonl'
const READ_MS = 2000
// Something that failed, a full disk say, is not tried again at once.
const RETRY_MS = 60_000
const LONGEST = 400
// Shown while it is news; it is paid however late it is read.
const NEWS_MS = 10_000
const AHEAD_MS = 60_000
const isAhead = (t        , now        ) => t >= now + AHEAD_MS
// A test or build going on for longer needs Strength.
const LONG_RUN_MS = 30_000
// One that was refused, or that Claude Code watches from the background, never says it ended.
const RUN_MS = 10 * 60_000
// A compaction that failed never says it ended.
const COMPACT_MS = 5 * 60_000
// Each call is a process of its own: the end of a quick one can be written before its start.
const SWAPPED_MS = 1000
// Looks, a second apart, at an agent at rest before its turn is over.
const RESTED = 3
// A subagent in the background goes on after the turn; one stopped by the person never says so.
const CLONE_MS = 10 * 60_000
// Herdr lists an agent a while after it is there.
const UNLISTED_MS = 60_000
// Of the tests that a terminal's subagents ran, one run is paid in this time.
const HELPED_MS = 5 * 60_000
// So long a paid one is remembered: a line can come late.
const isRecent = (t        , now        ) => now - t < 2 * HELPED_MS && !isAhead(t, now)
// Of the file no more than the time of its first line, by which a new file is told from it: `{"t":1800000000000`.
const HEAD = 18

// In the order the party acts them out, whatever the line's: a conflict's confusion over the faint of the failed merge.
const SHOWN          = [
  'boulder-end',
  'boulder-start',
  'compact-end',
  'compact-start',
  'clone-end',
  'clone-start',
  'cheer',
  'tool-error',
  'push',
  'boxes',
  'stash',
  'rebase',
  'sparkle',
  'eyes',
  'confused',
]
const LASTING = new Set       (SHOWN.slice(0, 6))

function outcomeIn(line        )                 {
  if (!line || line.length > LONGEST) return null
  try {
    const { t, terminal, happenings, tests, commit, reply, folder } = JSON.parse(line)
    if (!Number.isSafeInteger(t) || t < 0 || typeof terminal !== 'string' || !Array.isArray(happenings)) return null
    if (folder !== undefined && !/^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(String(folder))) return null
    return {
      t,
      terminal,
      happenings: SHOWN.filter(h => happenings.includes(h)),
      ...((tests === true || tests === 'subagent') && { tests }),
      ...(typeof commit === 'string' && /^[0-9a-f]{7,40}( [0-9a-f]{7,40})*$/.test(commit) && { commit }),
      ...(reply === true && { reply }),
      ...(folder !== undefined && { folder }),
    }
  } catch {
    return null
  }
}

// Whose a call of Codex is: its sessions share one server, whose terminal may be another's or closed. Of several in the
// folder it is one at work.
function terminalOf({ terminal, folder }         , agents        ) {
  if (folder === undefined) return terminal
  const there = agents.filter(a => a.isLocal && a.isCodex && a.folder !== null && folderKey(a.folder) === folder)
  const rank = (a      ) => [a.status === 'working', a.address === terminal].map(Number).join('')
  return there.sort((a, b) => rank(b).localeCompare(rank(a)))[0]?.address ?? ''
}

/** The outcomes after `offset`, and where the next ones will start: a last line still being written waits. */
export function readNew(text        , offset        )                                          {
  const end = text.lastIndexOf('\n') + 1
  const lines = end > offset ? text.slice(offset, end).split('\n') : []
  return { outcomes: lines.map(outcomeIn).filter(o => o !== null), offset: Math.max(offset, end) }
}

// How far it has read, by the time the file it was begins with, the commits paid by whichever saw them first, the last
// runs of subagents' tests that were paid, and what waits for its agent to be listed. `isOld`: from an earlier copy, so what
// came since may be paid.
             
              
                
                
                                           
                                            
                 
 
function markOf(stored     )       {
  const { head, offset, paid, helped, unlisted, isOld } = stored ?? {}
  const waiting = (Array.isArray(unlisted) ? unlisted : []).flatMap(it => {
    const o = outcomeIn(JSON.stringify(it?.o ?? null))
    return o && Number.isSafeInteger(it.until) ? [{ o, until: it.until           }] : []
  })
  return {
    ...(typeof head === 'string' && Number.isSafeInteger(offset) && offset >= 0
      ? { head, offset }
      : { head: '', offset: 0 }),
    paid: Array.isArray(paid) ? paid.filter(id => /^[0-9a-f]{7,64}$/.test(id)) : [],
    helped: Array.isArray(helped) ? helped.filter(h => Number.isSafeInteger(h?.t)) : [],
    ...(waiting.length && { unlisted: waiting }),
    ...(isOld === true && { isOld }),
  }
}

export function createEvents(out   
               
                             
                                            
                                                                           
                            
                          
     
                                                                                                                        
                                                                                                                     
                             
     
                                                                                 
                                  
                             
                                                         
                                                     
                             
                                        
                                            
 ) {
                                                                                                          
  const going = new Map               ()
  const shown = { watched: '', isLong: false, isCompacting: false, clones: 0 }
  // As last seen: another game over the same store may have moved it on.
  let mark                  
  let readAt = -Infinity
  let pause = READ_MS
  let readingUntil = -Infinity
  // When the game was first there: whether an older reply was paid by its turn's end isn't known any more.
  let openedAt = Infinity

  function begin(terminal        ) {
    const fresh        = { runs: [], endedAt: -Infinity, compactsSince: -Infinity, clones: [], rests: 0 }
    return going.get(terminal) ?? (going.set(terminal, fresh), fresh)
  }

  function follow({ t, terminal, happenings }         , isNews         ) {
    const g = begin(terminal)
    for (const h of happenings) {
      if (h === 'boulder-end') {
        // The last one begun: which of several it was isn't known, and the boulder stays until none is left.
        if (g.runs.pop() === undefined) g.endedAt = t
      } else if (h === 'compact-end') g.compactsSince = -Infinity
      else if (h === 'clone-end') g.clones.shift()
      else if (!isNews) continue
      else if (h === 'boulder-start') {
        if (t - g.endedAt < SWAPPED_MS) g.endedAt = -Infinity
        else g.runs.push(t)
      } else if (h === 'compact-start') g.compactsSince = t
      else if (h === 'clone-start') g.clones.push(t)
    }
  }

  // What lasts, as it stands for the agent looked at.
  function show(watched        , now        ) {
    const g = going.get(watched)
    const isLong = Boolean(g?.runs.some(since => now - since >= LONG_RUN_MS && now - since < RUN_MS))
    const isCompacting = Boolean(g && Math.abs(now - g.compactsSince) < COMPACT_MS)
    const clones = g?.clones.length ?? 0
    if (isLong !== shown.isLong) out.feel(isLong ? 'boulder-start' : 'boulder-end')
    if (isCompacting !== shown.isCompacting)
      out.feel(isCompacting ? 'compact-start' : 'compact-end', !isCompacting && watched !== shown.watched)
    if (clones !== shown.clones) out.clones(clones)
    Object.assign(shown, { watched, isLong, isCompacting, clones })
  }

  // What there is after the mark `at`, or null.
  async function read({ head, offset, helped, unlisted, isOld }      , now        ) {
    // Too large to be read, or not a file at all: a hook puts it aside, or leaves it.
    const textOf = async (name        ) => (await out.read(name).catch(() => null)) ?? ''
    const text = await textOf(FILE)
    // As far as it goes, and none of it is paid.
    if (isOld) return { outcomes: [], head: text.slice(0, HEAD), offset: text.lastIndexOf('\n') + 1 }
    const isSame = text.startsWith(head)
    if (!text || (isSame && text.lastIndexOf('\n') < offset) || !(await out.isOurs()))
      return unlisted || helped.some(h => !isRecent(h.t, now)) ? { outcomes: [], head, offset } : null
    const old = isSame ? '' : await textOf(OLD)
    const left = old && old.startsWith(head) ? readNew(old, offset).outcomes : []
    const { outcomes, offset: end } = readNew(text, isSame ? offset : 0)
    return { outcomes: [...left, ...outcomes], head: text.slice(0, Math.min(HEAD, end)), offset: end }
  }

  // What is paid of the news after the mark `was`, with those that waited for their agent, and the mark after them.
                                                                   
  function take(was      , { outcomes, head, offset }      , agents        , now        ) {
    const isKnown = (o         ) => agents.some(a => a.isLocal && a.address === terminalOf(o, agents))
    const found = [...(was.unlisted ?? []), ...outcomes.map(o => ({ o, until: now + UNLISTED_MS }))]
    const unlisted = found.filter(({ o, until }) => !isKnown(o) && now < until)
    const all = found
      .filter(({ o }) => isKnown(o) && !isAhead(o.t, now))
      .map(({ o }) => ({ ...o, terminal: terminalOf(o, agents) }))
    // One from a time to come was paid before the clock was set back.
    const helped = was.helped.filter(h => !isAhead(h.t, now))
    const paid = [...was.paid]
    let xp = 0
    for (const o of all) {
      if (o.tests === 'subagent') {
        // By when they ended: lines come late, and out of order.
        if (helped.some(h => h.terminal === o.terminal && Math.abs(h.t - o.t) < HELPED_MS)) continue
        helped.push({ terminal: o.terminal, t: o.t })
        // Paid, it is cheered for, or nobody would know where the money came from.
        o.happenings = ['cheer']
      }
      if (o.tests) xp += XP.tests
      let isMade = false
      for (const id of o.commit?.split(' ') ?? []) {
        if (paid.some(p => isSameCommit(p, id))) continue
        paid.push(id)
        xp += XP.commit
        isMade = true
      }
      // Git has cheered for it.
      if (o.commit && !isMade && !o.tests) o.happenings = o.happenings.filter(h => h !== 'cheer')
    }
    const next       = { head, offset, paid: paid.slice(-KEPT), helped: helped.filter(h => isRecent(h.t, now)) }
    if (unlisted.length) next.unlisted = unlisted
    return { mark: next, xp, all }
  }

  async function work(agents        , watched        , now        ) {
    const isKnown = (terminal        ) => agents.some(a => a.isLocal && a.address === terminal)
    openedAt = Math.min(openedAt, now)
    let news            = []
    // Either way: the clock may be set back.
    if (agents.length && Math.abs(now - readAt) >= pause) {
      readAt = now
      pause = READ_MS
      if (!mark) {
        mark = markOf(await out.load())
        mark.paid.forEach(out.count)
      }
      const at = mark
      const found = await read(at, now)
      if (found) {
        let taken                         
        await out.save(stored => {
          const was = markOf(stored)
          // Taken by the next reading, when this one was held up for long, as while the computer sleeps; or by another game.
          const isTaken = was.head !== at.head || was.offset !== at.offset
          // By the time it is now: a line written on waking is hours ahead of a reading from before the sleep.
          taken = isTaken ? { mark: was, xp: 0, all: [] } : take(was, found, agents, out.now())
          return JSON.stringify(taken.mark) === JSON.stringify(was) ? null : taken
        })
        mark = taken .mark
        mark.paid.forEach(out.count)
        for (const o of taken .all) {
          follow(o, now - o.t < NEWS_MS)
          if (o.reply && o.t >= openedAt) out.reply(o.terminal, now - o.t)
        }
        news = taken .all.filter(o => o.terminal === watched && now - o.t < NEWS_MS)
      }
    }

    for (const terminal of going.keys()) if (!isKnown(terminal)) going.delete(terminal)
    for (const { address, status } of agents) {
      const g = going.get(address)
      if (!g) continue
      if (status === 'blocked') g.runs = g.runs.map(() => now)
      g.rests = status === 'working' || status === 'blocked' ? 0 : g.rests + 1
      // Whatever was stopped by the person never says so.
      if (g.rests >= RESTED) Object.assign(g, { runs: [], clones: g.clones.filter(t => Math.abs(now - t) < CLONE_MS) })
    }
    show(watched, now)
    for (const h of news.flatMap(o => o.happenings)) if (!LASTING.has(h)) out.feel(h             )
  }

  return {
    /** Once a second, one at a time. */
    async see(agents        , watched        , now        ) {
      // Further off than it can be: the clock was set back.
      if (now < readingUntil && readingUntil - now <= RETRY_MS) return
      // Herdr can cut a reading off, and then no `finally` runs.
      readingUntil = now + RETRY_MS
      try {
        await work(agents, watched, now)
      } catch (err) {
        readAt = now
        pause = RETRY_MS
        throw err
      } finally {
        readingUntil = -Infinity
      }
    },
  }
}
