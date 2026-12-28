// What the agents on this computer earned and a shared party hasn't been paid yet. It is in this computer's store.json
// from the moment it is earned, as the computer that keeps the party can be away for days.
import { LEDGER, loadLedger, newId } from './game/save.js'
import { isObject } from './game/travel-regions.js'
                                   

// `work`: how many of them count as time together.
                                       
// `n`: higher for each. A party's ledger keeps that of the last one it got, so one made again is known.
                                         
// `by`: names this computer's ledger in each party. `sent`: by the computer that keeps the party, the payment that may
// have got there though no answer came: only that party can tell, so no other ever gets it. The rest is for whichever
// party is played next.
                                                                                 

// Not again at once after one that failed.
const RETRY_MS = 10_000

export function createOwed(out   
                          
                                 
               
                                                                                  
                                                          
 ) {
  let owed                  
  let saving                   = Promise.resolve()
  let isPaying = false
  let failedAt = -Infinity

  async function load() {
    if (owed) return owed
    const stored = await out.load()
    // Another one may have waited for it too.
    return (owed ??= isObject(stored) ? (stored        ) : { by: '', n: 0, xp: 0, work: 0, sent: {} })
  }
  // One after another, each as it is by then.
  const save = () => (saving = saving.catch(() => {}).then(() => out.save(owed )))

  return {
    async add(xp        , isWork         ) {
      const it = await load()
      it.by ||= `${newId()}${newId()}`
      it.xp += xp
      it.work += Number(isWork)
      await save()
    },
    /** Pays the party of the computer `on` what is owed, if anything is. One at a time. */
    async pay(on        ) {
      if (isPaying || Math.abs(out.now() - failedAt) < RETRY_MS) return
      isPaying = true
      try {
        const it = await load()
        if (!it.sent[on]) {
          if (!it.xp) return
          it.n = Math.max(out.now(), it.n + 1)
          it.sent[on] = { n: it.n, xp: it.xp, work: it.work }
          it.xp = it.work = 0
        }
        const payment = it.sent[on]
        // Before it is made: after a crash it is made again as the same one, or not at all.
        await save()
        await out.pay({ ...payment, by: it.by })
        if (it.sent[on] === payment) delete it.sent[on]
        await save()
      } catch (err) {
        failedAt = out.now()
        throw err
      } finally {
        isPaying = false
      }
    },
    /** For a new start: what is under way may never end. */
    letGo() {
      saving = Promise.resolve()
      isPaying = false
    },
  }
}

/**
 * What is owed once the party of the computer `on` is left: a payment that never got there is for the next one.
 * @param party its store, over which none can land any more.
 */
export function takenBack(owed         , on        , party       )          {
  if (!isObject(owed)) return owed
  const { sent, ...rest } = owed        
  const { [on]: payment, ...others } = sent
  if (!payment) return owed
  const isThere = payment.n <= (loadLedger(party[`${LEDGER}${rest.by}`]).paid ?? 0)
  const [xp, work] = isThere ? [0, 0] : [payment.xp, payment.work]
  return { ...rest, xp: rest.xp + xp, work: rest.work + work, sent: others }
}
