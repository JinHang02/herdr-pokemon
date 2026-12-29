// Every page in every window from the narrowest on: nothing on it runs out of its half.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { deskFor, SAVES, SCENES } from '../desk-sample'
import { goodsFiles } from '../../src/herdr/goods'
import { iconFiles } from '../../src/herdr/icons'
import { cutIn } from './box-of'
import { drawn } from './stand-in'

const { box } = await import('../../src/herdr/view-box')
const { dex } = await import('../../src/herdr/view-dex')
const { mart } = await import('../../src/herdr/view-mart')
const { party } = await import('../../src/herdr/view-party')
const { region } = await import('../../src/herdr/view-region')

const VIEWS = { box, dex, mart, party, region } as Record<string, any>
const DESKS = [SCENES.kanto.desk!, SCENES.newPlayer.desk!, deskFor({ ...SAVES.sinnoh, money: 5_041_600 })]

// The first, the last and a few between of each list, and what lies over or in the place of it.
function statesOf(name: string, desk: any): any[] {
  const s = VIEWS[name].start(desk)
  const keys: string[] = VIEWS[name].list(s, desk).flatMap((g: any) => g.keys)
  const some = [...new Set([0, 1, 2, 3, 5, 24, 25, 60, 132, keys.length - 1].map(i => keys[i]).filter(Boolean))]
  const all = some.map(at => (VIEWS[name].choose ? VIEWS[name].choose(s, at) : { ...s, at }))
  if (name === 'dex')
    all.push(
      ...desk.regions.map((r: any) => ({ ...s, region: r.id })),
      { ...s, region: 'all' },
      { ...s, isPicking: true },
    )
  if (name === 'box')
    all.push(
      { ...s, sort: 'level' },
      { ...s, only: 'item' },
      { ...s, type: 'electric', region: 'hoenn' },
      { ...s, only: 'shiny', sort: 'number' },
    )
  return all
}

test('no part of any page is cut off at the side, in a window of any size', () => {
  const cut = new Set<string>()
  const back = { label: 'PC Box', onPress() {} }
  // As wide as Herdr's window at 250, 230, 200, 150 and 140 percent, and what lies between.
  for (const width of [480, 488, 533, 586, 607, 616, 640, 700, 800, 801, 829, 890, 960, 1180])
    for (const desk of DESKS)
      for (const [name, view] of Object.entries(VIEWS))
        for (const s of statesOf(name, desk))
          for (const from of [undefined, back]) {
            const { ui, whole } = drawn(view, desk, s, [width, width * 0.64], null, undefined, undefined, from)
            const { rail, list } = ui.size
            const half = name === 'party' ? width - rail : list
            for (const [i, el] of whole.entries())
              for (const told of cutIn(el, i < whole.length - 1 ? half : ui.sideWidth))
                cut.add(`${width} ${name}, ${told}`)
          }
  assert.deepEqual([...cut], [])
})

// Herdr mixes into the edge of a picture drawn larger than its file what lies beside it in its memory: a thin line.
test('no item is drawn larger than its file, at 250 percent either', () => {
  const files = goodsFiles(iconFiles())
  const blurred = new Set<string>()
  const walk = (el: any): void => {
    if (!el?.of) return
    const file = files[el.of.image?.split('/goods/')[1]]
    if (file && el.of.size && el.of.size[0] * 2.5 > Number(/width="(\d+)"/.exec(file)![1]) && !/-big/.test(el.of.image))
      blurred.add(`${el.of.image} at ${el.of.size[0]}`)
    el.of.kids.forEach(walk)
  }
  for (const width of [480, 640, 960, 1180])
    for (const desk of DESKS)
      for (const [name, view] of Object.entries(VIEWS))
        for (const s of statesOf(name, desk)) drawn(view, desk, s, [width, width * 0.64]).whole.forEach(walk)
  assert.deepEqual([...blurred], [])
})
