// Evolutions: each way one comes about, each style of its screen, closed early, refused, and kept in the save.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, LV16, member } from '../party.mjs'
import { person } from '../person.mjs'

const LV15 = 790
const LV20 = 1700
const FRIENDS = 11 * 60 * 60_000
const box = [
  member('pichu', 'pichu', 100, { togetherMs: FRIENDS }),
  member('squirtle', 'squirtle', LV15),
  member('sneasel', 'sneasel', 100),
  member('happiny', 'happiny', 100),
  member('mantyke', 'mantyke', 100),
  member('remoraid', 'remoraid', 100),
  member('nincada', 'nincada', LV20),
  member('onix', 'onix', 100),
]
const bag = { 'fire-stone': 1, 'metal-coat': 1, 'razor-claw': 1, 'oval-stone': 1, 'rare-candy': 1 }
export const store = {
  save: { party: [member('a', 'charmander', LV16), member('b', 'eevee', 100)], box, bag, evolution: 'manual', journey },
}

export default async function (sandbox) {
  const { run, shot, restart } = sandbox
  const w = person(sandbox)
  const { now, till, says, told, key, click, say, saved, isSaved, menuOf } = w
  const is = (id, species) => isSaved(s => [...s.party, ...s.box].some(m => m.id === id && m.species === species))
  // Its screen, looked at and closed: the evolution goes on.
  const plays = async name => {
    await till(s => s.screen === 'scene', 30_000)
    await sleep(1200)
    shot(`evolve-${name}`)
    key('escape')
    await till(s => !s.lines.length)
  }
  const out = async (...names) => {
    for (const name of names) {
      say(`pokemon add ${name}`)
      await isSaved(s => s.party.some(m => m.id === name))
      await till(s => s.party.some(m => m.id === name), 20_000)
    }
  }
  // An answer that took a download comes as a toast.
  const answers = text => till(s => [s.answer, s.toasts.at(-1)].some(t => t?.includes(text)), 20_000)
  const isOver = () => till(s => s.screen !== 'scene' && s.mood !== 'evolve', 25_000)
  const away = async name => {
    await isOver()
    say(`pokemon deposit ${name}`)
    await isSaved(s => s.party.every(m => m.species !== name))
  }
  await w.ready()

  // By level, from its menu, in the rays style, to the end.
  await menuOf('charmander')
  await click('EVOLVE')
  await click('EVOLVE INTO CHARMELEON NOW')
  await till(s => s.screen === 'scene', 30_000)
  assert.equal(now().hasKeys, false, 'what the person types still goes to the agent')
  const [{ draws }, from] = [now(), Date.now()]
  await sleep(2000)
  shot('evolve-rays')
  await sleep(4000)
  const rate = ((now().draws - draws) * 1000) / (Date.now() - from)
  console.log(`evolution: ${rate.toFixed(1)} redraws a second`)
  assert.ok(rate > 3 && rate <= 11, `${rate} redraws a second`)
  shot('evolve-rays-late')
  await isOver()
  await is('a', 'charmeleon')
  shot('evolve-rays-after')

  // By a stone from the Bag, in the white style; closed early, it happens all the same.
  say('pokemon evolution white')
  await isSaved(s => s.evolutionStyle === 'white')
  await menuOf('eevee')
  await click('ITEM')
  await click('Fire Stone')
  await plays('white')
  await is('b', 'flareon')
  assert.equal(saved().bag['fire-stone'], undefined)

  // By friendship, in the gradient style.
  await away('flareon')
  say('pokemon evolution gradient')
  await out('pichu')
  say('pokemon evolve pichu')
  await plays('gradient')
  await is('pichu', 'pikachu')

  // By an item traded.
  await away('pikachu')
  await out('onix')
  say('pokemon give metal-coat onix')
  await plays('trade')
  await is('onix', 'steelix')

  // By an item held at its time of day, on this Mac's own clock: the other one is told when. At dusk both are.
  await away('steelix')
  const DAY = ['happiny', 'oval-stone', 'day', 'chansey']
  const NIGHT = ['sneasel', 'razor-claw', 'night', 'weavile']
  const [phase] = now().sky
  const [due, later] = phase === 'night' ? [NIGHT, DAY] : [DAY, NIGHT]
  console.log(`held item: ${phase}`)
  for (const [name, item, when, into] of [later, due]) {
    await out(name)
    say(`pokemon give ${item} ${name}`)
    await isSaved(s => s.party.find(m => m.id === name)?.heldItem === item)
    say(`pokemon evolve ${name}`)
    if (name === later[0] || phase === 'dusk') {
      await answers(when === 'day' ? 'by day' : 'at night')
      assert.equal(now().screen, null)
      await away(name)
    } else {
      await plays('held')
      await is(name, into)
      await away(into)
    }
  }

  // Beside a species in the party.
  await out('mantyke')
  say('pokemon evolve mantyke')
  await answers('Remoraid')
  await out('remoraid')
  say('pokemon evolve mantyke')
  await plays('party')
  await is('mantyke', 'mantine')

  // One that brings another along.
  await away('mantine')
  await away('remoraid')
  await out('nincada')
  say('pokemon evolve nincada')
  await plays('shed')
  await is('nincada', 'ninjask')
  await isSaved(s => [...s.party, ...s.box].some(m => m.species === 'shedinja'))

  // By itself, once a Rare Candy brings the level.
  await away('ninjask')
  await isOver()
  if (saved().party.length === 3) await away('shedinja')
  say('pokemon evolve auto')
  await isSaved(s => s.evolution === 'auto')
  await out('squirtle')
  say('pokemon give rare-candy squirtle')
  await plays('auto')
  await is('squirtle', 'wartortle')
  await isOver()

  // Tried out only: nothing changes.
  const was = saved()
  say('pokemon-play evolve rays')
  await plays('preview')
  await isOver()
  assert.deepEqual(saved().party, was.party)

  await w.again(restart)
  assert.deepEqual([saved().party, saved().box, saved().evolution, saved().evolutionStyle], [was.party, was.box, 'auto', 'gradient'])
  shot('evolve-restarted')
}
