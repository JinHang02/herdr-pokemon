// Two computers that play one party, each with a window open, press the same or catch something in the same moment.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import { createEngine } from '../../src/engine/claude-code'
import type { Act, Answer, Desk } from '../../src/game/desk'
import { startLevel } from '../../src/game/levels'
import {
  balanceOf,
  emptySave,
  extraMoney,
  extraXp,
  foldLedger,
  loadLedger,
  loadSave,
  MAX_BOX,
  SAVE_VERSION,
  level,
  xpForLevel,
} from '../../src/game/save'
import type { Ledger, Member } from '../../src/game/save'
import { newJourney, speciesIn, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { createHost, fileKeeper } from '../../src/herdr/host'
import type { Io, Store } from '../../src/herdr/host'
import { createCore, docKeeper, FORMAT } from '../../src/herdr/shared'
import { ART, bug, fox, LIST, member } from '../game/world'
import { createCores } from './core'

let now = 0
let waits: { due: number; fn: () => void }[] = []
let cores: ReturnType<typeof createCores>
beforeEach(t => {
  now = Date.UTC(2026, 11, 23, 4)
  waits = []
  cores = createCores('a', 'b')
  ;(t as any).mock.method(Date, 'now', () => now)
})
async function advance(ms: number) {
  const end = now + ms
  for (;;) {
    await soon()
    const due = Math.min(...waits.map(w => w.due))
    if (due > end) break
    now = Math.max(now, due)
    const over = waits.filter(w => w.due <= now)
    waits = waits.filter(w => w.due > now)
    for (const wait of over) wait.fn()
  }
  now = end
}
async function answered<T>(work: Promise<T>): Promise<T> {
  let isDone = false
  const done = () => void (isDone = true)
  work.then(done, done)
  for (let i = 0; i < 100 && !isDone; i++) (await soon(), isDone || (await advance(1000)))
  assert.ok(isDone, 'no answer in 100 s')
  return work
}

// The game on the computer `id`, over the document that `a` keeps.
let copies = 0
async function player(id: string, chain: object = fox) {
  let isGone = false
  const files = new Map<string, string>()
  const toasts: string[] = []
  const read = async (path: string) => files.get(path) ?? null
  const io: Io = {
    read,
    write: async (path, text) => void files.set(path, text),
    exec: cores.execOn(id, { read }),
    fetch: async url => ({
      status: 200,
      text: url.endsWith('pokemon.json')
        ? JSON.stringify(LIST)
        : url.includes('colorscripts')
          ? ART
          : JSON.stringify(url.includes('pokemon-species') ? { evolution_chain: { url: 'https://x/1/' } } : { chain }),
    }),
    agents: () => [],
    now: () => now,
    after(ms, fn) {
      const wait = { due: now + ms, fn: () => isGone || fn() }
      waits.push(wait)
      return { cancel: () => void (waits = waits.filter(w => w !== wait)) }
    },
    toast: text => (toasts.push(text), () => {}),
    redraw() {},
    fill() {},
    home: '/home',
    dataDir: '/data',
    claudeDir: '/claude',
    codexDir: '/codex',
    piDir: '/pi',
    hook: '/hook',
  }
  const keeper = docKeeper(io, createCore(io), id === 'a' ? null : 'a', id, () => {})
  // `register` keeps its state in module variables: each computer plays its own copy.
  const { register, look } = await import(`../../src/game/register.ts?at-once=${++copies}`)
  const engine = createEngine(register, createHost(io, { ...keeper, local: fileKeeper(io, false) }))
  await answered(engine.call('session.start', { surface: 'terminal', isInteractive: true }))
  const run = async (args: string): Promise<string> =>
    (await answered(engine.call('command.run', { command: 'pokemon', args, presentation: {} }))).text
  await run('party')
  return {
    run,
    act: (act: Act): Promise<Answer> => answered(engine.call('desk.do', { act })),
    desk: (): Promise<Desk> => answered(engine.call('desk.look', {})),
    earn: (xp: number) => answered(engine.call('agent.earn', { xp, isWork: false })),
    /** What it shows without a new look at the save. */
    shows: () => look() as Desk,
    toasts,
    /** As when the mod is loaded again: nothing of this one goes on. */
    stop: () => void (isGone = true),
  }
}

const saved = () => JSON.parse(cores.get('a').value.store).save
const everyone = (s = saved()) => [...s.party, ...(s.box ?? [])]
const eevee = (id: string, more = {}) => member('eevee', { id, gender: 'male', next: [], ...more })
const SAVE = {
  ...emptySave(),
  version: SAVE_VERSION,
  party: [eevee('p'), eevee('q')],
  box: [eevee('x'), eevee('y', { heldItem: 'lucky-egg' }), eevee('z')],
  bag: { 'water-stone': 2, 'rare-candy': 2, 'soothe-bell': 1 },
  dex: Object.fromEntries(speciesIn(TRAVEL_REGIONS[0]!).map(n => [n, { seen: 1, shiny: 0, first: 1 }])),
  earned: 400_000,
}
const fill = (more: object = {}) =>
  cores.put('a', {
    format: FORMAT,
    state: 'live',
    writers: {},
    store: JSON.stringify({ save: { ...SAVE, ...more }, together: { at: 0, ms: {} } } as Store),
  })
const undecided = { journey: { current: 'kanto', tickets: [], starters: {}, isUndecided: true } }
// Each action, and what of the save it needs.
const ACTS: [Act, object?][] = [
  [{ do: 'swap', out: 'p', in: 'x' }],
  [{ do: 'move', id: 'q', to: 'box' }],
  [{ do: 'move', id: 'y', to: 'party' }],
  [{ do: 'move', id: 'q', to: 'party', at: 0 }],
  [{ do: 'give', id: 'p', item: 'soothe-bell' }],
  [{ do: 'take', id: 'y' }],
  [{ do: 'candy', id: 'p', level: 21 }],
  [{ do: 'evolve', id: 'q', as: 'eevee|regular', into: { number: 134, form: 'regular' }, item: 'water-stone' }],
  [{ do: 'release', id: 'y', as: 'eevee|regular', name: 'Eevee', place: 'box' }],
  [{ do: 'buy', id: 'ticket-johto', qty: 1 }],
  [{ do: 'sail', to: 'johto' }, { journey: { current: 'kanto', tickets: ['johto'], starters: {} } }],
  [{ do: 'partner', region: 'kanto', species: 'charmander' }, { journey: newJourney() }],
  [{ do: 'keep' }, undecided],
  [{ do: 'fresh' }, undecided],
]
// But for what is new each time: the ids of changes and of a first partner, and when something was first seen.
const plain = ({ acts: _, dex, party, box = [], ...s }: any) => ({
  ...s,
  dex: Object.keys(dex).sort(),
  party: party.map((m: any) => ({ ...m, id: m.id.length > 1 ? 'new' : m.id })),
  box,
})

test('the same thing pressed on both at once is made once, and the other is told why not', async () => {
  for (const [act, more] of ACTS) {
    const name = JSON.stringify(act)
    fill(more)
    const alone = await player('a')
    assert.ok((await alone.act(act)).isDone, name)
    const once = plain(saved())
    fill(more)
    const [a, b] = [await player('a'), await player('b')]
    const said = await Promise.all([a.act(act), b.act(act)])
    assert.deepEqual(said.map(s => s.isDone).sort(), [false, true], `${name}: ${said.map(s => s.text)}`)
    assert.ok(
      said.every(s => s.text && !s.isUnsure),
      name,
    )
    assert.deepEqual(plain(saved()), once, name)
  }
})

test('one caught on the other computer in the middle of a change is there, and so is the change', async () => {
  for (const [act, more] of ACTS) {
    // A fresh start lets go of whoever came before it.
    if (act.do === 'fresh') continue
    const name = JSON.stringify(act)
    fill(more)
    const [a, b] = [await player('a'), await player('b')]
    let caught = ''
    cores.beforeSet = async by => {
      if (by !== 'b') return
      cores.beforeSet = async () => {}
      caught = await a.run('add caterpie')
    }
    const said = await b.act(act)
    assert.match(caught, /Caterpie/, name)
    const all = everyone()
    assert.equal(all.filter(m => m.species === 'caterpie').length, 1, name)
    assert.equal(new Set(all.map(m => m.id)).size, all.length, name)
    // The newcomer has taken the last free place of the party.
    if (act.do === 'move' && act.id === 'y')
      assert.deepEqual([said.isDone, said.text], [false, 'Your party is full (3). Swap it with one of them.'])
    else assert.ok(said.isDone, `${name}: ${said.text}`)
    const gone = act.do === 'release' ? 1 : 0
    const came = act.do === 'partner' ? 1 : 0
    assert.equal(all.length, 5 + 1 + came - gone, name)
  }
})

test('the last place in the PC Box: a catch and one put in at once, nobody is lost', async () => {
  const box = Array.from({ length: MAX_BOX - 1 }, (_, i) => eevee(`b${i}`))
  for (const isCatchFirst of [true, false]) {
    fill({ party: [eevee('p'), eevee('q'), eevee('r')], box })
    const [a, b] = [await player('a'), await player('b')]
    const first = isCatchFirst ? a : b
    let theirs = ''
    cores.beforeSet = async by => {
      if (by !== (isCatchFirst ? 'b' : 'a')) return
      cores.beforeSet = async () => {}
      theirs = isCatchFirst
        ? await first.run('add caterpie')
        : (await first.act({ do: 'move', id: 'q', to: 'box' })).text
    }
    const mine = isCatchFirst ? (await b.act({ do: 'move', id: 'q', to: 'box' })).text : await a.run('add caterpie')
    const all = everyone()
    assert.ok(
      ['p', 'q', 'r'].every(id => all.some(m => m.id === id)),
      `${theirs} / ${mine}`,
    )
    assert.ok(saved().box.length <= MAX_BOX && saved().party.length >= 1)
    assert.equal(new Set(all.map(m => m.id)).size, all.length)
    const isIn = all.some(m => m.species === 'caterpie')
    assert.equal(all.length, MAX_BOX + 2 + (isIn ? 1 : 0))
    assert.equal(isIn, /Caterpie (joined|went)/.test(isCatchFirst ? theirs : mine), `${theirs} / ${mine}`)
  }
})

test('the last ₽ spent on both at once buys one, and the purse never goes below nothing', async () => {
  fill({ earned: 0 })
  const [a, b] = [await player('a'), await player('b')]
  const said = await Promise.all([a, b].map(p => p.act({ do: 'buy', id: 'fire-stone', qty: 1 })))
  assert.deepEqual(said.map(s => s.isDone).sort(), [false, true])
  assert.match(said.find(s => !s.isDone)!.text, /^Not enough ₽/)
  assert.deepEqual([saved().spent, saved().bag['fire-stone']], [3000, 1])
  assert.deepEqual([(await a.desk()).money, (await b.desk()).money], [0, 0])
})

test('a save from before Pokémon had ids: what each window shows is what is changed, on both', async () => {
  const old = (species: string, xp: number) => ({ species, form: 'regular', isShiny: false, xp, evolutions: 0 })
  fill({
    party: [old('pikachu', xpForLevel(21)), old('eevee', xpForLevel(25))],
    box: [old('eevee', xpForLevel(29)), old('pikachu', xpForLevel(27)), old('eevee', xpForLevel(21))],
  })
  const [a, b] = [await player('a'), await player('b')]
  const [here, there] = [await a.desk(), await b.desk()]
  const all = (d: Desk) => [...d.party, ...d.box].map(m => [m.id, m.species, m.level])
  assert.deepEqual(all(here), all(there))
  assert.equal(new Set(all(here).map(([id]) => id)).size, 5)
  // The other computer changes the places first; this one still goes by what it showed.
  assert.ok((await a.act({ do: 'move', id: here.party[1]!.id, to: 'party', at: 0 })).isDone)
  assert.ok((await b.act({ do: 'swap', out: there.party[1]!.id, in: there.box[1]!.id })).isDone)
  const levels = (list: any[]) => list.map(m => [m.species, m.xp])
  assert.deepEqual(levels(saved().party), [
    ['pikachu', xpForLevel(27)],
    ['pikachu', xpForLevel(21)],
  ])
  assert.deepEqual(levels(saved().box), [
    ['eevee', xpForLevel(29)],
    ['eevee', xpForLevel(25)],
    ['eevee', xpForLevel(21)],
  ])
  assert.deepEqual(all(await a.desk()).sort(), all(await b.desk()).sort())
})

test('XP that the other computer adds to the save as Nincada evolves is not counted twice for Shedinja', async () => {
  const party = [member('nincada', { id: 'n', xp: 0 })]
  const old = { at: now - 60_000, xp: { n: xpForLevel(25) }, money: 0 }
  const store = { save: { ...SAVE, party, box: [] }, 'xp:old': old }
  cores.put('a', { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify(store) })
  const b = await player('b', bug)
  const all = cores.get('a').value
  const { 'xp:old': _, ...rest } = JSON.parse(all.store)
  cores.put('a', { ...all, store: JSON.stringify({ ...rest, save: foldLedger(rest.save, 'xp:old', old) }) })
  assert.match(await b.run('evolve nincada'), /Shedinja/)
  assert.deepEqual(
    everyone().map(m => [m.species, m.xp]),
    [
      ['ninjask', xpForLevel(25)],
      ['shedinja', xpForLevel(25)],
    ],
  )
})

// ── Those caught before Pokémon came with a level, or by a computer with an older version ──

const base = (m: Member) => xpForLevel(startLevel(m))
const caught = (species: string, id: string, more = {}): Member =>
  member(species, { id, gender: 'male', xp: 0, isCaught: true, ...more })
const LIFTED = 'Pokémon now come at a level that fits their kind, so some of yours went up.'
const before = () => [caught('charizard', 'z'), caught('eevee', 'e'), caught('pidgey', 'g', { xp: 5000 })]
const doc = (): Store => JSON.parse(cores.get('a').value.store)
const ledgers = () =>
  Object.fromEntries(
    Object.entries(doc()).flatMap(([key, l]) => (key.startsWith('xp:') ? [[key, loadLedger(l)] as const] : [])),
  )
// Everyone's XP with that of the sessions, and the ₽: what a player sees.
function seen() {
  const [s, of]: [any, Record<string, Ledger>] = [loadSave(saved()), ledgers()]
  const extra = extraXp(of, s.folded, s.foldedXp)
  return {
    all: new Map<string, Member>(everyone(s).map(m => [m.id, { ...m, xp: m.xp + (extra[m.id] ?? 0) }])),
    money: balanceOf(s, extraMoney(of, s.folded, s.foldedMoney)),
  }
}
// The document as a computer with an older version writes it: it knows nothing of the levels.
const olderWrites = (change: (store: any) => object) =>
  cores.put('a', { ...cores.get('a').value, store: JSON.stringify(change(doc())) })

test('two computers that open a save from before at once lift each one once, tell it once and pay nothing', async () => {
  fill({ party: before(), box: [caught('venusaur', 'v')] })
  const { money } = seen()
  const [a, b] = await Promise.all([player('a'), player('b')])
  await advance(30_000)
  const wanted = [base(caught('charizard', 'z')), base(caught('eevee', 'e')), 5000, base(caught('venusaur', 'v'))]
  assert.deepEqual(
    everyone().map(m => m.xp),
    wanted,
  )
  assert.deepEqual([...a.toasts, ...b.toasts], [LIFTED])
  assert.equal(seen().money, money)
  // And with the mod loaded again.
  a.stop()
  const again = await player('a')
  await advance(30_000)
  assert.deepEqual(again.toasts, [])
  assert.deepEqual(
    everyone().map(m => m.xp),
    wanted,
  )
})

test('a lift whose answer is lost, or that never lands as the mod is loaded again, is made once', async () => {
  for (const drop of ['before', 'after'] as const) {
    fill({ party: before(), box: [] })
    cores.dropNext = drop
    const a = await player('a')
    a.stop()
    await player('a')
    await advance(30_000)
    assert.deepEqual(
      everyone().map(m => m.xp),
      [base(caught('charizard', 'z')), base(caught('eevee', 'e')), 5000],
    )
  }
})

test('XP of a session still to be added counts towards the level, whichever version adds it', async () => {
  for (const isOlder of [true, false]) {
    fill({ party: before(), box: [] })
    const own: Ledger = { at: now, xp: { z: 700, e: 100, g: 9 }, money: 80 }
    olderWrites(store => ({ ...store, 'xp:gone': own }))
    const { money } = seen()
    const a = await player('a')
    await advance(15_000)
    const wanted = [base(caught('charizard', 'z')), base(caught('eevee', 'e')), 5009]
    const now_ = () => [...seen().all.values()].map(m => m.xp)
    assert.deepEqual([now_(), seen().money], [wanted, money])
    if (isOlder)
      olderWrites(({ 'xp:gone': gone, save, ...store }) => ({ ...store, save: foldLedger(loadSave(save), 'xp:gone', own) })) // prettier-ignore
    else {
      now += 25 * 60 * 60_000
      for (let i = 0; i < 4; i++) await advance(310_000)
    }
    assert.equal(ledgers()['xp:gone'], undefined)
    await advance(15_000)
    assert.deepEqual([now_(), seen().money], [wanted, money])
    a.stop()
  }
})

test('one that an older version catches is at its level at the next look, and what it earned there stays', async () => {
  fill({ party: [eevee('p')] })
  const b = await player('b')
  olderWrites(({ save, ...store }) => ({
    ...store,
    save: {
      ...save,
      party: [...save.party, caught('ivysaur', 'i')],
      box: [...save.box, caught('mew', 'w', { xp: 9 })],
    },
  }))
  await advance(15_000)
  const { all } = seen()
  assert.deepEqual([all.get('i')!.xp, all.get('w')!.xp], [base(caught('ivysaur', 'i')), base(caught('mew', 'w'))])
  await b.earn(30)
  await advance(5000)
  assert.ok(seen().all.get('p')!.xp >= xpForLevel(20) + 30)
  assert.ok(seen().all.get('i')!.xp > base(caught('ivysaur', 'i')))
})

test('what is earned right after an older version put one in the party shows it at its level', async () => {
  fill({ party: [eevee('p')] })
  const b = await player('b')
  const ivysaur = caught('ivysaur', 'i')
  olderWrites(({ save, ...store }) => ({ ...store, save: { ...save, party: [...save.party, ivysaur] } }))
  // The first payment brings what stands there back with it, the second counts with that.
  await b.earn(1)
  await b.earn(1)
  assert.equal(b.shows().party.find(m => m.id === 'i')?.level, level(base(ivysaur)))
})

test('an earlier copy of the save put back, from before the lift, is lifted to the same levels, not further', async () => {
  fill({ party: before(), box: [] })
  olderWrites(store => ({ ...store, 'xp:gone': { at: now, xp: { z: 700, g: 9 }, money: 80 } }))
  const [copy, { money }] = [doc(), seen()]
  const a = await player('a')
  await advance(15_000)
  await a.earn(30)
  await advance(5000)
  assert.equal(seen().all.get('g')!.xp, 5039)
  olderWrites(() => copy)
  await advance(15_000)
  const wanted = [base(caught('charizard', 'z')), base(caught('eevee', 'e')), 5009]
  assert.deepEqual([[...seen().all.values()].map(m => m.xp), seen().money], [wanted, money])
  // The copy doesn't know that it was told, and they did go up once more.
  assert.deepEqual(a.toasts, [LIFTED, LIFTED])
})

test('the lift is told once for a party: not by a second computer or start, nor for one an older version catches', async () => {
  // Nobody to lift, and a new player: nothing is told.
  fill({ party: [eevee('p')], box: [] })
  const sound = await player('a')
  await advance(15_000)
  sound.stop()
  fill({ party: [], box: [] })
  const empty = await player('a')
  await advance(15_000)
  empty.stop()
  assert.deepEqual([sound.toasts, empty.toasts.filter(t => t === LIFTED)], [[], []])

  fill({ party: before(), box: [] })
  const [a, b] = await Promise.all([player('a'), player('b')])
  await advance(15_000)
  assert.deepEqual([...a.toasts, ...b.toasts], [LIFTED])
  const { money } = seen()
  // One an older version catches: while both are there, and while neither is.
  for (const isThere of [true, false]) {
    if (!isThere) (a.stop(), b.stop())
    const id = isThere ? 'i' : 'j'
    olderWrites(({ save, ...store }) => ({
      ...store,
      save: { ...save, box: [...(save.box ?? []), caught('ivysaur', id)] },
    }))
    const late = isThere ? [] : await Promise.all([player('a'), player('b')])
    await advance(15_000)
    assert.equal(seen().all.get(id)!.xp, base(caught('ivysaur', id)))
    assert.deepEqual([...a.toasts, ...b.toasts, ...late.flatMap(p => p.toasts)], [LIFTED])
  }
  assert.equal(seen().money, money)
})

test('a box lifted while XP is still to be added is looked through once, not at every read', async t => {
  const journey = { ...newJourney(), starters: { kanto: { species: 'charmander' } } }
  fill({ party: before(), box: [], journey })
  olderWrites(store => ({ ...store, 'xp:gone': { at: now, xp: { z: 700 }, money: 80 } }))
  await player('a')
  await advance(30_000)
  // Each one looked through is asked once whether it was a first partner: the only walk over the starters' values.
  const values = t.mock.method(Object, 'values')
  await advance(10 * 60_000)
  const asked = values.mock.calls.filter(c => (c.arguments[0] as any)?.kanto?.species === 'charmander')
  values.mock.restore()
  assert.equal(asked.length, 0)
})

test('a save from a later version with one below this level is not tried again and again, and refused each time', async () => {
  fill({ version: SAVE_VERSION + 1, party: [eevee('p', { xp: 0, isCaught: true })], box: [] })
  const a = await player('a')
  await advance(60_000)
  assert.deepEqual(a.toasts, [])
})
