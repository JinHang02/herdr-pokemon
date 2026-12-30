// What the agents earn while the computer with the shared party is away: kept here, and paid once.
import assert from 'node:assert/strict'
import { beforeEach, describe, test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import { WORK_MS } from '../../src/game/friendship'
import { loadSave, withExtra, xpForLevel } from '../../src/game/save'
import type { Seen } from '../../src/herdr/feed'
import { createOwed, restored } from '../../src/herdr/owed'
import { member } from '../game/world'
import { createCores } from './core'
import { open, save, STORE, stored } from './opened'

const HOUR = 60 * 60_000
const EVENTS = '/home/.local/state/pokemon-herdr/events.jsonl'
const NEVER = () => new Promise<never>(() => {})

let now = 0
let cores: ReturnType<typeof createCores>
beforeEach(t => {
  now = Date.UTC(2026, 11, 28, 4)
  ;(t as any).mock.method(Date, 'now', () => now)
  cores = createCores('a', 'b')
  cores.names.a = 'den'
  const party = [member('pikachu', { id: 'p' }), member('eevee', { id: 'e' })]
  cores.put('a', { format: 1, state: 'live', writers: {}, store: JSON.stringify({ save: { ...save, party } }) })
})

const own = () => ({ save: { ...save, party: [member('mew', { id: 'mine' })] }, imported: true })
const using = (more = {}) => ({ [STORE]: JSON.stringify({ ...own(), shared: { id: 'a', name: 'den' }, ...more }) })
const theirs = () => JSON.parse(cores.get('a').value.store)
// What the ledgers of a store hold: XP and time together from work for one of the party, and ₽.
function paidIn(store: any, id = 'p') {
  const sum = (of: (ledger: any) => number | undefined) =>
    Object.entries(store).reduce((n, [key, l]) => n + (key.startsWith('xp:') ? (of(l) ?? 0) : 0), 0)
  return { xp: sum(l => l.xp[id]), money: sum(l => l.money), work: sum(l => l.friendship?.[id]) / WORK_MS }
}
const pay = (xp: number, work = 0) => ({ xp, money: xp * 10, work })

// Herdr on a computer, on the clock above: it runs until it is killed, and what it was waiting for never comes.
async function herdr(files: Record<string, string>, me = 'b') {
  const it = await open(files)
  const { game, box, io } = it
  const exec = cores.execOn(me, { read: async () => box.request })
  // Killed before or after so many more steps of its own: a file read or written, a program run.
  const life = { steps: Infinity, isOver: false, taken: 0, hangs: false }
  // Requests to a computer out of reach that end only when time is up.
  let hanging: { due: number; end: () => void }[] = []
  const hang = () =>
    new Promise<never>((_, fail) => hanging.push({ due: now + 10_000, end: () => fail(new Error('timed out')) }))
  const step = async () => {
    life.taken++
    if (life.isOver || --life.steps < 0) await ((life.isOver = true), NEVER())
  }
  box.cores = async (cmd, args) => {
    await step()
    if (cores.isDown && life.hangs && args.at(-1) === '/data/request.json') await hang()
    const answer = await exec(cmd, args)
    await step()
    return answer
  }
  box.later = 0
  box.wait = step
  box.landing = step
  game.start(io)
  const agent = (address: string, status: Seen['status']): Seen => ({
    address,
    status,
    focused: address === 't1',
    folder: null,
    isLocal: !address.includes('/'),
  })
  const pass = async (ms: number) => {
    for (const end = now + ms; now < end;) {
      now += 250
      hanging = hanging.filter(({ due, end }) => due > now || end())
      if (!life.isOver) game.beat()
      await soon()
    }
  }
  return {
    ...it,
    life,
    hang,
    pass,
    kill: () => void (life.isOver = true),
    /** A turn of an agent, which earns 2 XP. */
    async turn(address = 't1') {
      box.agents = [agent(address, 'working')]
      await pass(1500)
      box.agents = [agent(address, 'done')]
      await pass(2500)
    },
    /** What an agent's hook writes down. */
    async told(what: object) {
      box.agents = [agent('t1', 'idle')]
      files[EVENTS] = `${files[EVENTS] ?? ''}${JSON.stringify({ t: now, terminal: 't1', happenings: [], ...what })}\n`
      await pass(3000)
    },
  }
}

const cut = () => void (cores.isDown = true)
const mend = () => void (cores.isDown = false)

describe('earned while the computer with the party is away', () => {
  test('turns, tests and commits are paid once it is back, with their time together', async () => {
    const files = using()
    const b = await herdr(files)
    await b.pass(5000)
    cut()
    await b.pass(20_000)
    assert.ok(b.game.trouble()?.isAway)
    await b.turn()
    await b.told({ tests: true })
    await b.told({ commit: 'abcdef1' })
    await b.told({ reply: true })
    assert.deepEqual(paidIn(theirs()), pay(0))
    mend()
    await b.pass(20_000)
    assert.deepEqual(paidIn(theirs()), pay(19, 2))
    await b.pass(60_000)
    assert.deepEqual([paidIn(theirs()), b.box.toasts], [pay(19, 2), []])
  })

  test('after a long time levels and evolutions follow as after one earning, each told once', async () => {
    const next = [{ species: 'raichu', way: { kind: 'level', level: 5 } }] as const
    const { party } = theirs().save
    Object.assign(party[0], { next, gender: 'male' })
    cores.put('a', { ...cores.get('a').value, store: JSON.stringify({ save: { ...theirs().save, party } }) })
    const b = await herdr(using())
    await b.pass(5000)
    cut()
    await b.pass(20_000)
    for (let n = 0; n < 40; n++) await b.turn()
    mend()
    await b.pass(30_000)
    assert.equal(paidIn(theirs()).xp, 80)
    assert.deepEqual(b.box.toasts, ['Pikachu is ready to evolve! Click it, then EVOLVE.'])
  })

  test('a start while it is away, Herdr closed meanwhile, and days in between: all of it is paid', async () => {
    const files = using()
    cut()
    let b = await herdr(files)
    await b.pass(12_000)
    assert.ok(b.game.trouble()?.isAway)
    await b.turn()
    b.kill()
    now += 72 * HOUR
    b = await herdr(files)
    await b.pass(12_000)
    await b.told({ tests: true })
    now += 72 * HOUR
    await b.pass(12_000)
    await b.turn()
    b.kill()
    mend()
    b = await herdr(files)
    await b.pass(12_000)
    assert.deepEqual(paidIn(theirs()), pay(9, 1))
  })

  test('in the seconds before that is known: kept too, also when Herdr is closed right then', async () => {
    for (const isClosed of [false, true]) {
      const before = paidIn(theirs()).xp
      const files = using()
      let b = await herdr(files)
      await b.pass(5000)
      cut()
      await b.turn()
      await b.turn()
      if (isClosed) {
        b.kill()
        b = await herdr(files)
      }
      await b.pass(60_000)
      mend()
      await b.pass(20_000)
      assert.equal(paidIn(theirs()).xp - before, 4, isClosed ? 'closed' : 'open')
    }
  })

  test('a payment that waits for its answer holds up nothing: what is earned meanwhile is written down at once', async () => {
    const files = using()
    const b = await herdr(files)
    await b.pass(5000)
    b.life.hangs = true
    // The line drops with the payment on its way.
    cores.beforeSet = async () => (cut(), b.hang())
    await b.turn()
    assert.deepEqual([stored(files).owed.xp, stored(files).owed.sent.a?.xp], [0, 2])
    await b.turn()
    assert.deepEqual([stored(files).owed.xp, stored(files).owed.sent.a?.xp], [2, 2])
    cores.beforeSet = async () => {}
    await b.pass(60_000)
    mend()
    await b.pass(20_000)
    assert.deepEqual(paidIn(theirs()), pay(4))
  })

  test('nor does a write that Herdr cut off', async () => {
    const files = using()
    cut()
    const b = await herdr(files)
    await b.pass(12_000)
    const { landing } = b.box
    b.box.landing = NEVER
    await b.turn()
    assert.equal(stored(files).owed, undefined)
    // The next beat comes late.
    b.box.landing = landing
    now += 600
    await b.pass(1500)
    assert.equal(stored(files).owed.xp, 2, 'saved after all')
    await b.turn()
    assert.equal(stored(files).owed.xp, 4)
  })

  test('nothing is earned while the Pokémon here rest, and what was earned before that is', async () => {
    const files = using()
    const b = await herdr(files)
    await b.pass(5000)
    cut()
    await b.pass(20_000)
    await b.turn()
    mend()
    await b.pass(20_000)
    await b.game.command('pokemon', 'off')
    cut()
    await b.pass(20_000)
    await b.turn()
    await b.told({ tests: true })
    mend()
    await b.pass(30_000)
    await b.turn()
    assert.deepEqual(paidIn(theirs()), pay(2))
  })

  test('a turn is not saved while the party is no longer shared, as its computer may pay for it, and a test run is', async () => {
    const files = using()
    const b = await herdr(files)
    await b.pass(5000)
    const { value } = cores.get('a')
    cores.put('a', { ...value, state: 'stopped' })
    await b.pass(20_000)
    await b.turn()
    // Also one that its hook tells of before its end is seen.
    await b.pass(60_000)
    await b.told({ reply: true })
    await b.told({ tests: true })
    await b.pass(5000)
    assert.equal(stored(files).owed.xp, 5)
    cores.put('a', value)
    await b.pass(30_000)
    assert.deepEqual(paidIn(theirs()), pay(5, 1))
  })

  test('with nothing owed no request and no write is made for it', async () => {
    const b = await herdr(using())
    await b.pass(5000)
    await b.turn()
    await b.pass(5000)
    const { writes } = b.box
    const sets = () => cores.asked.filter(m => m === 'doc.set').length
    const asked = [cores.asked.length, sets()]
    await b.pass(30_000)
    // The game's own look every 10 s is all there is.
    assert.ok(cores.asked.length - asked[0]! <= 7, `${cores.asked.length - asked[0]!} requests`)
    assert.deepEqual([b.box.writes - writes, sets() - asked[1]!], [0, 0])
  })
})

describe('with something broken in what is kept', () => {
  test('a party that says it has had an endless number of payments is paid all the same, and so is each one after it', async () => {
    const files = using()
    const b = await herdr(files)
    await b.pass(5000)
    await b.turn()
    const { by } = stored(files).owed
    for (const paid of [1e308, 2 ** 53, 2 ** 53 - 1]) {
      const party = theirs()
      party[`xp:${by}`].paid = paid
      cores.put('a', { ...cores.get('a').value, store: JSON.stringify(party) })
      const before = paidIn(theirs()).xp
      await b.pass(20_000)
      for (let n = 0; n < 3; n++) await b.turn()
      await b.pass(20_000)
      assert.equal(paidIn(theirs()).xp - before, 6, `after ${paid}`)
      assert.ok(stored(files).owed.n < 100, `${stored(files).owed.n}`)
    }
  })

  test('one field of the store that nobody can read keeps no turn, test or commit from being paid', async () => {
    const broken = [null, -1, 'x', {}]
    for (const it of broken)
      for (const own of [
        ...['sent', 'got', 'n', 'xp', 'work', 'by'].map(key => ({ owed: { [key]: it } })),
        { owed: { sent: { a: it } } },
        // As a version before took it over from a broken party.
        { owed: { by: 'me', n: 2 ** 53 - 1, xp: 7 } },
        { owed: it },
        ...['paid', 'helped', 'unlisted', 'head', 'offset'].map(key => ({ hooks: { [key]: it } })),
        ...[[''], [1234567], [null]].map(paid => ({ hooks: { paid } })),
        { hooks: it },
      ]) {
        cores.put('a', { ...cores.get('a').value, writers: {}, store: JSON.stringify({ save: theirs().save }) })
        const b = await herdr(using(own))
        await b.pass(5000)
        await b.turn()
        await b.told({ tests: true })
        await b.told({ commit: 'abcdef1' })
        await b.pass(12_000)
        const was = Number(Number.isInteger((own as any).owed?.xp) && Math.max(0, (own as any).owed.xp))
        assert.equal(paidIn(theirs()).xp - was, 17, JSON.stringify(own))
        b.kill()
      }
  })
})

describe('exactly once', () => {
  // 7 XP and a test run that wait in store.json, in one of the ways a crash can leave them.
  const owing = (more = {}) => using({ owed: { by: 'me', n: 5, xp: 7, work: 1, sent: {} }, ...more })

  // Starts it with ever more steps before it is killed, till it gets through; then once more, to its end.
  async function killedAtEach(
    files: () => Record<string, string>,
    work: (b: Awaited<ReturnType<typeof herdr>>) => unknown,
    check: (files: Record<string, string>, isKnown: boolean) => void,
  ) {
    for (let at = 1, isOver = true; isOver; at++) {
      cores.put('a', { ...cores.get('a').value, writers: {}, store: JSON.stringify({ save: theirs().save }) })
      const kept = files()
      let b = await herdr(kept)
      b.life.steps = at
      await work(b)
      isOver = b.life.isOver
      assert.ok(at > 20 || isOver, `through after ${at} steps`)
      b.kill()
      const isKnown = Boolean(stored(kept).owed)
      b = await herdr(kept)
      await b.pass(3000)
      check(kept, isKnown)
    }
  }

  test('killed at any step of the payment and started again, it is there once', () =>
    killedAtEach(
      () => owing(),
      b => b.pass(2000),
      files => {
        assert.deepEqual(paidIn(theirs()), pay(7, 1))
        assert.deepEqual([stored(files).owed.xp, stored(files).owed.sent], [0, {}])
      },
    ))

  test('killed at any step of a turn that ends and is paid, it is there once, or was never seen', () =>
    killedAtEach(
      () => using(),
      b => b.turn(),
      (_, isKnown) => assert.equal(paidIn(theirs()).xp, isKnown ? 2 : 0),
    ))

  for (const drop of ['before', 'after'] as const)
    test(`its answer is lost ${drop} it landed, and the line with it: there once, whatever is earned and restarted meanwhile`, async t => {
      const errors = t.mock.method(console, 'error', () => {}).mock
      for (const isRestarted of [false, true]) {
        cores.put('a', { ...cores.get('a').value, store: JSON.stringify({ save: theirs().save }) })
        const files = owing()
        let b = await herdr(files)
        cores.dropNext = null
        // Not the write that puts this computer among the players.
        cores.beforeSet = async (_by, value) => {
          if (!value.store.includes('"xp:')) return
          cores.beforeSet = async () => {}
          cores.dropNext = drop
          cores.whenDropped = cut
        }
        await b.pass(60_000)
        assert.match(b.game.trouble()!.text, /^Waiting for den\./)
        assert.equal(paidIn(theirs()).xp, drop === 'after' ? 7 : 0)
        await b.turn()
        if (isRestarted) {
          b.kill()
          now += 48 * HOUR
          b = await herdr(files)
          await b.pass(12_000)
          await b.turn()
        }
        mend()
        await b.pass(20_000)
        assert.deepEqual(paidIn(theirs()), pay(isRestarted ? 11 : 9, 1))
        // Nobody has to look into it: the strip told who is waited for.
        assert.deepEqual(
          errors.calls.map(({ arguments: [text] }) => text),
          [],
        )
      }
    })

  for (const as of ['internal', 'unavailable'])
    test(`only what is written refused, as ${as}: it is owed, and the log says so`, async t => {
      const errors = t.mock.method(console, 'error', () => {}).mock
      const b = await herdr(using())
      await b.pass(5000)
      Object.assign(cores, { isRefusing: true, refusesAs: as })
      await b.turn()
      await b.pass(60_000)
      assert.equal(b.game.trouble(), null)
      assert.ok(errors.calls.length > 0, 'nobody is told')
      Object.assign(cores, { isRefusing: false, refusesAs: 'internal' })
      await b.pass(20_000)
      assert.deepEqual(paidIn(theirs()), pay(2))
    })

  test('days later the party still knows it, though others tidied it up meanwhile', async () => {
    const files = owing()
    let b = await herdr(files)
    cores.beforeSet = async (_by, value) => {
      if (!value.store.includes('"xp:')) return
      cores.beforeSet = async () => {}
      cores.dropNext = 'after'
      cores.whenDropped = () => b.kill()
    }
    await b.pass(10_000)
    assert.ok(b.life.isOver)
    assert.deepEqual(stored(files).owed.sent.a.xp, 7, 'nobody here knows that it landed')
    // The computer that keeps the party plays on for two days.
    const a = await herdr({ [STORE]: JSON.stringify({ ...own(), shared: 'here' }) }, 'a')
    for (let hours = 0; hours < 48; hours += 6) {
      now += 6 * HOUR
      await a.pass(6 * 60_000)
    }
    a.kill()
    b = await herdr(files)
    await b.pass(10_000)
    const { save, ...rest } = theirs()
    const [pikachu] = withExtra(loadSave(save), { p: paidIn(rest).xp }).party
    assert.equal(pikachu!.xp, xpForLevel(20) + 7)
  })
})

test('with an earlier copy in the place of a damaged save nothing is paid again, and what it still owed is paid', async () => {
  for (const isPaid of [true, false]) {
    cores.put('a', { ...cores.get('a').value, writers: {}, store: JSON.stringify({ save: theirs().save }) })
    const files = using()
    let b = await herdr(files)
    await b.pass(5000)
    cut()
    await b.pass(20_000)
    await b.told({ tests: true })
    b.kill()
    // The copy is made as it starts.
    b = await herdr(files)
    await b.pass(5000)
    await b.told({ tests: true })
    if (isPaid) {
      mend()
      await b.pass(20_000)
      assert.deepEqual(paidIn(theirs()), pay(10, 2))
    }
    b.kill()
    files[STORE] = ''
    mend()
    b = await herdr(files)
    await b.pass(30_000)
    const paid = isPaid ? 10 : 5
    assert.deepEqual(paidIn(theirs()), pay(paid, paid / 5))
    assert.match(b.box.toasts.join(), /earlier copy.*What your agents earned lately may be missing/)
    // Its agent is seen, and from there on each line counts.
    await b.told({})
    await b.told({ tests: true })
    await b.pass(10_000)
    assert.deepEqual(paidIn(theirs()), pay(paid + 5, paid / 5 + 1), 'and it goes on')
    b.kill()
  }
})

test('a payment let go of at a new start, that ends after all, takes none of the next with it', async () => {
  const answers: (() => void)[] = []
  const paid: number[] = []
  let own: any = {}
  const owed = createOwed({
    change: async to => (own = structuredClone(to(own))),
    now: () => now,
    last: async () => 7,
    pay: ({ n }) => (paid.push(n), new Promise<void>(end => answers.push(end))),
  })
  await owed.add({ id: 'one', xp: 2, isWork: false })
  void owed.see('a')
  await soon()
  owed.letGo()
  void owed.see('a')
  await soon()
  assert.deepEqual(paid, [8, 8], 'the same one again')
  answers[1]!()
  await owed.add({ id: 'two', xp: 5, isWork: true })
  await soon()
  void owed.see('a')
  await soon()
  answers[0]!()
  await soon()
  assert.deepEqual([own.owed.sent.a.xp, own.owed.xp, paid], [5, 0, [8, 8, 9]])
})

describe('a computer that stops sharing with something owed', () => {
  const stopping = (files: Record<string, string>) =>
    void (files[STORE] = JSON.stringify({ ...stored(files), wish: { do: 'stop' } }))
  const mine = (files: Record<string, string>) => paidIn(stored(files), 'mine')

  test('pays it to the party it plays next, once', async () => {
    const files = using()
    cut()
    let b = await herdr(files)
    await b.pass(12_000)
    await b.turn()
    await b.told({ tests: true })
    b.kill()
    stopping(files)
    b = await herdr(files)
    await b.pass(20_000)
    assert.equal((b.game.state() as any).party[0].id, 'mine')
    assert.deepEqual(mine(files), pay(7, 1))
    // What its own party earns goes the usual way, and no start pays it again.
    await b.turn()
    b.kill()
    mend()
    b = await herdr(files)
    await b.pass(20_000)
    assert.deepEqual([mine(files), paidIn(theirs())], [pay(9, 1), pay(0)])
  })

  for (const drop of ['before', 'after'] as const)
    for (const isBack of [true, false])
      test(`a payment whose answer was lost ${drop} it landed, with that computer ${isBack ? 'back' : 'still away'}`, async () => {
        const files = using()
        let b = await herdr(files)
        await b.pass(5000)
        cores.dropNext = drop
        cores.whenDropped = cut
        await b.turn()
        await b.pass(60_000)
        await b.told({ tests: true })
        b.kill()
        if (isBack) mend()
        stopping(files)
        b = await herdr(files)
        await b.pass(20_000)
        const isLeft = drop === 'before'
        // While nobody can tell where it is, no other party gets it.
        assert.deepEqual(mine(files), pay(isLeft && isBack ? 7 : 5, 1))
        assert.deepEqual(paidIn(theirs()), pay(isLeft ? 0 : 2))
        const told = "This computer's own party is back."
        const doubt = " The party on den may not have your agents' last 2 XP: it gets them when you use it again."
        assert.deepEqual(b.box.toasts, [isBack ? told : told + doubt])
        // Playing there again settles that too.
        b.kill()
        mend()
        files[STORE] = JSON.stringify({ ...stored(files), wish: { do: 'use', id: 'a', name: 'den' } })
        b = await herdr(files)
        await b.pass(20_000)
        assert.deepEqual([mine(files).xp + paidIn(theirs()).xp, stored(files).owed.sent], [7, {}])
      })
})

test('while its own core gives no answer at a start, an agent on another computer is not paid for here', async () => {
  const files = using()
  cores.isSilent = true
  const b = await herdr(files)
  await b.pass(30_000)
  assert.ok(b.game.trouble()?.isAway)
  await b.turn('den/t1')
  await b.turn('t1')
  cores.isSilent = false
  await b.pass(20_000)
  assert.deepEqual(paidIn(theirs()), pay(2))
})

test('at random: earned, cut off, answers lost, killed and started again, other writes in between', async t => {
  const rounds = Number(process.env.ROUNDS ?? 12)
  const from = Number(process.env.SEED ?? 1)
  for (let seed = from; seed < from + rounds; seed++) {
    let s = seed
    const random = () => ((s = (s * 48_271) % 2_147_483_647), s / 2_147_483_647)
    const some = (n: number) => Math.floor(random() * n)
    mend()
    cores.isSilent = false
    cores.dropNext = null
    cores.beforeSet = async () => {}
    cores.put('a', { ...cores.get('a').value, writers: {}, store: JSON.stringify({ save: theirs().save }) })
    // On the computer that keeps the party it is its own core that gives no answer.
    const [me, files] = seed % 4 ? (['b', using()] as const) : (['a', using({ shared: 'here' })] as const)
    const line = (isCut: boolean) => void (cores[me === 'b' ? 'isDown' : 'isSilent'] = isCut)
    let b = await herdr(files, me)
    let [xp, work] = [0, 0]
    const did: string[] = []
    const acts: Record<string, () => unknown> = {
      turn: async () => (await b.turn(), (xp += 2)),
      tests: async () => (await b.told({ tests: true }), (xp += 5), work++),
      commit: async () => (await b.told({ commit: `${seed}${did.length}`.padStart(8, 'c') }), (xp += 10), work++),
      cut: () => line(true),
      mend: () => line(false),
      'an answer is lost': () => {
        cores.dropNext = random() < 0.5 ? 'before' : 'after'
        cores.whenDropped = random() < 0.5 ? () => line(true) : () => {}
      },
      'another writes': () =>
        void (cores.beforeSet = async () => {
          cores.beforeSet = async () => {}
          cores.put('a', { ...cores.get('a').value, writers: { ...cores.get('a').value.writers, c: `${now}` } })
        }),
      restart: async () => {
        b.kill()
        now += some(3) * 30 * HOUR
        b = await herdr(files, me)
        // The agents' states are looked at once the game is there, or known to be away.
        await b.pass(12_000)
      },
      wait: () => b.pass(some(40) * 1000),
    }
    await b.pass(5000)
    for (let n = 0; n < 25; n++) {
      const name = Object.keys(acts)[some(9)]!
      did.push(name)
      await acts[name]!()
    }
    line(false)
    cores.dropNext = null
    await b.pass(90_000)
    assert.deepEqual(paidIn(theirs()), pay(xp, work), `SEED=${seed} ROUNDS=1: ${did.join(', ')}`)
    b.kill()
  }
})

test('an earlier copy with a payment in doubt still pays all it owed besides', () => {
  const owed = { by: 'mine', n: 1, xp: 50, work: 10, sent: { a: { n: 1, xp: 5, work: 1 } }, got: [] }
  const old = { shared: { id: 'a', name: 'den' }, hooks: { unlisted: [{}] }, owed }
  const next = restored(old) as any
  assert.deepEqual([next.owed.sent, next.owed.xp], [{ a: { n: 2, xp: 50, work: 10 } }, 0])
  assert.equal(next.hooks.unlisted, undefined, 'what waited for its agent may be paid since')
})

test('however many a full disk held back, each is saved once, also after a write that landed and was called a failure', async () => {
  let own: any = {}
  let isFull = true
  const owed = createOwed({
    async change(to) {
      const next = structuredClone(to(own))
      if (!isFull) own = next
      if (isFull || own.owed.xp === 25) throw new Error('No space left')
      return own
    },
    now: () => now,
    last: async () => 0,
    pay: async () => {},
  })
  for (let i = 0; i < 25; i++) await assert.rejects(owed.add({ id: `turn ${i}`, xp: 1, isWork: false }), /No space/)
  isFull = false
  await assert.rejects(owed.see(null), /No space/)
  await owed.add({ id: 'last', xp: 1, isWork: false })
  assert.equal(own.owed.xp, 26)
})

test('what could not be saved is saved once there is room, once each, and a commit that was paid meanwhile is not', async () => {
  let own: any = { hooks: { paid: ['aaaaaaa'] } }
  let fails: 'before' | 'after' | null = 'before'
  const owed = createOwed({
    async change(to) {
      const next = structuredClone(to(own))
      if (fails !== 'before') own = next
      if (fails) throw new Error('No space left')
      return own
    },
    now: () => now,
    last: async () => 0,
    pay: async () => {},
  })
  const xp = () => own.owed?.xp
  await assert.rejects(owed.add({ id: 'turn', xp: 2, isWork: false }), /No space/)
  await assert.rejects(owed.add({ id: 'git', xp: 10, isWork: true, commit: 'b'.repeat(40) }), /No space/)
  assert.equal(xp(), undefined)
  // Its write landed, though it was called a failure.
  fails = 'after'
  await assert.rejects(owed.see(null), /No space/)
  assert.equal(xp(), 12)
  fails = null
  await owed.see(null)
  now += 10_000
  await owed.see(null)
  assert.equal(xp(), 12)
  for (const commit of ['a'.repeat(40), 'bbbbbbb']) await owed.add({ id: commit, xp: 10, isWork: true, commit })
  assert.equal(xp(), 12, 'paid already')
  await owed.add({ id: 'next', xp: 5, isWork: true })
  assert.deepEqual([xp(), own.owed.work], [17, 2])
})

test('what is earned while a write is under way stays to be saved, should its own write fail', async () => {
  let own: any = {}
  let writes = 0
  const owed = createOwed({
    async change(to) {
      if (++writes === 2) throw new Error('No space left')
      return (own = to(own))
    },
    now: () => now,
    last: async () => 0,
    pay: async () => {},
  })
  const first = owed.add({ id: 'a', xp: 1, isWork: false })
  await assert.rejects(owed.add({ id: 'b', xp: 2, isWork: false }), /No space/)
  await first
  await owed.see(null)
  assert.equal(own.owed.xp, 3)
})
