// The game on several machines at once, over one party in a document of Herdr's core.
import assert from 'node:assert/strict'
import { beforeEach, describe, test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'

import { createEngine } from '../../src/engine/claude-code'
import { WORK_MS } from '../../src/game/friendship'
import {
  callOf,
  emptySave,
  extraMoney,
  extraXp,
  level,
  loadLedger,
  loadSave,
  SAVE_VERSION,
  withExtra,
  xpForLevel,
  UNSURE,
} from '../../src/game/save'
import type { Ledger, Save } from '../../src/game/save'
import { newJourney, speciesIn, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { Conflict, createHost, fileKeeper } from '../../src/herdr/host'
import type { Act, Answer } from '../../src/game/desk'
import { changeOf } from '../../src/game/desk-do'
import type { Made } from '../../src/game/desk-do'
import type { Io, Store } from '../../src/herdr/host'
import { Away, createCore, docKeeper, findHome, FORMAT, noticeOf, sharePages } from '../../src/herdr/shared'
import type { Wish } from '../../src/herdr/shared'
import { ART, fox, LIST, member } from '../game/world'
import { createCores } from './core'

const HOUR = 60 * 60_000
const FOLD_ROUND = 5 * 60_000 + 10_000
const FILE = '/data/store.json'
const plain = { next: [], gender: 'male' as const }
const start = () => ({
  save: {
    ...emptySave(),
    version: SAVE_VERSION,
    party: [member('pikachu', { id: 'p', ...plain })],
    earned: 10_000,
  } as Store,
  together: { at: 0, ms: {} },
})
const live = (store: Store = start()) => ({ format: FORMAT, state: 'live', writers: {}, store: JSON.stringify(store) })

let now = 0
let waits: { due: number; fn: () => void }[] = []
let cores: ReturnType<typeof createCores>
beforeEach(t => {
  now = Date.UTC(2026, 11, 23, 4)
  waits = []
  cores = createCores('a', 'b')
  cores.put('a', live())
  ;(t as any).mock.method(Date, 'now', () => now)
})
// Everything beneath the game answers from memory, so all that is under way is promises.
const settle = () => soon()
async function advance(ms: number) {
  const end = now + ms
  for (;;) {
    await settle()
    const due = Math.min(...waits.map(w => w.due))
    if (due > end) break
    now = Math.max(now, due)
    const over = waits.filter(w => w.due <= now)
    waits = waits.filter(w => w.due > now)
    for (const wait of over) wait.fn()
  }
  now = end
}
// The answer of `work`, which may need the time to go on.
async function answered<T>(work: Promise<T>): Promise<T> {
  let isDone = false
  const done = () => void (isDone = true)
  work.then(done, done)
  for (let i = 0; i < 100 && !isDone; i++) (await settle(), isDone || (await advance(1000)))
  assert.ok(isDone, 'no answer in 100 s')
  return work
}

const doc = (id = 'a') => cores.get(id).value
const store = () => JSON.parse(doc().store)
const saved = () => store().save
const put = (next: Store, more = {}) => cores.put('a', { ...doc(), ...more, store: JSON.stringify(next) })
// Every ₽ earned, in ledgers or folded.
const money = () => {
  const { save, ...rest } = store()
  const ledgers = Object.fromEntries(Object.entries(rest).filter(([key]) => key.startsWith('xp:')))
  return save.earned + extraMoney(ledgers as any, save.folded, save.foldedMoney)
}

function textAt(url: string) {
  if (url.endsWith('pokemon.json')) return JSON.stringify(LIST)
  if (url.includes('colorscripts')) return ART
  return JSON.stringify(url.includes('pokemon-species') ? { evolution_chain: { url: 'https://x/1/' } } : { chain: fox })
}

const filesOf = (own?: Store) => new Map<string, string>(own ? [[FILE, JSON.stringify(own)]] : [])
function machine(id: string, own?: Store, files = filesOf(own)) {
  const toasts: string[] = []
  const it = { isAsleep: false, slept: [] as (() => void)[] }
  const read = async (path: string) => files.get(path) ?? null
  const io: Io = {
    read,
    async write(path, text, expected) {
      if ((files.get(path) ?? null) !== expected) throw new Error('The file changed outside Herdr')
      if (text.length > 1 << 20) throw new Error('Text file exceeds 1 MiB')
      files.set(path, text)
    },
    exec: cores.execOn(id, { read }),
    fetch: async url => ({ status: 200, text: textAt(url) }),
    agents: () => [],
    now: () => now,
    after(ms, fn) {
      const wait = { due: now + ms, fn: () => (it.isAsleep ? void it.slept.push(fn) : fn()) }
      waits.push(wait)
      return { cancel: () => void (waits = waits.filter(w => w !== wait)) }
    },
    toast: text => void toasts.push(text),
    redraw() {},
    fill() {},
    home: '/home',
    dataDir: '/data',
    claudeDir: '/claude',
    codexDir: '/codex',
    piDir: '/pi',
    hook: '/hook',
  }
  const away: string[] = []
  const core = createCore(io)
  const keeper = docKeeper(io, core, id === 'a' ? null : 'a', id, why => void away.push(why.kind))
  return {
    io,
    core,
    keeper,
    host: createHost(io, { ...keeper, local: fileKeeper(io, false) }),
    away,
    toasts,
    file: () => JSON.parse(files.get(FILE) ?? '{}'),
    sleep: () => void (it.isAsleep = true),
    wake() {
      it.isAsleep = false
      for (const fn of it.slept.splice(0)) fn()
    },
  }
}
let copies = 0
// `register` keeps its state in module variables: each machine plays its own copy.
async function player(id: string, own?: Store, isOffline = false) {
  const it = machine(id, own)
  if (isOffline) it.io.fetch = async () => Promise.reject(new Error('no network'))
  const { register, look } = await import(`../../src/game/register.ts?test=${++copies}`)
  const engine = createEngine(register, it.host)
  await answered(engine.call('session.start', { surface: 'terminal', isInteractive: true }))
  const run = async (args: string): Promise<string> =>
    (await answered(engine.call('command.run', { command: 'pokemon', args, presentation: {} }))).text
  await run('party')
  const act = (it: Act, id?: string): Promise<Answer> => answered(engine.call('desk.do', { act: it, id }))
  return {
    ...it,
    engine,
    look,
    desk: () => answered(engine.call('desk.look', {})),
    run,
    act,
    settle: (id: string): Promise<boolean> => answered(engine.call('desk.settle', { id })),
    earn: (xp: number, isWork = false) => engine.call('agent.earn', { xp, isWork }),
  }
}

describe('two machines at once', () => {
  test('two hosts add 50 ₽ each at once, 20 times: 2,000 ₽', async () => {
    const both = [await player('a'), await player('b')]
    for (let i = 0; i < 20; i++) {
      await Promise.all(both.map(p => p.earn(5)))
      await advance(100)
    }
    await advance(1000)
    assert.equal(money(), 12_000)
  })

  test('two hosts buy at once, 20 times: every one is there and paid', async () => {
    const both = [await player('a'), await player('b')]
    put({ ...store(), save: { ...saved(), earned: 1_000_000 } })
    await advance(10_000)
    for (let i = 0; i < 20; i++)
      for (const text of await Promise.all(both.map(p => p.run('buy fire stone')))) assert.match(text, /^Bought/)
    assert.deepEqual([saved().bag, saved().spent], [{ 'fire-stone': 40 }, 120_000])
  })

  test('a payment refused once is there after', async () => {
    const a = await player('a')
    await a.earn(5)
    await advance(1000)
    cores.beforeSet = async () => {
      cores.beforeSet = async () => {}
      const was = store()
      const key = Object.keys(was).find(k => k.startsWith('xp:'))!
      put({ ...was, [key]: { ...was[key], money: was[key].money + 70 } })
    }
    await a.earn(5)
    await advance(1000)
    assert.equal(money(), 10_000 + 50 + 70 + 50)
  })

  test('a catch refused once is there after', async () => {
    const [a, b] = [await player('a'), await player('b')]
    let bought: Promise<string> | undefined
    cores.beforeSet = async by => {
      if (by !== 'b' || bought) return
      bought = a.run('buy fire stone')
      await bought
    }
    assert.match(await b.run('add caterpie'), /Caterpie \(Lv \d+\) joined your party!/)
    assert.match(await bought!, /^Bought/)
    assert.deepEqual(
      saved().party.map((m: any) => m.species),
      ['pikachu', 'caterpie'],
    )
    assert.deepEqual([saved().bag, saved().spent], [{ 'fire-stone': 1 }, 3000])
  })

  test("a purchase made again doesn't count a ledger another machine folded meanwhile", async () => {
    cores.put(
      'a',
      live({ ...start(), save: { ...start().save, earned: 0 }, 'xp:gone': { at: 1, xp: {}, money: 2900 } }),
    )
    const b = await player('b')
    cores.beforeSet = async () => {
      cores.beforeSet = async () => {}
      // Folded, deleted and its mark dropped; and a Fire Stone bought there.
      const { 'xp:gone': _, ...rest } = store()
      put({ ...rest, save: { ...saved(), earned: 2900, spent: 3000 } })
    }
    assert.match(await b.run('buy fire stone'), /^Not enough ₽: ₽100 more/)
    assert.deepEqual([saved().spent, saved().bag, money()], [3000, undefined, 2900])
  })

  test("the journey's copy written elsewhere meanwhile stays, without a word", async () => {
    const b = await player('b')
    let isWritten = false
    cores.beforeSet = async (_by, next) => {
      if (isWritten || !JSON.parse(next.store).journey) return
      isWritten = true
      put({ ...store(), journey: { current: 'theirs' } })
    }
    assert.match(await b.run('buy fire stone'), /^Bought/)
    assert.ok(isWritten)
    assert.deepEqual([store().journey, saved().spent, b.toasts], [{ current: 'theirs' }, 3000, []])
  })

  test('the same evolution confirmed on two machines happens once', async () => {
    const eevee = member('eevee', {
      id: 'e',
      gender: 'male',
      next: [{ species: 'vaporeon', way: { kind: 'item', item: 'water-stone' } }],
    })
    cores.put('a', live({ ...start(), save: { ...start().save, party: [eevee], bag: { 'water-stone': 2 } } }))
    const both = [await player('a'), await player('b')]
    const said = await Promise.all(both.map(p => p.run('give water stone eevee')))
    assert.deepEqual(said.sort(), ['Eevee already evolved.', 'Eevee evolved into Vaporeon!'])
    await advance(30_000)
    const [it] = saved().party
    assert.deepEqual([it.species, it.evolutions, saved().bag], ['vaporeon', 1, { 'water-stone': 1 }])
    assert.equal(saved().dex.vaporeon.caught, 1)
  })

  test('time together added by both at once is let go by one, without a word', async () => {
    const both = [await player('a'), await player('b')]
    await advance(125_000)
    const { ms } = store().together
    assert.equal(ms.p, 60_000)
    assert.deepEqual(
      both.flatMap(p => p.toasts),
      [],
    )
  })

  test('a key changed since it was read is refused', async () => {
    const [a, b] = [machine('a').host.store, machine('b').host.store]
    const key = 'together'
    await b.get({ key })
    await a.get({ key })
    await a.set({ key, value: { at: 5, ms: { p: 1 } } })
    await assert.rejects(b.set({ key, value: { at: 5, ms: { p: 2 } } }), Conflict)
    assert.deepEqual(store().together, { at: 5, ms: { p: 1 } })
  })
})

describe('a write with no answer', () => {
  for (const drop of ['after', 'before'] as const)
    test(`a purchase whose answer is lost ${drop} it landed is made once`, async () => {
      const b = await player('b')
      cores.dropNext = drop
      assert.match(await b.run('buy fire stone'), /^Bought a Fire Stone!/)
      assert.equal(cores.dropNext, null)
      assert.deepEqual([saved().bag, saved().spent], [{ 'fire-stone': 1 }, 3000])
    })

  test('another machine writes on top of a write with no answer: still made once', async () => {
    const b = await player('b')
    cores.dropNext = 'after'
    cores.whenDropped = () =>
      put({ ...store(), save: { ...saved(), region: 'alola' } }, { writers: { ...doc().writers, a: 'theirs' } })
    assert.match(await b.run('buy fire stone'), /^Bought a Fire Stone!/)
    assert.deepEqual([saved().bag, saved().spent, saved().region], [{ 'fire-stone': 1 }, 3000, 'alola'])
  })

  test('that lands only after it was looked for is made once', async () => {
    const b = await player('b')
    let late: any
    cores.beforeSet = async () => {
      // The second time it is asked for, the first one gets there.
      if (late) cores.put('a', late)
      cores.beforeSet = async () => {}
    }
    const { exec } = b.io
    b.io.exec = async (cmd, args, opts) => {
      const text = args[4] && (await b.io.read(args[4]))
      if (!late && text?.includes('doc.set')) {
        late = JSON.parse(text).params.value
        throw new Error('timed out')
      }
      return exec(cmd, args, opts)
    }
    assert.match(await b.run('buy fire stone'), /^Bought a Fire Stone!/)
    assert.ok(late)
    assert.deepEqual([saved().bag, saved().spent], [{ 'fire-stone': 1 }, 3000])
  })

  test('run twice by Herdr, the refusal of the second is not a refusal', async () => {
    const b = await player('b')
    const { exec } = b.io
    b.io.exec = async (cmd, args, opts) => (args[4] && (await exec(cmd, args, opts)), exec(cmd, args, opts))
    assert.match(await b.run('buy fire stone'), /^Bought a Fire Stone!/)
    assert.deepEqual([saved().bag, saved().spent], [{ 'fire-stone': 1 }, 3000])
  })

  test('from before a new start, with a write of the new one on top, is not made again', async () => {
    const { host } = machine('b')
    await host.store.get({ key: 'save' })
    cores.dropNext = 'after'
    cores.whenDropped = () => {
      void host.store.letGo()
      cores.put('a', { ...doc(), writers: { b: 'newer' } })
    }
    const write = host.store.set({ key: 'save', value: { party: [], spent: 1 } })
    await assert.rejects(answered(write), (err: Error) => err.name === 'Unsure')
    assert.equal(saved().spent, 1)
  })

  for (const drop of ['after', 'before'] as const) {
    // And the first look for it is refused.
    const lose = () => {
      cores.dropNext = drop
      cores.whenDropped = () => void (cores.refuseNext = true)
    }
    test(`a purchase lost ${drop} it landed, and looked for in vain once, is made once`, async () => {
      const b = await player('b')
      lose()
      assert.match(await b.run('buy fire stone'), /^Bought a Fire Stone!/)
      assert.deepEqual([cores.dropNext, cores.refuseNext], [null, false])
      assert.deepEqual([saved().bag, saved().spent], [{ 'fire-stone': 1 }, 3000])
    })
    test(`a payment lost ${drop} it landed, and looked for in vain once, is made once`, async () => {
      const b = await player('b')
      lose()
      await b.earn(5)
      await advance(5000)
      assert.deepEqual([cores.dropNext, cores.refuseNext, money(), b.toasts], [null, false, 10_050, []])
    })
  }

  test('a purchase that landed is told as made, though the line drops for all that comes after it', async () => {
    const b = await player('b')
    cores.beforeSet = async (_by, next) => void (cores.isDown = Boolean(JSON.parse(next.store).journey))
    assert.match(await b.run('buy fire stone'), /^Bought a Fire Stone!/)
    assert.ok(cores.isDown)
    assert.deepEqual([saved().bag, saved().spent, store().journey], [{ 'fire-stone': 1 }, 3000, undefined])
  })

  test('is tried for about 30 s when no answer comes, and 5 times when each is refused at once', async () => {
    const { io, keeper } = machine('b')
    const { exec } = io
    const written = async () => {
      const kept = await answered(keeper.load(true))
      const { length } = cores.asked
      cores.beforeSet = async () => void (cores.isDown = true)
      const from = now
      await assert.rejects(answered(keeper.write({ ...kept.store, more: from }, kept)), /may have been saved/)
      cores.beforeSet = async () => {}
      cores.isDown = false
      return { ms: now - from, sets: cores.asked.slice(length).filter(m => m === 'doc.set').length }
    }
    assert.deepEqual(await written(), { ms: 4000, sets: 5 })
    io.exec = async (cmd, args, opts) => {
      if (!cores.isDown && !(await io.read(args[4] ?? ''))?.includes('doc.set')) return exec(cmd, args, opts)
      cores.isDown = true
      await new Promise<void>(resolve => io.after(10_000, resolve))
      throw new Error('timed out')
    }
    const { ms } = await written()
    assert.ok(ms >= 20_000 && ms <= 35_000, `${ms} ms`)
  })

  test('refused, or looked for in a document that is damaged, after one with no answer may have landed', async () => {
    for (const isRefused of [true, false]) {
      const { io, host } = machine('b')
      await host.store.get({ key: 'save' })
      const { exec } = io
      let sets = 0
      io.exec = async (cmd, args, opts) => {
        const isSet = (await io.read(args[4] ?? ''))?.includes('doc.set')
        if (isSet && ++sets > 1) return { code: 0, stdout: '{"error":{"data":{"kind":"full"}}}' }
        if (isSet) cores.dropNext = 'before'
        else if (sets && !isRefused) cores.put('a', { ...doc(), store: '{' })
        return exec(cmd, args, opts)
      }
      const write = host.store.set({ key: 'save', value: { party: [] } })
      await assert.rejects(answered(write), (err: Error) => err.name === 'Unsure')
      cores.put('a', live())
    }
  })

  test('that nobody can tell of fails, and says who is away', async () => {
    const b = await player('b')
    cores.beforeSet = async () => void (cores.isDown = true)
    assert.match(await b.run('buy fire stone'), /may have been saved.*Look before you do it again/)
    assert.ok(b.away.length && b.away.every(kind => kind === 'unavailable'))
    assert.equal(saved().bag, undefined)
    // By its name the game tells it from a write that surely failed.
    assert.deepEqual([new Away('silent', UNSURE).name, new Away('silent').name], ['Unsure', 'Away'])
  })
})

describe('ledgers', () => {
  // As a session on a third machine left it, days ago.
  const old = { at: 1, xp: { p: 8 }, money: 700, friendship: { p: WORK_MS } }
  const credit = () => {
    const { work = { ms: {}, folded: {} } } = store()
    return work.ms.p ?? 0
  }

  test("a ledger folded after 25 hours isn't counted again when its machine is back", async () => {
    const [a, b] = [await player('a'), await player('b')]
    await b.earn(5, true)
    await advance(1000)
    assert.equal(money(), 10_050)
    const [key] = Object.keys(store()).filter(k => k.startsWith('xp:'))
    b.sleep()
    now += 25 * HOUR
    for (let i = 0; i < 4; i++) await advance(FOLD_ROUND)
    assert.equal(store()[key!], undefined)
    assert.deepEqual([money(), saved().folded, credit()], [10_050, undefined, WORK_MS])
    b.wake()
    await b.earn(5)
    await a.earn(5)
    for (let i = 0; i < 3; i++) await advance(FOLD_ROUND)
    assert.deepEqual([money(), credit()], [10_150, WORK_MS])
  })

  for (const [what, isIn] of [
    ['XP and ₽', (store: any) => store.save.folded],
    ['friendship', (store: any) => store.work?.folded['xp:gone']],
  ] as const)
    test(`a machine that slept while it folded the ${what} of one that is gone by now doesn't add it again`, async () => {
      cores.put('a', live({ ...start(), 'xp:gone': old }))
      const b = await player('b')
      await player('a')
      let wake: (() => void) | undefined
      cores.beforeSet = async (by, next) => {
        if (by !== 'b' || wake || !isIn(JSON.parse(next.store))) return
        b.sleep()
        await new Promise<void>(resolve => (wake = resolve))
      }
      for (let i = 0; i < 4; i++) await advance(FOLD_ROUND)
      assert.ok(wake, 'b never folded')
      assert.deepEqual([store()['xp:gone'], money(), credit()], [undefined, 10_700, WORK_MS])
      wake()
      b.wake()
      for (let i = 0; i < 3; i++) await advance(FOLD_ROUND)
      assert.deepEqual([money(), credit(), saved().party[0].xp], [10_700, WORK_MS, xpForLevel(20) + 8])
    })
})

describe('what stays with each machine', () => {
  test('size and off stay with each machine', async () => {
    const own = { save: { ...start().save, party: [member('eevee', { id: 'mine', ...plain })], size: 'small' } }
    const [a, b] = [await player('a'), await player('b', own)]
    assert.equal((await b.host.store.get({ key: 'save' })).size, 'small')
    await b.run('size normal')
    await b.run('off')
    await a.run('buy fire stone')
    assert.deepEqual([saved().size, saved().isOff, saved().spent], [undefined, undefined, 3000])
    const theirs = await b.host.store.get({ key: 'save' })
    assert.deepEqual([theirs.size, theirs.isOff, theirs.party[0].id], ['normal', true, 'p'])
    assert.equal((await a.host.store.get({ key: 'save' })).isOff, undefined)
    // Its own party is as it was.
    assert.deepEqual(b.file().save, { ...JSON.parse(JSON.stringify(own.save)), size: 'normal', isOff: true })
  })

  test('hooks never reach the document', async () => {
    cores.put('a', { ...live(), writers: { b: '1' } })
    const { host, file } = machine('b', { shared: { id: 'a' }, save: { party: [] } })
    for (const key of ['hooks', 'imported', 'wish']) {
      await host.store.get({ key })
      await host.store.set({ key, value: { of: key } })
      assert.deepEqual(await host.store.get({ key }), { of: key })
    }
    await host.store.set({ key: 'work', value: { ms: {} } })
    assert.deepEqual(Object.keys(store()).sort(), ['save', 'together', 'work'])
    assert.deepEqual(Object.keys(file()).sort(), ['hooks', 'imported', 'save', 'shared', 'wish'])
    assert.equal(cores.asked.filter(m => m === 'doc.set').length, 1)
    await host.store.delete({ key: 'wish' })
    assert.equal(file().wish, undefined)
  })
})

describe('reading', () => {
  test('a start whose first look is refused fills the windows once a later one is answered', async () => {
    cores.refuseNext = true
    const b = await player('b')
    await advance(20_000)
    assert.equal(cores.refuseNext, false)
    assert.deepEqual(
      b.look()?.party.map((p: any) => p.id),
      ['p'],
    )
  })

  test('ten gets make one request', async () => {
    cores.put('a', { ...live(), writers: { b: '1' } })
    const { host, keeper } = machine('b')
    await Promise.all(Array.from({ length: 5 }, () => host.store.get({ key: 'save' })))
    for (let i = 0; i < 5; i++) await host.store.get({ key: 'together' })
    assert.deepEqual(cores.asked, ['doc.get'])
    now += 5000
    await host.store.get({ key: 'save' })
    await keeper.load(true)
    assert.equal(cores.asked.length, 3)
  })

  test('a machine that answers in 6 s is asked again only 5 s after its answer', async () => {
    cores.put('a', { ...live(), writers: { b: '1' } })
    const { io, host } = machine('b')
    const { exec } = io
    io.exec = async (...call) => (await new Promise<void>(resolve => io.after(6000, resolve)), exec(...call))
    const get = () => host.store.get({ key: 'save' })
    const first = get()
    await advance(5500)
    const second = get()
    await advance(1000)
    await answered(Promise.all([first, second]))
    await advance(4000)
    await answered(get())
    assert.deepEqual(cores.asked, ['doc.get'])
    await advance(1000)
    await answered(get())
    assert.equal(cores.asked.length, 2)
  })

  test('an empty, a stopped and a too-new document throw Away and never read as an empty store', async () => {
    for (const [value, kind] of [
      [null, 'gone'],
      [{}, 'gone'],
      [{ ...live(), state: 'stopped' }, 'gone'],
      [{ ...live(), store: undefined }, 'gone'],
      [{ ...live(), store: '{"save":null}' }, 'damaged'],
      [{ ...live(), store: '{"save":{"par' }, 'damaged'],
      [{ ...live(), store: '' }, 'damaged'],
      [{ ...live(), store: start() }, 'gone'],
      [{ ...live(), format: FORMAT + 1 }, 'too-new'],
      [{ format: FORMAT + 1 }, 'too-new'],
    ] as const) {
      cores.put('a', value)
      const { version } = cores.get('a')
      const { host, away } = machine('b')
      const isAway = (err: unknown) => err instanceof Away && err.kind === kind
      await assert.rejects(host.store.get({ key: 'save' }), isAway)
      await assert.rejects(host.store.keys(), isAway)
      await assert.rejects(host.store.set({ key: 'save', value: { party: [] } }), isAway)
      assert.deepEqual([away, cores.get('a').version], [[kind, kind, kind], version])
    }
  })

  test("a machine away or unknown, and a program that isn't there, are told apart; back, it reads again", async () => {
    const b = machine('b')
    cores.isDown = true
    await assert.rejects(b.host.store.get({ key: 'save' }), { kind: 'unavailable' })
    cores.isDown = false
    assert.equal((await b.host.store.get({ key: 'save' })).party.length, 1)
    await assert.rejects(b.core.get('c'), { kind: 'machine_unknown' })
    b.io.exec = async () => ({ code: 0, stdout: '{"error":{"data":{"kind":"needs_login"}}}' })
    await assert.rejects(b.core.get('a'), { kind: 'needs_login' })
    b.io.exec = async () => ({ code: 127, stdout: '' })
    await assert.rejects(b.core.get('a'), { kind: 'silent' })
    await assert.rejects(b.core.id(), { kind: 'silent' })
  })

  test('a request Herdr cut off holds up the next one for a while only', async () => {
    const b = machine('b')
    const { exec } = b.io
    b.io.exec = () => new Promise(() => {})
    void b.core.get('a')
    await settle()
    b.io.exec = exec
    assert.equal((await answered(b.core.get('a'))).version, 1)
  })

  test("a second game's request in the file is never answered as this one's: the write counts as lost", async () => {
    const b = machine('b')
    const { exec } = b.io
    const path = `${b.io.dataDir}/request.json`
    // Loaded a second time, as by Herdr.
    const second: typeof import('../../src/herdr/shared') = await import(`${'../../src/herdr/shared'}.ts?2`)
    await second.createCore(b.io).get('a')
    const theirs = (await b.io.read(path))!
    b.io.exec = async (...call) => {
      await b.io.write(path, theirs, await b.io.read(path))
      return exec(...call)
    }
    await assert.rejects(b.core.set('a', live(), 1), { kind: 'silent' })
  })

  test('the core tells its own id and the machines it knows', async () => {
    const { core } = machine('b')
    assert.equal(await core.id(), 'b')
    assert.deepEqual(await core.machines(), [{ id: 'a', name: 'Mac a', state: 'connected' }])
  })
})

// One start of the mod on the machine `id` over its `files`.
const starts = (id: string, files: Map<string, string>) => {
  const it = machine(id, undefined, files)
  const home = () => answered(findHome(it.io, why => void it.away.push(why.kind)))
  return { ...it, home, partyOf: async () => idsOf(await home(), it.io) }
}
type Home = Awaited<ReturnType<typeof findHome>>
// Whose party the game would play with.
async function idsOf(home: Home, io: Io) {
  const { party } = await answered(createHost(io, home.keeper).store.get({ key: 'save' }))
  return party.map((m: any) => m.id).join()
}
const eevee = (more: Store = {}) => ({
  save: {
    ...emptySave(),
    version: SAVE_VERSION,
    party: [member('eevee', { id: 'mine', ...plain })],
    size: 'small',
    ...more,
  } as Store,
  'xp:own': { at: 5, xp: { mine: 7 }, money: 70 },
  hooks: { offset: 3 },
})
const wishing = (wish: Wish, own: Store = eevee()) => filesOf({ ...own, wish })
const at = (files: Map<string, string>): any => JSON.parse(files.get(FILE)!)
const FILED = { on: null, name: null }

/** Ends a start before its 1st, 2nd, … step outside, until one gets to its end; `after` each, with the files it left. */
async function endedAnywhere(files: () => Map<string, string>, after: (left: Map<string, string>) => Promise<void>) {
  for (let steps = 0; ; steps++) {
    cores = createCores('a', 'b')
    const left = files()
    const it = starts('a', left)
    let n = 0
    for (const call of ['read', 'write', 'exec'] as const) {
      const go = it.io[call] as (...args: unknown[]) => Promise<any>
      it.io[call] = ((...args: unknown[]) => (n++ < steps ? go(...args) : new Promise(() => {}))) as any
    }
    let isDone = false
    void findHome(it.io, () => {}).then(() => (isDone = true))
    for (let i = 0; i < 5; i++) await settle()
    // Its waits end with it.
    waits = []
    await after(left)
    if (isDone) return assert.ok(steps > 8, `${steps} steps`)
  }
}

describe('a start', () => {
  beforeEach(() => void (cores = createCores('a', 'b')))

  test('with nothing shared plays from the file, after one request', async () => {
    const files = filesOf(eevee())
    const was = files.get(FILE)
    assert.deepEqual(await starts('a', files).home(), FILED)
    assert.deepEqual([cores.asked, files.get(FILE)], [['doc.get'], was])
    assert.deepEqual(await starts('a', filesOf()).home(), FILED)
  })

  test("that can't ask the core plays from the file within 5 s, but waits when its party is shared", async () => {
    const files = filesOf(eevee())
    cores.isSilent = true
    assert.deepEqual(await starts('a', files).home(), FILED)
    const { io } = machine('a', undefined, files)
    const { exec } = io
    io.exec = (cmd, args) => (args.includes('herdr-core') ? new Promise(() => {}) : exec(cmd, args))
    const from = now
    assert.deepEqual(await answered(findHome(io, () => {})), FILED)
    assert.ok(now - from <= 6000, `${now - from} ms`)
    const home = await starts('a', filesOf({ ...eevee(), shared: 'here' })).home()
    await assert.rejects(home.keeper!.load(), { kind: 'silent' })
  })

  test('finds a live document of its own, whatever store.json says, and marks that', async () => {
    for (const own of [
      undefined,
      eevee(),
      { ...eevee(), shared: { id: 'b', name: 'den' } },
      { ...eevee(), wish: { do: 'use', id: 'b', name: 'den' } },
    ]) {
      cores.put('a', live())
      const files = filesOf(own)
      const { home, io } = starts('a', files)
      const found = await home()
      assert.deepEqual([found.on, found.name], [null, null])
      assert.equal(await idsOf(found, io), 'p')
      assert.deepEqual([at(files).shared, at(files).save.version, at(files).wish], ['here', 1000, undefined])
    }
  })

  test('with a damaged store.json sets it aside, and still finds the live document', async () => {
    cores.put('a', live())
    const files = new Map([[FILE, '{"save":{"par']])
    const it = starts('a', files)
    assert.equal(await it.partyOf(), 'p')
    assert.equal(at(files).shared, 'here')
    assert.match(it.toasts.join(), /was damaged/)
  })

  test('shares the party: all of it but what is of this machine, once', async () => {
    const files = wishing({ do: 'share' })
    const { home, io, toasts } = starts('a', files)
    const found = await home()
    assert.deepEqual([found.on, await idsOf(found, io)], [null, 'mine'])
    const { size, ...save } = JSON.parse(JSON.stringify(eevee().save))
    assert.equal(size, 'small')
    assert.deepEqual(doc(), { ...live(), store: doc().store })
    assert.deepEqual(store(), { save, 'xp:own': eevee()['xp:own'] })
    assert.deepEqual(at(files), {
      ...eevee(),
      save: { ...save, size, version: 1000 },
      shared: 'here',
    })
    assert.match(toasts.join(), /^Your party is shared/)
    const { version } = cores.get('a')
    await starts('a', files).home()
    assert.equal(cores.get('a').version, version)
  })

  test('ended at any step of sharing, the next one shares the whole party', () =>
    endedAnywhere(
      () => wishing({ do: 'share' }),
      async files => {
        assert.equal(await starts('a', files).partyOf(), 'mine')
        assert.equal(store()['xp:own'].money, 70)
        assert.deepEqual([at(files).shared, at(files).wish, doc().state], ['here', undefined, 'live'])
      },
    ))

  test('ended while sharing and played on elsewhere, goes on with that', () =>
    endedAnywhere(
      () => wishing({ do: 'share' }),
      async files => {
        const isShared = doc()?.state === 'live'
        if (isShared) put({ ...store(), save: { ...saved(), spent: 9 } })
        await starts('a', files).home()
        assert.equal(saved().spent, isShared ? 9 : undefined)
      },
    ))

  test('an answer lost while sharing: it waits, and the next try goes on', async () => {
    for (const drop of ['before', 'after'] as const) {
      cores = createCores('a', 'b')
      const files = wishing({ do: 'share' })
      cores.dropNext = drop
      const home = await starts('a', files).home()
      await assert.rejects(home.keeper!.load(), { kind: 'silent' })
      assert.equal(await starts('a', files).partyOf(), 'mine')
      assert.equal(at(files).shared, 'here')
    }
  })

  test('a party too big to share, or not kept as it was, stays as it was, and it says so', async () => {
    // Its store.json just fits in what Herdr writes, a request with it doesn't.
    const room = (1 << 20) - JSON.stringify({ ...eevee(), filler: '', wish: { do: 'share' } }).length
    const big = { ...eevee(), filler: 'x'.repeat(room) }
    let files = wishing({ do: 'share' }, big)
    let it = starts('a', files)
    assert.deepEqual(await it.home(), FILED)
    assert.deepEqual([at(files), cores.get('a').version], [JSON.parse(JSON.stringify(big)), 0])
    assert.match(it.toasts.join(), /too big to share/)

    files = wishing({ do: 'share' })
    it = starts('a', files)
    cores.beforeSet = async (_by, doc) => void (doc.state === 'live' && (doc.store = '{}'))
    assert.deepEqual(await it.home(), FILED)
    assert.deepEqual([at(files), doc().state], [JSON.parse(JSON.stringify(eevee())), 'stopped'])
    assert.match(it.toasts.join(), /^Nothing was changed: Herdr didn't keep it/)
  })

  test('a share that waits for a silent core is taken back by a stop, which waits for nothing', async () => {
    const files = wishing({ do: 'share' })
    const was = JSON.parse(JSON.stringify(eevee()))
    cores.isSilent = true
    await assert.rejects((await starts('a', files).home()).keeper!.load(), { kind: 'silent' })
    files.set(FILE, JSON.stringify({ ...at(files), wish: { do: 'stop', isOwn: true } }))
    let it = starts('a', files)
    assert.equal(await it.partyOf(), 'mine')
    assert.deepEqual(at(files), { ...was, wish: { do: 'stop', isOwn: true, isPlayed: true } })
    assert.deepEqual(it.toasts, ['This computer plays with its own party.'])
    // Told once, however long the core is silent.
    it = starts('a', files)
    await it.home()
    assert.deepEqual([it.toasts, at(files).wish.isPlayed], [[], true])
    // Played on meanwhile; and the share had landed after all, its answer lost.
    files.set(FILE, JSON.stringify({ ...at(files), save: { ...at(files).save, spent: 3 } }))
    cores.isSilent = false
    cores.put('a', live(was))
    it = starts('a', files)
    assert.equal(await it.partyOf(), 'mine')
    assert.deepEqual([doc().state, at(files)], ['stopped', { ...was, save: { ...was.save, spent: 3 } }])
    // Nothing had landed.
    cores = createCores('a')
    files.set(FILE, JSON.stringify({ ...was, wish: { do: 'stop', isOwn: true } }))
    it = starts('a', files)
    assert.equal(await it.partyOf(), 'mine')
    assert.deepEqual([at(files), it.toasts], [was, ['This computer plays with its own party.']])
  })

  test('a document left live by a silent core is stopped once it answers, not at the next start: what others do there is lost', async () => {
    const files = wishing({ do: 'stop', isOwn: true })
    cores.put('a', live())
    cores.isSilent = true
    const it = starts('a', files)
    assert.equal(await it.partyOf(), 'mine')
    await advance(60_000)
    cores.isSilent = false
    await advance(20_000)
    assert.equal(doc().state, 'stopped')
    assert.equal(at(files).wish, undefined, 'and the next start has nothing left to do')
    assert.equal(await it.partyOf(), 'mine')
    assert.equal(it.toasts.at(-1), 'Your party is no longer shared: it is on this computer alone.')
    const { length } = cores.asked
    await advance(60_000)
    assert.equal(cores.asked.length, length, 'then nothing more is asked')
  })

  test('a late stop goes on after a write that failed once, of its request and of its own end', async () => {
    for (const failing of ['request.json', 'store.json']) {
      cores = createCores('a', 'b')
      const files = wishing({ do: 'stop', isOwn: true })
      cores.put('a', live())
      cores.isSilent = true
      const it = starts('a', files)
      assert.equal(await it.partyOf(), 'mine')
      const { write } = it.io
      it.io.write = async (path, ...rest) => {
        if (!path.endsWith(failing)) return write(path, ...rest)
        it.io.write = write
        throw new Error('The file changed outside Herdr')
      }
      cores.isSilent = false
      await advance(60_000)
      assert.equal(it.io.write, write, `${failing} failed once`)
      assert.deepEqual([doc().state, at(files).wish], ['stopped', undefined], failing)
      assert.equal(it.toasts.filter(text => /no longer shared/.test(text)).length, 1, 'said once')
    }
  })

  test('a late stop outlives a request that never ends, and asks no more where the answer would be the same', async () => {
    const files = wishing({ do: 'stop', isOwn: true })
    cores.put('a', live())
    cores.isSilent = true
    const it = starts('a', files)
    assert.equal(await it.partyOf(), 'mine')
    const { exec } = it.io
    it.io.exec = () => {
      it.io.exec = exec
      return new Promise(() => {})
    }
    cores.isSilent = false
    await advance(60_000)
    assert.equal(doc().state, 'stopped')

    const newer = wishing({ do: 'stop', isOwn: true })
    cores.put('a', { ...live(), format: FORMAT + 1 })
    cores.isSilent = true
    assert.equal(await starts('a', newer).partyOf(), 'mine')
    cores.isSilent = false
    await advance(60_000)
    const { length } = cores.asked
    await advance(600_000)
    assert.deepEqual([cores.asked.length, doc().state], [length, 'live'])
  })

  test("its own party goes on, and the stop waits, when the core won't stop the document found later", async () => {
    const own = eevee({ spent: 3 })
    const files = wishing({ do: 'stop', isOwn: true, isPlayed: true }, own)
    const was = at(files)
    cores.put('a', live())
    const it = starts('a', files)
    const { exec } = it.io
    const refusal = { code: 0, stdout: '{"error":{"data":{"kind":"invalid_params"}}}' }
    it.io.exec = async (...call) =>
      call[0] === 'sh' && files.get('/data/request.json')?.includes('doc.set') ? refusal : exec(...call)
    assert.equal(await it.partyOf(), 'mine')
    assert.match(it.toasts.join(), /^Nothing was changed/)
    assert.deepEqual([at(files), doc().state], [was, 'live'])
    assert.equal(await starts('a', files).partyOf(), 'mine')
    assert.deepEqual([at(files).save.spent, at(files).wish, doc().state], [3, undefined, 'stopped'])
  })

  test('a share taken back that landed after all, and was played on elsewhere, comes home with that', async () => {
    const files = wishing({ do: 'share' })
    cores.dropNext = 'after'
    await assert.rejects((await starts('a', files).home()).keeper!.load(), { kind: 'silent' })
    put({ ...store(), save: { ...saved(), spent: 7 } })
    files.set(FILE, JSON.stringify({ ...at(files), wish: { do: 'stop', isOwn: true } }))
    assert.deepEqual(await starts('a', files).home(), FILED)
    assert.deepEqual([at(files).save.spent, at(files).wish, doc().state], [7, undefined, 'stopped'])
  })

  test('a share that lands while the window that takes it back is open comes home with what was played since', async () => {
    const files = wishing({ do: 'share' })
    const { core, io } = machine('a', undefined, files)
    const wish = async (it: Wish) => void files.set(FILE, JSON.stringify({ ...at(files), wish: it }))
    const [page] = sharePages('stop', { core: () => core, wish, restart() {} })
    const plan = await page!.look(io)
    assert.match(plan.notes.join(), /Yes takes it back/)
    const { store: played } = createHost(io, (await starts('a', files).home()).keeper)
    const { save } = { save: await answered(played.get({ key: 'save' })) }
    await answered(played.set({ key: 'save', value: { ...save, spent: 7 } }))
    await page!.apply(io, plan, async () => true)
    assert.deepEqual(await starts('a', files).home(), FILED)
    assert.deepEqual([at(files).save.spent, at(files).wish, doc().state], [7, undefined, 'stopped'])
  })

  test("its own party isn't played before store.json says so", async () => {
    const files = wishing({ do: 'stop', isOwn: true })
    cores.isSilent = true
    const it = starts('a', files)
    const { write } = it.io
    it.io.write = async (path, ...rest) => (path === FILE ? assert.fail('closed') : write(path, ...rest))
    await assert.rejects((await it.home()).keeper!.load(), { kind: 'silent' })
    assert.equal(await starts('a', files).partyOf(), 'mine')
    assert.equal(at(files).wish.isPlayed, true)
  })

  test('a wish made while a start is under way is kept for the next one', async () => {
    const files = wishing({ do: 'share' })
    cores.beforeSet = async () => void files.set(FILE, JSON.stringify({ ...at(files), wish: { do: 'stop' } }))
    await starts('a', files).home()
    assert.deepEqual([at(files).wish, at(files).shared, doc().state], [{ do: 'stop' }, 'here', 'live'])
    cores.beforeSet = async () => {}
    assert.equal(await starts('a', files).partyOf(), 'mine')
    assert.deepEqual([at(files).wish, doc().state], [undefined, 'stopped'])
  })

  // Shared, and played on since: `spent`.
  const shared = () => {
    cores.put('a', live({ ...start(), save: { ...start().save, spent: 1 } }))
    return filesOf({ ...eevee(), save: { ...eevee().save, version: 1000 }, shared: 'here', wish: { do: 'stop' } })
  }

  test('stops sharing: the party as it is now, in the file', async () => {
    const files = shared()
    assert.deepEqual(await starts('a', files).home(), FILED)
    assert.equal(doc().state, 'stopped')
    const { save, ...rest } = start()
    assert.deepEqual(at(files), {
      hooks: { offset: 3 },
      ...rest,
      save: { ...JSON.parse(JSON.stringify(save)), spent: 1, size: 'small' },
    })
  })

  test('ended at any step of stopping, the next one has the whole party, and what was played meanwhile', () =>
    endedAnywhere(shared, async files => {
      const isOver = doc().state === 'stopped'
      if (!isOver) put({ ...store(), save: { ...saved(), spent: 2 } })
      const it = starts('a', files)
      assert.equal(await it.partyOf(), 'p')
      assert.deepEqual([at(files).save.spent, doc().state], [isOver ? 1 : 2, 'stopped'])
      assert.deepEqual([at(files).shared, at(files).wish, at(files).save.version], [undefined, undefined, SAVE_VERSION])
      assert.ok(!it.toasts.join().includes("can't be read"))
    }))

  test("back from another's party with a silent core, an own share that had landed unseen never takes the place of what is played now", async () => {
    const own = { ...eevee(), shared: { id: 'a', name: 'Mac a' }, wish: { do: 'stop' } }
    const files = filesOf(own)
    cores.put('b', live())
    cores.isSilent = true
    const it = starts('b', files)
    assert.equal(await it.partyOf(), 'mine')
    files.set(FILE, JSON.stringify({ ...at(files), save: { ...at(files).save, spent: 3 } }))
    cores.isSilent = false
    await advance(20_000)
    assert.equal(doc('b').state, 'stopped')
    assert.equal(await starts('b', files).partyOf(), 'mine')
    assert.deepEqual([at(files).save.spent, at(files).shared], [3, undefined])
  })

  test("back from another's party, Herdr closed before it answered: the next start still plays what was played since", async () => {
    const files = filesOf({ ...eevee(), shared: { id: 'a', name: 'Mac a' }, wish: { do: 'stop' } })
    cores.put('b', live())
    cores.isSilent = true
    assert.equal(await starts('b', files).partyOf(), 'mine')
    // Its waits end with it.
    waits = []
    files.set(FILE, JSON.stringify({ ...at(files), save: { ...at(files).save, spent: 3 } }))
    cores.isSilent = false
    assert.equal(await starts('b', files).partyOf(), 'mine')
    assert.deepEqual([doc('b').state, at(files).save.spent, at(files).shared], ['stopped', 3, undefined])
  })

  test('of two starts at once that both stop sharing, the slower one finds it done', async () => {
    const files = shared()
    const [slow, fast] = [starts('a', files), starts('a', files)]
    let go = () => {}
    const { exec } = slow.io
    let n = 0
    // After its second look: the party it is about to bring home.
    slow.io.exec = async (...call) => {
      if (++n < 2) return exec(...call)
      slow.io.exec = exec
      const answer = await exec(...call)
      await new Promise<void>(resolve => (go = resolve))
      return answer
    }
    const late = findHome(slow.io, () => {})
    await settle()
    assert.equal(await fast.partyOf(), 'p')
    go()
    assert.equal(await idsOf(await answered(late), slow.io), 'p')
    assert.deepEqual([at(files).shared, at(files).save.version, doc().state], [undefined, SAVE_VERSION, 'stopped'])
  })

  test('of two starts at once, the slower one stops nothing once the other has given up on it and shares on', async () => {
    const files = shared()
    const [slow, fast] = [starts('a', files), starts('a', files)]
    let go = () => {}
    const { exec } = slow.io
    slow.io.exec = async (...call) => {
      slow.io.exec = exec
      const answer = await exec(...call)
      await new Promise<void>(resolve => (go = resolve))
      return answer
    }
    const late = findHome(slow.io, () => {})
    await settle()
    const { write } = fast.io
    fast.io.write = async (path, ...rest) => {
      if (path !== FILE) return write(path, ...rest)
      fast.io.write = write
      throw new Error('No space left on device')
    }
    assert.equal(await fast.partyOf(), 'p')
    assert.deepEqual([at(files).shared, at(files).wish, doc().state], ['here', undefined, 'live'])
    go()
    await answered(late)
    assert.deepEqual([at(files).shared, doc().state], ['here', 'live'])
  })

  test('a machine that plays on while it stops loses nothing', async () => {
    const files = shared()
    let spent = 1
    cores.beforeSet = async () => {
      if (spent < 4) put({ ...store(), save: { ...saved(), spent: ++spent } })
    }
    await starts('a', files).home()
    assert.deepEqual([at(files).save.spent, doc().state], [4, 'stopped'])
  })

  test('stops with no answer: waits and changes nothing, but for a store.json that is whole', async () => {
    const files = shared()
    cores.isSilent = true
    const home = await starts('a', files).home()
    await assert.rejects(home.keeper!.load(), { kind: 'silent' })
    assert.deepEqual(at(files).wish, { do: 'stop' })
    cores.isSilent = false
    cores.dropNext = 'after'
    await starts('a', files).home()
    assert.equal(await starts('a', files).partyOf(), 'p')
  })

  test('a shared party that is gone or damaged: it waits for the person; stopped, its own comes back, and it says so', async () => {
    for (const [value, kind] of [
      [null, 'gone'],
      [{ ...live(), state: 'stopped' }, 'gone'],
      [{ ...live(), store: '{"sa' }, 'damaged'],
    ] as const) {
      const files = shared()
      cores.put('a', value)
      const { wish, ...rest } = at(files)
      files.set(FILE, JSON.stringify(rest))
      const home = await starts('a', files).home()
      await assert.rejects(home.keeper!.load(true), { kind })
      assert.deepEqual(at(files), rest)
      files.set(FILE, JSON.stringify({ ...rest, wish }))
      const it = starts('a', files)
      assert.equal(await it.partyOf(), 'mine')
      assert.match(it.toasts.join(), /can't be read any more/)
      assert.deepEqual(at(files), JSON.parse(JSON.stringify(eevee())))
      if (value) assert.deepEqual(doc(), { ...value, state: 'stopped' })
    }
  })

  test('one of a newer mod is left alone, shared, used or stopped', async () => {
    for (const wish of [undefined, { do: 'share' }, { do: 'stop' }]) {
      cores.put('a', { ...live(), format: FORMAT + 1 })
      const { version } = cores.get('a')
      const home = await starts('a', filesOf({ ...eevee(), shared: 'here', wish })).home()
      await assert.rejects(home.keeper!.load(), { kind: 'too-new' })
      assert.equal(cores.get('a').version, version)
    }
  })
})

describe("another machine's party", () => {
  const using = () => filesOf({ ...eevee(), shared: { id: 'a', name: 'Mac a' } })

  test('is used from the next start on, and its own stays', async () => {
    const files = wishing({ do: 'use', id: 'a', name: 'Mac a' })
    const { home, io, toasts } = starts('b', files)
    const found = await home()
    assert.deepEqual([found.on, found.name], ['a', 'Mac a'])
    assert.deepEqual(toasts, ['This computer now plays with the party on Mac a.'])
    assert.equal(await idsOf(found, io), 'p')
    assert.deepEqual(at(files), { ...JSON.parse(JSON.stringify(eevee())), shared: { id: 'a', name: 'Mac a' } })
    // One copy at the start and one an hour, and the copy of its own stays one of its own.
    const copy = () => JSON.parse(files.get('/data/shared.json.last')!).save.spent
    assert.equal(copy(), undefined)
    put({ ...store(), save: { ...saved(), spent: 5 } })
    now += HOUR / 2
    await found.keeper!.load()
    await settle()
    assert.equal(copy(), undefined)
    now += HOUR / 2
    await found.keeper!.load()
    await settle()
    assert.equal(copy(), 5)
    const host = createHost(io, found.keeper)
    await host.store.set({ key: 'hooks', value: { offset: 4 } })
    const { save, shared } = JSON.parse(files.get(`${FILE}.last`)!)
    assert.deepEqual([save.party[0].id, shared.id], ['mine', 'a'])
  })

  test("is still the one played after a damaged save that can't be put right at first", async () => {
    const files = new Map([
      [FILE, ''],
      [`${FILE}.last`, JSON.stringify({ ...eevee(), shared: { id: 'a', name: 'Mac a' } })],
    ])
    const { home, io } = starts('b', files)
    const { write } = io
    io.write = (path, ...rest) => (path === FILE ? Promise.reject(new Error('No space left')) : write(path, ...rest))
    await assert.rejects(home(), /No space left/)
    io.write = write
    now += 1000
    assert.equal((await home()).on, 'a')
  })

  test('is copied without what stays with each machine, but for what the hooks told this one', async () => {
    for (const hooks of [{ offset: 3 }, undefined]) {
      cores.put('a', live({ ...start(), wish: { do: 'stop' }, shared: 'here', hooks: { offset: 99 }, imported: 1 }))
      const files = filesOf({ ...at(using()), hooks })
      await (await starts('b', files).home()).keeper!.load()
      await settle()
      const copy = JSON.parse(files.get('/data/shared.json.last')!)
      assert.deepEqual(copy, JSON.parse(JSON.stringify({ ...start(), hooks, imported: true })))
    }
  })

  test('is named as Herdr names it now, and by the name kept once it is unknown', async () => {
    const files = using()
    cores.names.a = 'den'
    assert.equal((await starts('b', files).home()).name, 'den')
    cores.forgotten = ['a']
    const home = await starts('b', files).home()
    assert.equal(home.name, 'den')
    await assert.rejects(home.keeper!.load(), { kind: 'machine_unknown' })
  })

  test('is not used any more: its own comes back, and it is out of the writers', async () => {
    const files = filesOf({ ...at(using()), wish: { do: 'stop' } })
    cores.put('a', { ...live(), writers: { a: '1', b: '2' } })
    const { home, toasts } = starts('b', files)
    assert.deepEqual([await home(), toasts], [FILED, ["This computer's own party is back."]])
    assert.deepEqual(at(files), JSON.parse(JSON.stringify(eevee())))
    assert.deepEqual(doc(), { ...live(), writers: { a: '1' }, left: { b: now }, store: doc().store })
  })

  test('is out of the writers though that Mac played on as this one left, or it would never pay its agents', async () => {
    const files = filesOf({ ...at(using()), wish: { do: 'stop' } })
    cores.put('a', { ...live(), writers: { a: '1', b: '2' } })
    cores.beforeSet = async () => {
      cores.beforeSet = async () => {}
      cores.put('a', { ...doc(), writers: { a: '3', b: '2' } })
    }
    await starts('b', files).home()
    assert.deepEqual(doc().writers, { a: '3' })
  })

  test('a Mac with no party of its own still has its first starter to choose after it', async () => {
    const own = { together: { at: 0, ms: {} } }
    const b = await player('b', { ...own, shared: { id: 'a', name: 'Mac a' } })
    await b.run('buy fire stone')
    await b.run('size small')
    const files = filesOf({ ...b.file(), wish: { do: 'stop' } })
    const { home, io } = starts('b', files)
    assert.deepEqual(await home(), FILED)
    const { register } = await import(`../../src/game/register.ts?test=${++copies}`)
    const engine = createEngine(register, createHost(io))
    await answered(engine.call('session.start', { surface: 'terminal', isInteractive: true }))
    await answered(engine.call('command.run', { command: 'pokemon', args: 'choose squirtle', presentation: {} }))
    const { save } = at(files)
    assert.deepEqual([save.size, save.party.map((m: any) => m.species)], ['small', ['squirtle']])
  })

  test("is let go of though it can't be reached, or no core answers", async () => {
    for (const how of ['isDown', 'isSilent'] as const) {
      cores[how] = true
      const files = filesOf({ ...at(using()), wish: { do: 'stop' } })
      const from = now
      assert.deepEqual(await starts('b', files).home(), FILED)
      assert.ok(now - from <= 11_000)
      assert.equal(at(files).shared, undefined)
    }
  })

  test('can be away while what is of this machine is read and written, without asking for it', async () => {
    const files = using()
    const { home, io } = starts('b', files)
    const { store } = createHost(io, { ...(await home()).keeper!, local: fileKeeper(io, false) })
    cores.isDown = true
    now += 6000
    await assert.rejects(store.get({ key: 'save' }), { kind: 'unavailable' })
    const asked = cores.asked.length
    await store.get({ key: 'hooks' })
    await store.set({ key: 'hooks', value: { offset: 9 } })
    await store.set({ key: 'wish', value: { do: 'stop' } })
    assert.deepEqual([at(files).hooks, at(files).wish, cores.asked.length], [{ offset: 9 }, { do: 'stop' }, asked])
  })
})

describe('who pays for an agent', () => {
  const here = { address: 't1', isLocal: true }
  const on = (id: string) => ({ address: `Mac ${id}/t1`, isLocal: false })
  const leaving = () => filesOf({ ...eevee(), shared: { id: 'a', name: 'Mac a' }, wish: { do: 'stop' } })
  const using = () => filesOf({ ...eevee(), shared: { id: 'a', name: 'Mac a' } })
  const main = async () => (await starts('a', filesOf()).home()).keeper!
  const pays = async (keeper: Home['keeper'], agent: typeof here, startedAt = now) =>
    answered(Promise.resolve(keeper!.pays!(agent, startedAt)))

  test("another Mac's party: the agents here alone", async () => {
    const { keeper } = await starts('b', using()).home()
    await keeper!.load()
    const asked = cores.asked.length
    assert.deepEqual([keeper!.pays!(here, now), keeper!.pays!(on('a'), now)], [true, false])
    assert.equal(cores.asked.length, asked)
  })

  test("this Mac's, shared: the agents here, and those of Macs that don't play it, by the names they have now", async () => {
    cores = createCores('a', 'b', 'c')
    cores.put('a', { ...live(), writers: { b: '1' } })
    const keeper = await main()
    assert.equal(keeper.pays!(here, now), true)
    assert.deepEqual([await pays(keeper, on('b')), await pays(keeper, on('c'))], [false, true])
    cores.names = { b: 'Mac c', c: 'Mac b' }
    assert.deepEqual([await pays(keeper, on('b')), await pays(keeper, on('c'))], [true, false])
    // One that has just come, whatever the last read says.
    await keeper.load(true)
    put(store(), { writers: { b: '1', c: '1' } })
    assert.equal(await pays(keeper, on('b')), false)
  })

  test("what can't be learned is not paid", async () => {
    const keeper = await main()
    assert.equal(await pays(keeper, on('b')), true)
    assert.equal(await pays(keeper, on('x')), false, 'a machine Herdr does not list')
    cores.isSilent = true
    assert.equal(await pays(keeper, on('b')), false)
    cores.isSilent = false
    for (const value of [null, { ...live(), state: 'stopped' }, { ...live(), writers: undefined }]) {
      cores.put('a', value)
      assert.equal(await pays(keeper, on('b')), false)
    }
  })

  test('a Mac that starts to play is in the writers before its party is there, whoever writes meanwhile', async () => {
    for (const drop of [null, 'before', 'after'] as const) {
      cores.put('a', live())
      cores.dropNext = drop
      let others = 0
      cores.beforeSet = async () => {
        if (others < 2) put({ ...store(), save: { ...saved(), spent: ++others } })
      }
      const { keeper } = await starts('b', using()).home()
      const { store: mine } = await answered(keeper!.load(true))
      assert.deepEqual([Object.keys(doc().writers), saved().spent], [['b'], 2], `${drop}`)
      assert.equal((mine as any).save.spent, 2)
      const { version } = cores.get('a')
      await answered((await starts('b', using()).home()).keeper!.load(true))
      assert.equal(cores.get('a').version, version, 'once')
    }
  })

  test("one that can't be put there doesn't play", async () => {
    cores.beforeSet = async () => void cores.put('a', doc())
    const { keeper } = await starts('b', using()).home()
    await assert.rejects(answered(keeper!.load(true)), { kind: 'silent' })
  })

  test('a turn that had begun before b stopped is never paid by a, however late a sees its end', async () => {
    cores.put('a', { ...live(), writers: { b: '1' } })
    const a = await main()
    const startedAt = now
    now += HOUR
    await starts('b', leaving()).home()
    assert.deepEqual(doc().writers, {})
    assert.equal(await pays(a, on('b'), startedAt), false)
    now += 1000
    assert.equal(await pays(a, on('b')), true, 'the next one')
  })

  test('sharing anew forgets who played it: one that is still there joins at its next read, one that went back does not', async () => {
    const { keeper } = await starts('b', using()).home()
    await keeper!.load(true)
    const again = async () => {
      await starts('a', filesOf({ ...eevee(), wish: { do: 'stop' } })).home()
      await starts('a', wishing({ do: 'share' })).home()
      assert.deepEqual([doc().state, doc().writers], ['live', {}])
    }
    await again()
    now += 6000
    await answered(keeper!.load())
    assert.deepEqual(Object.keys(doc().writers), ['b'])
    // Let go of while this one can't be reached.
    cores.isDown = true
    await starts('b', leaving()).home()
    cores.isDown = false
    assert.equal(await pays(await main(), on('b')), false)
    await again()
    assert.equal(await pays(await main(), on('b')), true)
  })
})

test('each reason to wait has its own words', () => {
  const said = (kind: Away['kind'], name: string | null = 'den') => noticeOf(new Away(kind), name)
  for (const kind of ['silent', 'unavailable'] as const)
    assert.equal(
      said(kind),
      "Waiting for den. Your Pokémon are safe there, and what your agents earn is kept. To play with this computer's own: “Pokemon: stop sharing”.",
    )
  assert.equal(said('gone'), "den no longer shares a party. To play with this computer's own: “Pokemon: stop sharing”.")
  assert.equal(said('machine_unknown'), "Herdr doesn't know den any more. Add it again, or “Pokemon: stop sharing”.")
  assert.equal(said('needs_login'), 'den needs a login. In a terminal: hc machine login den')
  assert.equal(said('needs_update'), 'Update Herdr on den and here.')
  assert.equal(said('too-new'), 'Update the mod on this computer.')
  assert.equal(
    said('damaged'),
    "The party on den can't be read. Nothing there was changed. To play with this computer's own: “Pokemon: stop sharing”.",
  )
  assert.equal(said('damaged', null), "The party on this computer can't be read. Nothing there was changed.")
  assert.equal(said('needs_update', null), 'Update Herdr on this computer.')
  assert.equal(
    said('gone', null),
    'The shared party on this computer is gone. To go back to your own: “Pokemon: stop sharing”.',
  )
})

describe("the palette's three", () => {
  function dialog(how: Wish['do'], own?: Store, id = 'b') {
    const it = machine(id, own)
    const did: unknown[] = []
    const pages = sharePages(how, {
      core: () => it.core,
      wish: async wish => void did.push(wish),
      restart: () => void did.push('restart'),
    })
    return {
      pages,
      did,
      look: (i = 0) => answered(pages[i]!.look(it.io)),
      yes: (i = 0) => pages[i]!.apply(it.io, {} as any, async () => true),
    }
  }

  test('share shows the party, and a yes leaves a wish, then restarts', async () => {
    const { pages, did, look, yes } = dialog('share', eevee())
    const plan = await look()
    assert.equal(plan.refusal, undefined)
    assert.equal(plan.entries, 'This computer · Eevee')
    assert.match(plan.notes.join(), /restarts Herdr.*keep running/)
    assert.deepEqual([pages.length, did], [1, []])
    assert.match(await yes(), /^Herdr restarts now.*open it again: the change happens then\.$/)
    assert.deepEqual(did, [{ do: 'share' }, 'restart'])
  })

  test('a party that is too long for a line has its name, its Pokémon and its box on their own', async () => {
    const party = Array.from({ length: 3 }, (_, i) => member('eevee', { id: `${i}`, nickname: `Twelveletts${i}` }))
    const own = eevee({ party, box: [member('eevee', { id: 'z' })] })
    const three = 'Twelveletts0, Twelveletts1, Twelveletts2'
    assert.equal((await dialog('share', own).look()).entries, `This computer · ${three} · 1 in the box`)
    cores.names.a = 'the MacBook in the living room'
    cores.put('a', live(own))
    const theirs = async () => (await dialog('use', eevee()).look()).entries
    assert.equal(await theirs(), `${cores.names.a}\n${three}\n1 in the box`)
    const forms = party.map(m => ({ ...m, nickname: undefined, species: 'squawkabilly', form: 'yellow-plumage' }))
    cores.put('a', live(eevee({ party: forms })))
    const each = 'Squawkabilly (Yellow Plumage)'
    assert.equal(await theirs(), `${cores.names.a}\n${each},\n${each},\n${each}`)
  })

  test("without an answer of this Mac's core no share is offered, and a wish that waits is taken back", async () => {
    cores.isSilent = true
    for (const how of ['share', 'use'] as const)
      assert.equal((await dialog(how, eevee()).look()).refusal, "Herdr didn't answer. Close this and try again.")
    const { look, yes, did } = dialog('stop', { ...eevee(), wish: { do: 'share' } })
    const plan = await look()
    assert.deepEqual([plan.refusal, plan.entries], [undefined, 'This computer · Eevee'])
    await yes()
    assert.deepEqual(did, [{ do: 'stop', isOwn: true }, 'restart'])
    const left = { ...eevee(), wish: { do: 'stop', isOwn: true } }
    for (const how of ['share', 'use'] as const)
      assert.match((await dialog(how, left).look()).refusal!, /^Herdr hasn't/)
    assert.match((await dialog('stop', left).look()).refusal!, /^Nothing is shared/)
  })

  test('a yes that Herdr cut off before the restart leaves nothing for the next start, so that its No is one', async () => {
    cores.put('a', live())
    const waiting = { do: 'share' }
    const cases: [Wish['do'], Store, unknown][] = [
      ['share', eevee(), null],
      ['use', eevee(), null],
      ['stop', { ...eevee(), shared: { id: 'a', name: 'Mac a' } }, null],
      // Its yes takes back what waits: a No leaves that waiting.
      ['stop', { ...eevee(), wish: waiting }, waiting],
    ]
    for (const [how, own, left] of cases) {
      const files = filesOf(own)
      const it = machine('b', own, files)
      const now = () => at(files)
      const pages = sharePages(how, {
        core: () => it.core,
        wish: async wish => void files.set(FILE, JSON.stringify({ ...now(), wish })),
        // As cut off: the wish is kept, and the rest never comes.
        restart() {
          throw new Error('cut off')
        },
      })
      await answered(pages[0]!.look(it.io))
      const asked = JSON.stringify(now())
      await answered(pages[0]!.look(it.io))
      assert.equal(JSON.stringify(now()), asked, 'a look alone changes nothing')
      await assert.rejects(
        pages[0]!.apply(it.io, {} as any, async () => true),
        /cut off/,
      )
      assert.equal(now().wish.do, how)
      assert.equal((await answered(pages[0]!.look(it.io))).refusal, undefined)
      assert.deepEqual(now().wish, left, how)
    }
    // One that waits for Herdr's answer since an earlier yes is not this dialog's.
    const it = machine('b', { ...eevee(), shared: 'here', wish: { do: 'stop' } })
    const wish = async () => assert.fail('taken back')
    await answered(sharePages('stop', { core: () => it.core, wish, restart() {} })[0]!.look(it.io))
  })

  test("a yes that can't be taken back is told as kept", async () => {
    const it = machine('b', eevee())
    let isFull = false
    const wish = async () => {
      if (isFull) throw new Error('ENOSPC')
      isFull = true
    }
    const [page] = sharePages('share', { core: () => it.core, wish, restart() {} })
    await page!.apply(it.io, {} as any, async () => true)
    assert.match((await answered(page!.look(it.io))).refusal!, /^Your yes is kept.*when Herdr is opened again/)
  })

  test("a Mac that can't be reached is named, also beside others that share", async () => {
    const gone = "Can't reach den just now. Check that it is on and connected (Settings → Machines), then try again."
    cores = createCores('a', 'b', 'c')
    cores.names = { a: 'den', c: 'attic' }
    cores.isDown = true
    const both = (await dialog('use', eevee()).look()).refusal
    const how = ' To share one, choose “Pokemon: share this party” on the computer that has it.'
    assert.equal(both, gone.replace('den', 'den, attic').replace('it is', 'they are') + how)
    cores.isDown = false
    cores.put('c', live())
    const { core } = machine('b')
    const machines = await core.machines()
    // Connected by its name, yet silent.
    const desk = {
      core: () => ({
        ...core,
        machines: async () => machines,
        get: (on: string | null) => (on === 'a' ? Promise.reject(new Away('silent')) : core.get(on)),
      }),
      wish: async () => {},
      restart() {},
    }
    const [page] = sharePages('use', desk)
    const plan = await answered(page!.look(machine('b', eevee()).io))
    assert.equal(plan.entries, 'attic · Pikachu')
    assert.equal(plan.notes.at(-1), gone)
  })

  test('a Mac that needs a login is named so, by its state or its answer, alone or beside others', async () => {
    const login = (name: string) => `${name} needs a login. In a terminal: hc machine login ${name}`
    cores = createCores('a', 'b', 'c', 'd')
    cores.names = { a: 'den', c: 'attic', d: 'loft' }
    const { io, core } = machine('b', eevee())
    const states: Record<string, string> = { a: 'needs_login', c: 'connected', d: 'connected' }
    const look = () => {
      const [page] = sharePages('use', {
        core: () => ({
          ...core,
          machines: async () => (await core.machines()).map(m => ({ ...m, state: states[m.id]! })),
          get: on => (on === 'c' ? Promise.reject(new Away('needs_login')) : core.get(on)),
        }),
        wish: async () => {},
        restart() {},
      })
      return answered(page!.look(io))
    }
    assert.equal((await look()).refusal, `${login('den')}\n${login('attic')}`)
    cores.put('d', live())
    const { entries, notes } = await look()
    assert.deepEqual([entries, notes.slice(-2)], ['loft · Pikachu', [login('den'), login('attic')]])
    states.d = 'unavailable'
    assert.match(
      (await look()).refusal!,
      /^Can't reach loft just now\. .* on the computer that has it\.\nden needs a login/,
    )
  })

  test('use has a page for each connected machine with a party', async () => {
    cores = createCores('a', 'b', 'c', 'd', 'e')
    cores.names = { a: 'den', d: 'attic' }
    cores.put('a', live())
    cores.put('c', { ...live(), state: 'stopped' })
    cores.put('d', { ...live(), format: FORMAT + 1 })
    const { pages, did, look, yes } = dialog('use', eevee())
    const plan = await look()
    assert.deepEqual(
      pages.map(p => p.name),
      ['den', 'attic'],
    )
    assert.equal(plan.entries, 'den · Pikachu')
    assert.match(plan.notes.join(), /own party stays as it is, and comes back/)
    assert.equal((await look(1)).refusal, 'Update the mod on this computer.')
    await yes()
    assert.deepEqual(did, [{ do: 'use', id: 'a', name: 'den' }, 'restart'])
  })

  test('stop shows the party that is there after it', async () => {
    const here = { ...eevee(), shared: 'here' }
    assert.match((await dialog('stop', here, 'a').look()).entries, /Pikachu/)
    cores.put('a', null)
    const gone = await dialog('stop', here, 'a').look()
    assert.match(gone.entries, /Eevee/)
    assert.match(gone.notes.join(), /shared\.json\.last/)
    const theirs = await dialog('stop', { ...eevee(), shared: { id: 'a', name: 'den' } }).look()
    assert.match(theirs.entries, /Eevee/)
    assert.match(theirs.notes.join(), /party on den stays there/)
    const { pages, look } = dialog('stop', { ...eevee(), shared: { id: 'a', name: 'den' } })
    await look()
    assert.deepEqual([pages[0]!.title, pages[0]!.verb], ["Go back to this computer's own party", 'go back to it'])
  })

  test('each is refused where it means nothing', async () => {
    const [here, there] = [
      { ...eevee(), shared: 'here' },
      { ...eevee(), shared: { id: 'a', name: 'den' } },
    ]
    const refusal = async (how: Wish['do'], own?: Store) => (await dialog(how, own).look()).refusal ?? ''
    assert.match(await refusal('share', here), /shared already/)
    assert.match(await refusal('share', there), /party on den.*stop sharing” first/)
    assert.match(await refusal('share'), /no party on this computer/)
    assert.match(await refusal('use', here), /shares its own/)
    assert.match(await refusal('use', there), /party on den/)
    cores = createCores('a', 'b')
    assert.equal(
      await refusal('use', eevee()),
      'No connected computer shares a party. On the computer that has the party, choose “Pokemon: share this party”. Then add that computer here in Settings → Machines and try again.',
    )
    assert.match(await refusal('stop', eevee()), /^Nothing is shared/)
  })
})

describe('what the windows ask for', () => {
  // As if it were found not to evolve: the windows go by the mod's table.
  const eevee = (id: string, more = {}) => member('eevee', { id, gender: 'male', next: [], ...more })
  const fill = (more: object = {}) =>
    cores.put(
      'a',
      live({
        ...start(),
        save: {
          ...start().save,
          party: [member('pikachu', { id: 'p', ...plain }), eevee('q')],
          box: [eevee('x'), eevee('y', { heldItem: 'lucky-egg' }), eevee('z')],
          bag: { 'water-stone': 2, 'rare-candy': 2, 'soothe-bell': 1 },
          dex: Object.fromEntries(speciesIn(TRAVEL_REGIONS[0]!).map(n => [n, { seen: 1, shiny: 0, first: 1 }])),
          earned: 400_000,
          ...more,
        },
      }),
    )
  const ids = () => [saved().party, saved().box ?? []].map(list => list.map((m: any) => m.id).join(''))
  const vaporeon = { number: 134, form: 'regular' }
  const evolve = { do: 'evolve', id: 'q', into: vaporeon, item: 'water-stone', as: 'eevee|regular' } as const
  // As the desk shows it.
  const release = (id: string, place: 'party' | 'box', of: any = { species: 'eevee', form: 'regular' }) =>
    ({ do: 'release', id, as: `${of.species}|${of.form}`, name: callOf(of), place }) as const
  const swap = (out: string, into: string) => ({ do: 'swap', out, in: into }) as const
  const johto = { journey: { current: 'kanto', tickets: ['johto'], starters: {} } }
  const undecided = { journey: { current: 'kanto', tickets: [], starters: {}, isUndecided: true } }
  // Each action, what to look at, what is there once it is made, and what the save has that it needs.
  const ACTS: [string, Act, () => unknown, unknown, object?][] = [
    ['swap', swap('p', 'x'), ids, ['xq', 'pyz']],
    ['to the box', { do: 'move', id: 'q', to: 'box' }, ids, ['p', 'xyzq']],
    ['to the party', { do: 'move', id: 'y', to: 'party' }, ids, ['pqy', 'xz']],
    ['lead', { do: 'move', id: 'q', to: 'party', at: 0 }, ids, ['qp', 'xyz']],
    ['name', { do: 'name', id: 'x', name: 'Volt' }, () => saved().box[0].nickname, 'Volt'],
    [
      'give',
      { do: 'give', id: 'p', item: 'soothe-bell' },
      () => [saved().party[0].heldItem, saved().bag['soothe-bell']],
      ['soothe-bell', undefined],
    ],
    ['take', { do: 'take', id: 'y' }, () => [saved().box[1].heldItem, saved().bag['lucky-egg']], [undefined, 1]],
    [
      'candy',
      { do: 'candy', id: 'p', level: 21 },
      () => [saved().party[0].xp, saved().bag['rare-candy']],
      [xpForLevel(21), 1],
    ],
    [
      'evolve',
      evolve,
      () => [saved().party[1].species, saved().bag['water-stone'], saved().dex.vaporeon.caught],
      ['vaporeon', 1, 1],
    ],
    ['release', release('y', 'box'), () => [ids(), saved().bag['lucky-egg']], [['pq', 'xz'], 1]],
    ['buy', { do: 'buy', id: 'fire-stone', qty: 3 }, () => [saved().bag['fire-stone'], saved().spent], [3, 9000]],
    [
      'buy a ticket',
      { do: 'buy', id: 'ticket-johto', qty: 1 },
      () => [saved().journey.tickets, saved().spent],
      [['johto'], 150_000],
    ],
    [
      'sail',
      { do: 'sail', to: 'johto' },
      () => saved().journey,
      { current: 'johto', tickets: ['johto'], starters: { johto: 'due' } },
      johto,
    ],
    [
      'partner',
      { do: 'partner', region: 'kanto', species: 'charmander' },
      () => [saved().party.length, saved().party[2]?.species, saved().dex.charmander.caught],
      [3, 'charmander', 1],
      { journey: newJourney() },
    ],
    ['keep', { do: 'keep' }, () => [ids(), saved().journey.isUndecided], [['pq', 'xyz'], undefined], undecided],
    ['fresh', { do: 'fresh' }, () => [ids(), saved().earned], [['', ''], undefined], undecided],
  ]
  // From the first write on, `calls` calls get no answer; the first write lands when `isLanded`. Returns what ends it.
  function silence(b: { io: Io }, calls: number, isLanded: boolean) {
    const { exec } = b.io
    let isFirst = true
    b.io.exec = async (cmd, args, opts) => {
      const text = args[4] && (await b.io.read(args[4]))
      if (!text || (isFirst && !text.includes('doc.set')) || calls <= 0) return exec(cmd, args, opts)
      calls--
      if (isFirst && isLanded) await exec(cmd, args, opts)
      isFirst = false
      throw new Error('timed out')
    }
    return () => void (calls = 0)
  }

  for (const [name, act, look, wanted, more] of ACTS) {
    test(`${name}: pressed twice it is made once, and asked for again it changes nothing`, async () => {
      fill(more)
      const b = await player('b')
      const [first, second] = await Promise.all([b.act(act), b.act(act)])
      assert.deepEqual([first.isDone, second.isDone, first.isUnsure], [true, false, undefined], first.text)
      assert.match(second.text, /still being saved/)
      assert.deepEqual(look(), wanted)
      // Of this one only the person knows whether more is meant.
      if (name === 'buy') return
      const again = await b.act(act)
      assert.equal(again.isDone, name === 'name', again.text)
      assert.deepEqual(look(), wanted)
    })
    for (const drop of ['before', 'after'] as const)
      test(`${name}: its answer lost ${drop} it landed, it is made once and told as made`, async () => {
        fill(more)
        const b = await player('b')
        cores.dropNext = drop
        const said = await b.act(act)
        assert.equal(cores.dropNext, null)
        assert.deepEqual([said.isDone, said.isUnsure], [true, undefined], said.text)
        assert.deepEqual(look(), wanted)
      })
    test(`${name}: with no answer to any try, it is looked for and told as made`, async () => {
      fill(more)
      const b = await player('b')
      silence(b, 10, true)
      const said = await b.act(act)
      assert.deepEqual([said.isDone, said.isUnsure], [true, undefined], said.text)
      assert.deepEqual(look(), wanted)
    })
    test(`${name}: never landed and never answered, it is not told as made`, async () => {
      fill(more)
      const b = await player('b')
      const before = saved()
      silence(b, 10, false)
      const said = await b.act(act)
      assert.deepEqual([said.isDone, said.isUnsure], [false, true], said.text)
      assert.match(said.text, /^It may have been saved/)
      assert.deepEqual(saved(), before)
    })
    for (const isLanded of [true, false])
      test(`${name}: asked about after no one could tell, it is known for good, and it was ${isLanded ? '' : 'not '}made`, async () => {
        fill(more)
        const b = await player('b')
        const answer = silence(b, Infinity, isLanded)
        const first = await b.act(act, 'one')
        await assert.rejects(b.settle('one'))
        answer()
        assert.deepEqual([first.isDone, first.isUnsure], [false, true], first.text)
        for (let n = 0; n < 2; n++) assert.equal(await b.settle('one'), isLanded)
        if (!isLanded) assert.ok((await b.act(act, 'two')).isDone)
        assert.deepEqual(look(), wanted)
      })
    test(`${name}: with the shared party away nothing is changed, and it says so`, async () => {
      fill(more)
      const b = await player('b')
      const before = saved()
      cores.isDown = true
      await advance(6000)
      const said = await b.act(act)
      assert.deepEqual([said.isDone, said.isUnsure], [false, undefined], said.text)
      assert.match(said.text, /shared party can't be used/)
      assert.deepEqual(saved(), before)
    })
  }

  test('what never landed is not told as made because another computer made the same one', async () => {
    const buy = { do: 'buy', id: 'fire-stone', qty: 3 } as const
    const candy = { do: 'candy', id: 'p', level: 21 } as const
    assert.deepEqual(await sameElsewhere(candy), [false, 'It has changed since: look again. Nothing was done.'])
    assert.deepEqual([saved().party[0].xp, saved().bag['rare-candy']], [xpForLevel(21), 1])
    assert.equal((await sameElsewhere(buy))[0], true)
    assert.deepEqual([saved().bag['fire-stone'], saved().spent], [6, 18_000])
  })
  // What a second press is told, once it is known that the first never landed; the other computer made the same.
  async function sameElsewhere(act: Act) {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    silence(b, 10, false)
    const { exec } = b.io
    let theirs: Promise<Answer> | undefined
    b.io.exec = async (...all) => {
      const text = all[1][4] && (await b.io.read(all[1][4]))
      if (text?.includes('doc.set')) await (theirs ??= a.act(act))
      return exec(...all)
    }
    const said = await b.act(act, 'one')
    assert.ok((await theirs!).isDone)
    assert.deepEqual([said.isDone, said.isUnsure], [false, true], said.text)
    assert.equal(await b.settle('one'), false)
    const { isDone, text } = await b.act(act)
    return [isDone, text]
  }

  test('a picture that never comes holds up no look at the desk', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    b.io.fetch = () => new Promise(() => {})
    await a.run('add caterpie')
    const at = now
    assert.equal((await b.desk()).party.length, 3)
    assert.ok(now - at < 2000, `${now - at} ms`)
  })

  test('a nickname is given with no network and no list of names ever downloaded', async () => {
    fill()
    const b = await player('b', undefined, true)
    assert.ok((await b.act({ do: 'name', id: 'x', name: 'Volt' })).isDone)
    assert.match((await b.act({ do: 'name', id: 'y', name: 'Mew' })).text, /name/)
    assert.equal(await b.run('nickname pikachu Sparky'), 'Pikachu is now called Sparky.')
  })

  test('₽ that another computer just earned pays here, though the save is the same', async () => {
    // Earned before the action, or while its first try is being judged.
    for (const isDuring of [false, true]) {
      fill({ earned: 0, spent: 3000 })
      const [a, b] = [await player('a'), await player('b')]
      // Its last look is new.
      await b.desk()
      const { keys } = b.host.store
      const earn = () => a.earn(300).then(() => advance(10_000))
      if (isDuring)
        b.host.store.keys = async () => {
          b.host.store.keys = keys
          const read = await keys()
          // The first try judges by `read`; what it counts after has more.
          await earn()
          return read
        }
      else await a.earn(300).then(() => advance(100))
      assert.ok((await b.act({ do: 'buy', id: 'fire-stone', qty: 1 })).isDone, `during: ${isDuring}`)
      const poor = await b.act({ do: 'buy', id: 'fire-stone', qty: 1 })
      assert.deepEqual([poor.isDone, saved().spent], [false, 6000])
    }
  })

  test('one renamed, or put in the party or the box elsewhere, is not released on an older question', async () => {
    for (const act of [
      { do: 'name', id: 'x', name: 'Volt' },
      { do: 'move', id: 'x', to: 'party' },
    ] as const) {
      fill()
      const [a, b] = [await player('a'), await player('b')]
      assert.ok((await a.act(act)).isDone)
      const said = await b.act(release('x', 'box'))
      assert.deepEqual([said.isDone, ids().join('').includes('x')], [false, true])
      assert.match(said.text, /^(Volt|Eevee) has changed since\. Look again\.$/)
    }
  })

  test('once it is known that a purchase was made, the same one is a second one', async () => {
    fill()
    const b = await player('b')
    const buy = { do: 'buy', id: 'fire-stone', qty: 1 } as const
    const answer = silence(b, Infinity, true)
    assert.ok((await b.act(buy, 'one')).isUnsure)
    answer()
    assert.equal(await b.settle('one'), true)
    assert.ok((await b.act(buy, 'two')).isDone)
    assert.deepEqual([saved().bag['fire-stone'], saved().spent], [2, 6000])
  })

  test('a change whose answer was lost is known still after a hundred made elsewhere', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    const answer = silence(b, Infinity, true)
    assert.ok((await b.act({ do: 'buy', id: 'fire-stone', qty: 1 }, 'one')).isUnsure)
    for (let n = 0; n < 100; n++) assert.ok((await a.act({ do: 'name', id: 'x', name: `Volt${n}` })).isDone)
    answer()
    assert.equal(await b.settle('one'), true)
  })

  // The mod is loaded again: nothing of the old one goes on but the write it has sent, which gets there at `lands`.
  for (const lands of ['before it is asked about', 'after it', 'never'] as const)
    test(`the mod loaded again in the middle of a change that lands ${lands}: it is made once or not at all, and known`, async () => {
      for (const [name, act, look, wanted, more] of ACTS) {
        fill(more)
        const [a, old] = [await player('a'), await player('b')]
        let land = () => {}
        const isThere = new Promise<void>(resolve => (land = resolve))
        const { exec } = old.io
        let isSent = false
        let landing: Promise<unknown> = Promise.resolve()
        old.io.exec = async (cmd, args, opts) => {
          const isWrite = args[4] && (await old.io.read(args[4]))?.includes('doc.set')
          if (!isWrite && !isSent) return exec(cmd, args, opts)
          const request = isWrite && !isSent && (await old.io.read(args[4]!))
          isSent = true
          if (request)
            landing = isThere.then(() => cores.execOn('b', { read: async () => request })(cmd, args)).catch(() => {})
          return new Promise(() => {})
        }
        void old.engine.call('desk.do', { act, id: 'one' })
        for (let n = 0; n < 200 && !isSent; n++) await advance(10)
        assert.ok(isSent, name)
        const late = async () => (land(), await landing)
        if (lands === 'before it is asked about') await late()
        const before = saved()
        const b = await player('b')
        const isMade = await b.settle('one')
        assert.equal(isMade, lands === 'before it is asked about', name)
        if (lands === 'after it') await late()
        if (isMade) assert.deepEqual(look(), wanted, name)
        else {
          assert.deepEqual({ ...saved(), acts: 0 }, { ...before, acts: 0 }, name)
          assert.ok((await b.act(act, 'two')).isDone, name)
          assert.deepEqual(look(), wanted, name)
        }
        assert.equal((await a.desk()).money, (await b.desk()).money)
      }
    })

  test('one that is there though its write was called refused, as another came right after it, is not made again', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    const { set } = b.host.store
    b.host.store.set = async e => {
      b.host.store.set = set
      await set(e)
      await a.act({ do: 'name', id: 'x', name: 'Volt' })
      throw new Conflict('something else was saved first')
    }
    const said = await b.act({ do: 'buy', id: 'fire-stone', qty: 1 })
    assert.deepEqual([said.isDone, said.text], [true, 'Bought a Fire Stone!'])
    assert.deepEqual([saved().bag['fire-stone'], saved().spent, saved().box[0].nickname], [1, 3000, 'Volt'])
  })

  test('a change whose turn comes only after it was asked about is not made any more', async () => {
    fill()
    const b = await player('b')
    const before = { ...saved(), acts: 0 }
    const [isMade, said] = await Promise.all([b.settle('one'), b.act({ do: 'buy', id: 'fire-stone', qty: 1 }, 'one')])
    assert.deepEqual([isMade, said.isDone, said.text], [false, false, 'It came too late, and was not done.'])
    assert.deepEqual({ ...saved(), acts: 0 }, before)
  })

  test('an undo finds the neighbour again when another computer released others meanwhile', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    const { undo } = await a.act({ do: 'move', id: 'z', to: 'party' })
    await b.act(release('x', 'box'))
    assert.ok((await b.act({ do: 'move', id: 'q', to: 'box' })).isDone)
    assert.ok((await a.act(undo!)).isDone)
    assert.deepEqual(ids(), ['p', 'yzq'])
  })

  test('two computers swap the same boxed one into two slots: one does, the other is told', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    const said = await Promise.all([a.act(swap('p', 'x')), b.act(swap('q', 'x'))])
    assert.deepEqual(said.map(s => s.isDone).sort(), [false, true])
    assert.equal(said.find(s => !s.isDone)!.text, 'That Pokémon is no longer there.')
    assert.deepEqual([...ids().join('')].sort().join(''), 'pqxyz')
  })

  test('a swap and a release of the same one at once: whichever is second sees what the first did', async () => {
    for (const isSwapFirst of [true, false]) {
      fill()
      const [a, b] = [await player('a'), await player('b')]
      const [first, second] = isSwapFirst
        ? [swap('p', 'x'), release('x', 'box')]
        : [release('x', 'box'), swap('p', 'x')]
      cores.beforeSet = async by => {
        if (by !== 'b') return
        cores.beforeSet = async () => {}
        assert.ok((await a.act(first)).isDone)
      }
      const said = await b.act(second)
      if (isSwapFirst)
        assert.deepEqual(
          [said.isDone, said.text, ids()],
          [false, 'Eevee has changed since. Look again.', ['xq', 'pyz']],
        )
      else assert.deepEqual([said.isDone, said.text, ids()], [false, 'That Pokémon is no longer there.', ['pq', 'yz']])
    }
  })

  test('an undo gives back every place on the other computer too, or says why not', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    const all = () => ({ ...saved(), acts: undefined })
    const before = all()
    for (const [, act] of ACTS.slice(0, 4)) {
      const made = await a.act(act)
      const back = await b.act(made.undo!)
      assert.ok(back.isDone, back.text)
      assert.deepEqual(all(), before)
    }
    const { undo } = await a.act(swap('p', 'x'))
    await b.act(release('p', 'box', { species: 'pikachu', form: 'regular' }))
    assert.equal((await a.act(undo!)).text, "Can't undo: that Pokémon has moved since.")
    assert.deepEqual(ids(), ['xq', 'yz'])
  })

  test('one that evolved on another computer meanwhile can be moved, but not released or evolved unseen', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    assert.ok((await a.act(evolve)).isDone)
    for (const act of [evolve, release('q', 'party')]) {
      const said = await b.act(act)
      assert.ok(!said.isDone && /already evolved|has changed since(: look|\. Look) again/.test(said.text), said.text)
    }
    assert.ok((await b.act({ do: 'move', id: 'q', to: 'box' })).isDone)
    assert.deepEqual([saved().box.at(-1).species, saved().bag['water-stone']], ['vaporeon', 1])
  })

  test('a stone is not used up on one that is put in the box there while it evolves here', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    cores.beforeSet = async by => {
      if (by !== 'b') return
      cores.beforeSet = async () => {}
      await a.act({ do: 'move', id: 'q', to: 'box' })
    }
    const said = await b.act(evolve)
    assert.deepEqual([said.isDone, saved().bag['water-stone'], saved().box.at(-1).species], [false, 2, 'eevee'])
    assert.equal(said.text, 'Only a Pokémon in your party can evolve.')
  })

  // An evolution of its own waits for its picture; meanwhile a window, here or on the other computer, does this to it.
  const gone = /^Eevee is no longer in your party\. Your Water Stone is still in your Bag\.$/
  for (const isHere of [true, false])
    for (const [name, act, places, stones, answer] of [
      ['released', release('q', 'party'), ['p', 'xyz'], 2, gone],
      ['put in the box', { do: 'move', id: 'q', to: 'box' }, ['p', 'xyzq'], 2, gone],
      ['swapped', swap('q', 'x'), ['px', 'qyz'], 2, gone],
      ['evolved', evolve, ['pq', 'xyz'], 1, /^Eevee already evolved\.$/],
      ['made the lead', { do: 'move', id: 'q', to: 'party', at: 0 }, ['qp', 'xyz'], 1, /evolved into Vaporeon!$/],
      ['named', { do: 'name', id: 'q', name: 'Volt' }, ['pq', 'xyz'], 1, /evolved into Vaporeon!$/],
    ] as [string, Act, string[], number, RegExp][])
      test(`${name} ${isHere ? 'here' : 'on the other computer'} while it is about to evolve: nothing is lost, doubled or evolved twice`, async () => {
        fill()
        const [a, b] = [await player('a'), await player('b')]
        const { fetch } = b.io
        let goOn = () => {}
        const isThere = new Promise<void>(resolve => (goOn = resolve))
        const isAsked = new Promise<void>(asked => {
          b.io.fetch = async url => {
            if (url.endsWith('/regular/vaporeon')) await (asked(), isThere)
            return fetch(url)
          }
        })
        const evolving = b.engine.call('command.run', {
          command: 'pokemon',
          args: 'give water-stone eevee',
          presentation: {},
        })
        await answered(isAsked)
        const said = await (isHere ? b : a).act(act)
        assert.ok(said.isDone, said.text)
        goOn()
        // It answers that it is on its way when it takes long, and tells the rest in a toast.
        const { text } = await answered(evolving)
        await advance(10_000)
        assert.match([text, ...b.toasts].filter(t => !/what it does shows/.test(t)).join(' '), answer)
        assert.deepEqual([ids(), saved().bag['water-stone']], [places, stones])
        const it = [...saved().party, ...saved().box].find((m: any) => m.id === 'q')
        const isGrown = stones === 1
        if (act.do === 'release') assert.equal(it, undefined)
        else assert.deepEqual([it.species, it.evolutions], isGrown ? ['vaporeon', 1] : ['eevee', 0])
        assert.equal(it?.nickname, act.do === 'name' ? 'Volt' : undefined)
        assert.equal(saved().dex.vaporeon.caught ?? 0, isGrown ? 1 : 0)
      })

  test('the last of the party stays, whoever moves the others out', async () => {
    fill()
    const both = [await player('a'), await player('b')]
    const said = await Promise.all(both.map((p, i) => p.act({ do: 'move', id: 'pq'[i]!, to: 'box' })))
    assert.deepEqual(
      said.filter(s => !s.isDone).map(s => s.text),
      ['Your party needs at least one.'],
    )
    assert.equal(saved().party.length, 1)
  })

  test('while they rest places, names, items and money change; nothing evolves and no candy is eaten', async () => {
    for (const [name, act, look, wanted, more] of ACTS) {
      fill(more)
      const b = await player('b')
      await b.run('off')
      const said = await b.act(act)
      if (name === 'evolve' || name === 'candy') {
        assert.deepEqual([said.isDone, saved().bag['water-stone'], saved().bag['rare-candy']], [false, 2, 2])
        assert.match(said.text, /^Your Pokémon are resting/)
        assert.ok(!said.text.includes('/pokemon'))
      } else {
        assert.ok(said.isDone, said.text)
        assert.deepEqual(look(), wanted)
      }
    }
  })

  test('a refusal to evolve names no species that was not seen', async () => {
    fill({ dex: {} })
    const b = await player('b')
    assert.match(
      (await b.act({ ...evolve, into: { ...vaporeon, number: 136 }, item: 'fire-stone' })).text,
      /^You don't have a Fire Stone/,
    )
    for (const number of [134, 135]) {
      const { text, isDone } = await b.act({ do: 'evolve', id: 'q', into: { ...vaporeon, number }, as: evolve.as })
      assert.ok(!isDone && !/Vaporeon|Jolteon|Espeon|Umbreon/.test(text), text)
    }
    assert.match((await b.act({ ...evolve, id: 'x' })).text, /^Only a Pokémon in your party/)
  })

  test('`rev` changes with the save, its XP and ₽, here or there, and with nothing else', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    await advance(20_000)
    const { rev } = b.look()
    assert.equal(await b.desk(), b.look())
    await advance(30_000)
    assert.equal(b.look().rev, rev)
    await a.act({ do: 'buy', id: 'fire-stone', qty: 1 })
    await advance(15_000)
    const bought = b.look()
    assert.deepEqual([bought.rev > rev, bought.bag.find((i: any) => i.id === 'fire-stone')?.count], [true, 1])
    await a.earn(5)
    await advance(15_000)
    const earned = b.look()
    assert.deepEqual(
      [earned.rev > bought.rev, earned.money - bought.money, earned.detail('p').xp - xpForLevel(20)],
      [true, 50, 5],
    )
    await b.earn(5)
    await advance(1000)
    const own = b.look()
    assert.deepEqual(
      [own.rev > earned.rev, own.money - earned.money, own.detail('p').xp - xpForLevel(20)],
      [true, 50, 10],
    )
  })

  test('what a window shows is right however often it looks, also while the game is still reading', async () => {
    fill()
    const b = await player('b')
    let isOn = true
    const { exec, read } = b.io
    b.io.read = async path => (b.look(), read(path))
    b.io.exec = async (...all) => (b.look(), exec(...all))
    const peek = async () => {
      for (let i = 0; isOn; i++) {
        b.look()
        await (i % 200 ? Promise.resolve() : new Promise(resolve => setImmediate(resolve)))
      }
    }
    const peeking = peek()
    const { money, rev } = b.look()
    await b.earn(5)
    isOn = false
    await peeking
    const after = b.look()
    assert.deepEqual([after.rev > rev, after.money - money, after.detail('p').xp - xpForLevel(20)], [true, 50, 5])
    // The hour alone: nothing read is answered any more.
    b.io.exec = () => new Promise(() => {})
    const { phase } = after.now
    now += 12 * 60 * 60_000
    await advance(200)
    assert.notEqual(b.look().now.phase, phase)
  })

  test('asked for the desk anew, the game reads the save anew, or fails', async () => {
    fill()
    const [a, b] = [await player('a'), await player('b')]
    await a.act({ do: 'buy', id: 'fire-stone', qty: 1 })
    assert.equal((await b.desk()).bag.find((i: any) => i.id === 'fire-stone')?.count, 1)
    cores.isDown = true
    await assert.rejects(b.desk())
  })

  test('it evolves by the table in the mod: never looked up, with no network, and all it needs seen again', async () => {
    const at = (species: string, xp: number, more = {}) => ({
      ...member(species, { id: 'q', gender: 'male', xp, ...more }),
    })
    const say = async (who: object, act: object, box: object[] = []) => {
      fill({ party: [member('pikachu', { id: 'p', ...plain }), who], box, bag: { 'dawn-stone': 1 } })
      const b = await player('b')
      b.io.fetch = async () => {
        throw new Error('no network')
      }
      const said = await b.act({ do: 'evolve', id: 'q', ...act } as Act)
      return { ...said, now: saved().party[1]?.species, bag: saved().bag?.['dawn-stone'] }
    }
    const into = (number: number, form = 'regular') => ({ number, form })

    const grown = { into: into(5), as: 'charmander|regular' }
    assert.equal((await say(at('charmander', xpForLevel(20)), grown)).now, 'charmeleon')
    for (const [who, wanted] of [
      [at('charmander', xpForLevel(10)), /can't evolve like that now/],
      [at('charmander', xpForLevel(20), { heldItem: 'everstone' }), /Everstone/],
      [at('charmeleon', xpForLevel(20)), /has changed since/],
    ] as const) {
      const said = await say(who, grown)
      assert.deepEqual([said.isDone, said.now], [false, who.species])
      assert.match(said.text, wanted)
    }

    const gallade = { into: into(475), item: 'dawn-stone', as: 'kirlia|regular' }
    const made = await say(at('kirlia', xpForLevel(20)), gallade)
    assert.deepEqual([made.now, made.bag], ['gallade', undefined])
    const not = await say(at('kirlia', xpForLevel(20), { gender: 'female' }), gallade)
    assert.deepEqual([not.isDone, not.now, not.bag], [false, 'kirlia', 1])

    const ninjask = { into: into(291), as: 'nincada|regular' }
    assert.equal((await say(at('nincada', xpForLevel(20)), ninjask)).now, 'ninjask')
    assert.deepEqual(
      saved().party.map((m: any) => m.species),
      ['pikachu', 'ninjask', 'shedinja'],
    )
  })

  test('what a window offers is what evolves, for every species in turn', async () => {
    const b = await player('b')
    b.io.fetch = async () => {
      throw new Error('no network')
    }
    let offered = 0
    for (const species of [
      'pikachu',
      'eevee',
      'cubone',
      'wurmple',
      'scatterbug',
      'spewpa',
      'milcery',
      'toxel',
      'koffing',
    ])
      for (const isByItem of [false, true]) {
        fill({
          party: [member(species, { id: 'q', gender: 'female', xp: xpForLevel(60) })],
          bag: Object.fromEntries(['thunder-stone', 'water-stone', 'leaf-stone', 'strawberry-sweet'].map(i => [i, 1])),
        })
        await advance(15_000)
        const now = b.look().detail('q')
        const pick = now.growth.find((g: any) => !g.off && Boolean(g.item) === isByItem && g.item?.count !== 0)
        if (!pick) continue
        offered++
        const { number, form } = pick.into
        const as = `${species}|regular` as const
        const said = await b.act({
          do: 'evolve',
          id: 'q',
          into: { number, form },
          as,
          ...(pick.item ? { item: pick.item.id } : {}),
        })
        assert.ok(said.isDone, `${species}: ${said.text}`)
        assert.equal(b.look().detail('q').number, number)
      }
    assert.ok(offered >= 7, `${offered} offered`)
  })

  // Run again with the seed that a failure names: SEED=123.
  test('random actions on three computers with lost answers: the save is always some order of what was told as made', async t => {
    const seed = Number(process.env.SEED ?? Math.floor(Math.random() * 1e9))
    let state = seed
    // mulberry32.
    const random = () => {
      state = (state + 0x6d2b79f5) | 0
      let n = Math.imul(state ^ (state >>> 15), 1 | state)
      n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n
      return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32
    }
    ;(t as any).mock.method(Math, 'random', random)
    const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!
    const STONES = { 'water-stone': 134, 'dawn-stone': 475, 'thunder-stone': 26 }
    const HELD = ['lucky-egg', 'soothe-bell', 'everstone']
    const ledgers = () => Object.fromEntries(Object.entries(store()).filter(([key]) => key.startsWith('xp:')))
    const read = () => Object.fromEntries(Object.entries(ledgers()).map(([key, l]) => [key, loadLedger(l)]))
    const xpOf = (m: any, of: Record<string, Ledger>) =>
      Object.values(of).reduce((sum, l) => sum + (l.xp[m.id] ?? 0), m.xp)
    const everyone = (s: any): any[] => [...s.party, ...(s.box ?? [])]
    // An Everstone is free, and dropped.
    const itemsOf = (s: any) =>
      Object.values<number>(s.bag ?? {}).reduce((sum, n) => sum + n, 0) +
      everyone(s).filter(m => m.heldItem && m.heldItem !== 'everstone').length
    let made = 0
    const some = (n: number) =>
      Array.from({ length: n }, () =>
        member(pick(['eevee', 'eevee', 'charmander', 'pikachu', 'nincada', 'kirlia']), {
          id: `m-${made++}`,
          gender: pick(['male', 'female'] as const),
          next: [],
          isShiny: random() < 0.2,
          xp: xpForLevel(pick([1, 19, 20, 99, 100])),
          ...(random() < 0.4 ? { heldItem: pick(HELD) } : {}),
        }),
      )
    // The rare ones take turns, so that none is left out.
    let starts = 0
    async function startOver() {
      const kanto = { current: 'kanto', tickets: [], starters: {} }
      const box = some(pick([0, 1, 5, 12]))
      const journey = [
        { ...kanto, starters: { kanto: 'due' } },
        { ...kanto, tickets: ['johto'] },
        { ...kanto, isUndecided: true },
        kanto,
      ][starts++ % 4]
      const counts = [...Object.keys(STONES), 'rare-candy', ...HELD.slice(0, 2)].map(id => [
        id,
        pick([0, 1, 5, 998, 999]),
      ])
      const bag = Object.fromEntries(counts.filter(([, n]) => n))
      const earned = pick([0, 5000, 200_000, 5e6])
      fill({ party: some(pick([1, 2, 3])), box, journey, bag, earned })
      cores.put('a', live({ ...ledgers(), ...store() }))
      // Past the next look at the save, which gives everyone the level they came with.
      await advance(15_000)
    }
    cores = createCores('a', 'b', 'c')
    await startOver()
    const all = [await player('a'), await player('b'), await player('c')]

    const undos: (Act | undefined)[] = []
    const nobody = { id: 'none', species: 'eevee', form: 'regular', xp: 0 }
    const next = (who: number): Act => {
      const { party, box = [] } = saved()
      // Often they go for the same few.
      const one = (list: any[]) => pick(list.length ? (random() < 0.6 ? list.slice(0, 2) : list) : [nobody])
      const [m, p, x] = [one([...party, ...box]), one(party), one(box)]
      const as = `${p.species}|${p.form}` as const
      const item = pick(Object.keys(STONES) as (keyof typeof STONES)[])
      const any: (() => Act)[] = [
        () => swap(p.id, x.id),
        () => swap(p.id, x.id),
        () => ({ do: 'move', id: m.id, to: pick(['party', 'box'] as const) }),
        () => ({ do: 'move', id: m.id, to: pick(['party', 'box'] as const), at: pick([0, 1, 2]) }),
        () => ({ do: 'name', id: m.id, name: pick(['', 'Volt', 'Mochi', 'volt', 'constructor']) }),
        () => ({ do: 'give', id: m.id, item: pick(HELD) }),
        () => ({ do: 'take', id: m.id }),
        () => ({ do: 'candy', id: p.id, level: level(xpOf(p, read())) + 1 }),
        () => ({ do: 'evolve', id: p.id, as, into: { number: STONES[item], form: 'regular' }, item }),
        () => ({ do: 'evolve', id: p.id, as, into: { number: pick([5, 291]), form: 'regular' } }),
        () => release(m.id, party.includes(m) ? 'party' : 'box', m),
        () => ({ do: 'buy', id: pick(['lucky-egg', 'rare-candy', 'water-stone']), qty: pick([1, 2, 50]) }),
        () => ({ do: 'buy', id: 'ticket-johto', qty: 1 }),
        () => ({ do: 'sail', to: pick(['kanto', 'johto'] as const) }),
        () => undos[who] ?? swap(p.id, x.id),
        () => undos[who] ?? swap(p.id, x.id),
      ]
      const partner: Act = { do: 'partner', region: 'kanto', species: 'charmander' }
      // Few parties have these to choose.
      const { isUndecided, starters } = saved().journey
      const choice: Act = { do: starts % 8 < 4 ? 'keep' : 'fresh' }
      if ((isUndecided || starters.kanto === 'due') && random() < 0.2) return isUndecided ? choice : partner
      return pick([...any, () => partner, () => choice])()
    }

    // What the game adds by itself meanwhile, and the ids of newcomers, left out.
    const tidy = ({ evolvedAt, isAnnounced, next, gender, ...m }: any) => ({
      ...m,
      id: m.id.startsWith('m-') ? m.id : 'new',
    })
    const flat = (raw: unknown) => {
      const { party, box = [], bag = {}, dex, spent, earned, journey, evolution } = loadSave(raw)
      const seen = Object.entries(dex).map(([name, { first, ...e }]) => [name, e])
      return {
        party: party.map(tidy),
        box: box.map(tidy),
        bag,
        dex: Object.fromEntries(seen),
        spent,
        earned,
        journey,
        evolution,
      }
    }
    const around = {
      now,
      standingOf: (s: Save, l: Record<string, Ledger>) => ({
        save: withExtra(s, extraXp(l, s.folded, s.foldedXp)),
        cash: 0,
        now: { landscape: 'lake', phase: 'day' } as const,
        isFullMoon: false,
      }),
    }
    const tally: Record<string, number> = { unsure: 0 }
    for (let round = 0; round < 400; round++) {
      if (round % 15 === 14) await startOver()
      if (random() < 0.1) {
        await pick(all).earn(pick([5, 200]))
        await advance(6000)
      }
      const [before, earned] = [loadSave(saved()), read()]
      const acts = all.map((_, who) => next(who))
      const luck = random()
      if (luck < 0.3) cores.dropNext = pick(['before', 'after'] as const)
      // The line to the first computer drops just before or just after a write of another's, for longer than one is tried.
      else if (luck < 0.34) {
        const isLanded = random() < 0.5
        const fall = () => {
          cores.whenDropped = () => {}
          cores.isDown = true
          waits.push({ due: now + 8000, fn: () => void (cores.isDown = false) })
        }
        cores.beforeSet = async by => {
          if (by === 'a') return
          cores.beforeSet = async () => {}
          if (!isLanded) return fall()
          cores.dropNext = 'after'
          cores.whenDropped = fall
        }
      }
      const said = await Promise.all(all.map((it, who) => it.act(acts[who]!, `act ${round} ${who}`)))
      if (cores.isDown) await advance(8000)
      Object.assign(cores, { beforeSet: async () => {}, dropNext: null, whenDropped: () => {} })
      const where = () => `SEED=${seed}, round ${round}: ${JSON.stringify([acts, said])}`
      // Asked about, by the mod loaded again too; and pressed again when it was not made.
      for (const [who, act] of acts.entries())
        if (said[who]!.isUnsure) {
          tally.unsure!++
          if (random() < 0.3) (all[who]!.sleep(), (all[who] = await player('abc'[who]!)))
          const isDone = await all[who]!.settle(`act ${round} ${who}`)
          said[who] = isDone ? { text: 'made', isDone } : await all[who]!.act(act)
          assert.ok(!said[who]!.isUnsure, where())
        }
      const done = acts.filter((_, who) => said[who]!.isDone)
      for (const act of done) tally[act.do] = (tally[act.do] ?? 0) + 1
      for (const [who, { isDone, undo }] of said.entries()) if (isDone) undos[who] = undo
      const is = flat(saved())
      const orders = (of: Act[]): Act[][] =>
        of.length < 2 ? [of] : of.flatMap((it, i) => orders(of.toSpliced(i, 1)).map(rest => [it, ...rest]))
      const could = orders(done).map(order => {
        let s: Save | null = before
        for (const act of order) {
          const it: Made | null = s && changeOf(act, around)(s, earned)
          s = it && !it.isError ? it.save : null
        }
        return s && flat(JSON.parse(JSON.stringify(s)))
      })
      if (!could.some(it => isDeepStrictEqual(it, is))) assert.deepEqual(is, could.find(Boolean), where())
      // And without the game's own word for it: nobody doubled, lost or changed but by an action on them, and every item
      // bought or used up.
      if (done.some(act => act.do === 'fresh')) continue
      const [had, has] = [everyone(before), everyone(saved())]
      assert.equal(new Set(has.map(m => m.id)).size, has.length, `doubled: ${where()}`)
      for (const m of had) {
        const on = done.find(act => 'id' in act && act.id === m.id && act.do !== 'move')
        const it = has.find(o => o.id === m.id)
        if (!on) assert.deepEqual(it && tidy(it), tidy(m), where())
        else
          assert.equal(
            it === undefined,
            done.some(act => act.do === 'release' && act.id === m.id),
            where(),
          )
        if (on?.do === 'candy' && it) assert.equal(level(xpOf(it, earned)), on.level, where())
      }
      const bought = done.reduce((n, act) => n + (act.do === 'buy' && act.id !== 'ticket-johto' ? act.qty : 0), 0)
      const eaten = done.filter(act => act.do === 'candy' || (act.do === 'evolve' && act.item)).length
      assert.equal(itemsOf(saved()), itemsOf(before) + bought - eaten, where())
    }
    t.diagnostic(`seed ${seed}: ${JSON.stringify(tally)}`)
    for (const [, { do: kind }] of ACTS) assert.ok(tally[kind], `never made: ${kind}, with SEED=${seed}`)
    assert.ok(tally.unsure, `never unsure, with SEED=${seed}`)
  })
})
