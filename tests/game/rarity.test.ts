import assert from 'node:assert/strict'
import { test } from 'node:test'

import { RARITIES, rarityOf } from '../../src/game/rarity'
import { SPECIES } from '../../src/game/species-data'

test('every species has the rarity of its tier, and a common one that of how hard it is to catch', () => {
  const wrong = Object.entries(SPECIES).filter(([species, { tier, rate }]) => {
    const due = tier !== 'common' ? tier : rate >= 120 ? 'common' : rate >= 46 ? 'uncommon' : 'rare'
    return rarityOf(species) !== due
  })
  assert.deepEqual(wrong, [])
  assert.equal(Object.keys(SPECIES).length, 905)
})

test('it changes between 45 and 46, and between 119 and 120', t => {
  const info = SPECIES.pidgey!
  const { rate } = info
  t.after(() => void (info.rate = rate))
  const at = (rate: number) => ((info.rate = rate), rarityOf('pidgey'))
  assert.deepEqual([45, 46, 119, 120].map(at), ['rare', 'uncommon', 'uncommon', 'common'])
})

test('one this version does not know has none', () => {
  assert.deepEqual(['constructor', '__proto__', 'nobody', ''].map(rarityOf), [null, null, null, null])
})

test('the six words and what they mean', () => {
  assert.deepEqual(
    Object.values(RARITIES).map(({ name, hint }) => `${name}: ${hint}`),
    [
      'Common: Easy to catch.',
      'Uncommon: Harder to catch.',
      'Rare: Hard to catch.',
      'Legendary: Very rare.',
      'Mythical: Very rare.',
      'Ultra Beast: Very rare.',
    ],
  )
})
