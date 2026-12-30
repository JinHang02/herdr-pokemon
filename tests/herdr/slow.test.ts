// What a person asks for in the command box or on the strip while the computer that keeps the party is silent: it is
// made or it isn't, and either is told.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { emptySave, SAVE_VERSION, UNSURE, xpForLevel } from '../../src/game/save'
import type { Save } from '../../src/game/save'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { createWorld, seeded, STORE } from './world'

const xp = xpForLevel(20)
const save = (): Save => ({
  ...emptySave(),
  party: [member('eevee', { id: 'e', xp }), member('pikachu', { id: 'p', xp, heldItem: 'soothe-bell' })],
  box: [member('mew', { id: 'm' })],
  bag: { 'rare-candy': 3, 'lucky-egg': 1 },
  earned: 20_000,
  journey: { current: 'kanto', tickets: ['johto'], starters: { kanto: { species: 'eevee' } } },
  version: SAVE_VERSION,
})

// The computer b, which plays the party that a keeps.
async function opened(t: TestContext) {
  const world = createWorld(['a', 'b'], Date.UTC(2026, 11, 28, 4))
  t.mock.method(Date, 'now', () => world.date())
  t.mock.method(console, 'warn', () => {})
  t.mock.method(console, 'error', () => {})
  Object.assign(world, { random: seeded(3), lineMs: 200, diskMs: 5 })
  const [a, b] = world.macs as [(typeof world.macs)[0], (typeof world.macs)[0]]
  const doc = { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save: save() }) }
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
  return { world, b, game, view, kept, silence }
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
