// Evolutions: each way one comes about (by the hour: hours.mjs), each style of its screen, closed early, refused, and kept in the save.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, LV16, member } from '../party.mjs'
import { person } from '../person.mjs'

const LV15 = 790
const LV20 = 1700
const LV35 = 4700
const FRIENDS = 11 * 60 * 60_000
const box = [
  member('pichu', 'pichu', 100, { togetherMs: FRIENDS }),
  member('squirtle', 'squirtle', LV15),
  member('mantyke', 'mantyke', 100),
  member('remoraid', 'remoraid', 100),
  member('nincada', 'nincada', LV20),
  member('onix', 'onix', 100),
  member('haunter', 'haunter', 100),
  member('koffing', 'koffing', LV35),
]
const bag = { 'fire-stone': 1, 'thunder-stone': 1, 'metal-coat': 1, 'linking-cord': 1, 'rare-candy': 1 }
export const store = {
  save: { party: [member('a', 'charmander', LV16), member('b', 'eevee', 100)], box, bag, evolution: 'manual', journey },
}

// It waits for eleven evolutions.
export const cap = 240_000

export default async function (sandbox) {
  const { run, shot, restart } = sandbox
  const w = person(sandbox)
  const { now, till, says, told, key, click, say, saved, isSaved, isShut, menuOf } = w
  const is = (id, species) => isSaved(s => [...s.party, ...s.box].some(m => m.id === id && m.species === species))
  // At its far left no one stands: one colour in white, another on every row in gradient, some edges in rays.
  const isIn = style => {
    const cells = [...now().lines.slice(0, -4)].flatMap(line => [...line].slice(0, 20))
    const edges = cells.filter(c => c !== ' ').length / cells.length
    assert.equal(edges === 0 ? 'white' : edges === 1 ? 'gradient' : 'rays', style)
  }
  // Its screen, looked at and closed: the evolution goes on.
  // It has the keys only right behind a screen that had them.
  const begins = async (name, hasKeys = false, style = saved().evolutionStyle) => {
    await till(s => s.screen === 'scene' && s.overlay, 30_000)
    await sleep(1200)
    shot(`evolve-${name}`)
    isIn(style)
    console.log(`${name}: has the keys: ${now().hasKeys}`)
    if (hasKeys !== 'either') assert.equal(now().hasKeys, hasKeys)
  }
  const plays = async (name, hasKeys) => {
    await begins(name, hasKeys)
    key('escape')
    await isShut()
  }
  // To its last second, where the new form stands.
  const ends = async (name, style) => {
    await begins(name, false, style)
    await till(s => s.lines.join().includes('evolved into'), 20_000)
    shot(`evolve-${name}-end`)
    await isOver()
    await isShut()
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
  const isOver = async () => {
    await till(s => s.screen !== 'scene' && s.mood !== 'evolve', 25_000)
    // What comes within a second of the last screen takes its keys over.
    await sleep(1000)
  }
  const away = async name => {
    await isOver()
    say(`pokemon deposit ${name}`)
    await isSaved(s => s.party.every(m => m.species !== name))
  }
  await w.ready()

  // By level, told, from its menu, in the rays style, to the end.
  await told('Charmander is ready to evolve! Click it in the strip, then EVOLVE.')
  await menuOf('charmander')
  await click('EVOLVE')
  await click('EVOLVE INTO CHARMELEON NOW')
  await till(s => s.screen === 'scene' && s.overlay, 30_000)
  await sleep(500)
  assert.equal(now().hasKeys, true, 'after the menu the next key would reach an agent')
  const [{ draws, asked }, from] = [now(), Date.now()]
  await sleep(1500)
  shot('evolve-rays')
  isIn('rays')
  await sleep(4000)
  const strip = now().asked - asked
  const [frames, seconds] = [now().draws - draws + strip, (Date.now() - from) / 1000]
  console.log(`evolution: ${(frames / seconds).toFixed(1)} redraws a second, ${strip} of them the strip's in 6 s`)
  // Both ends of the time can have a frame.
  assert.ok(frames > 3 * seconds && frames <= 10 * seconds + 1, `${frames} redraws in ${seconds} s`)
  shot('evolve-rays-late')
  await till(s => s.lines.join().includes('evolved into'), 20_000)
  shot('evolve-rays-end')
  await isOver()
  await is('a', 'charmeleon')
  await told('Charmander evolved into Charmeleon!')
  shot('evolve-rays-after')

  // By a stone from the Bag, in the white style; closed early, it happens all the same.
  say('pokemon evolution white')
  await isSaved(s => s.evolutionStyle === 'white')
  await menuOf('eevee')
  await click('ITEM')
  await click('Fire Stone')
  // How long its art takes to load decides whether the menu's keys are still kept.
  await plays('white', 'either')
  await is('b', 'flareon')
  assert.equal(saved().bag['fire-stone'], undefined)

  // By friendship, in the gradient style.
  await away('flareon')
  say('pokemon evolution gradient')
  await out('pichu')
  say('pokemon evolve pichu')
  await ends('gradient')
  await is('pichu', 'pikachu')

  // Into the form of the region chosen.
  say('pokemon region alola')
  await isSaved(s => s.region === 'alola')
  await isOver()
  say('pokemon give thunder-stone pikachu')
  await plays('alola')
  await isSaved(s => s.party.some(m => m.species === 'raichu' && m.form === 'alola'))

  // From the menu too, whose row names that form.
  await away('raichu')
  say('pokemon region galar')
  await isSaved(s => s.region === 'galar')
  await out('koffing')
  await told('Koffing is ready to evolve!')
  await menuOf('koffing')
  await click('EVOLVE')
  await says('EVOLVE INTO WEEZING (GALAR) NOW')
  shot('evolve-galar-row')
  await click('EVOLVE INTO WEEZING (GALAR) NOW')
  await plays('galar', 'either')
  await isSaved(s => s.party.some(m => m.id === 'koffing' && m.species === 'weezing' && m.form === 'galar'))

  // By a trade, and by one with an item.
  await away('weezing')
  await out('haunter')
  say('pokemon give linking-cord haunter')
  await plays('cord')
  await is('haunter', 'gengar')
  await away('gengar')
  await out('onix')
  say('pokemon give metal-coat onix')
  await plays('trade')
  await is('onix', 'steelix')

  await away('steelix')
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
  // It takes the place of the Mart, and keeps its keys.
  run('pokemon.press shop')
  await says('POKé MART')
  await till(s => s.hasKeys)
  say('pokemon give rare-candy squirtle')
  await plays('auto', true)
  await is('squirtle', 'wartortle')
  await isOver()

  // Tried out only: nothing changes.
  const was = saved()
  say('pokemon-play evolve white')
  await ends('preview-white', 'white')
  assert.deepEqual(saved().party, was.party)

  await w.again(restart)
  assert.deepEqual(
    [saved().party, saved().box, saved().evolution, saved().evolutionStyle],
    [was.party, was.box, 'auto', 'gradient'],
  )
  shot('evolve-restarted')
}
