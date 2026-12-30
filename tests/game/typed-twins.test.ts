// Commands as they are typed with two of one name: the question keeps the rest of what was typed.
import { expect, test } from 'claude-code/testing'

import { emptySave, xpForLevel } from '../../src/game/save'
import type { Save } from '../../src/game/save'
import { begin, cmd, KIT, member } from './world'

const twins = () => [member('eevee', { xp: xpForLevel(20) }), member('eevee', { xp: xpForLevel(20) })]

test('with two Eevee, a branch named asks which one and keeps the branch', KIT, async ($, on) => {
  const bag = { 'water-stone': 2 }
  await begin($, on, { ...emptySave(), evolution: 'manual', party: twins(), bag } as Save)
  for (const [typed, hint] of [
    ['evolve eevee vaporeon', 'evolve eevee 2 vaporeon'],
    ['evolve eevee into vaporeon', 'evolve eevee 2 vaporeon'],
    ['give water stone eevee vaporeon', 'give water-stone eevee 2 vaporeon'],
    ['give water stone eevee into vaporeon', 'give water-stone eevee 2 into vaporeon'],
  ] as const) {
    const said = await cmd($, 'pokemon', typed)
    expect(said).toMatch(/^Which Eevee\?/)
    expect(said.split('\n').pop()).toBe(`Add the number: /pokemon ${hint}`)
  }
})

test('with two Eevee, naming one asks which and keeps the new name', KIT, async ($, on) => {
  const party = twins().map(m => ({ ...m, isShiny: true }))
  const w = await begin($, on, { ...emptySave(), party } as Save)
  expect(await cmd($, 'pokemon', 'nickname eevee Bob')).toMatch(/nickname eevee 2 Bob$/)
  // No new name in these: every word is about which one.
  for (const [typed, hint] of [
    ['eevee', 'eevee 2'],
    ['shiny eevee', 'shiny eevee 2'],
    ['lv 20 eevee', 'lv 20 eevee 2'],
    ['eevee 5', 'eevee 2'],
  ])
    expect(await cmd($, 'pokemon', `nickname ${typed}`)).toMatch(new RegExp(`/pokemon nickname ${hint}$`))
  await cmd($, 'pokemon', 'nickname eevee 2 Bob')
  expect(w.saveNow().party.map(m => m.nickname)).toEqual([undefined, 'Bob'])
})

test('one who isn’t there in that look is said to be missing, and no hint names another', KIT, async ($, on) => {
  const party = [member('eevee', { isShiny: true }), member('pikachu'), member('raichu', { form: 'alola' })]
  await begin($, on, { ...emptySave(), evolution: 'manual', party, bag: { 'water-stone': 2 } } as Save)
  for (const [typed, missing] of [
    ['evolve shiny pikachu', 'shiny pikachu'],
    ['give water stone shiny vaporeon', 'shiny vaporeon'],
    ['give water stone shiny pikachu', 'shiny pikachu'],
    ['evolve alolan pidgey', 'alolan pidgey'],
    ['give water stone alolan pidgey', 'alolan pidgey'],
  ] as const)
    expect(await cmd($, 'pokemon', typed)).toMatch(new RegExp(`^No ${missing} in your party`))
})
