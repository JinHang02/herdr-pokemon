// What a person asks for in the command box or on the strip while the computer that keeps the party is silent: it is
// made or it isn't, and either is told.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { emptySave, SAVE_VERSION, UNSURE, xpForLevel } from '../../src/game/save'
import type { Save } from '../../src/game/save'
import { CLEAR } from '../../src/game/sprite'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { createWorld, seeded, STORE } from './world'

const xp = xpForLevel(20)
// Known already, as it is looked up on the net.
const next = [{ species: 'raichu', way: { kind: 'level' as const, level: 90 } }]
const save = (): Save => ({
  ...emptySave(),
  party: [
    member('eevee', { id: 'e', xp }),
    member('pikachu', { id: 'p', xp, heldItem: 'soothe-bell', gender: 'male', next }),
  ],
  box: [member('mew', { id: 'm' })],
  bag: { 'rare-candy': 3, 'lucky-egg': 1 },
  earned: 20_000,
  journey: { current: 'kanto', tickets: ['johto'], starters: { kanto: { species: 'eevee' } } },
  version: SAVE_VERSION,
})

// The computer b, which plays the party that a keeps.
async function opened(t: TestContext, had = save()) {
  const world = createWorld(['a', 'b'], Date.UTC(2026, 11, 28, 4))
  t.mock.method(Date, 'now', () => world.date())
  t.mock.method(console, 'warn', () => {})
  t.mock.method(console, 'error', () => {})
  Object.assign(world, { random: seeded(3), lineMs: 200, diskMs: 5 })
  const [a, b] = world.macs as [(typeof world.macs)[0], (typeof world.macs)[0]]
  const doc = { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save: had }) }
  a.doc = { value: doc, version: 1 }
  b.files.set(STORE, JSON.stringify({ save: save(), shared: { id: 'a', name: 'mac-a' } }))
  await world.open(b)
  const { game } = b.run!
  const view = (place: 'strip' | 'screen') =>
    world.on(b, () => (place === 'strip' ? game.view(place, 200, 14) : game.view(place, 100, 24)))
  view('strip')
  view('screen')
  await world.advance(20_000)
  b.toasts.length = 0
  const kept = () => {
    const { party, box, bag, journey, region, evolution, evolutionStyle, isOff } = JSON.parse(a.doc.value.store).save
    return JSON.stringify([party, box, bag, journey, region, evolution, evolutionStyle, isOff])
  }
  // From now on, or from its next write on: the request never gets there, or its answer never comes.
  function silence(from: 'now' | 'before' | 'after') {
    if (from === 'now') return void (b.isCoreSilent = true)
    world.landed = (_on, by, path) => {
      const isAsked = path?.endsWith('request.json') && b.files.get(path)!.includes('doc.set')
      if (isAsked && from === 'before') b.isCoreSilent = true
      else if (isAsked) Object.assign(world, { drops: 1, random: () => 0.5 })
      else if (path === null && by === b) b.isCoreSilent = true
      if (b.isCoreSilent) Object.assign(world, { landed: () => {}, drops: 0, random: seeded(4) })
    }
  }
  // A click on one of the party, by its place, and on a choice of what the screen shows, by a word of it.
  async function click(at: number) {
    const drawn = view('strip')
    const it = drawn?.kind === 'pixels' && drawn.scene.layers.find(l => l.who === 2 + at)
    assert.ok(it)
    const n = it.img.pixels.findIndex(c => c !== CLEAR)
    const [x, y] = [it.left + (n % it.img.width) + 0.5, it.top + Math.floor(n / it.img.width) + 0.5]
    void world.on(b, () => game.input('strip', { x, y }))
    await world.advance(1000)
  }
  function press(word: string) {
    const drawn = view('screen')
    assert.ok(drawn?.kind === 'cells', word)
    const rows = drawn.lines.map(row => row.map(([text]) => text).join(''))
    const hit = drawn.hits.find(h => `${rows[h.y]!.slice(h.x0, h.x1)} `.includes(word))
    assert.ok(hit, `${word} in\n${rows.join('\n')}`)
    void world.on(b, () => game.input('screen', { type: 'down', button: 'left', x: hit.x0, y: hit.y }))
  }
  return { world, a, b, game, view, kept, silence, click, press }
}

const LINES = `add mew|pikachu|mew|random|deposit pikachu|nickname eevee Bob|give rare-candy eevee|give lucky-egg eevee
take pikachu|everstone eevee|evolve auto|buy fire stone|buy great ball 2|travel johto|release pikachu|region alola
evolution white|off`.split(/[|\n]/)
const SILENCES = [
  ['now', 12],
  ['now', 60],
  ['before', 12],
  ['before', 60],
  ['after', 12],
  ['after', 60],
] as const

for (const [from, seconds] of SILENCES)
  test(
    `every command is told as made or not, with ${seconds} s of silence from ${from}`,
    { timeout: 60_000 },
    async t => {
      for (const line of LINES) {
        const { world, b, game, kept, silence } = await opened(t)
        const was = kept()
        silence(from)
        let answer = ''
        void world.on(b, () => game.command('pokemon', line)).then(text => (answer = text))
        await world.advance(seconds * 1000)
        b.isCoreSilent = false
        await world.advance(60_000)
        const told = [answer, ...b.toasts].filter(text => text && !text.startsWith('Still working'))
        assert.equal(told.length, 1, `${line}: ${JSON.stringify([answer, ...b.toasts])}`)
        const isRefused = told[0]!.includes("can't be used now")
        if (!told[0]!.includes(UNSURE)) assert.equal(kept() !== was, !isRefused, `${line}: ${told}`)
        world.kill(b)
        t.mock.reset()
      }
    },
  )

const CHOICES = [
  ['LEAD '],
  ['ITEM', 'Lucky Egg'],
  ['ITEM', 'Rare Candy'],
  ['ITEM', 'TAKE'],
  ['EVOLVE', 'STOP'],
  ['SWAP W/ PC', 'Mew'],
  ['MOVE TO PC', 'YES'],
  ['RELEASE', 'YES'],
]
for (const [from, seconds] of SILENCES)
  test(`every choice of the menu is told to wait, then as made or not, with ${seconds} s of silence from ${from}`, async t => {
    for (const words of CHOICES) {
      const { world, b, kept, silence, click, press } = await opened(t)
      await click(1)
      for (const word of words.slice(0, -1)) {
        press(word)
        await world.advance(1000)
      }
      const was = kept()
      silence(from)
      press(words.at(-1)!)
      await world.advance(8000)
      assert.match(b.toasts.join(), /^Still working/, words.join())
      await world.advance((seconds - 8) * 1000)
      b.isCoreSilent = false
      await world.advance(60_000)
      const [told, ...more] = b.toasts.slice(1)
      assert.ok(told && !more.length, `${words}: ${JSON.stringify(b.toasts)}`)
      const isRefused = told.includes("can't be used now")
      if (!told.includes(UNSURE)) assert.equal(kept() !== was, !isRefused, `${words}: ${told}`)
      world.kill(b)
      t.mock.reset()
    }
  })

test('nothing is said of waiting for a choice that is saved soon', async t => {
  const { world, b, click, press } = await opened(t)
  await click(1)
  press('LEAD ')
  await world.advance(20_000)
  assert.deepEqual(b.toasts, ['Pikachu ♂ leads the party now (Lv 20).'])
  world.kill(b)
})

test('a nickname typed on while the one before is saved stays in its field on the strip', async t => {
  const { world, b, game, kept, silence, click, press } = await opened(t)
  const type = async (key: string) => {
    void world.on(b, () => game.input('screen', { key }))
    await world.advance(300)
  }
  await click(1)
  press('NICKNAME')
  await world.advance(1000)
  for (const key of 'Bo') await type(key)
  silence('after')
  await type('return')
  await type('b')
  await world.advance(2000)
  b.isCoreSilent = false
  const isTold = () => b.toasts.some(text => !text.startsWith('Still working'))
  // Left alone for a minute, the menu closes by itself.
  for (let n = 0; n < 45 && !isTold(); n++) await world.advance(1000)
  assert.ok(isTold())
  assert.match(kept(), /"nickname":"Bo"/)
  assert.ok(game.view('screen', 100, 24), 'the field is still there')
  await type('return')
  await world.advance(20_000)
  assert.match(kept(), /"nickname":"Bob"/)
  assert.equal(game.view('screen', 100, 24), null)
  world.kill(b)
})

// Whether they rest stays with each computer, and is written first; the first write by a new version has more to save.
test('`off` says what it did, also when another computer saved something in the same moment', async t => {
  const { world, a, b, game } = await opened(t)
  let isRefused = false
  world.landed = (_on, _by, path) => {
    if (isRefused || !path?.endsWith('request.json') || !b.files.get(path)!.includes('doc.set')) return
    isRefused = true
    const store = JSON.parse(a.doc.value.store)
    store.save.earned += 50
    a.doc = { value: { ...a.doc.value, store: JSON.stringify(store) }, version: a.doc.version + 1 }
  }
  let answer = ''
  void world.on(b, () => game.command('pokemon', 'off')).then(text => (answer = text))
  await world.advance(5000)
  assert.ok(isRefused)
  assert.match(answer, /^Your Pokémon are resting/)
  world.kill(b)
})

for (const [has, item, words, says] of [
  ['soothe-bell', 'lucky-egg', ['ITEM', 'TAKE Soothe Bell'], /changed since/],
  [undefined, 'everstone', ['EVOLVE', 'STOP EVOLVING'], /already holding an Everstone/],
  ['everstone', undefined, ['EVOLVE', 'LET IT EVOLVE'], /isn't holding anything/],
  ['everstone', 'lucky-egg', ['EVOLVE', 'LET IT EVOLVE'], /changed since/],
] as const)
  test(`${words[1]} on the strip leaves alone what another computer did meanwhile: ${item ?? 'nothing'} held`, async t => {
    const had = save()
    const holds = (s: Save, item?: string) => {
      const { heldItem: _, ...rest } = s.party[1]!
      s.party[1] = { ...rest, ...(item ? { heldItem: item } : {}) }
    }
    holds(had, has)
    const { world, a, b, click, press } = await opened(t, had)
    await click(1)
    press(words[0])
    // So long that the choice reads the party anew, though the menu shows it as it was.
    await world.advance(6000)
    const store = JSON.parse(a.doc.value.store)
    holds(store.save, item)
    a.doc = { value: { ...a.doc.value, store: JSON.stringify(store) }, version: a.doc.version + 1 }
    press(words[1])
    await world.advance(20_000)
    assert.equal(JSON.parse(a.doc.value.store).save.party[1].heldItem, item)
    assert.match(b.toasts.join(), says)
    world.kill(b)
  })
