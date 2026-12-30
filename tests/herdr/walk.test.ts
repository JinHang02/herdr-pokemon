// How the party walks over the strip as it is drawn: step by step, in points of the screen.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  carryActors,
  initialStatus,
  isAsleep,
  layersOf,
  newPlace,
  newScene,
  paintedBy,
  react,
  setApart,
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
    const width = WIDTH - 80 + Math.abs((t % 160) - 80)
    // As the strip does when it is drawn: asleep too, all are kept inside.
    s = { ...s, actors: s.actors.map((a, i) => ({ ...a, x: Math.min(a.x, width - widths[i]!) })) }
    s = step(s, width, widths, 0, rand, TOTAL)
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

// How much of the time two of them are over each other, and the most of one that another is over, as a share of it.
function together(widths: number[], width: number, isWork: boolean, ticks: number) {
  const rand = dice(7)
  const keys = widths.map((_, i) => `${i}`)
  const actors = carryActors([], keys, [], (i, others) => newPlace(i, others, widths, width, rand))
  let s: Status = { ...initialStatus(), actors }
  if (isWork) s = react(s, 'turn-start')
  let [over, most, walked] = [0, 0, 0]
  for (let t = 0; t < ticks; t++) {
    const was = s.actors
    s = step({ ...s, idleTicks: 0, fx: [] }, width, widths, 0, rand, width)
    let isOver = false
    s.actors.forEach((a, i) => {
      const speed = Math.abs(a.x - was[i]!.x)
      walked += speed
      assert.ok(a.x >= 0 && a.x <= Math.max(0, width - widths[i]!), `${a.x} of ${width}`)
      // No faster than it eases, brakes and comes to a stand, unless it turned round.
      if (a.facing === was[i]!.facing) assert.ok(Math.abs(a.v - was[i]!.v) < 0.181, `${was[i]!.v} to ${a.v} at ${t}`)
      s.actors.slice(0, i).forEach((b, j) => {
        const shared = Math.min(a.x + widths[i]!, b.x + widths[j]!) - Math.max(a.x, b.x)
        if (shared > 0.5) isOver = true
        most = Math.max(most, shared / Math.min(widths[i]!, widths[j]!))
      })
    })
    if (isOver) over++
  }
  return { over: over / ticks, most, perMinute: walked / widths.length / (ticks / 1200) }
}

test('one to six of them, of any size, keep off each other on a strip with room, and walk all the same', () => {
  // The largest and the smallest too, at both sizes of the strip.
  const parties = [
    [20, 18, 22, 19, 21, 17],
    [40, 7, 20, 9, 34, 12],
    [20, 4, 10, 5, 17, 6],
  ]
  for (const all of parties)
    for (let n = 1; n <= 6; n++)
      for (const width of [48, 90, 136, 430])
        for (const isWork of [false, true]) {
          const widths = all.slice(0, n)
          // With the gaps between them and a few steps for each.
          if (widths.reduce((sum, w) => sum + w + 5, 0) > width) continue
          const { over, perMinute } = together(widths, width, isWork, 20_000)
          const what = `${widths.join()} on ${width}${isWork ? ' at work' : ''}`
          assert.equal(over, 0, what)
          assert.ok(perMinute > 40, `${what}: ${perMinute.toFixed(0)} a minute`)
        }
})

test('without room for all they stand over each other in part, and nobody is hidden', () => {
  for (const [widths, width] of [
    [[20, 18, 22], 48],
    [[40, 38, 34], 90],
    [[10, 9, 11], 24],
  ] as const)
    for (const isWork of [false, true]) {
      const { over, most } = together([...widths], width, isWork, 20_000)
      assert.ok(over > 0 && most < 0.8, `${widths.join()} on ${width}: ${most.toFixed(2)} of one`)
    }
})

test('on a strip that has changed they are off each other at once, of every width, and stay so', () => {
  const rand = dice(11)
  const roll = (most: number) => Math.floor(rand() * (most + 1))
  // The widest at the normal size is 42 pixels.
  for (let own = 3; own <= 42; own++)
    for (let n = 2; n <= 6; n++)
      for (const [was, width] of [
        [430, 260],
        [430, 60],
        [60, 430],
        [90, 44],
      ] as const) {
        const widths = Array.from({ length: n }, (_, i) => (i ? 3 + roll(39) : own))
        // Under way, as the walk leaves them, then all in one heap at the edge or in the middle.
        const actors = widths.map(w => ({ ...newScene(roll(Math.max(0, was - w))), v: 0.5, facing: 1 as const }))
        const heap = actors.map(a => ({ ...a, x: Math.floor(width / 2) }))
        for (const before of [actors, heap]) {
          const what = `${widths.join()} from ${was} to ${width}`
          let s: Status = { ...initialStatus(), actors: setApart(before, widths, width), isWorking: true }
          const hasRoom = widths.reduce((sum, w) => sum + w + 5, 0) <= width
          for (let t = 0; t < 40; t++) {
            s.actors.forEach((a, i) => {
              assert.ok(a.x >= 0 && a.x + widths[i]! <= width + 0.01, `${a.x}: ${what}`)
              s.actors.slice(0, i).forEach((b, j) => {
                const middles = Math.abs(a.x + widths[i]! / 2 - b.x - widths[j]! / 2)
                const shared = (widths[i]! + widths[j]!) / 2 - middles
                if (hasRoom) assert.ok(shared <= 0.5, `${shared} at ${t}: ${what}`)
                else if (!t && n <= 3) assert.ok(middles > 0.3, `one on the other: ${what}`)
              })
            })
            s = step(s, width, widths, 0, rand, width)
          }
          // Set apart already, nobody moves.
          const stood = setApart(before, widths, width)
          assert.equal(setApart(stood, widths, width), stood, what)
        }
      }
})

test('around the campfire each has its own seat, whatever their sizes', () => {
  const widths = [8, 20, 30, 12]
  let s: Status = { ...initialStatus(), actors: [0, 90, 60, 30].map(x => newScene(x)), isWorking: true }
  s = react(s, 'camp-start')
  for (let t = 0; t < 400; t++) s = step(s, WIDTH, widths, 0, dice(3), TOTAL)
  const seats = s.actors.map(({ x }, i) => [x, x + widths[i]!] as const).sort((a, b) => a[0] - b[0])
  seats.slice(1).forEach(([x], i) => assert.ok(x > seats[i]![1], `${seats.join(' | ')}`))
})
