// What waits for its hour, at noon and at 23 h of a night with a full moon, whatever the hour is: items held, a level,
// friendship, the moon; and the sky of a whole day.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { isFullMoonAt } from '../../src/game/moon.ts'
import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'

const HOUR = 3_600_000
const until = (hour, days = 0) => String(((hour + 24 - new Date().getHours()) % 24) * HOUR + days * 24 * HOUR || 1)
let full = 0
while (!isFullMoonAt(Date.now() + Number(until(23, full)))) full++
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
    box: [
      member('p', 'pancham', 4000),
      member('u', 'ursaring', 100),
      member('r', 'rockruff', 2400),
      member('e', 'eevee', 100, { togetherMs: 11 * HOUR }),
    ],
    bag: { 'razor-claw': 1, 'razor-fang': 1, 'oval-stone': 1, 'peat-block': 1 },
    evolution: 'manual',
    journey,
  },
}

export default async function (box) {
  const { env, restart, run, shot } = box
  const w = person(box)
  const { now, till, says, key, click, say, isSaved, isShut, menuOf } = w
  const of = (s, id) => s.party.find(m => m.id === id)
  const refuses = async (name, when) => {
    say(`pokemon evolve ${name}`)
    await till(s => [s.answer, s.toasts.at(-1)].some(t => t?.includes(when)), 20_000)
    assert.equal(now().screen, null)
  }
  const evolves = async (id, name, into, command = 'evolve') => {
    await till(s => s.screen !== 'scene' && s.mood !== 'evolve', 25_000)
    say(`pokemon ${command} ${name}`)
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

  env.POKEMON_E2E = until(23, full)
  await w.again(restart)
  assert.equal(now().sky[0], 'night')
  assert.equal(now().sky[3], 4, 'the full moon there is')
  await refuses('happiny', 'by day')
  await evolves('s', 'sneasel', 'weavile')
  await evolves('g', 'gligar', 'gliscor')
  // Beside Weavile, a Dark type; under the full moon; at night by level, in its own form; and by friendship.
  let last = 'gliscor'
  for (const [id, name, into, command] of [
    ['p', 'pancham', 'pangoro'],
    ['u', 'ursaring', 'ursaluna', 'give peat-block'],
    ['r', 'rockruff', 'lycanroc'],
    ['e', 'eevee', 'umbreon'],
  ]) {
    await till(s => s.screen !== 'scene' && s.mood !== 'evolve', 25_000)
    say(`pokemon deposit ${last}`)
    await isSaved(s => s.party.length === 2)
    say(`pokemon add ${name}`)
    await isSaved(s => of(s, id))
    await till(s => s.party.some(m => m.id === id), 20_000)
    await evolves(id, name, into, command)
    last = into
    if (id === 'r') await isSaved(s => of(s, id).form === 'midnight')
  }

  env.POKEMON_E2E = until(12, full + 1)
  await w.again(restart)
  await isSaved(s => of(s, 's').species === 'weavile' && of(s, 'e').species === 'umbreon')
  await evolves('h', 'happiny', 'chansey')

  // A day goes by, an hour at a time.
  const seen = [new Set(), new Set()]
  for (let hour = 13; hour < 37; hour++) {
    run(`pokemon.later ${HOUR}`)
    const h = hour % 24
    const time = h < 5 || h >= 19 ? 'night' : h < 7 ? 'dawn' : h < 17 ? 'day' : 'dusk'
    await till(s => s.sky[0] === time)
    await sleep(400)
    seen.forEach((all, i) => all.add(now().sky[i + 1]))
  }
  console.log(`a day: ${seen.map(all => [...all].join(' ')).join('; ')}`)
  assert.ok(seen[0].size > 2 && seen[1].size > 1, 'the land and the weather change by the hour')
}
