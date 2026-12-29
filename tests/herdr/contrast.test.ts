// Every text and sign the five pages draw, on what it is drawn on, for each pair of types there is, in the dark and in
// light. What lies over another part without being in it (a level over a picture) is told by the colours in kit.test.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SPECIES } from '../../src/game/species-data'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { boxed, deskFor, inParty, saveOf, SAVES } from '../desk-sample'
import { drawn, WINDOWS } from './stand-in'

const { contrast, mix } = await import('../../src/herdr/look')
const VIEWS: Record<string, any> = {
  dex: (await import('../../src/herdr/view-dex')).dex,
  box: (await import('../../src/herdr/view-box')).box,
  party: (await import('../../src/herdr/view-party')).party,
  mart: (await import('../../src/herdr/view-mart')).mart,
  region: (await import('../../src/herdr/view-region')).region,
}
const NAMES = Object.keys(SPECIES)
const KINDS = [...new Map(NAMES.map(name => [SPECIES[name]!.types.join(), name])).values()]
const tickets = TRAVEL_REGIONS.slice(1).map(r => r.id)
const bag = { 'fire-stone': 3, 'thunder-stone': 1, 'rare-candy': 3, 'lucky-egg': 1, 'great-ball': 2 }
const over = (c: string, on: string) => (c.length > 7 ? mix(on, c.slice(0, 7), parseInt(c.slice(7, 9), 16) / 255) : c)

test('every text (4.5 to 1) and every sign (3 to 1) on the five pages can be read, on every type', t => {
  t.after(() => void delete (globalThis as { background?: string }).background)
  const low = new Set<string>()
  let count = 0
  const read = (el: any, on: string, ink: string, where: string): void => {
    const of = el?.of
    if (of?.bg) on = over(of.bg[0], on)
    if (of?.text_color) ink = of.text_color[0]
    const text = of ? of.svg : `${el ?? ''}`.trim()
    if (text && ++count && contrast(over(ink, on), on) < (of ? 3 : 4.5)) low.add(`${where}: ${text}, ${ink} on ${on}`)
    for (const kid of of?.kids ?? []) read(kid, on, ink, where)
  }
  for (const background of ['#101010', '#ffffff']) {
    Object.assign(globalThis, { background })
    const see = (name: string, desk: ReturnType<typeof deskFor>, more: object = {}, off: string | null = null) => {
      const s = { ...VIEWS[name].start(desk), ...more }
      const { ui, whole } = drawn(VIEWS[name], desk, s, WINDOWS[3], off)
      const { fill, ink } = ui.p.family.region
      const isSea = name === 'region'
      for (const el of whole) read(el, isSea ? fill : ui.p.ground, isSea ? ink : ui.p.ink, `${name} ${s.at}`)
    }
    for (const save of Object.values(SAVES))
      for (const name of Object.keys(VIEWS))
        for (const off of [null, 'It rests just now']) see(name, deskFor(save), {}, off)
    for (const how of ['released', 'sighted']) {
      const desk = deskFor(saveOf({ [how]: NAMES, tickets }))
      for (const kind of KINDS) see('dex', desk, { at: `${NAMES.indexOf(kind) + 1}`, region: 'all' })
      for (const { id } of TRAVEL_REGIONS) see('region', desk, { at: id })
    }
    const desk = deskFor(saveOf({ box: KINDS.map((kind, i) => boxed(`b${i}`, kind, 20, { isShiny: i % 2 > 0 })), bag }))
    for (const { id } of desk.box) see('box', desk, { at: id })
    for (const kind of KINDS) {
      const desk = deskFor(saveOf({ party: [inParty('p0', kind, 60), inParty('p1', 'eevee', 20)], bag }))
      for (const more of [{}, { edit: 'item' }, { edit: 'evo' }, { name: 'a b' }])
        see('party', desk, { at: 'p0', ...more })
    }
  }
  assert.ok(count > 50_000, `${count}`)
  assert.deepEqual([...low], [])
})
