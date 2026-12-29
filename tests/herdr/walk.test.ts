// How the party walks over the strip as it is drawn: step by step, in points of the screen.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { initialStatus, isAsleep, layersOf, newScene, paintedBy, react, step } from '../../src/game/scene'
import type { Layer, Status } from '../../src/game/scene'
import { CLEAR } from '../../src/game/sprite'
import { P } from '../../src/herdr/strip'
import { dice, SIZES, TOTAL, WIDTH } from './scenes'

const LEAD = 2
const { lefts, rows } = SIZES[0]!
const look = { phase: 'day', landscape: 'meadow', weather: 'clear' } as const
// Where a layer is seen, in pixels of the game's: its left side and the ground under it.
const seenAt = ({ glide, left, top, img }: Layer) =>
  [glide?.left ?? left, (glide?.floor ?? top + img.height - 1) + 1] as const
// All but the landscape.
const figuresOf = (s: Status) => {
  const { layers, land } = layersOf(s, lefts, WIDTH, rows, look, TOTAL)
  return layers.slice(land)
}
function* walk(party: number, isWork: boolean, ticks: number, rand = dice(3)) {
  let s: Status = { ...initialStatus(), actors: [30, 90, 60].slice(0, party).map(x => newScene(x)) }
  if (isWork) s = react(s, 'turn-start')
  for (let t = 0; t < ticks; t++) {
    s = step(
      { ...s, idleTicks: 0 },
      WIDTH,
      lefts.map(l => l.width),
      0,
      rand,
      TOTAL,
    )
    yield { s, layers: figuresOf(s) }
  }
}

test('they move in even steps finer than a pixel, and none jumps up or down by a pixel of it', () => {
  // The game's steps are 50 ms apart, the pictures 100 at work and 200 on a stroll.
  for (const [isWork, every, most] of [
    [true, 2, 10.2],
    [false, 4, 8.6],
  ] as const) {
    const ticks = [...walk(1, isWork, 4000)]
    const at = (t: number) => seenAt(ticks[t]!.layers.find(l => l.who === LEAD)!)
    let even = 0
    for (let t = every; t < 4000; t += every) {
      const [[x, y], [wasX, wasY]] = [at(t), at(t - every)]
      const [across, up] = [Math.abs(x - wasX) * P, Math.abs(y - wasY) * P]
      const during = ticks.slice(t - every, t + 1).map(({ s }) => s.actors[0]!)
      assert.ok(across <= most, `${across.toFixed(1)} across at ${t}`)
      // A skip on the spot goes higher.
      if (!during.some(a => a.roam.kind === 'skip')) assert.ok(up < P, `${up.toFixed(1)} up at ${t}`)
      const { v, facing } = during[0]!
      if (!v || !during.every(a => a.v === v && a.facing === facing)) continue
      even++
      assert.ok(Math.abs(across - v * every * P) < 0.001, `${across.toFixed(2)} across at ${t}`)
    }
    assert.ok(even > 300, `${even} of them at an even pace`)
  }
})

test('nobody jumps who stops, falls asleep, or has the edge of the strip pushed against it', () => {
  const rand = dice(5)
  let s: Status = { ...initialStatus(), actors: [30, 90, 60].map(x => newScene(x)) }
  const widths = lefts.map(l => l.width)
  const drawn = () => {
    const layers = figuresOf(s)
    return [0, 1, 2].map(i => seenAt(layers.find(l => l.who === LEAD + i)!)[0])
  }
  let naps = 0
  for (let t = 0; t < 3000; t++) {
    if (t % 600 === 0) s = react(s, 'turn-start')
    if (t % 600 === 200) s = react(s, 'turn-end')
    if (t % 600 === 400) s = { ...s, idleTicks: 1e6 }
    if (isAsleep(s)) naps++
    const was = drawn()
    // The edge goes in and out by 80 pixels, one a step.
    s = step(s, WIDTH - 80 + Math.abs((t % 160) - 80), widths, 0, rand, TOTAL)
    for (const [i, x] of drawn().entries()) assert.ok(Math.abs(x - was[i]!) < 2, `${was[i]} to ${x} in a step at ${t}`)
  }
  assert.ok(naps > 100, `${naps} steps asleep`)
})

test('what goes with a Pokémon keeps its place on it, to a hundredth of a pixel', () => {
  let count = 0
  const places = new Set<string>()
  for (const { s, layers } of walk(1, true, 600)) {
    const lead = layers.findIndex(l => l.who === LEAD)
    // The bubble and its two dots, behind it.
    const [x, y] = seenAt(layers[lead]!)
    for (const [i, bubble] of layers
      .slice(0, lead)
      .filter(l => l.glide)
      .entries()) {
      const [left, floor] = seenAt(bubble)
      places.add([s.actors[0]!.facing, i, (left - x).toFixed(2), (floor - y).toFixed(2)].join())
      count++
    }
  }
  assert.ok(count > 1500)
  assert.equal(places.size, 6, [...places].join(' '))
})

test('a click meets whom it is on where they are seen, between two pixels too', () => {
  for (const { layers } of walk(1, true, 300)) {
    const { img, ...at } = layers.find(l => l.who === LEAD)!
    const [left, floor] = seenAt({ img, ...at })
    img.pixels.forEach((c, i) => {
      // In the middle of each pixel as it is shown.
      const [x, y] = [left + (i % img.width) + 0.5, floor - img.height + Math.floor(i / img.width) + 0.5]
      const met = paintedBy(Math.floor(x), Math.floor(y))
      assert.deepEqual(met, c === CLEAR ? null : { party: 0 }, `${x.toFixed(2)}, ${y.toFixed(2)}`)
    })
  }
})
