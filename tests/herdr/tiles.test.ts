// The shared parts of the pages' tiles, drawn without a screen.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { familyOf } from '../../src/game/desk-read'
import type { EvoStep } from '../../src/game/desk'
import { RARITIES, rarityOf } from '../../src/game/rarity'
import type { Rarity } from '../../src/game/rarity'
import { emptySave } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { deskFor } from '../desk-sample'
import { boxOf } from './box-of'
import './stand-in'

const K = await import('../../src/herdr/kit')
const { goodPath } = await import('../../src/herdr/goods')
const { chainsOf } = await import('../../src/herdr/view-dex')
const { ARROW, growthArrow, moreMenu, RARITY_LOOK, rarityBadge, tile } = await import('../../src/herdr/tiles')

let clock = 0
let said: string[]
const say = (text: string) => () => void said.push(text)
const cx = {
  bind_keys() {},
  new: () => ({ set_props() {}, release() {} }),
  focus_handle: () => ({ focus() {}, release() {} }),
  timer: { after() {} },
  notify() {},
  stop_propagation() {},
} as any
const uiOf = (width: number) => {
  const ui = new K.Ui(cx, width, 640)
  ui.begin('box')
  return ui
}
let ui: InstanceType<typeof K.Ui>
beforeEach(t => {
  ;(t as unknown as import('node:test').TestContext).mock.method(Date, 'now', () => clock)
  clock += 10_000
  said = []
  ui = uiOf(960)
})
const key = (key: string) =>
  ui.press({ key, keystroke: key, is_held: false, modifiers: {} } as Parameters<typeof ui.press>[0], cx)
// As the frame does it.
const drawn = (part: () => unknown): any => {
  ui.begin('box')
  const el = part()
  ui.settle(null)
  return el
}
const find = (el: any, id: string): any =>
  el?.of?.id?.[0] === id ? el.of : el?.of?.kids.map((kid: any) => find(kid, id)).find(Boolean)

const ALL = Object.keys(RARITIES) as Rarity[]

test('the word and the sign of each rarity can be read, in the dark and in light', t => {
  t.after(() => void delete (globalThis as { background?: string }).background)
  for (const background of ['#101010', '#ffffff']) {
    Object.assign(globalThis, { background })
    for (const rarity of ALL) {
      const { of } = rarityBadge(uiOf(960), rarity) as any
      assert.ok(K.contrast(of.bg[0], of.text_color[0]) >= 4.5, rarity)
      assert.equal(of.bg[0], RARITY_LOOK[rarity].fill)
    }
  }
  assert.equal(new Set(ALL.map(r => RARITY_LOOK[r].icon)).size, 6)
  assert.equal(new Set(ALL.map(r => RARITY_LOOK[r].fill)).size, 6)
})

test('the badge of every species says its word, the small one to a screen reader alone', () => {
  for (const species of Object.keys(SPECIES)) {
    const rarity = rarityOf(species)!
    const { name, hint } = RARITIES[rarity]
    const [large, small] = [false, true].map(isSmall => (rarityBadge(ui, rarity, { isSmall }) as any).of)
    for (const it of [large, small]) assert.deepEqual(it.accessibility_label, [`${name}. ${hint}`], species)
    assert.deepEqual([large.kids.includes(name), small.kids.includes(name)], [true, false], species)
  }
})

test('a tile is pressed by pointer and keys, and one that is off says why and does nothing', () => {
  const draw = (off?: string) =>
    drawn(() => tile(ui, { id: 'candy', label: 'Use Rare Candy', children: [], onPress: say('candy'), off }))
  draw().of.on_click[0]({}, cx)
  ui.go('candy', cx)
  clock += 1000
  key('enter')
  assert.deepEqual(said, ['candy', 'candy'])
  const { of } = draw('Waiting for studio')
  clock += 1000
  of.on_click[0]({}, cx)
  key('enter')
  key('space')
  assert.equal(said.length, 2)
  assert.deepEqual(of.accessibility_label, ['Use Rare Candy. Waiting for studio'])
  assert.deepEqual([of.tooltip, of.text_color, of.hover], [['Waiting for studio'], [ui.p.muted], undefined])
  // Tab still comes to it, or its reason would be the pointer's alone.
  assert.deepEqual(
    ui.stops.map(stop => stop.id),
    ['candy'],
  )
})

test('a tile without an act is no button, and says why it is off all the same', () => {
  const { of } = tile(ui, {
    id: 'evo',
    label: 'Evolves into Raichu',
    children: [],
    off: 'Evolving is off',
    grow: 2,
  }) as any
  assert.deepEqual([ui.stops, of.on_click, of.role, of.flex_grow], [[], undefined, ['group'], [2]])
  assert.deepEqual(of.accessibility_label, ['Evolves into Raichu. Evolving is off'])
})

const menu = (off?: string) =>
  drawn(() =>
    moreMenu(ui, {
      id: 'more',
      items: [
        { label: 'Nickname', off: 'no', onPress: say('name') },
        { label: 'Release…', isBad: true, onPress: say('release') },
      ],
      off,
    }),
  )
test('the ⋯ button opens its menu by keys, and Escape closes that alone', () => {
  ui.keys = { onShut: say('shut') }
  menu()
  ui.go('more', cx)
  key('enter')
  assert.equal(ui.open, 'more')
  menu()
  key('escape')
  assert.deepEqual([ui.open, ui.at, said], ['', 'more', []])
  menu()
  key('escape')
  assert.deepEqual(said, ['shut'])
  key('down')
  menu()
  key('enter')
  assert.equal(ui.open, 'more', 'what is off does nothing')
  key('down')
  clock += 1000
  key('enter')
  assert.deepEqual([said.at(-1), ui.open, ui.at], ['release', '', 'more'])
})
test('a ⋯ button that is off opens nothing, and shuts what it had open', () => {
  menu()
  ui.go('more', cx)
  key('enter')
  assert.equal(ui.open, 'more')
  const of = find(menu('Waiting for studio'), 'more')
  assert.equal(ui.open, '')
  for (const by of ['enter', 'space', 'down']) key(by)
  of.on_click[0]({}, cx)
  assert.equal(ui.open, '')
  assert.deepEqual(of.accessibility_label, ['More. Waiting for studio'])
})

test('every way to evolve there is fits its arrow, and every item has its picture', () => {
  const names = Object.keys(SPECIES)
  const dex = Object.fromEntries(names.map(name => [name, { seen: 1, shiny: 0, first: 5, caught: 1 }]))
  const desk = deskFor({ ...emptySave(), dex })
  const texts = new Set<string>()
  const items = new Set<string>()
  let pages = 0
  const walk = ({ ways, next }: EvoStep): void => {
    for (const { text, item } of ways) {
      texts.add(text)
      if (item) items.add(item)
    }
    next.forEach(walk)
  }
  names.forEach((name, i) => {
    familyOf(desk, i + 1).forEach(walk)
    for (const form of ['regular', ...Object.keys(SPECIES[name]!.forms)]) {
      pages++
      for (const { stages } of chainsOf(desk.page(i + 1, form)!, familyOf(desk, i + 1), desk))
        for (const step of stages.flat()) for (const { text } of step.ways) texts.add(text)
    }
  })
  assert.equal(pages, 905 + 424)
  assert.ok(texts.size > 50 && items.size > 20, `${texts.size} texts, ${items.size} items`)
  const wide: string[] = []
  for (const [i, width] of [640, 960].entries())
    for (const text of texts) {
      const arrow = growthArrow(uiOf(width), { text }) as any
      assert.ok(arrow.of.kids.includes(text))
      assert.deepEqual(arrow.of.max_w, [ARROW[i]])
      // Herdr breaks a line between words only.
      for (const word of text.split(' '))
        if (boxOf(word, Infinity, arrow.of.text_size[0]).w > ARROW[i]!) wide.push(`${width}: ${word} of ${text}`)
    }
  assert.deepEqual(wide, [])
  for (const item of items) {
    const path = goodPath(item)
    assert.ok(path, item)
    const arrow = growthArrow(ui, { item: { path, mark: 'item' } }) as any
    assert.deepEqual(arrow.of.kids[0].of.image, path, item)
  }
})
