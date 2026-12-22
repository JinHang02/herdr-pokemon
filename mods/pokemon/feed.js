import { XP } from './game/save.js'
                                     

                    
                 
                                                           
                  
                       
                  
 
                                                                              

// A shorter rest between two workings is the same turn going on.
const REST_MS = 1000
const SLEEP_MS = 5 * 60_000
// The game puts a party left alone for 5 minutes to sleep by itself: it is stirred before that while an agent no one
// looks at works.
const STIR_MS = 4 * 60_000

// The last things that moved HEAD, newest first: `<commit> HEAD@{<seconds>} <tree> <what it was>`.
const FORMAT = '--format=%H %gd %T %gs'
const LAST = ['log', '-g', '-50', '--no-show-signature', '--no-mailmap', '--date=unix', FORMAT, 'HEAD', '--']
// An amend adds no work, and `commit (merge)` ends a merge. Nor does an empty commit: its tree is the next line's.
const COMMIT = /^([0-9a-f]{40,64}) HEAD@\{(\d+)\} (\w+) commit(?: \(initial\))?: .*$(?!\n\S+ \S+ \3 )/gm

/** Git in a folder an agent works in: it changes nothing there, and runs nothing its settings name. */
export function gitIn(exec                 ) {
  // Without Apple's developer tools each `git` opens a window that offers to install them: one is enough.
  let isMissing = false
  return async (folder        , args          ) => {
    if (isMissing) return ''
    // No fetch for a commit that is missing, and no way to make one: a remote's address can name a program.
    const env = ['GIT_OPTIONAL_LOCKS=0', 'GIT_NO_LAZY_FETCH=1', 'GIT_ALLOW_PROTOCOL=']
    const safe = ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '--no-pager', '-C', folder]
    const { stdout, stderr = '' } = await exec('env', [...env, 'git', ...safe, ...args], { timeout: 5000 })
    isMissing ||= /^(xcode-select|xcrun): /m.test(stderr)
    return stdout
  }
}

/** Turns what the agents report into what the game knows: turns and commits earn, the one looked at moves the party. */
export function createFeed(out   
                                                            
                                         
                                         
               
                                                      
 ) {
  const turns = new Map                                                          ()
  const counted           = []
  // A hook knows only the first letters of an id.
  const isCounted = (id        ) => counted.some(c => c.startsWith(id) || id.startsWith(c))
  let watched = ''
  let shown                                 = 'idle'
  let toldAt = -Infinity
  let quietSince                = null
  let isAsleep = false
  let isBack = false

  async function commitsOf({ folder, isLocal }      , startedAt        ) {
    if (!isLocal || !folder) return
    // Not a repository, no git, too slow: there is just no commit to see.
    const moves = [...(await out.git(folder, LAST).catch(() => '')).matchAll(COMMIT)]
    // Git's times are whole seconds.
    const made = moves.filter(([, id, at]) => Number(at) >= Math.floor(startedAt / 1000) && !isCounted(id ))
    if (made.length) out.cheer()
    for (const [, id] of made) {
      counted.push(id )
      out.earn(XP.commit, true)
    }
  }

  return {
    async see(agents        , now        ) {
      const ended                                                          = []
      for (const address of turns.keys()) if (!agents.some(a => a.address === address)) turns.delete(address)
      for (const agent of agents) {
        const { address, status } = agent
        const turn = turns.get(address)
        if (!turn) {
          if (status === 'working') turns.set(address, { startedAt: now, restsSince: null })
        } else if (status === 'working' || status === 'blocked') turn.restsSince = null
        else if (status === 'error' || Math.abs(now - (turn.restsSince ??= now)) >= REST_MS) {
          turns.delete(address)
          ended.push({ agent, startedAt: turn.startedAt, isFailed: status === 'error' })
        }
      }

      // With the keyboard elsewhere, in a shell or in the game, it is still the one looked at last.
      const before = watched
      watched = agents.find(a => a.focused)?.address ?? watched
      const at = agents.find(a => a.address === watched)
      const next = at?.status === 'blocked' ? 'blocked' : turns.has(watched) ? 'working' : 'idle'
      const isBusy = agents.some(a => a.status === 'working') || next === 'blocked'
      if (isBusy) quietSince = null
      else if (isBack || watched !== before) quietSince = now
      else quietSince ??= now
      let event              = null
      if (ended.some(e => e.agent === at && !e.isFailed)) event = 'turn-answer'
      else if (next !== shown || watched !== before)
        event = ({ idle: 'wake', working: 'turn-start', blocked: 'blocked' }         )[next]
      else if (next === 'idle' && (isBack || (isBusy && (isAsleep || now - toldAt >= STIR_MS)))) event = 'wake'
      else if (quietSince !== null && !isAsleep && now - quietSince >= SLEEP_MS) event = 'sleep'
      shown = next
      isBack = false
      if (event) {
        isAsleep = event === 'sleep'
        toldAt = now
        out.mood(event, event === 'turn-start' ? turns.get(watched) .startedAt : undefined)
      }

      for (const { isFailed } of ended) if (!isFailed) out.earn(XP.reply, false)
      await Promise.all(ended.map(e => commitsOf(e.agent, e.startedAt)))
    },
    /** The person sees the party again. */
    isBack: () => void (isBack = true),
    /** The agent the party is with. */
    watched: () => watched,
    /** A commit paid for elsewhere. Answers false for one already paid. */
    count: (commit        ) => !isCounted(commit) && Boolean(counted.push(commit)),
    paid: () => counted,
  }
}
