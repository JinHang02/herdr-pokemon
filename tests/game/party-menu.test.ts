import { expect, test } from 'claude-code/testing'

import { act, entries, isMenuAct, MENU_IDLE_MS, menuView, openMenu, pages } from '../../src/game/party-menu'
import type { Menu, MenuData } from '../../src/game/party-menu'
import { member } from './world'

const boxed = (n: number) =>
  Array.from({ length: n }, (_, i) => member(i % 2 ? 'charmander' : 'chikorita', { id: `b${i}` }))
const data = (over: Partial<MenuData> = {}): MenuData => ({
  member: member('pikachu', { id: 'p1' }),
  level: 5,
  isLead: false,
  partySize: 3,
  box: boxed(2),
  bag: [],
  evolvesNow: [],
  canEvolve: true,
  isStopped: false,
  evolves: 'Evolves with a Thunder Stone',
  summary: [],
  ...over,
})
const at = (screen: Menu['screen'], over: Partial<Menu> = {}): Menu => ({ ...openMenu('p1', 0), screen, ...over })
const labels = (m: Menu, d: MenuData) => entries(m, d).map(e => e.label)

test('the command list is the ten choices, with the spec rules for when each shows', () => {
  expect(labels(openMenu('p1', 0), data())).toEqual([
    'SUMMARY',
    'ITEM',
    'PET',
    'EVOLVE',
    'LEAD',
    'SWAP W/ PC',
    'NICKNAME',
    'MOVE TO PC',
    'RELEASE',
    'CANCEL',
  ])
  const bare = labels(openMenu('p1', 0), data({ isLead: true, canEvolve: false, box: [], partySize: 1 }))
  expect(bare).toEqual(['SUMMARY', 'ITEM', 'PET', 'NICKNAME', 'CANCEL'])
  const evolve = (d: MenuData) => entries(openMenu('p1', 0), d).find(e => e.label === 'EVOLVE')
  expect(evolve(data({ evolvesNow: ['raichu'] }))).toMatchObject({ tone: 'gold', tag: 'READY' })
  expect(evolve(data())).toEqual({ label: 'EVOLVE', tag: undefined, tone: undefined })
})

test('the item list starts with TAKE when holding, then the bag with counts and evolving stones', () => {
  const d = data({
    member: member('pikachu', { heldItem: 'oran-berry' }),
    bag: [
      ['thunder-stone', 'Thunder Stone', 2, 'Raichu'],
      ['potion', 'Potion', 1],
    ],
  })
  const list = entries(at('items'), d)
  expect(list.map(e => e.label)).toEqual(['TAKE Oran Berry', 'Thunder Stone ×2', 'Potion ×1', 'CANCEL'])
  expect(list[1]!.tag).toBe('→ Raichu')
  expect(act(at('items', { sel: 1 }), 'enter', d, 1).run).toEqual({ kind: 'give', item: 'thunder-stone' })
  expect(act(at('items'), 'enter', d, 1)).toEqual({ menu: null, run: { kind: 'take', item: 'oran-berry' } })
})

test('14 boxed make 3 pages of 6 + CANCEL, pages wrap and reset the cursor', () => {
  const d = data({ box: boxed(14) })
  const m = at('swap', { sel: 3 })
  expect(pages(m, d)).toBe(3)
  expect(entries(m, d)).toHaveLength(7)
  expect(entries(at('swap', { page: 2 }), d)).toHaveLength(3)
  expect(act(at('swap', { page: 2, sel: 1 }), 'next', d, 1).menu).toMatchObject({ page: 0, sel: 0 })
  expect(act(at('swap'), 'prev', d, 1).menu).toMatchObject({ page: 2, sel: 0 })
  const bag = data({ bag: Array.from({ length: 9 }, (_, i): [string, string, number] => [`i${i}`, `Item${i}`, 1]) })
  expect(pages(at('items'), bag)).toBe(2)
})

test('a swap pick runs the swap for that boxed Pokémon on the page', () => {
  const d = data({ box: boxed(14) })
  expect(act(at('swap', { page: 1 }), { pick: 2 }, d, 1)).toEqual({
    menu: null,
    run: { kind: 'swap', boxId: 'b8' },
  })
})

test('typing in the swap list keeps names that start with it and resets the page', () => {
  const d = data({ box: boxed(14) })
  const m = act(at('swap', { page: 2, sel: 2 }), { typed: 'ch' }, d, 1).menu!
  expect(m).toMatchObject({ typed: 'ch', page: 0, sel: 0 })
  expect(pages(m, d)).toBe(3)
  const some = act(at('swap'), { typed: 'chi' }, d, 1).menu!
  expect(labels(some, d)).toHaveLength(7)
  expect(labels(some, d)[0]).toContain('Chikorita')
  expect(labels(act(at('swap'), { typed: 'charm' }, d, 1).menu!, d)).toHaveLength(7)
  expect(labels(act(at('swap'), { typed: 'zz' }, d, 1).menu!, d)).toEqual(['CANCEL'])
})

test('back from a screen, by x, CANCEL, NO or Enter on SUMMARY, puts the cursor on the choice that opened it', () => {
  const d = data()
  const open = (sel: number) => act(at('cmd', { sel }), 'enter', d, 1).menu!
  expect(act(open(7), 'close', d, 1).menu).toMatchObject({ screen: 'cmd', sel: 7 })
  expect(act(open(8), 'enter', d, 1).menu).toMatchObject({ screen: 'cmd', sel: 8 })
  expect(act(open(0), 'enter', d, 1).menu).toMatchObject({ screen: 'cmd', sel: 0 })
  const evolve = act(at('cmd'), { pick: 3 }, d, 1).menu!
  expect(act(evolve, 'enter', d, 1).menu).toMatchObject({ screen: 'cmd', sel: 3 })
})

test('close goes back one screen, then closes; the idle limit closes too', () => {
  const d = data()
  expect(act(at('swap', { typed: 'c' }), 'close', d, 1).menu).toMatchObject({ screen: 'cmd', typed: '', sel: 0 })
  expect(act(openMenu('p1', 0), 'close', d, 1).menu).toBeNull()
  expect(act(openMenu('p1', 0), 'down', d, MENU_IDLE_MS + 1).menu).toBeNull()
  expect(act(openMenu('p1', 0), 'down', d, MENU_IDLE_MS).menu).toMatchObject({ sel: 1, at: MENU_IDLE_MS })
})

test('arrows wrap in a list, step by column in a grid, and left/right turn the page in a one-column list', () => {
  const d = data()
  expect(act(openMenu('p1', 0), 'up', d, 1).menu?.sel).toBe(9)
  expect(act(openMenu('p1', 0), 'right', d, 1).menu?.sel).toBe(5)
  expect(act(at('cmd', { sel: 5 }), 'left', d, 1).menu?.sel).toBe(0)
  expect(act(at('cmd', { sel: 3 }), 'right', d, 1).menu?.sel).toBe(8)
  expect(act(at('swap'), 'right', data({ box: boxed(14) }), 1).menu).toMatchObject({ page: 1, sel: 0 })
  expect(act(at('cmd'), { hover: 4 }, d, 1).menu?.sel).toBe(4)
  expect(act(at('cmd'), { hover: 99 }, d, 1).menu?.sel).toBe(0)
})

test('the command list runs or opens a screen; every run closes the menu', () => {
  const d = data()
  const pick = (i: number) => act(openMenu('p1', 0), { pick: i }, d, 1)
  expect(pick(0).menu?.screen).toBe('summary')
  expect(pick(1).menu?.screen).toBe('items')
  expect(pick(2)).toEqual({ menu: null, run: { kind: 'pet' } })
  expect(pick(3).menu?.screen).toBe('evolve')
  expect(pick(4)).toEqual({ menu: null, run: { kind: 'lead' } })
  expect(pick(5).menu?.screen).toBe('swap')
  expect(pick(6).menu?.screen).toBe('name')
  expect(pick(7).menu?.screen).toBe('deposit')
  expect(pick(8).menu?.screen).toBe('release')
  expect(pick(9).menu).toBeNull()
  expect(act(at('summary'), 'enter', d, 1).menu?.screen).toBe('cmd')
})

test('the evolve screen: evolve now, the Everstone toggle, cancel', () => {
  const d = data({ evolvesNow: ['raichu', 'raichu-alola'] })
  expect(labels(at('evolve'), d)).toEqual([
    'CANCEL',
    'STOP EVOLVING',
    'EVOLVE INTO RAICHU NOW',
    'EVOLVE INTO RAICHU-ALOLA NOW',
  ])
  expect(act(at('evolve', { sel: 3 }), 'enter', d, 1).run).toEqual({ kind: 'evolve', into: 'raichu-alola' })
  expect(labels(at('evolve'), data({ isStopped: true }))).toEqual(['CANCEL', 'LET IT EVOLVE AGAIN'])
  expect(act(at('evolve', { sel: 1 }), 'enter', data({ isStopped: true }), 1).run).toEqual({
    kind: 'take',
    item: 'everstone',
  })
  // Not ready, Enter alone never stops it.
  expect(labels(at('evolve'), data())).toEqual(['CANCEL', 'STOP EVOLVING'])
  expect(act(at('evolve'), 'enter', data(), 1)).toMatchObject({ menu: { screen: 'cmd' } })
})

test('one that gets ready, or no longer is, while its evolve screen is open turns no row into another', () => {
  const [not, ready] = [data(), data({ evolvesNow: ['raichu'] })]
  const open = (d: MenuData) => act(at('cmd', { sel: 3 }), 'enter', d, 1).menu!
  const did = (m: Menu, d: MenuData) => act(m, 'enter', d, 1).run
  expect(did(open(ready), ready)).toEqual({ kind: 'evolve', into: 'raichu' })
  expect(did(open(not), ready)).toBeUndefined()
  expect(did(act(open(not), 'down', not, 1).menu!, ready)).toEqual({ kind: 'give', item: 'everstone' })
  expect(did(open(ready), not)).toBeUndefined()
})

test('a list that changes under the cursor, for the other computer bought or used one, never puts another in its place', () => {
  const stone = (name: string, n = 1): MenuData['bag'][number] => [name, name, n]
  const [fire, water, leaf] = [stone('fire'), stone('water'), stone('leaf')]
  const chosen = (m: Menu, d: MenuData) => act(m, 'enter', d, 1)
  const on = (d: MenuData, ...keys: ('down' | 'next')[]) =>
    [...keys].reduce((m, key) => act(m, key, d, 1).menu!, act(openMenu('p1', 0), { pick: 1 }, d, 1).menu!)
  const was = data({ bag: [water, leaf] })
  for (const [m, item] of [
    [on(was), 'water'],
    [on(was, 'down'), 'leaf'],
  ] as const) {
    expect(chosen(m, data({ bag: [fire, stone('water', 3), leaf] })).run).toEqual({ kind: 'give', item })
    const many = Array.from({ length: 6 }, (_, i) => stone(`a${i}`))
    expect(chosen(m, data({ bag: [...many, water, leaf] })).run).toEqual({ kind: 'give', item })
    // Used up there: back, as by CANCEL.
    expect(chosen(m, data({ bag: [fire, stone('sun'), stone('moon')] }))).toMatchObject({ menu: { screen: 'cmd' } })
  }
  expect(chosen(on(was, 'down', 'down'), data({ bag: [fire, water, leaf] }))).toMatchObject({ menu: { screen: 'cmd' } })
  // Nor when it holds something now, for TAKE comes first.
  const holding = data({ ...was, member: member('pikachu', { id: 'p1', heldItem: 'oran-berry' }) })
  expect(chosen(on(was), holding).run).toEqual({ kind: 'give', item: 'water' })
  const box = boxed(9)
  const swap = act(act(openMenu('p1', 0), { pick: 5 }, data({ box }), 1).menu!, 'down', data({ box }), 1).menu!
  expect(chosen(swap, data({ box: box.slice(1) })).run).toEqual({ kind: 'swap', boxId: 'b1' })
})

test('a choice that comes or goes on another computer never puts another one under the cursor', () => {
  const some = { box: boxed(2), partySize: 3 }
  const ways: [string, Partial<MenuData>][] = [
    ['it leads now', { isLead: true }],
    ['it leads no longer', { isLead: false }],
    ['the box is empty', { box: [] }],
    ['it is alone', { partySize: 1 }],
    ['it has evolved for the last time', { canEvolve: false }],
    ['two ways at once', { evolvesNow: ['espeon', 'umbreon'] }],
    ['the other way', { evolvesNow: ['umbreon'] }],
    ['held back', { isStopped: true }],
  ]
  let count = 0
  for (const screen of ['cmd', 'evolve'] as const)
    for (const [before, from] of ways)
      for (const [after, to] of ways) {
        const [was, now] = [data({ ...some, ...from }), data({ ...some, ...to })]
        let m = at(screen)
        for (let n = 1; n < labels(m, was).length; n++) {
          m = act(m, 'down', was, 1).menu!
          const label = labels(m, was)[m.sel]!
          const what = `${screen}, ${label}: ${before}, then ${after}`
          const did = act(m, 'enter', now, 1)
          if (labels(m, now).includes(label))
            expect([what, did]).toEqual([what, act(m, { pick: labels(m, now).indexOf(label) }, now, 1)])
          else expect([what, did.run]).toEqual([what, undefined])
          count++
        }
      }
  expect(count > 500).toBe(true)
})

test('a click takes what was drawn in that row, whatever changed since, or nothing when that is gone', () => {
  const stone = (name: string): MenuData['bag'][number] => [name, name, 1]
  const [fire, water] = [stone('fire'), stone('water')]
  const drawn = (m: Menu, d: MenuData, label: string) => {
    const empty = Array.from({ length: 20 }, (): [string, string, string][] => [[' '.repeat(80), '', '']])
    const { lines, hits } = menuView(m, d, empty)!
    const rows = lines.map(row => row.map(([t]) => t).join(''))
    const hit = hits.find(h => rows[h.y]!.slice(h.x0, h.x1).includes(label))!.act
    expect(isMenuAct(hit)).toBe(true)
    return hit
  }
  const open = openMenu('p1', 0)
  const was = data({ bag: [water, stone('leaf')] })
  const items = act(open, { pick: 1 }, was, 1).menu!
  const click = drawn(items, was, 'water')
  expect(act(items, click, data({ bag: [fire, water] }), 1).run).toEqual({ kind: 'give', item: 'water' })
  const gone = act(items, click, data({ bag: [fire] }), 1)
  expect([gone.run, gone.menu?.screen]).toEqual([undefined, 'items'])
  const cancel = drawn(items, was, 'CANCEL')
  expect(act(items, cancel, data({ bag: [fire, water, ...was.bag] }), 1).menu?.screen).toBe('cmd')

  const box = boxed(3)
  const swap = act(open, { pick: 5 }, data({ box }), 1).menu!
  const second = drawn(swap, data({ box }), 'Charmander')
  expect(act(swap, second, data({ box: box.slice(1) }), 1).run).toEqual({ kind: 'swap', boxId: 'b1' })
  expect(act(swap, second, data({ box: [box[0]!, box[2]!] }), 1).run).toBeUndefined()

  // The choices too: one that comes or goes moves those after it.
  const lead = drawn(open, data({ canEvolve: false }), 'LEAD')
  expect(act(open, lead, data(), 1).run).toEqual({ kind: 'lead' })
  // Two quick clicks on ITEM: the second is not for the Bag, which nobody saw yet.
  const item = drawn(open, was, 'ITEM')
  expect(act(act(open, item, was, 1).menu!, item, was, 1).run).toBeUndefined()
  for (const bad of [{ pick: 1, of: 2 }, { pick: 1, to: 'x' }, { of: 'x' }]) expect(isMenuAct(bad)).toBe(false)
})

test('deposit and release start on NO; YES runs it', () => {
  const d = data()
  for (const [screen, kind] of [
    ['deposit', 'deposit'],
    ['release', 'release'],
  ] as const) {
    const m = at(screen)
    expect(labels(m, d)).toEqual(['NO', screen === 'deposit' ? 'YES, MOVE IT' : 'YES'])
    expect(act(m, 'enter', d, 1).menu?.screen).toBe('cmd')
    expect(act({ ...m, sel: 1 }, 'enter', d, 1)).toEqual({ menu: null, run: { kind } })
  }
  expect(entries(at('release'), d)[1]!.tone).toBe('red')
  expect(entries(at('deposit'), d)[1]!.tone).toBe('blue')
})

test('the name screen: letters (x too) fill the field, Enter saves, CANCEL or Backspace on empty goes back', () => {
  const d = data()
  const m = act(at('name'), { typed: 'x' }, d, 1).menu!
  expect(m).toMatchObject({ screen: 'name', typed: 'x' })
  // SAVE keeps the field open: a refused name stays there to fix; a saved one closes it (register.tsx).
  expect(act(act(m, { typed: 'xy' }, d, 1).menu!, 'enter', d, 1)).toMatchObject({
    menu: { screen: 'name', typed: 'xy' },
    run: { kind: 'nickname', name: 'xy' },
  })
  expect(act(at('name'), 'enter', d, 1).run).toEqual({ kind: 'nickname', name: '' })
  expect(act(at('name'), { typed: '' }, d, 1).menu?.screen).toBe('cmd')
  expect(act(m, { typed: '' }, d, 1).menu).toMatchObject({ screen: 'name', typed: '' })
  const cancel = act(at('name'), 'down', d, 1).menu!
  expect(act(cancel, 'enter', d, 1).menu?.screen).toBe('cmd')
})

test('opening the name screen shows the current nickname, and typed text resets on any screen change', () => {
  const d = data({ member: member('pikachu', { nickname: 'Sparky' }) })
  const m = act(at('cmd', { sel: 6 }), 'enter', d, 1).menu!
  expect(m).toMatchObject({ screen: 'name', typed: 'Sparky' })
  expect(act(m, 'close', d, 1).menu?.typed).toBe('')
})

test('typing on the name screen moves the cursor back to SAVE, so Enter after typing saves', () => {
  const d = data()
  const onCancel = act(at('name'), 'down', d, 1).menu!
  const typed = act(onCancel, { typed: 'Zap' }, d, 1).menu!
  expect(typed.sel).toBe(0)
  expect(act(typed, 'enter', d, 1).run).toEqual({ kind: 'nickname', name: 'Zap' })
})

test('typing on a screen with no text field closes the menu and hands the text to the prompt', () => {
  const d = data()
  for (const screen of ['cmd', 'summary', 'items', 'evolve', 'deposit', 'release'] as const) {
    expect(act(at(screen), { typed: '/p' }, d, 1), screen).toEqual({
      menu: null,
      run: { kind: 'prompt', text: '/p' },
    })
    // Backspace there types nothing: the menu stays.
    expect(act(at(screen), { typed: '' }, d, 1).menu?.screen, screen).toBe(screen)
  }
  expect(act(at('name'), { typed: 'p' }, d, 1).menu).toMatchObject({ screen: 'name', typed: 'p' })
  expect(act(at('swap'), { typed: 'p' }, d, 1).menu).toMatchObject({ screen: 'swap', typed: 'p' })
})

test('Backspace on an empty swap filter goes back, as on the name screen', () => {
  const d = data()
  expect(act(at('swap'), { typed: '' }, d, 1).menu?.screen).toBe('cmd')
  expect(act(at('swap', { typed: 'c' }), { typed: '' }, d, 1).menu).toMatchObject({ screen: 'swap', typed: '' })
})

test('item labels name the item, not its id', () => {
  const d = data({
    member: member('pikachu', { heldItem: 'kings-rock' }),
    box: [member('eevee', { heldItem: 'thunder-stone' })],
  })
  expect(labels(at('items'), d)[0]).toBe("TAKE King's Rock")
  expect(labels(at('swap'), d)[0]).toMatch(/· Thunder Stone$/)
})

test('the swap list finds a name typed without its signs, and a nickname of signs alone', () => {
  const box = ['flabebe', 'mr-mime', 'ho-oh', 'farfetchd', 'nidoran-f', 'porygon-z', 'eevee'].map(s => member(s))
  const called = ['★☆', 'J.R', 'ピカ', '♀♂'].map(nickname => member('chikorita', { nickname }))
  const d = data({ box: [...box, member('flareon'), member('mew'), ...called] })
  const found = (typed: string) => labels(at('swap', { typed }), d).slice(0, -1)
  for (const [typed, name] of [
    ['flabebe', 'Flabébé'],
    ['mr mime', 'Mr. Mime'],
    ['hooh', 'Ho-Oh'],
    ['ho-oh', 'Ho-Oh'],
    ["farfetch'd", "Farfetch'd"],
    ['farfetchd', "Farfetch'd"],
    ['nidoran f', 'Nidoran♀'],
    ['porygon z', 'Porygon-Z'],
    ['eevee ', 'Eevee'],
    ['★', '★☆'],
    ['jr', 'J.R'],
    ['nidoran♀', 'Nidoran♀'],
    ['ピ', 'ピカ'],
    ['♀', '♀♂'],
  ] as const)
    expect([typed, found(typed).length, found(typed)[0]?.startsWith(name)]).toEqual([typed, 1, true])
  // Letters it doesn't know are no reason to leave them out.
  for (const typed of ['☆', '♂', 'eピ', 'mew♀']) expect([typed, ...found(typed)]).toEqual([typed])
  expect(found('')).toHaveLength(6)
})

test('a list that got shorter shows its last page, and turns on from there', () => {
  for (const screen of ['swap', 'items'] as const) {
    const d = data({ box: boxed(8), bag: boxed(8).map(b => [b.id, b.id, 1]) })
    const m = at(screen, { page: 4 })
    expect(entries(m, d)).toHaveLength(3)
    expect(act(m, 'prev', d, 1).menu?.page).toBe(0)
    // The cursor stays on a row there is, CANCEL at the end.
    expect(act({ ...m, sel: 5 }, 'up', d, 1).menu?.sel).toBe(1)
    expect(entries(m, data({ box: [], bag: [] }))).toHaveLength(1)
  }
})
