// What the agents on this computer earned and a shared party hasn't been paid yet. It is in this computer's store.json
// from the moment it is earned, as the computer that keeps the party can be away for days. Each change is made on what is
// stored by then: on Windows two games can run side by side until Herdr is opened again.
import { LEDGER, loadLedger, MOST_PAID, newId } from './game/save.js'
import { isObject } from './game/travel-regions.js'
                                   

// `work`: how many of them count as time together.
                                       
// `n`: one higher for each. A party's ledger keeps that of the last one it got, so one made again is known.
                                         
// `by`: names this computer's ledger in each party. `sent`: by the computer that keeps the party, the payment that may
// have got there though no answer came: only that party can tell, so no other ever gets it. The rest is for whichever
// party is played next. `got`: the last ones added, as a write can land and be called refused.
                                                                                         
                                                                                  

const whole = (n         ) => (Number.isSafeInteger(n) ? Math.max(0, n          ) : 0)
// One field that can't be read, as after an edit by hand, must not keep the rest from being paid.
export function owedIn({ owed }       )       {
  const it = isObject(owed) ? owed : {}
  const sent = Object.entries(isObject(it.sent) ? it.sent : {}).flatMap(([on, p]) =>
    isObject(p) && whole(p.n) ? [[on, { n: whole(p.n), xp: whole(p.xp), work: whole(p.work) }]         ] : [],
  )
  return {
    ...it,
    by: typeof it.by === 'string' ? it.by : '',
    // A version before took over a broken party's.
    n: whole(it.n) < MOST_PAID ? whole(it.n) : 0,
    xp: whole(it.xp),
    work: whole(it.work),
    sent: Object.fromEntries(sent),
    got: Array.isArray(it.got) ? it.got : [],
  }
}

/** `own`, this computer's store, with it owed: nothing while the Pokémon rest here. */
export function owing(own       , xp        , isWork         )        {
  if (!xp || (own.save                                   )?.isOff) return own
  const it = owedIn(own)
  const by = it.by || `${newId()}${newId()}`
  return { ...own, owed: { ...it, by, xp: it.xp + xp, work: it.work + Number(isWork) } }
}

// Commits known as paid, and earnings known as added.
export const KEPT = 200
// Of a commit, a hook knows only the first letters.
export const isSameCommit = (a        , b        ) => a.startsWith(b) || b.startsWith(a)
/** The commits a store's `hooks` have as paid. */
export const paidIn = (paid         )           =>
  Array.isArray(paid) ? paid.filter(id => typeof id === 'string' && /^[0-9a-f]{7,64}$/.test(id)) : []
/** `own` with the commit among those paid, or `own` itself: it is there already. */
export function marked(own       , commit        )        {
  const hooks = isObject(own.hooks) ? own.hooks : {}
  const paid = paidIn(hooks.paid)
  if (paid.some(id => isSameCommit(id, commit))) return own
  return { ...own, hooks: { ...hooks, paid: [...paid, commit].slice(-KEPT) } }
}

function added(own       , { id, xp, isWork, commit }         )        {
  const { got } = owedIn(own)
  if (got.includes(id)) return own
  const at = commit ? marked(own, commit) : own
  if (commit && at === own) return own
  const next = owing(at, xp, isWork)
  return next === at ? next : { ...next, owed: { ...owedIn(next), got: [...got, id].slice(-KEPT) } }
}

// Not again at once after one that failed.
const RETRY_MS = 10_000

export function createOwed(out   
                                                                                                                          
                                                   
               
                                                                    
                                   
                                                                                  
                                                          
 ) {
  // Not saved yet, as on a full disk.
  let unsaved            = []
  // Whether there may be something to pay: until it has looked, nobody knows.
  let isOpen = true
  let isBusy = false
  let failedAt = -Infinity

  async function save() {
    const some = unsaved
    if (!some.length) return
    await out.change(own => some.reduce(added, own))
    unsaved = unsaved.filter(it => !some.includes(it))
    isOpen = true
  }

  async function pay(on        ) {
    isOpen = false
    const it = owedIn(await out.change(own => own))
    if (!it.xp && !it.sent[on]) return
    isOpen = true
    const last = it.sent[on] ? 0 : await out.last(it.by)
    // Before it is made: after a crash it is made again as the same one, or not at all.
    const bound = await out.change(own => {
      const { xp, work, n, sent, ...rest } = owedIn(own)
      if (sent[on] || !xp) return own
      const payment = { n: Math.max(n, last) + 1, xp, work }
      return { ...own, owed: { ...rest, n: payment.n, xp: 0, work: 0, sent: { ...sent, [on]: payment } } }
    })
    const { by, sent } = owedIn(bound)
    const payment = sent[on]
    if (!payment) return
    await out.pay({ ...payment, by })
    await out.change(own => {
      const { [on]: now, ...others } = owedIn(own).sent
      return now?.n === payment.n ? { ...own, owed: { ...owedIn(own), sent: others } } : own
    })
  }

  return {
    add(it         ) {
      unsaved = [...unsaved, it]
      return save()
    },
    /** Saves what isn't yet, and pays the party of the computer `on`, if it can be reached. One at a time. */
    async see(on               ) {
      if (isBusy || Math.abs(out.now() - failedAt) < RETRY_MS) return
      if (!unsaved.length && (on === null || !isOpen)) return
      isBusy = true
      try {
        await save()
        if (on !== null) await pay(on)
      } catch (err) {
        isOpen = true
        failedAt = out.now()
        throw err
      } finally {
        isBusy = false
      }
    },
    /** There may be something to pay again. */
    open: () => void (isOpen = true),
    /** For a new start: what is under way may never end. */
    letGo: () => void ([isBusy, isOpen] = [false, true]),
  }
}

/**
 * `own` once the party of the computer `on` is left: a payment that never got there is for the next one.
 * @param party its store, over which none can land any more.
 */
export function takenBack(own       , on        , party       )        {
  const it = owedIn(own)
  const { [on]: payment, ...sent } = it.sent
  if (!payment) return own
  const isThere = payment.n <= (loadLedger(party[`${LEDGER}${it.by}`]).paid ?? 0)
  const [xp, work] = isThere ? [0, 0] : [payment.xp, payment.work]
  return { ...own, owed: { ...it, xp: it.xp + xp, work: it.work + work, sent } }
}

/**
 * An earlier copy of this computer's store, to go on from. A payment made since took along what it owes: as the very next
 * one, the party knows whether there was any. One in doubt gives way to it: it may have been paid. And what the hooks told
 * may be paid.
 */
export function restored(own       )        {
  if (!own.shared) return own
  const on = (own.shared                   ).id ?? 'here'
  const { xp, work, n, sent, ...rest } = owedIn(own)
  const next = xp ? { [on]: { n: n + 1, xp, work } } : {}
  return {
    ...own,
    hooks: { ...(own.hooks          ), isOld: true, unlisted: undefined },
    owed: { ...rest, n: n + 1, xp: 0, work: 0, sent: { ...sent, ...next } },
  }
}
