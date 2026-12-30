import { expect, test } from 'claude-code/testing'

import { hold, take } from '../../src/game/desk-do'
import { itemById } from '../../src/game/items'
import { emptySave, formatBag, loadSave, releaseMember } from '../../src/game/save'
import type { Save } from '../../src/game/save'
import { ART, begin, cmd, KIT, member } from './world'

test('items of a newer version are kept, in the Bag and held, through every change; what is no item is not', () => {
  const orb = 'future-orb'
  const m = (id: string, heldItem: unknown = orb) => member('pikachu', { id, heldItem: heldItem as string })
  const many = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`future-${i}`, 1]))
  const first = loadSave({ party: [m('a'), m('b')], box: [m('c')], bag: { [orb]: 2, 'fire-stone': 1, 'lucky-egg': 1 } })
  const s = loadSave(JSON.parse(JSON.stringify(first)))
  expect(s).toEqual(first)
  expect([...s.party, ...s.box!].map(it => it.heldItem)).toEqual([orb, orb, orb])
  expect(s.bag).toEqual({ [orb]: 2, 'fire-stone': 1, 'lucky-egg': 1 })
  const saves = [
    take(s, 'a').save,
    hold(s, 'a', itemById('lucky-egg')!).save,
    (releaseMember(s, { place: 'party', at: 0 }, 'a') as { save: Save }).save,
  ]
  for (const it of saves) expect(loadSave(it).bag![orb]).toBe(3)
  const text = formatBag(s, 0)
  expect(text).toContain('Newer         Future Orb ×2')
  expect(text).toContain('holds a Future Orb')
  expect(formatBag(loadSave({ bag: { [orb]: 1 } }), 0)).not.toContain('Empty')
  // Neither names no item could have, nor more of them than there will ever be.
  const odd = [
    '',
    'Future Orb',
    'future_orb',
    '../orb',
    '-orb',
    'constructor',
    'x'.repeat(41),
    5,
    null,
    {},
    ['future-orb'],
  ]
  for (const id of [...odd, '__proto__', 'toString', 'hasOwnProperty'])
    expect('heldItem' in loadSave({ party: [m('a', id)] }).party[0]!).toBe(false)
  const bag = JSON.parse(
    '{"__proto__": 3, "constructor": 3, "toString": 3, "Future Orb": 3, "a": 0, "b": -1, "c": "3"}',
  )
  expect(loadSave({ bag: { ...bag, everstone: 4 } }).bag).toBe(undefined)
  expect(loadSave({ bag: JSON.parse('{"__proto__": 3, "future-orb": 5000}') }).bag).toEqual({ [orb]: 999 })
  const kept = loadSave({ bag: { ...many, 'fire-stone': 2 } }).bag!
  expect([Object.keys(kept).length, kept['fire-stone']]).toEqual([101, 2])
})

test('the party list never says of a Pokémon of a newer version that it has no evolution', KIT, async ($, on) => {
  const party = [member('futuremon', { next: [] }), member('pikachu')]
  await begin($, on, { ...emptySave(), party }, ART)
  expect(await cmd($, 'pokemon', 'party')).toMatch(/Futuremon .*comes from a newer version/)
})
