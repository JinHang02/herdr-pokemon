import { XP } from './game/save.js'
                                     

                    
                 
                                                           
                  
                       
                  
 
                                                                              

// A shorter rest between two workings is the same turn going on.
const REST_MS = 1000
const SLEEP_MS = 5 * 60_000
// The game puts a party left alone for 5 minutes to sleep by itself: it is stirred before that while an agent no one
// looks at works.
const STIR_MS = 4 * 60_000

// The last thing that moved HEAD: `<commit> HEAD@{<seconds>} <what it was>`.
const LAST = ['log', '-g', '-1', '--no-show-signature', '--date=unix', '--format=%H %gd %gs', 'HEAD', '--']
// An amend adds no work, and `commit (merge)` ends a merge.
const COMMIT = /^([0-9a-f]{40,64}) HEAD@\{(\d+)\} commit(?: \(initial\))?: /

/** Git in a folder an agent works in: it changes nothing there, and runs nothing its settings name. */
export const gitIn = (exec                 ) => async (folder        , args          ) => {
  const safe = ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '--no-pager', '-C', folder]
  return (await exec('env', ['GIT_OPTIONAL_LOCKS=0', 'GIT_NO_LAZY_FETCH=1', 'git', ...safe, ...args], { timeout: 5000 })).stdout
}

/** Turns what the agents report into what the game knows: turns and commits earn, the one looked at moves the party. */
export function createFeed(out   
                         
                                         
               
                                                      
 ) {
  const turns = new Map                                                          ()
  const counted = new Set        ()
  let watched = ''
  let shown                                 = 'idle'
  let toldAt = -Infinity
  let quietSince                = null
  let isAsleep = false

  async function commitOf({ folder, isLocal }      , startedAt        ) {
    if (!isLocal || !folder) return
    // Not a repository, no git, too slow: there is just no commit to see.
    const [, id, at] = (await out.git(folder, LAST).catch(() => '')).match(COMMIT) ?? []
    // Git's times are whole seconds.
    if (!id || Number(at) < Math.floor(startedAt / 1000) || counted.has(id)) return
    counted.add(id)
    out.cheer()
    out.earn(XP.commit, true)
  }

  return {
    async see(agents        , now        ) {
      const ended                                       = []
      for (const address of turns.keys()) if (!agents.some(a => a.address === address)) turns.delete(address)
      for (const agent of agents) {
        const { address, status } = agent
        const turn = turns.get(address)
        if (!turn) {
          if (status === 'working') turns.set(address, { startedAt: now, restsSince: null })
        } else if (status === 'working' || status === 'blocked') turn.restsSince = null
        else if (status === 'error') turns.delete(address)
        else if (now - (turn.restsSince ??= now) >= REST_MS) {
          turns.delete(address)
          ended.push({ agent, startedAt: turn.startedAt })
        }
      }

      // With the keyboard elsewhere, in a shell or in the game, it is still the one looked at last.
      watched = agents.find(a => a.focused)?.address ?? watched
      const at = agents.find(a => a.address === watched)
      const next = at?.status === 'blocked' ? 'blocked' : turns.has(watched) ? 'working' : 'idle'
      const isBusy = turns.size > 0 || agents.some(a => a.status === 'blocked')
      quietSince = isBusy ? null : (quietSince ?? now)
      let event              = null
      if (ended.some(e => e.agent === at)) event = 'turn-answer'
      else if (next !== shown) event = ({ idle: 'wake', working: 'turn-start', blocked: 'blocked' }         )[next]
      else if (isBusy && next === 'idle' && (isAsleep || now - toldAt >= STIR_MS)) event = 'wake'
      else if (quietSince !== null && !isAsleep && now - quietSince >= SLEEP_MS) event = 'sleep'
      shown = next
      if (event) {
        isAsleep = event === 'sleep'
        toldAt = now
        out.mood(event)
      }

      for (const _ of ended) out.earn(XP.reply, false)
      await Promise.all(ended.map(e => commitOf(e.agent, e.startedAt)))
    },
    /** A commit already paid for. */
    counted: (commit        ) => void counted.add(commit),
  }
}
