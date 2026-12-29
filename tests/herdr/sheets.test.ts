import './stand-in'

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { layersOf } from '../../src/game/scene'
import type { Layers } from '../../src/game/scene'
import type { Pixels } from '../../src/game/sprite'
import { creature, shots, SIZES } from './scenes'
import type { Shot } from './scenes'

const { scene, slack } = await import('../../src/herdr/cells')
const { createPictures } = await import('../../src/herdr/pictures')
const { createSheets } = await import('../../src/herdr/sheets')
const { boxesOf, P, runsOf } = await import('../../src/herdr/strip')

// A view as `cx.new` answers it: each element says yes to any name.
class Entity {
  sheet: { render(): any }
  release: () => void
  constructor(sheet: Entity['sheet'], release: () => void) {
    Object.assign(this, { sheet, release })
  }
}
const count = (el: any): number =>
  el instanceof Entity ? 0 : (el.of.kids ?? []).reduce((n: number, kid: any) => n + 1 + count(kid), 0)

// A strip whose pictures never come, in a Herdr that draws a view when it is new or told to, and no other time.
function strip() {
  const pictures = createPictures({
    appHome: () => '',
    exec: async () => ({ code: 0, stdout: '', stderr: '' }),
    writeTextFile: () => new Promise(() => {}),
  })
  const sheets = createSheets(pictures)
  const due = new Set<Entity>()
  const drawnAs = new Map<Entity, any>()
  const stops = { isOn: false, count: 0 }
  const cx = {
    new: (Sheet: new () => { render(): any }) => {
      const it: Entity = new Entity(new Sheet(), () => void drawnAs.delete(it))
      due.add(it)
      return it
    },
    notify: (it: Entity) => void due.add(it),
  }
  return {
    pictures,
    sheets,
    drawnAs,
    /** `isOn`: Herdr stops each view's drawing, and shows an error in its place. */
    stops,
    /** How many elements the strip's own drawing takes, and each view's that is drawn for it. */
    draw(drawn: Layers) {
      sheets.prepare(drawn, cx as any)
      const out = scene(drawn, P, P, pictures, 60, sheets)
      const views = out.flatMap(function inside({ of }: any): Entity[] {
        return of.kids?.flatMap((kid: any) => (kid instanceof Entity ? [kid] : inside(kid))) ?? []
      })
      assert.equal(new Set(views).size, views.length, 'Herdr takes a view once in a drawing')
      const drew = views.filter(view => due.delete(view))
      const { shown } = pictures
      if (stops.isOn)
        pictures.shown = () => {
          throw new Error('stopped')
        }
      for (const view of drew)
        try {
          drawnAs.set(view, view.sheet.render())
        } catch {
          drawnAs.delete(view)
          stops.count++
        }
      pictures.shown = shown
      return {
        out,
        views,
        own: out.length + out.reduce((n, el) => n + count(el), 0),
        apart: drew.flatMap(view => (drawnAs.has(view) ? [count(drawnAs.get(view))] : [])),
      }
    },
  }
}

const sceneOf = ({ status, look }: Shot, lefts: Pixels[], total: number, rows = 14) =>
  layersOf(status, lefts, total - 24, rows, look, total)

// Herdr stops a drawing of 50 ms. On a Mac at rest an element takes some 20 µs, on the PC it was slow on four times that.
test('no drawing of the strip takes more than 250 elements itself nor one of its views more than 400, whoever is in the party and however wide the window', () => {
  const dear = [creature(40, 28, 3), creature(38, 27, 5), creature(41, 28, 7)]
  assert.ok(runsOf(dear[0]!).length > 634, 'more blocks than 19 of 20 Pokémon have')
  for (const total of [324, 688]) {
    const it = strip()
    for (const shot of shots(SIZES[0]!)) {
      const { own, apart } = it.draw(sceneOf(shot, dear, total))
      assert.ok(Math.max(0, ...apart) <= 400, `${shot.name}, ${total} columns: ${apart} elements in its views`)
      assert.ok(own <= 250, `${shot.name}, ${total} columns: ${own} elements`)
    }
  }
})

test('a landscape and a pose are drawn once, however long the party walks over the one in the other', () => {
  const it = strip()
  const { lefts } = SIZES[0]!
  const [shot] = shots(SIZES[0]!)
  const { status, look } = shot!
  const first = it.draw(sceneOf(shot!, lefts, 324))
  assert.equal(first.apart.length, 4, 'the landscape and the three')
  for (let t = 1; t < 9; t++) {
    const actors = status.actors.map(a => ({ ...a, x: a.x + t }))
    assert.deepEqual(it.draw(layersOf({ ...status, actors, t }, lefts, 300, 14, look, 324)).apart, [])
  }
  // Another light, over the same three.
  const { apart } = it.draw(sceneOf({ ...shot!, look: { ...look, phase: 'dusk' } }, lefts, 324))
  assert.equal(apart.length, 1)
  it.sheets.release()
  assert.equal(it.drawnAs.size, 0)
})

test('two alike have a view each, and what finds none is drawn with the strip', () => {
  const it = strip()
  const img = creature(20, 20, 3)
  const layers = Array.from({ length: 26 }, (_, i) => ({ img, left: i, top: 0, clip: 27, who: 0 }))
  const land = { img: creature(60, 28, 5), left: 0, top: 0, clip: 27, who: 0 }
  const { views, own } = it.draw({ layers: [land, ...layers], width: 60, height: 28 })
  assert.equal(views.length, 24)
  assert.ok(own > 3 * runsOf(img).length)
})

test('in views of their own the layers show what they show without, to the pixel', () => {
  const it = strip()
  for (const [n, shot] of [...shots(SIZES[0]!)].entries()) {
    if (n % 7) continue
    const drawn = sceneOf(shot, SIZES[0]!.lefts, 324)
    const { out } = it.draw(drawn)
    const flat: number[][] = []
    const paint = (el: any, x: number, y: number) => {
      const { left: [l] = [0], top: [t] = [0], w: [w] = [0], h: [h] = [0], bg, kids = [] } = el.of
      if (bg) flat.push([x + l, y + t, w, h, parseInt(bg[0].slice(1), 16)])
      for (const kid of kids) paint(kid instanceof Entity ? it.drawnAs.get(kid) : kid, x + l, y + t)
    }
    for (const el of out) paint(el, 0, 0)
    // A view may hold what is out of sight, and the strip leaves out what a visitor's place between two pixels brings in.
    const seen = (boxes: number[][]) =>
      boxes.filter(([x, y, w]) => y! >= 0 && x! < 323 * P && x! + w! > P).map(box => box.map(n => n.toFixed(3)).join())
    assert.deepEqual(
      seen(flat),
      seen(
        boxesOf(drawn).map(({ x, y, w, h, colour, glide }) => [
          (x + (glide ? glide.x - glide.left : 0)) * P,
          (y + (glide ? glide.y - glide.top : 0)) * P,
          w * P + slack(),
          h * P + slack(),
          parseInt(colour!.slice(1), 16),
        ]),
      ),
      shot.name,
    )
  }
})

test('a view that Herdr stopped is drawn again with the next step, the landscape simpler, but not for ever', t => {
  t.mock.method(console, 'error', () => {})
  const it = strip()
  const { lefts } = SIZES[0]!
  const [shot] = shots(SIZES[0]!)
  const drawn = sceneOf(shot!, lefts, 324)
  it.stops.isOn = true
  assert.deepEqual(it.draw(drawn).apart, [])
  assert.equal(it.stops.count, 4, 'the landscape and the three')
  it.stops.isOn = false
  // The landscape's rows in the strip at first, then in a view.
  const again = it.draw(drawn)
  assert.ok(again.views.length === 3 && again.views.every(view => it.drawnAs.has(view)), 'an error stands there')
  assert.ok(it.pictures.isSlow())
  assert.deepEqual(it.draw(drawn).apart, [drawn.height])

  const slow = strip()
  slow.stops.isOn = true
  for (let i = 0; i < 20; i++) slow.draw(drawn)
  const { count } = slow.stops
  assert.ok(count > 4 && count <= 15, `${count} drawings, three of each at most`)
  for (let i = 0; i < 20; i++) slow.draw(drawn)
  assert.equal(slow.stops.count, count)
})

test('a picture is shown as large as its file is, at any zoom, or its pixels would blend', () => {
  const pictures = { ...strip().pictures, of: () => ({ path: 'a.svg', isLoaded: true }) }
  const { status, look } = shots(SIZES[0]!).next().value as Shot
  const drawn = layersOf(status, SIZES[0]!.lefts, 300, SIZES[0]!.rows, look, 324)
  for (const zoom of [0.8, 0.9, 1, 1.1, 1.3]) {
    const sizes = scene(drawn, P, P * zoom, pictures, 60).flatMap(function inside({ of }: any): number[] {
      return of.image ? [of.w[0] * zoom, of.h[0] * zoom] : of.kids.flatMap(inside)
    })
    assert.ok(sizes.length > 8)
    for (const size of sizes) assert.ok(Math.abs(size - Math.round(size)) < 1e-6, `${size} points at ${zoom}`)
  }
})
