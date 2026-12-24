import { expect, test } from 'claude-code/testing'

import { fromChain, tableText } from '../../scripts/evolution-table'
import { TABLE } from '../../src/game/evolution-table'
import { comesFrom, stagesOf } from '../../src/game/evolutions'
import { SPECIES } from '../../src/game/species-data'

test('the table is what its script makes, and small', () => {
  expect(tableText().includes(TABLE), 'run scripts/evolution-table.ts').toBe(true)
  expect(TABLE.length).toBeLessThan(25_000)
})

test('every species, form and gender evolves as the game reads it from PokeAPI', () => {
  const wrong = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
    ['regular', ...Object.keys(forms)].flatMap(form =>
      ([undefined, 'female', 'male', null] as const).flatMap(gender => {
        // Of an unknown gender it is what either can become: the game has no wild card for a Burmy.
        const all = (gender === undefined ? ([undefined, 'female', 'male'] as const) : [gender]).flatMap(g =>
          fromChain(species, form, g).map(s => JSON.stringify(s)),
        )
        const own = String(stagesOf(species, form, gender).map(s => JSON.stringify(s)))
        const game = String([...new Set(all)])
        return own === game ? [] : [`${species} ${form} ${gender}: ${own}, not ${game}`]
      }),
    ),
  )
  expect(wrong).toEqual([])
})

test('a species knows where it comes from', () => {
  expect(['raichu', 'pikachu', 'pichu', 'perrserker', 'shedinja', 'manaphy'].map(comesFrom)).toEqual([
    'pikachu',
    'pichu',
    undefined,
    'meowth',
    'nincada',
    undefined,
  ])
})
