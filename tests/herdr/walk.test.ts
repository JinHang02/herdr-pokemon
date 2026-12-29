// How the party walks over the strip as it is drawn: step by step, in points of the screen.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  figuresOf,
  initialStatus,
  isAsleep,
  layersOf,
  midway,
  newScene,
  paintedBy,
  react,
  step,
} from '../../src/game/scene'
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
    yield { s, layers: figuresOf(s, lefts, WIDTH, rows, look, TOTAL).layers }
  }
}

test('they move in even steps between those of the game too, and none jumps up or down by a pixel of it', () => {
  // The game's steps are 50 ms apart, the pictures 75 or 100 at work and twice that on a stroll.
  for (const [isWork, every, most] of [
    [true, 1.5, 7.6],
    [true, 2, 10.2],
    [false, 3, 6.4],
    [false, 4, 8.6],
  ] as const) {
    const ticks = [...walk(1, isWork, 4000)].map(({ s }) => s)
    const at = (t: number) => {
      const [was, s] = [ticks[Math.ceil(t) - 1]!, ticks[Math.ceil(t)]!]
      const { layers } = figuresOf(midway(was, s, Math.ceil(t) - t), lefts, WIDTH, rows, look, TOTAL)
      return seenAt(layers.find(l => l.who === LEAD)!)
    }
    let even = 0
    for (let t = 1 + every; t < 3990; t += every) {
      const [[x, y], [wasX, wasY]] = [at(t), at(t - every)]
      const [across, up] = [Math.abs(x - wasX) * P, Math.abs(y - wasY) * P]
      const during = ticks.slice(Math.ceil(t - every) - 1, Math.ceil(t) + 1).map(s => s.actors[0]!)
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
  let naps = 0
  for (let t = 0; t < 3000; t++) {
    if (t % 600 === 0) s = react(s, 'turn-start')
    if (t % 600 === 200) s = react(s, 'turn-end')
    if (t % 600 === 400) s = { ...s, idleTicks: 1e6 }
    if (isAsleep(s)) naps++
    // The edge goes in and out by 80 pixels, one a step.
    const was = s
    s = step(s, WIDTH - 80 + Math.abs((t % 160) - 80), widths, 0, rand, TOTAL)
    for (const ago of [0.25, 0.5, 0.75])
      midway(was, s, ago).actors.forEach(({ x }, i) => {
        const [from, to] = [was.actors[i]!.x, s.actors[i]!.x]
        assert.ok(x >= Math.min(from, to) - 1e-9 && x <= Math.max(from, to) + 1e-9, `${from} to ${to} by ${x} at ${t}`)
        assert.ok(Math.abs(to - from) < 2, `${Math.abs(to - from)} in a step at ${t}`)
      })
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

test('the strip over its landscape is the whole of it', () => {
  for (const { s, layers } of walk(3, true, 200)) {
    const all = layersOf(s, lefts, WIDTH, rows, look, TOTAL)
    assert.deepEqual(all.layers.slice(all.land), layers)
  }
})
