// A save from before Pokémon came with a level: each is lifted once, one message says why, and a new start changes nothing.
import assert from 'node:assert/strict'

import { journey } from '../party.mjs'
import { sights } from '../windows.mjs'

const { levelsOf } = await import('../../src/game/levels.ts')
const { level } = await import('../../src/game/save.ts')
const { SIZES } = await import('../../src/herdr/strip.ts')
const { inParty } = await import('../../tests/desk-sample.ts')

const low = (id, species, more) => inParty(id, species, 1, more)
export const store = {
  save: {
    party: [low('p', 'charmander'), low('q', 'pidgeot'), low('r', 'raichu', { evolutions: 1 })],
    box: ['venusaur', 'eevee', 'mewtwo', 'magikarp', 'gyarados', 'caterpie'].map(name => low(name, name)),
    earned: 12_345,
    journey,
  },
}

export default async function (box) {
  const w = sights(box, 'party')
  const { saved, isSaved, now, till, look } = w
  const levels = () => [...saved().party, ...saved().box].map(m => level(m.xp))
  // The partner, one that came evolved, and one that was a Pikachu when it came.
  const kinds = ['pidgeot', 'pikachu', ...store.save.box.map(m => m.species)]
  await w.ready()
  await isSaved(() => levels().every(lv => lv >= 3))
  // At the very first start the strip gets its height a moment after the party.
  await till(s => s.toasts.length && s.height === SIZES.normal && s.party.every(m => Number.isFinite(m.x)))
  box.shot('levels-strip')
  const [partner, ...others] = levels()
  console.log(`lifted to ${levels()}`)
  assert.equal(partner, 5)
  others.forEach((lv, i) => {
    const [lowest, highest] = levelsOf(kinds[i], 'regular')
    assert.ok(lv >= lowest && lv <= highest, `${kinds[i]} at ${lv}`)
  })
  const { balance, toasts } = now()
  assert.deepEqual(toasts, ['Pokémon now come at a level that fits their kind, so some of yours went up.'])
  assert.deepEqual(
    now().party.map(m => m.level),
    levels().slice(0, 3),
  )

  await w.open()
  await look('levels')
  box.run('pokemon.box')
  await w.desk(d => d.tab === 'box' && d.renders)
  await look('levels-box')

  const { party, box: stored } = saved()
  await w.again(box.restart)
  await till(s => s.party.every(m => Number.isFinite(m.x)))
  assert.deepEqual([saved().party, saved().box, now().balance, now().toasts], [party, stored, balance, []])
}
