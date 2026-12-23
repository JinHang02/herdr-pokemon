// The game on several machines at once, over one party in a document of Herdr's core.
import assert from 'node:assert/strict'
import { beforeEach, describe, test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import { createEngine } from '../../src/engine/claude-code'
import { WORK_MS } from '../../src/game/friendship'
import { emptySave, extraMoney, SAVE_VERSION } from '../../src/game/save'
import { Conflict, createHost } from '../../src/herdr/host'
import type { Io, Store } from '../../src/herdr/host'
import { Away, createCore, docKeeper, FORMAT } from '../../src/herdr/shared'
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

function machine(id: string, own?: Store) {
  const files = new Map<string, string>(own ? [[FILE, JSON.stringify(own)]] : [])
  const toasts: string[] = []
  const it = { isAsleep: false, slept: [] as (() => void)[] }
  const read = async (path: string) => files.get(path) ?? null
  const io: Io = {
    read,
    async write(path, text, expected) {
      if ((files.get(path) ?? null) !== expected) throw new Error('The file changed outside Herdr')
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
    hook: '/hook',
  }
  const away: string[] = []
  const core = createCore(io)
  const keeper = docKeeper(io, core, id === 'a' ? null : 'a', id, why => void away.push(why.kind))
  return {
    io,
    core,
    keeper,
    host: createHost(io, keeper),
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
async function player(id: string, own?: Store) {
  const it = machine(id, own)
  const { register } = await import(`../../src/game/register.ts?test=${++copies}`)
  const engine = createEngine(register, it.host)
  await answered(engine.call('session.start', { surface: 'terminal', isInteractive: true }))
  const run = async (args: string): Promise<string> =>
    (await answered(engine.call('command.run', { command: 'pokemon', args, presentation: {} }))).text
  await run('party')
  return { ...it, run, earn: (xp: number, isWork = false) => engine.call('agent.earn', { xp, isWork }) }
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
    assert.match(await b.run('add caterpie'), /Caterpie joined your party!/)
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
    await assert.rejects(answered(write), (err: Error) => err.constructor === Error)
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

  test('that nobody can tell of fails, and says who is away', async () => {
    const b = await player('b')
    cores.beforeSet = async () => void (cores.isDown = true)
    assert.match(await b.run('buy fire stone'), /may have been saved.*Look before you do it again/)
    assert.ok(b.away.length && b.away.every(kind => kind === 'unavailable'))
    assert.equal(saved().bag, undefined)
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
      assert.deepEqual([money(), credit(), saved().party[0].xp], [10_700, WORK_MS, 8])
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
  test('ten gets make one request', async () => {
    const { host, keeper } = machine('b')
    await Promise.all(Array.from({ length: 5 }, () => host.store.get({ key: 'save' })))
    for (let i = 0; i < 5; i++) await host.store.get({ key: 'together' })
    assert.deepEqual(cores.asked, ['doc.get'])
    now += 5000
    await host.store.get({ key: 'save' })
    await keeper.load(true)
    assert.equal(cores.asked.length, 3)
  })

  test('an empty, a stopped and a too-new document throw Away and never read as an empty store', async () => {
    for (const [value, kind] of [
      [null, 'gone'],
      [{}, 'gone'],
      [{ ...live(), state: 'stopped' }, 'gone'],
      [{ ...live(), store: undefined }, 'gone'],
      [{ ...live(), store: '{"save":null}' }, 'gone'],
      [{ ...live(), store: '{"save":{"par' }, 'gone'],
      [{ ...live(), store: '' }, 'gone'],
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

  test('the core tells its own id and the machines it knows', async () => {
    const { core } = machine('b')
    assert.equal(await core.id(), 'b')
    assert.deepEqual(await core.machines(), [{ id: 'a', name: 'Mac a', state: 'connected' }])
  })
})
