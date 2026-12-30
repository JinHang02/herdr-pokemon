// The small things two judges met on the pages, each over every species, form, item or region it touches.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Desk } from '../../src/game/desk'
import { familyOf } from '../../src/game/desk-read'
import { ITEMS } from '../../src/game/items'
import { MAX_LEVEL, titleCase } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { deskFor, inParty, boxed, SAVES, SCENES } from '../desk-sample'
import { boxOf } from './box-of'
import { drawn, WINDOWS } from './stand-in'

const { actsOf, party } = await import('../../src/herdr/view-party')
const { box } = await import('../../src/herdr/view-box')
const { dex } = await import('../../src/herdr/view-dex')
const { goodsOf, mart } = await import('../../src/herdr/view-mart')
const { region } = await import('../../src/herdr/view-region')
const { waysOf } = await import('../../src/herdr/own-tiles')

const KINDS = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
  ['regular', ...Object.keys(forms)].map(form => [species, form] as const),
)
const DEX = Object.fromEntries(Object.keys(SPECIES).map(s => [s, { seen: 1, caught: 1, firstSeen: 1 }]))
const BAG = Object.fromEntries(ITEMS.map(i => [i.id, 999]))
const SIZES = [...WINDOWS, [616, 376], [891, 562]] as [number, number][]
const one = (species: string, level: number, more: object = {}, rest: object = {}) =>
  deskFor({ ...SAVES.kanto, dex: DEX, bag: BAG, ...rest, party: [inParty('it', species, level, more)] })
const at = (desk: Desk, more: object = {}): any => ({ ...party.start(desk), at: 'it', ...more })

test('after a nickname the species is not one more type, for every species and form', () => {
  for (const [species, form] of KINDS) {
    const desk = one(species, 30, { form, nickname: 'Bo' })
    const [m] = desk.party
    const { texts } = drawn(party, desk, at(desk), [1180, 780])
    const what = `${m!.kind} · ${m!.types.map(titleCase).join(', ')}`
    assert.ok(texts.join('').replaceAll(' ', '').includes(what.replaceAll(' ', '')), `${what} in ${texts.join('|')}`)
  }
})

test('“Can evolve” stands on every one whose tile offers it now, by level or by an item in the Bag, and on none at rest', () => {
  let [byItem, atRest] = [0, 0]
  for (const [species, form] of KINDS)
    for (const [level, rest] of [
      [5, {}],
      [5, { bag: {} }],
      [60, { isOff: true }],
    ] as const) {
      const desk = one(species, level, { form }, rest)
      const s = at(desk)
      const isNow = waysOf(desk.detail('it')!, actsOf(s, desk)).some(w => w.state === 'now' && !w.offer.off)
      const { ready } = desk.party[0]!
      if (isNow && ready !== 'yes') byItem++
      if (desk.isResting && ready === 'yes') atRest++
      const { texts, parts } = drawn(party, desk, s)
      assert.equal(texts.includes('Can evolve'), isNow, `${species} ${form}`)
      assert.equal(/, can evolve\b/.test(parts.get('it').accessibility_label[0]), isNow, `${species} ${form}`)
    }
  assert.ok(byItem > 50 && atRest > 50, `${byItem} ${atRest}`)
})

test('the Mart shows what an item evolves before the sentences about yours, which are short', () => {
  // The ids and words of the side, as they stand.
  const order = (el: any): string[] =>
    typeof el === 'string' ? [el] : [...(el.of.id ? [`#${el.of.id[0]}`] : []), ...el.of.kids.flatMap(order)]
  const sweet = { heldItem: 'strawberry-sweet' }
  const long = { ...sweet, nickname: 'WWWWWWWWWWWW' }
  let [ways, said] = [0, 0]
  for (const how of [sweet, long]) {
    const desk = deskFor({
      ...SAVES.kanto,
      dex: DEX,
      bag: BAG,
      party: [inParty('p0', 'sneasel', 30, how), inParty('p1', 'eevee', 30, sweet)],
    })
    for (const item of goodsOf(desk))
      for (const size of SIZES) {
        const page = drawn(mart, desk, { ...mart.start(desk), tab: item.tab, at: item.id }, size)
        const all = order(page.whole.at(-1))
        const use = all.indexOf('#uses-0')
        const note = all.findIndex(text => /evolves only|already\.|Any Pokémon|None of yours|Put one/.test(text))
        if (use >= 0) {
          ways++
          if (note >= 0) (said++, assert.ok(use < note, `${item.id} ${size}: ${all[note]}`))
          // Rows of long names are under the pictures.
          const row = all.findIndex(text => text.startsWith('#works-'))
          if (how === long && row >= 0 && item.kind === 'hold') assert.ok(use < row, `${item.id} ${size}`)
        }
        assert.doesNotMatch(page.texts.join(' '), /would have to go back/, item.id)
      }
  }
  assert.ok(ways > 100 && said > 10, `${ways} ${said}`)
})

test('for the pointer too: the boat, a region’s three types, and the number of an alike one', () => {
  for (const { desk } of Object.values(SCENES)) {
    if (!desk) continue
    for (const item of goodsOf(desk).filter(i => i.ticket)) {
      const map = drawn(mart, desk, { ...mart.start(desk), tab: 'Tickets', at: item.id }).parts.get('map')
      if (map) assert.equal(map.tooltip[0], map.accessibility_label[0])
    }
    for (const r of desk.regions) {
      const { parts } = drawn(region, desk, { ...region.start(desk), at: r.id })
      for (const [id, of] of parts)
        if (id.startsWith('tag-') && r.types.includes(id.slice(4).toLowerCase() as never))
          assert.equal(of.tooltip[0], `${id.slice(4)}: one of the three commonest types in ${r.name}`)
    }
  }
  const sinnoh = SCENES.sinnoh.desk!
  const shown = drawn(region, sinnoh, { ...region.start(sinnoh), at: 'galar' }).parts
  assert.equal([...shown.keys()].filter(id => id.startsWith('tag-') && shown.get(id).tooltip).length, 4)
  const twins = deskFor({ ...SAVES.kanto, box: [boxed('a', 'eevee', 22), boxed('b', 'eevee', 22)] })
  const { parts } = drawn(box, twins, { ...box.start(twins), at: 'a' })
  assert.deepEqual(parts.get('under-Place 2 in the box')?.tooltip, ['Place 2 in the box'])
})

test('a Rare Candy that can’t be used keeps its name in a small window, for every species and form', () => {
  for (const [species, form] of KINDS) {
    const desk = one(species, MAX_LEVEL, { form })
    if (desk.detail('it')!.candy!.into.length) continue
    for (const size of SIZES)
      for (const view of [box, party]) {
        const { texts } = drawn(view, desk, { ...view.start(desk), at: 'it' }, size)
        const all = texts.join(' ')
        assert.match(all, /Candy/, `${species} ${form} ${size}`)
        assert.match(all, /Max level/, `${species} ${form} ${size}: ${all}`)
      }
  }
})

test('the sign of those alike does not touch the picture, for every species and form', () => {
  for (const [species, form] of KINDS) {
    const desk = deskFor({
      ...SAVES.kanto,
      dex: DEX,
      box: ['a', 'b'].map(id => boxed(id, species, 22, { form, isShiny: true, gender: 'female' })),
    })
    for (const size of SIZES) {
      const { whole, ui } = drawn(box, desk, { ...box.start(desk), at: 'a' }, size, null, () => null)
      let row: any, picture: any
      const walk = (el: any): void => {
        if (!el?.of) return
        const { of } = el
        if (of.kids.some((k: any) => k?.of?.id?.[0] === 'alike')) row = el
        if (of.absolute && of.right && of.bottom && of.kids[0]?.of?.size) picture ??= of
        of.kids.forEach(walk)
      }
      walk(whole.at(-1))
      const free =
        ui.sideWidth - picture.right[0] - picture.kids[0].of.size[0] - (size[0] > 800 && size[1] > 640 ? 24 : 14)
      const wide = boxOf(row, Infinity).w
      assert.ok(wide <= free + 4, `${species} ${form} ${size}: ${wide} in ${free}`)
    }
  }
})

test('a way that needs another region is told in one short line, for all such species', () => {
  const desk = deskFor({ ...SAVES.kanto, dex: DEX })
  const told = new Set<string>()
  for (let number = 1; number <= Object.keys(SPECIES).length; number++) {
    // The rest have no such line to draw.
    if (!JSON.stringify(familyOf(desk, number)).includes(' › region ')) continue
    const { texts } = drawn(dex, desk, { ...dex.start(desk), region: 'all', at: `${number}` })
    for (const text of texts)
      if (/“region \w+”/.test(text)) {
        assert.match(text, /^For .+ type “region \w+” in “Pokemon…”\. It takes no ticket\.$/)
        told.add(text)
      }
  }
  assert.equal(told.size, 11, [...told].join())
})
