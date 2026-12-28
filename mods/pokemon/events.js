// What the agents' hooks (src/hook/) wrote down, read for the game. The file is input from outside: a line says what
// happened, never what it is worth.
                                              
import { XP } from './game/save.js'
import { folderKey } from './hook/folder.js'
                                                     
                                  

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
const HEAD = 80
const KEPT = 200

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

// How far it has read, by the first words of the file it was, the commits paid by whichever saw them first, and the runs
// of subagents' tests that were paid.
                                                                                                       
function markOf(stored     )       {
  const { head, offset, paid, helped } = stored ?? {}
  return {
    ...(typeof head === 'string' && Number.isSafeInteger(offset) && offset >= 0
      ? { head, offset }
      : { head: '', offset: 0 }),
    paid: Array.isArray(paid) ? paid.filter(id => /^[0-9a-f]{7,64}$/.test(id)) : [],
    helped: Array.isArray(helped) ? helped.filter(h => Number.isSafeInteger(h?.t)) : [],
  }
}

export function createEvents(out   
                             
                                            
                                                                           
                            
                          
                                                                       
                                 
                                                 
                                
                  
                                                         
                                                     
                             
                        
                                        
                                            
 ) {
                                                                                                          
  const going = new Map               ()
  const shown = { watched: '', isLong: false, isCompacting: false, clones: 0 }
  let mark                  
  // With the runs about to be written as paid: the next reading can begin before they are.
  let helped                 = []
  // XP for what is found, until that is written as paid: a write can be refused or fail, and the next look pays it.
  let owed = 0
  let readAt = -Infinity
  let pause = READ_MS
  let readingUntil = -Infinity
  // When the game was first there: whether an older reply was paid by its turn's end isn't known any more.
  let openedAt = Infinity
  let unlisted                                  = []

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

  let turn = 0
  // One held up for so long that the next has begun, as while the computer sleeps, is let go of: both would pay.
  async function still   (work            )             {
    const mine = turn
    try {
      return await work
    } finally {
      if (mine !== turn) await new Promise(() => {})
    }
  }

  async function read()                     {
    if (!mark) {
      mark = markOf(await still(out.load()))
      mark.paid.forEach(out.count)
      helped = mark.helped
    }
    // Too large to be read, or not a file at all: a hook puts it aside, or leaves it.
    const textOf = async (name        ) => (await still(out.read(name).catch(() => null))) ?? ''
    const text = await textOf(FILE)
    const isSame = text.startsWith(mark.head)
    if (!text || (isSame && text.lastIndexOf('\n') < mark.offset) || !(await still(out.isOurs()))) return []
    const old = isSame ? '' : await textOf(OLD)
    const left = old && old.startsWith(mark.head) ? readNew(old, mark.offset).outcomes : []
    const { outcomes, offset } = readNew(text, isSame ? mark.offset : 0)
    // On Windows two games can run side by side until Herdr is opened again: what the other one paid counts, too.
    const others = markOf(await still(out.load())).helped
    const mine = helped.filter(h => !others.some(o => o.terminal === h.terminal && o.t === h.t))
    helped = [...others, ...mine].sort((a, b) => a.t - b.t).slice(-KEPT)
    const next = { ...mark, helped, head: text.slice(0, Math.min(HEAD, offset)), offset }
    await still(out.save(next))
    mark = next
    return [...left, ...outcomes]
  }

  function pay(outcomes           ) {
    let xp = 0
    for (const o of outcomes) {
      if (o.tests === 'subagent') {
        // By when they ended: lines come late, and out of order.
        if (helped.some(h => h.terminal === o.terminal && Math.abs(h.t - o.t) < HELPED_MS)) continue
        helped.push({ terminal: o.terminal, t: o.t })
        // Paid, it is cheered for, or nobody would know where the money came from.
        o.happenings = ['cheer']
      }
      if (o.tests) xp += XP.tests
      const made = o.commit?.split(' ').filter(out.count) ?? []
      xp += XP.commit * made.length
      // Git has cheered for it.
      if (o.commit && !made.length && !o.tests) o.happenings = o.happenings.filter(h => h !== 'cheer')
    }
    return xp
  }

  async function work(agents        , watched        , now        ) {
    const isKnown = (terminal        ) => agents.some(a => a.isLocal && a.address === terminal)
    openedAt = Math.min(openedAt, now)
    let news            = []
    // Either way: the clock may be set back.
    if (agents.length && Math.abs(now - readAt) >= pause) {
      readAt = now
      pause = READ_MS
      const found = [...unlisted, ...(await read()).map(o => ({ o, until: now + UNLISTED_MS }))]
      unlisted = found.filter(({ o, until }) => !isKnown(terminalOf(o, agents)) && now < until)
      const all = found
        .map(({ o }) => ({ ...o, terminal: terminalOf(o, agents) }))
        .filter(o => isKnown(o.terminal) && o.t < now + AHEAD_MS)
      // One from a time to come was paid before the clock was set back.
      helped = helped.filter(h => h.t < now + AHEAD_MS)
      owed += pay(all)
      for (const o of all) {
        follow(o, now - o.t < NEWS_MS)
        if (o.reply && o.t >= openedAt) out.reply(o.terminal, now - o.t)
      }
      news = all.filter(o => o.terminal === watched && now - o.t < NEWS_MS)
    }
    // Before it is paid: lost if Herdr ends right here, and never paid twice.
    const paid = out.paid().slice(-KEPT)
    if (mark && (paid.at(-1) !== mark.paid.at(-1) || helped.at(-1) !== mark.helped.at(-1))) {
      await still(out.load())
      const next = { ...mark, paid, helped: helped.slice(-KEPT) }
      await still(out.save(next))
      mark = next
    }
    if (owed) out.earn(owed)
    owed = 0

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
      turn++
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
