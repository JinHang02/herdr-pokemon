// Two computers that play one party, each with a window open, press the same or catch something in the same moment.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import { createEngine } from '../../src/engine/claude-code'
import type { Act, Answer, Desk } from '../../src/game/desk'
import { emptySave, foldLedger, MAX_BOX, SAVE_VERSION, xpForLevel } from '../../src/game/save'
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
  const files = new Map<string, string>()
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
      const wait = { due: now + ms, fn }
      waits.push(wait)
      return { cancel: () => void (waits = waits.filter(w => w !== wait)) }
    },
    toast() {},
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
  const { register } = await import(`../../src/game/register.ts?at-once=${++copies}`)
  const engine = createEngine(register, createHost(io, { ...keeper, local: fileKeeper(io, false) }))
  await answered(engine.call('session.start', { surface: 'terminal', isInteractive: true }))
  const run = async (args: string): Promise<string> =>
    (await answered(engine.call('command.run', { command: 'pokemon', args, presentation: {} }))).text
  await run('party')
  return {
    run,
    act: (act: Act): Promise<Answer> => answered(engine.call('desk.do', { act })),
    desk: (): Promise<Desk> => answered(engine.call('desk.look', {})),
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
  [{ do: 'candy', id: 'p', level: 2 }],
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
    party: [old('pikachu', 0), old('eevee', xpForLevel(5))],
    box: [old('eevee', xpForLevel(9)), old('pikachu', xpForLevel(7)), old('eevee', 0)],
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
    ['pikachu', xpForLevel(7)],
    ['pikachu', 0],
  ])
  assert.deepEqual(levels(saved().box), [
    ['eevee', xpForLevel(9)],
    ['eevee', xpForLevel(5)],
    ['eevee', 0],
  ])
  assert.deepEqual(all(await a.desk()).sort(), all(await b.desk()).sort())
})

test('XP that the other computer adds to the save as Nincada evolves is not counted twice for Shedinja', async () => {
  const party = [member('nincada', { id: 'n' })]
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
