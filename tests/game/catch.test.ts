import { expect, test } from 'claude-code/testing'

import {
  BALL_SPIN,
  ballAt,
  ballOverlays,
  BALLS,
  ballsNow,
  BURST,
  CAUGHT,
  catchChance,
  clickPixels,
  DROP,
  FLY,
  MISS,
  readClick,
  restSpot,
  SHRINK,
  startThrow,
  stepThrow,
  WOBBLE,
  wildLook,
  wobblesFor,
} from '../../src/game/catch'
import type { Moment, Throw, ThrowEvent } from '../../src/game/catch'
import { forSale, FREE_BALL } from '../../src/game/items'

test('the ball rests in front of the visitor, kept whole inside the band when it stands at an edge', () => {
  // Whole in sight: in front of its middle, bottom on the ground row.
  expect(restSpot(30, 8, 100, 40)).toEqual({ x: 34, y: 37 })
  // Mostly off the left or right edge: the ball (4 wide, x-2 … x+1) still fits in the band.
  expect(restSpot(-7, 8, 100, 40)).toEqual({ x: 2, y: 37 })
  expect(restSpot(99, 8, 100, 40)).toEqual({ x: 98, y: 37 })
  // A band too narrow for the ball keeps it centred.
  expect(restSpot(0, 8, 3, 40).x).toBe(1.5)
})

const RED = 0xff0000
// 3 wide, 4 tall, see-through at (1, 1) and (2, 3).
const SPRITE = { width: 3, height: 4, pixels: [RED, RED, RED, RED, -1, RED, RED, RED, RED, RED, RED, -1] }
const A = { x: -3, y: 20 }
const B = { x: 30, y: 10 }
const C = { x: 31, y: 19 }
const seq = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length] ?? 0
}
// Plays a throw out: its events in order and how many ticks it ran.
function playOut(p: Throw) {
  const events: ThrowEvent[] = []
  let ran = 0
  for (let cur: Throw | null = p; cur && ran < 1000; ran++) {
    const r = stepThrow(cur)
    if (r.event) events.push(r.event)
    cur = r.pitch
  }
  return { events, ran }
}

test('a click reads as its cell, plus where in the cell when the terminal says; anything else is no click', () => {
  expect(readClick({ x: 3, y: 1 })).toEqual({ x: 3, y: 1 })
  expect(readClick({ x: 3, y: 1, fine: { x: 3.4, y: 1.75 } })).toEqual({ x: 3, y: 1, fine: { x: 3.4, y: 1.75 } })
  expect(readClick({ x: 3, y: 1, fine: { x: 'a' } })).toEqual({ x: 3, y: 1 })
  for (const bad of [null, 'x', { x: -1, y: 0 }, { x: 1.5, y: 0 }, { y: 2 }, { x: 1, y: Infinity }])
    expect(readClick(bad)).toBeNull()
})

test('a cell holds two pixels: the sub-cell position picks the half, without it both count', () => {
  expect(clickPixels({ x: 4, y: 3, fine: { x: 4.9, y: 3.2 } })).toEqual({ x: 4, ys: [6] })
  expect(clickPixels({ x: 4, y: 3, fine: { x: 4.1, y: 3.8 } })).toEqual({ x: 4, ys: [7] })
  expect(clickPixels({ x: 4, y: 3 })).toEqual({ x: 4, ys: [6, 7] })
})

test('the odds follow the capture rate; a miss rolls nothing', () => {
  expect(catchChance(255)).toBe(1)
  expect(catchChance(3)).toBe(3 / 255)
  expect(catchChance(-5)).toBe(0)
  expect(catchChance(999)).toBe(1)
  expect(startThrow(A, B, C, true, 255, () => 0.999)).toMatchObject({ isCaught: true, wobbles: 3, flees: false })
  expect(startThrow(A, B, C, true, 3, seq(0.5, 0.05))).toMatchObject({
    isCaught: false,
    wobbles: 0,
    flees: true,
  })
  expect(startThrow(A, B, C, false, 255, () => 0)).toMatchObject({
    isHit: false,
    isCaught: false,
    wobbles: 0,
    flees: false,
  })
})

test('each wobble is a check passed at the cube root of the catch chance, and 3 in a row is a catch', () => {
  // Rate 45: a catch chance of 45/255, so each check passes below about 0.56.
  expect(wobblesFor(45, () => 0.9)).toBe(0)
  expect(wobblesFor(45, seq(0.5, 0.9))).toBe(1)
  expect(wobblesFor(45, seq(0.5, 0.5, 0.9))).toBe(2)
  expect(wobblesFor(45, () => 0.5)).toBe(3)
  expect(wobblesFor(255, () => 0.999)).toBe(3)
  expect(wobblesFor(0, () => 0)).toBe(0)
  expect(startThrow(A, B, C, true, 45, seq(0.5, 0.5, 0.9, 0.99))).toMatchObject({ isCaught: false, wobbles: 2 })
  expect(startThrow(A, B, C, true, 45, () => 0.5)).toMatchObject({ isCaught: true, wobbles: 3, flees: false })
})

test('the phases in order: a catch, a break-free that walks on, one that flees, and a miss', () => {
  expect(playOut(startThrow(A, B, C, true, 255, () => 0))).toEqual({
    events: ['caught'],
    ran: FLY + SHRINK + DROP + 3 * WOBBLE + CAUGHT,
  })
  expect(playOut(startThrow(A, B, C, true, 200, seq(0.9, 0.9, 0.99, 0.5)))).toEqual({
    events: ['broke-free', 'released'],
    ran: FLY + SHRINK + DROP + 2 * WOBBLE + BURST,
  })
  expect(playOut(startThrow(A, B, C, true, 3, seq(0.5, 0)))).toEqual({
    events: ['broke-free', 'fled'],
    ran: FLY + SHRINK + DROP + BURST,
  })
  expect(playOut(startThrow(A, B, C, false, 45, () => 0))).toEqual({ events: ['missed'], ran: FLY + MISS })
})

test('the ball flies in from off the bottom-left on an arc, spinning, and lands on the clicked pixel', () => {
  const p = startThrow(A, B, C, false, 45, () => 0)
  const path = Array.from({ length: FLY }, (_, t) => ballAt({ ...p, t }))
  expect(path[0]?.x).toBeLessThan(0)
  expect(path.at(-1)).toMatchObject({ x: B.x, y: B.y })
  expect(Math.min(...path.map(b => b?.y ?? 99))).toBeLessThan(B.y)
  expect(new Set(path.map(b => b?.img)).size).toBe(BALL_SPIN.length)
})

test('at every tick the ball says where on its arc it really is, finer than the pixel it shows on', () => {
  const p = startThrow(A, B, C, false, 45, () => 0)
  const path = Array.from({ length: FLY }, (_, t) => ballOverlays({ ...p, t })[0]!)
  const steps = (of: number[]) => of.slice(1).map((n, i) => n - of[i]!)
  // As far along at each tick, and up, over and down in one curve.
  const along = steps(path.map(o => o.glide!.left))
  expect(Math.max(...along) - Math.min(...along)).toBeLessThan(1e-9)
  const bends = steps(steps(path.map(o => o.glide!.floor)))
  expect(Math.max(...bends) - Math.min(...bends)).toBeLessThan(1e-9)
  for (const { left, floor, glide } of path) {
    expect(Math.abs(glide!.left - left)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(glide!.floor - floor)).toBeLessThanOrEqual(0.5)
  }
})

test('a wobble sways a pixel to the left, then as far to the right, and rests before the next', () => {
  const w: Throw = { ...startThrow(A, B, C, true, 255, () => 0), phase: 'wobble' }
  const at = Array.from({ length: WOBBLE }, (_, t) => ballOverlays({ ...w, t })[0]!.left - C.x + 2)
  expect(at.map(x => x + 0)).toEqual([0, -1, -1, 0, 1, 1, 0, 0, 0, 0])
})

test('a missed ball bounces where it landed, then blinks out', () => {
  const m: Throw = { ...startThrow(A, B, C, false, 45, () => 0), phase: 'miss' }
  const shown = Array.from({ length: MISS }, (_, t) => ballAt({ ...m, t }))
  expect(shown.every(b => b === null || b.x === B.x)).toBe(true)
  expect(Math.min(...shown.map(b => b?.y ?? 99))).toBeLessThan(B.y)
  expect(shown.slice(MISS / 2).some(b => b === null)).toBe(true)
  expect(shown.slice(0, MISS / 2).every(b => b !== null)).toBe(true)
})

test('caught: the ball rests where the Pokémon stood, its button dark, with sparkles around it', () => {
  const c: Throw = { ...startThrow(A, B, C, true, 255, () => 0), phase: 'caught', t: 0 }
  const placed = ballOverlays(c)
  expect(placed.length).toBeGreaterThan(1)
  expect(placed[0]?.floor).toBe(C.y + 1)
  expect(placed[0]?.img).not.toBe(BALL_SPIN[0])
})

test('the Pokémon shrinks into the ball as a white shape, stays hidden in it, and flashes back out on a burst', () => {
  const p = startThrow(A, B, C, true, 200, seq(0.9, 0.9, 0.99, 0.5))
  const white = (img: { pixels: number[] } | null) => img?.pixels.filter(c => c === 0xffffff).length ?? 0
  expect(wildLook({ ...p, phase: 'fly' }, SPRITE)).toBe(SPRITE)
  const early = wildLook({ ...p, phase: 'shrink', t: 0 }, SPRITE)
  const late = wildLook({ ...p, phase: 'shrink', t: SHRINK - 1 }, SPRITE)
  expect(early?.pixels.every(c => c === -1 || c === 0xffffff)).toBe(true)
  expect(white(early)).toBeGreaterThan(white(late))
  expect(white(late)).toBeGreaterThan(0)
  expect([late?.width, late?.height]).toEqual([3, 4])
  for (const phase of ['drop', 'wobble', 'caught'] as const) expect(wildLook({ ...p, phase, t: 0 }, SPRITE)).toBeNull()
  expect(white(wildLook({ ...p, phase: 'burst', t: 0 }, SPRITE))).toBe(10)
  expect(wildLook({ ...p, phase: 'burst', t: BURST - 1 }, SPRITE)).toBe(SPRITE)
})

// ── Kinds of balls ──

const visitor = (name: string, rate: number, types: string[], broke = 0) => ({ name, rate, types, broke })
const EEVEE = visitor('Eevee', 45, ['normal'])
const SQUIRTLE = visitor('Squirtle', 45, ['water'])
const CATERPIE = visitor('Caterpie', 255, ['bug'])
const at = (wild: Moment['wild'], phase: Moment['phase'] = 'day'): Moment => ({ phase, wild })
const ALL = { 'great-ball': 5, 'ultra-ball': 3, 'net-ball': 2, 'dusk-ball': 2, 'timer-ball': 2 }
const percent = (chance: number | null) => chance && Math.round(chance * 100)

test('the balls are the free one and those the Mart sells', () => {
  expect(Object.keys(BALLS)).toEqual([
    FREE_BALL,
    ...forSale()
      .filter(i => i.kind === 'ball')
      .map(i => i.id),
  ])
})

test('each ball has its chance on who is there, and the best of those you have is marked', () => {
  const chances = (now: Moment) => ballsNow(ALL, FREE_BALL, now).rows.map(r => percent(r.chance))
  const best = (now: Moment, bag = ALL as Record<string, number>) =>
    ballsNow(bag, FREE_BALL, now)
      .rows.filter(r => r.isBest)
      .map(r => r.id)
  expect(chances(at(EEVEE))).toEqual([18, 26, 35, 18, 18, 18])
  expect(chances(at(SQUIRTLE))).toEqual([18, 26, 35, 62, 18, 18])
  for (const phase of ['dusk', 'night'] as const) expect(chances(at(EEVEE, phase))[4]).toBe(53)
  for (const phase of ['day', 'dawn'] as const) expect(chances(at(EEVEE, phase))[4]).toBe(18)
  expect([0, 1, 2, 3, 9].map(broke => chances(at({ ...EEVEE, broke }))[5])).toEqual([18, 35, 53, 71, 71])
  expect(best(at(EEVEE))).toEqual(['ultra-ball'])
  expect(best(at(SQUIRTLE))).toEqual(['net-ball'])
  expect(best(at(SQUIRTLE), { 'great-ball': 1 })).toEqual(['great-ball'])
  expect(best(at(CATERPIE))).toEqual([FREE_BALL])
  expect(best(at(visitor('Pidgey', 190, ['normal', 'flying'])))).toEqual(['great-ball', 'ultra-ball'])
  expect(best(at(null, 'night'))).toEqual([])
  expect(ballsNow(ALL, FREE_BALL, at(null)).rows.map(r => r.chance)).toEqual(Array(6).fill(null))
})

test('a bought ball flies only while there is one and it beats the free one; the choice stays all the same', () => {
  const next = (chosen: string, now: Moment, bag: Record<string, number> = ALL) => {
    const { inUse, next } = ballsNow(bag, chosen, now)
    return [inUse, next]
  }
  expect(next(FREE_BALL, at(EEVEE))).toEqual([FREE_BALL, FREE_BALL])
  expect(next('great-ball', at(EEVEE))).toEqual(['great-ball', 'great-ball'])
  expect(next('great-ball', at(CATERPIE))).toEqual(['great-ball', FREE_BALL])
  expect(next('great-ball', at(EEVEE), { 'ultra-ball': 1 })).toEqual([FREE_BALL, FREE_BALL])
  expect(next('net-ball', at(EEVEE))).toEqual(['net-ball', FREE_BALL])
  expect(next('net-ball', at(visitor('Surskit', 200, ['bug', 'water'])))).toEqual(['net-ball', 'net-ball'])
  expect(next('net-ball', at(CATERPIE))).toEqual(['net-ball', FREE_BALL])
  expect(next('dusk-ball', at(EEVEE, 'dusk'))).toEqual(['dusk-ball', 'dusk-ball'])
  expect(next('timer-ball', at(EEVEE))).toEqual(['timer-ball', FREE_BALL])
  expect(next('timer-ball', at({ ...EEVEE, broke: 1 }))).toEqual(['timer-ball', 'timer-ball'])
  // With nobody there it is the one in use.
  expect(next('net-ball', at(null))).toEqual(['net-ball', 'net-ball'])
  // From a store that holds something else.
  expect(next('constructor', at(EEVEE), { constructor: 1 } as any)).toEqual([FREE_BALL, FREE_BALL])
})

test('a ball says why it would do no better, or what makes this its moment', () => {
  const said = (now: Moment) =>
    Object.fromEntries(
      ballsNow({}, FREE_BALL, now).rows.flatMap(r => ((r.off ?? r.on) ? [[r.id, r.off ?? `now: ${r.on}`]] : [])),
    )
  const waiting = {
    'net-ball': 'it waits for Bug and Water types',
    'dusk-ball': 'it waits for 5 pm',
    'timer-ball': 'it waits until the Pokémon breaks free once',
  }
  expect(said(at(null))).toEqual(waiting)
  expect(said(at(EEVEE))).toEqual(waiting)
  expect(said(at(SQUIRTLE, 'night'))).toEqual({
    ...waiting,
    'net-ball': 'now: Squirtle is a Water type',
    'dusk-ball': "now: it's night",
  })
  expect(said(at({ ...EEVEE, broke: 1 }, 'dusk'))).toEqual({
    ...waiting,
    'dusk-ball': "now: it's dusk",
    'timer-ball': 'now: Eevee broke free once',
  })
  const often = [2, 3].map(broke => said(at({ ...EEVEE, broke }))['timer-ball'])
  expect(often).toEqual(['now: Eevee broke free twice', 'now: Eevee broke free 3 times'])
  const isSure = 'not needed: a Poké Ball always catches Caterpie'
  expect(said(at(CATERPIE, 'night'))).toEqual(Object.fromEntries(Object.keys(ALL).map(id => [id, isSure])))
  expect(ballsNow({ 'net-ball': 2 }, FREE_BALL, at(EEVEE)).rows.map(r => [r.name, r.count])).toEqual([
    ['Poké Ball', null],
    ['Great Ball', 0],
    ['Ultra Ball', 0],
    ['Net Ball', 2],
    ['Dusk Ball', 0],
    ['Timer Ball', 0],
  ])
})

test('each ball flies, rests, shuts and opens in its own colours, drawn from the same few pictures', () => {
  const hit: Throw = { ...startThrow(A, B, C, true, 255, () => 0), isCaught: true }
  const phases = (p: Throw) =>
    [
      ...[0, 2, 4, 6].map(t => ({ ...p, t })),
      { ...p, phase: 'wobble' as const },
      { ...p, phase: 'caught' as const },
      { ...p, phase: 'burst' as const },
    ].map(it => ballOverlays(it)[0]!.img)
  const free = phases(hit)
  const { l, r, k } = BALLS[FREE_BALL]!.paint
  expect([l, r, k]).toEqual([0xe3350d, 0xe3350d, 0x222222])
  const seen = new Set<string>()
  for (const [ball, { paint }] of Object.entries(BALLS)) {
    const mine = phases({ ...hit, ball })
    mine.forEach((img, i) => {
      expect([img.width, img.height]).toEqual([free[i]!.width, free[i]!.height])
      img.pixels.forEach((c, at) => {
        const was = free[i]!.pixels[at]!
        if (was === l) expect([paint.l, paint.r]).toContain(c)
        else expect(c).toBe(was === k ? paint.k : was)
      })
    })
    // The strip knows a picture again by the object.
    phases({ ...hit, ball }).forEach((img, i) => expect(img).toBe(mine[i]))
    seen.add(JSON.stringify(mine[0]!.pixels))
  }
  expect(seen.size).toBe(6)
  // On its side, its left end is up.
  const [up, side] = phases({ ...hit, ball: 'timer-ball' })
  expect(up!.pixels.slice(1, 3)).toEqual([0xf2f2f2, 0xe3350d])
  expect([side!.pixels[7], side!.pixels[11]]).toEqual([0xf2f2f2, 0xe3350d])
})
