// Items held at their time of day, at noon and at 23 h whatever the hour is: Sneasel's claw, Gligar's fang, Happiny's stone.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'

const until = hour => String(((hour + 24 - new Date().getHours()) % 24) * 3_600_000 || 1)
// As a Sneasel was saved while its claw was thought to be used up by it.
const next = [{ species: 'weavile', way: { kind: 'item', item: 'razor-claw', time: 'night' } }]
export const vars = { POKEMON_E2E: until(12) }
export const store = {
  save: {
    party: [
      member('s', 'sneasel', 100, { next, gender: 'male' }),
      member('g', 'gligar', 100),
      member('h', 'happiny', 100),
    ],
    bag: { 'razor-claw': 1, 'razor-fang': 1, 'oval-stone': 1 },
    evolution: 'manual',
    journey,
  },
}

export default async function (box) {
  const { env, restart, shot } = box
  const w = person(box)
  const { now, till, says, key, click, say, isSaved, isShut, menuOf } = w
  const of = (s, id) => s.party.find(m => m.id === id)
  const refuses = async (name, when) => {
    say(`pokemon evolve ${name}`)
    await till(s => [s.answer, s.toasts.at(-1)].some(t => t?.includes(when)), 20_000)
    assert.equal(now().screen, null)
  }
  const evolves = async (id, name, into) => {
    await till(s => s.screen !== 'scene' && s.mood !== 'evolve', 25_000)
    say(`pokemon evolve ${name}`)
    await till(s => s.screen === 'scene' && s.overlay, 30_000)
    await sleep(1200)
    shot(`hours-${into}`)
    key('escape')
    await isShut()
    await isSaved(s => of(s, id).species === into)
  }
  await w.ready()
  assert.equal(now().sky[0], 'day')
  await isSaved(s => of(s, 's').next[0].way.kind === 'hold')
  for (const [species, item, id] of [
    ['sneasel', 'Razor Claw', 's'],
    ['gligar', 'Razor Fang', 'g'],
    ['happiny', 'Oval Stone', 'h'],
  ]) {
    await menuOf(species)
    await click('ITEM')
    await click(item)
    await isSaved(s => of(s, id).heldItem)
  }
  await refuses('sneasel', 'at night')
  await refuses('gligar', 'at night')
  await menuOf('sneasel')
  await click('EVOLVE')
  await says('at night')
  shot('hours-refused')
  key('escape')
  await isShut()

  env.POKEMON_E2E = until(23)
  await w.again(restart)
  assert.equal(now().sky[0], 'night')
  await refuses('happiny', 'by day')
  await evolves('s', 'sneasel', 'weavile')
  await evolves('g', 'gligar', 'gliscor')

  env.POKEMON_E2E = until(12)
  await w.again(restart)
  await isSaved(s => of(s, 's').species === 'weavile' && of(s, 'g').species === 'gliscor')
  await evolves('h', 'happiny', 'chansey')
}
