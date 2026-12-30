import { createHash } from 'node:crypto'

import { expect, test } from 'claude-code/testing'

import {
  forSale,
  isItemId,
  itemById,
  itemName,
  ITEMS,
  MAX_BAG,
  splitGive,
  TABS,
  withArticle,
} from '../../src/game/items'

test('the Mart sells 47 items in six tabs, at the prices the spec sets', () => {
  expect(MAX_BAG).toBe(999)
  expect(TABS).toEqual(['Balls', 'Stones', 'For evolving', 'Special', 'Hold items', 'Other'])
  expect(TABS.map(t => forSale().filter(i => i.tab === t).length)).toEqual([5, 10, 18, 11, 2, 1])
  expect(
    forSale()
      .filter(i => i.kind === 'ball')
      .map(i => [i.id, i.price]),
  ).toEqual([
    ['great-ball', 300],
    ['ultra-ball', 600],
    ['net-ball', 1000],
    ['dusk-ball', 1000],
    ['timer-ball', 1000],
  ])
  expect(itemById('thunder-stone')).toMatchObject({ name: 'Thunder Stone', kind: 'evolve', price: 3000 })
  expect(itemById('metal-coat')).toMatchObject({ tab: 'For evolving', kind: 'evolve', price: 5000 })
  expect(itemById('razor-claw')).toMatchObject({ kind: 'hold', price: 5000 })
  expect(itemById('linking-cord')).toMatchObject({ tab: 'Special', kind: 'evolve', price: 5000 })
  expect(itemById('rare-candy')).toMatchObject({ kind: 'candy', price: 4800 })
  expect(itemById('soothe-bell')?.price).toBe(4000)
  expect(itemById('lucky-egg')?.price).toBe(10000)
  // The Everstone is known (it can be held) but never sold: /pokemon everstone gives one free.
  expect(itemById('everstone')?.isSold).toBe(false)
  expect(forSale().some(i => i.id === 'everstone')).toBe(false)
})

test('every item has its game name and a description, and ids are plain names', () => {
  for (const i of ITEMS) {
    expect(i.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expect(i.text.length).toBeGreaterThan(30)
    expect(i.color).toMatch(/^#[0-9a-f]{6}$/)
  }
  expect(itemById('kings-rock')?.name).toBe("King's Rock")
  expect(itemById('up-grade')?.name).toBe('Up-Grade')
  expect(itemById('thunder-stone')?.text).toBe(
    'A peculiar stone that can make certain species of Pokémon evolve. It has a distinct thunderbolt pattern.',
  )
  expect(isItemId('fire-stone')).toBe(true)
  expect(isItemId('gimmighoul-coin')).toBe(false)
  expect(isItemId('constructor')).toBe(false)
  expect(itemName('dusk-stone')).toBe('Dusk Stone')
})

test('the items are, field for field, those the Mart had as objects: a save keeps their ids', () => {
  const fields = JSON.stringify(ITEMS.filter(i => i.kind !== 'ball').map(i => Object.entries(i).sort()))
  expect(createHash('sha256').update(fields).digest('hex').slice(0, 16)).toBe('876520276dbface5')
})

test('a/an, and finding the item in a give, first or last', () => {
  expect(withArticle('Thunder Stone')).toBe('a Thunder Stone')
  expect(withArticle('Ice Stone')).toBe('an Ice Stone')
  expect(withArticle('Up-Grade')).toBe('an Up-Grade')
  expect(splitGive(['thunder', 'stone', 'pikachu'])).toEqual({ item: itemById('thunder-stone'), rest: ['pikachu'] })
  expect(splitGive(['mr', 'mime', 'moon', 'stone'])).toEqual({ item: itemById('moon-stone'), rest: ['mr', 'mime'] })
  expect(splitGive(['kings', 'rock', 'slowpoke'])).toEqual({ item: itemById('kings-rock'), rest: ['slowpoke'] })
  expect(splitGive(['scroll', 'of', 'waters', 'kubfu'])?.item.id).toBe('scroll-of-waters')
  expect(splitGive(['rare', 'candy'])).toEqual({ item: itemById('rare-candy'), rest: [] })
  expect(splitGive(['pikachu'])).toBeNull()
  expect(splitGive([])).toBeNull()
})

// What a Pokémon goes on holding. One it holds only until it evolves (Razor Claw, Oval Stone), and one the games have
// it hold that evolves at once here (Metal Coat), is looked for by who wants to evolve.
const KEPT = ['lucky-egg', 'soothe-bell', 'everstone']

test('every item is on the one shelf a player looks for it on', () => {
  for (const i of ITEMS) {
    const shelf =
      i.kind === 'ball'
        ? ['Balls']
        : i.kind === 'candy'
          ? ['Other']
          : KEPT.includes(i.id)
            ? ['Hold items']
            : i.kind === 'evolve' && i.tab === 'Stones'
              ? ['Stones']
              : ['For evolving', 'Special']
    expect([i.id, shelf.includes(i.tab), TABS.includes(i.tab)]).toEqual([i.id, true, true])
    expect([i.id, i.tab === 'Stones']).toEqual([i.id, i.kind === 'evolve' && / Stone$/.test(i.name)])
  }
  expect(
    ITEMS.filter(i => i.tab === 'Hold items')
      .map(i => i.id)
      .sort(),
  ).toEqual([...KEPT].sort())
  expect(ITEMS.filter(i => i.kind === 'hold' && i.tab === 'For evolving').map(i => i.id)).toEqual([
    'razor-claw',
    'razor-fang',
    'oval-stone',
    'strawberry-sweet',
  ])
  expect(ITEMS.length).toBe(48)
})
