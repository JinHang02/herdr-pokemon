import { XP } from './game/save.js'
                                             
import { isSameCommit } from './owed.js'

                    
                 
                                                           
                  
                       
                  
                  
                   
 
                                                                              

// A shorter rest between two workings is the same turn going on.
const REST_MS = 1000
const SLEEP_MS = 5 * 60_000
// The game puts a party left alone for 5 minutes to sleep by itself: it is stirred before that while an agent no one
// looks at works.
const STIR_MS = 4 * 60_000
// How often git is asked for commits while a turn goes on.
const LOOK_MS = 60_000
// A hook gives up after 5 s: by then it has told of the reply that ended a turn.
const LATE_MS = 5000
// Ends of turns remembered for each agent. One that isn't connected never tells of them.
const ENDS = 10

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

/**
 * Turns what the agents report into what the game knows: turns and commits earn, and the one looked at moves the party,
 * unless another waits for the person.
 */
export function createFeed(out   
                                                            
                                         
                                                        
                                                          
               
                                                      
                                                                             
                                   
 ) {
                                                                                                                        
  const turns = new Map              ()
  // When the turns ended that were paid by Herdr's states, and whose reply no hook has told of.
  const untold = new Map                  ()
  let seenAt = 0
  const counted           = []
  // A hook knows only the first letters of an id.
  const isCounted = (id        ) => counted.some(c => isSameCommit(c, id))
  // Commits from a time to come: made before the clock was set back, perhaps by hand, and not paid when it gets there.
  const early = new Set        ()
  let watched = ''
  let shown                                 = 'idle'
  // One waits that isn't the one looked at: a turn of that one ends without a hop, which would take the "!" away.
  let isHeld = false
  let toldAt = -Infinity
  let quietSince                = null
  let isAsleep = false
  let isBack = false

  async function pay(agent      , startedAt        ) {
    if (await out.pays(agent, startedAt)) out.earn(XP.reply, false)
  }

  async function commitsOf({ folder, isLocal }      , startedAt        ) {
    if (!isLocal || !folder) return
    // Not a repository, no git, too slow: there is just no commit to see.
    const moves = [...(await out.git(folder, LAST).catch(() => '')).matchAll(COMMIT)]
    for (const [, id, at] of moves) if (Number(at) > seenAt / 1000 + 60) early.add(id )
    // Git's times are whole seconds.
    const isOfTurn = (id        , at        ) => at >= Math.floor(startedAt / 1000) && !early.has(id) && !isCounted(id)
    const made = moves.filter(([, id, at]) => isOfTurn(id , Number(at)))
    if (made.length) out.cheer()
    for (const [, id] of made) {
      counted.push(id )
      out.earn(XP.commit, true, id)
    }
  }

  return {
    async see(agents        , now        ) {
      seenAt = now
      const ended                                                        = []
      const going                                       = []
      const isGone = (address        ) => !agents.some(a => a.address === address)
      // Closed in the middle of a turn: what it committed until then was made all the same.
      for (const [address, { agent, startedAt }] of turns)
        if (isGone(address)) going.push({ agent, startedAt: Math.min(startedAt, now) })
      for (const known of [turns, untold])
        for (const address of known.keys()) if (isGone(address)) known.delete(address)
      for (const agent of agents) {
        const { address, status } = agent
        const turn = turns.get(address)
        // The clock was set back: git's times are of the new one.
        if (turn) Object.assign(turn, { agent, startedAt: Math.min(turn.startedAt, now) })
        if (!turn) {
          if (status === 'working')
            turns.set(address, { agent, startedAt: now, restsSince: null, lookedAt: now, answeredAt: null })
        } else if (status === 'working' || status === 'blocked') {
          turn.restsSince = null
          if (status === 'working' && Math.abs(now - turn.lookedAt) >= LOOK_MS) {
            turn.lookedAt = now
            going.push({ agent, startedAt: turn.startedAt })
          }
        } else if (status === 'error' || Math.abs(now - (turn.restsSince ??= now)) >= REST_MS) {
          turns.delete(address)
          // One with a reply told by its hook has each of them paid so.
          const isPaid = status !== 'error' && turn.answeredAt === null
          if (isPaid) untold.set(address, [...(untold.get(address) ?? []), now].slice(-ENDS))
          ended.push({ agent, startedAt: turn.startedAt, isPaid })
        }
      }

      // With the keyboard elsewhere, in a shell or in the game, it is still the one looked at last.
      const before = watched
      watched = agents.find(a => a.focused)?.address ?? watched
      const at = agents.find(a => a.address === watched)
      const turn = turns.get(watched)
      // One on a machine out of reach stays as it last was, for as long as that takes: its turn is kept, no more.
      const busy = agents.filter(a => (a.status === 'working' || a.status === 'blocked') && !a.isAway)
      const waiting = busy.filter(a => a.status === 'blocked')
      const isOver = !turn || at?.isAway || (turn.answeredAt !== null && turn.restsSince !== null)
      isHeld = waiting.some(a => a !== at)
      if (busy.length) quietSince = null
      else if (isBack || watched !== before) quietSince = now
      else quietSince ??= now
      const isQuiet = quietSince !== null && Math.abs(now - quietSince) >= SLEEP_MS
      // Left alone, one that failed doesn't keep the party awake.
      const isBlocked = waiting.length > 0 || (at?.status === 'error' && !isQuiet)
      const next = isBlocked ? 'blocked' : isOver ? 'idle' : 'working'
      let event              = null
      if (!isHeld && ended.some(e => e.agent === at && e.isPaid)) event = 'turn-answer'
      else if (next !== shown || watched !== before)
        event = ({ idle: 'wake', working: 'turn-start', blocked: 'blocked' }         )[next]
      else if (next === 'idle' && (isBack || (busy.length && (isAsleep || Math.abs(now - toldAt) >= STIR_MS))))
        event = 'wake'
      else if (isQuiet && !isAsleep) event = 'sleep'
      shown = next
      isBack = false
      if (event) {
        isAsleep = event === 'sleep'
        toldAt = now
        out.mood(event, event === 'turn-start' ? (turn .answeredAt ?? turn .startedAt) : undefined)
      }

      const payments = ended.filter(e => e.isPaid).map(e => pay(e.agent, e.startedAt))
      await Promise.all([...payments, ...[...ended, ...going].map(e => commitsOf(e.agent, e.startedAt))])
    },
    /** A finished reply an agent's hook tells of, `ago` ms old: paid, unless the end of its turn was. */
    reply(address        , ago        ) {
      const ends = (untold.get(address) ?? []).filter(end => seenAt - ago <= end + LATE_MS)
      const isPaid = ends.shift() !== undefined
      untold.set(address, ends)
      if (isPaid) return
      const turn = turns.get(address)
      if (turn) turn.answeredAt = seenAt
      if (address === watched && !isHeld) {
        // Should it work on, the next look has the party run again.
        shown = 'idle'
        isAsleep = false
        toldAt = seenAt
        out.mood('turn-answer')
      }
      // The agent is of this machine, which pays for its own.
      out.earn(XP.reply, false)
    },
    /** The person sees the party again. */
    isBack: () => void (isBack = true),
    /** The agent the party is with: none while another waits, or it would act out what that one's tools do. */
    watched: () => (isHeld ? '' : watched),
    /** A commit paid for elsewhere. Answers false for one already paid. */
    count: (commit        ) => !isCounted(commit) && Boolean(counted.push(commit)),
  }
}
