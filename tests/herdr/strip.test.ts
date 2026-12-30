import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { emptySave } from '../../src/game/save'
import type { Layers } from '../../src/game/scene'
import { P, SIZES, snapTo } from '../../src/herdr/strip'
import { begin, cmd, KIT, member, mount, solid } from '../game/world'

const RED = 0xff0000
const BALL = 0xe3350d
const three = [member('pikachu'), member('eevee'), member('charmander')]

async function open($: any, on: On, size: 'small' | 'normal' = 'normal', party = three) {
  const w = await begin($, on, { ...emptySave(), size, party })
  await cmd($, 'pokemon', 'party')
  const { strip, screen, picture } = await mount($)
  // The first pixel of a colour, as a click on it is reported: a cell is two pixels tall.
  const click = async (colour: number) => {
    const { pixels, width } = await picture()
    const at = pixels.indexOf(colour)
    const [x, y] = [at % width, Math.floor(at / width)]
    await $.ui.message({ element: 'aim', data: { x, y: y >> 1, fine: { x: x + 0.5, y: (y + 0.5) / 2 } } })
  }
  const covering = async () => {
    await screen.redraw()
    return (await screen.find({ type: 'Client' }))?.props.key ?? null
  }
  return { w, strip, screen, picture, click, covering }
}

test('a drag snaps to the nearer size, and to no other', () => {
  expect([0, 127, 161, 163, 197, 900].map(snapTo)).toEqual(['small', 'small', 'small', 'normal', 'normal', 'normal'])
})

for (const size of ['small', 'normal'] as const)
  test(`the ${size} strip draws exactly as tall as its size, whatever the party`, KIT, async ($, on) => {
    const { picture } = await open($, on, size)
    const img = await picture()
    expect([img.width, img.height * P + 1]).toEqual([200, SIZES[size]])
  })

test('under an open Mart the strip still shows the party, and only the screen shows the Mart', KIT, async ($, on) => {
  const { w, picture, covering, strip } = await open($, on)
  expect(await covering()).toBe(null)
  await $.ui.message({ element: 'shop', data: { open: 'mart' } })
  const before = await picture()
  expect(before.pixels).toContain(RED)
  expect((await strip.findAll({ type: 'Client' })).map((c: any) => c.props.key)).toEqual(['region', 'shop'])
  expect(await covering()).toBe('mart')
  await w.clock.advance(3000)
  expect((await picture()).pixels).not.toEqual(before.pixels)
})

test(
  'a click on a party member opens its menu, on the screen only; one beside it closes the menu',
  KIT,
  async ($, on) => {
    const { picture, click, covering } = await open($, on)
    await click(RED)
    expect((await picture()).pixels).toContain(RED)
    expect(await covering()).toBe('menu')
    await $.ui.message({ element: 'aim', data: { x: 199, y: 0 } })
    expect(await covering()).toBe(null)
  },
)

test('with a visitor out, the same click opens no menu, and throws no ball', KIT, async ($, on) => {
  const { w, picture, click, covering } = await open($, on)
  await cmd($, 'pokemon-play', 'wild eevee')
  await w.clock.advance(2500)
  await click(RED)
  await w.clock.advance(200)
  expect((await picture()).pixels).not.toContain(BALL)
  expect(await covering()).toBe(null)
})

test('a visitor takes the region and the wallet off the strip until it has gone', KIT, async ($, on) => {
  const { w, strip } = await open($, on)
  const pills = async () => {
    await strip.redraw()
    return (await strip.findAll({ type: 'Client' })).map((c: any) => c.props.key)
  }
  expect(await pills()).toEqual(['region', 'shop'])
  await cmd($, 'pokemon-play', 'wild eevee')
  expect(await pills()).toEqual([])
  await w.clock.advance(3000)
  expect(await pills()).toEqual([])
  for (let i = 0; i < 600 && !(await pills()).length; i++) await w.clock.advance(250)
  expect(await pills()).toEqual(['region', 'shop'])
})

for (const columns of [26, 47])
  test(
    `a strip of ${columns} columns: the party has all of it, and the region's sign is cut short`,
    KIT,
    async ($, on) => {
      const { w, picture, strip } = await open($, on, 'normal', [member('pikachu')])
      await strip.redraw({ maxRows: 14, bodyColumns: columns })
      const sign = (await strip.findAll({ type: 'Client' })).find((c: any) => c.props.key === 'region')
      expect(sign?.props.props.rows[0].text).toBe('KAN')
      const reds = async () => (await picture()).pixels.flatMap((c, i) => (c === RED ? [i % columns] : []))
      let [left, right] = [columns, 0]
      for (let i = 0; i < 1200 && (left > 2 || right < columns - 3); i++) {
        const at = await reds()
        left = Math.min(left, ...at)
        right = Math.max(right, ...at)
        await w.clock.advance(250)
      }
      expect([left <= 2, right >= columns - 3]).toEqual([true, true])
    },
  )

test('a new zoom leaves nobody over another where there is room, in a fight too', KIT, async ($, on) => {
  const { w, strip } = await open($, on)
  const redraw = async (columns: number) => {
    await strip.redraw({ maxRows: 14, bodyColumns: columns })
    const { layers } = (await strip.find({ type: 'Raster' })).props.scene as Layers
    const party = layers.filter(l => l.who >= 2).map(l => [l.left, l.left + l.img.width] as const)
    expect(party.length).toBe(3)
    party.sort((a, b) => a[0] - b[0])
    return party.slice(1).map(([left], i) => left - party[i]![1])
  }
  const wide = async () => Math.min(...(await redraw(400)))
  for (const isFight of [false, true]) {
    if (isFight) {
      await cmd($, 'pokemon-play', 'wild eevee')
      await w.clock.advance(2500)
    }
    for (let i = 0; i < 12; i++) {
      await w.clock.advance(5000)
      // Too narrow for all three, then wide again; and one narrow strip with just the room.
      await redraw(30)
      expect(await wide()).toBeGreaterThan(-1)
      await w.clock.advance(5000)
      expect(Math.min(...(await redraw(110)))).toBeGreaterThan(-1)
      await wide()
    }
  }
})

test('a new width in the middle of a camp leaves nobody over another where there is room', KIT, async ($, on) => {
  const { w, strip } = await open($, on)
  const redraw = async (columns: number) => {
    await strip.redraw({ maxRows: 14, bodyColumns: columns })
    const { layers } = (await strip.find({ type: 'Raster' })).props.scene as Layers
    const party = layers.filter(l => l.who >= 2).map(l => [l.left, l.left + l.img.width] as const)
    party.sort((a, b) => a[0] - b[0])
    return Math.min(...party.slice(1).map(([left], i) => left - party[i]![1]))
  }
  await redraw(200)
  await cmd($, 'pokemon-play', 'camp')
  for (const columns of [110, 200, 110]) {
    await redraw(columns)
    await w.clock.advance(2000)
    expect(await redraw(columns)).toBeGreaterThan(-1)
  }
})

test("the money's corner is the party's too where they would stand over each other beside it", KIT, async ($, on) => {
  await begin($, on, { ...emptySave(), party: three }, solid('255;0;0', 8, 15))
  await cmd($, 'pokemon', 'party')
  const { strip } = await mount($, { columns: 56 })
  const { layers } = (await strip.find({ type: 'Raster' })).props.scene as Layers
  const lefts = layers.filter(l => l.who >= 2).map(l => l.left)
  lefts.sort((a, b) => a - b)
  expect([lefts.length, lefts[1]! - lefts[0]! >= 15, lefts[2]! - lefts[1]! >= 15]).toEqual([3, true, true])
})

test('the party walks on with the pointer over it and with its menu open', KIT, async ($, on) => {
  const { w, picture, click } = await open($, on)
  const at = async () => (await picture()).pixels.flatMap((c, i) => (c === RED ? [i] : []))
  await click(RED)
  let last = await at()
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 40; k++) {
      await $.ui.message({ element: 'aim', data: { move: { x: 20, y: 9 } } })
      await w.clock.advance(100)
    }
    const now = await at()
    expect(now).not.toEqual(last)
    last = now
  }
})

test('the strip asks for at most 10 frames a second, and none while hidden', KIT, async ($, on) => {
  const { w, strip } = await open($, on)
  await cmd($, 'pokemon-play', 'work')
  w.band.invalidated = 0
  await w.clock.advance(5000)
  expect(w.band.invalidated).toBeGreaterThan(30)
  expect(w.band.invalidated).toBeLessThanOrEqual(55)
  await strip.redraw({ maxRows: 14, bodyColumns: 0 })
  expect(await strip.drawn()).toBe(null)
  w.band.invalidated = 0
  await w.clock.advance(5000)
  expect(w.band.invalidated).toBe(0)
})

test('with the party in its Poké Balls there is no scene', KIT, async ($, on) => {
  const { strip, picture } = await open($, on)
  await cmd($, 'pokemon', 'off')
  await strip.redraw()
  expect(await strip.drawn()).toBe(null)
  await cmd($, 'pokemon', 'on')
  expect((await picture()).pixels).toContain(RED)
})

test('without a party the strip is an empty meadow, and no visitor comes to it', KIT, async ($, on) => {
  const { w, picture } = await open($, on, 'normal', [])
  const { pixels, width, height } = await picture()
  expect([pixels.includes(RED), width, height]).toEqual([false, 200, 28])
  w.toasts.length = 0
  await w.clock.advance(25 * 60_000)
  expect(w.toasts).toEqual([])
})

test('amounts keep their commas where toLocaleString puts in none', KIT, async ($, on) => {
  const { toLocaleString } = Number.prototype
  Number.prototype.toLocaleString = function () {
    return String(this)
  }
  try {
    const w = await begin($, on, { ...emptySave(), party: three, earned: 12_345 } as any)
    expect(await cmd($, 'pokemon', 'bag')).toContain('₽15,345')
    expect(w.toasts).toEqual([])
  } finally {
    Number.prototype.toLocaleString = toLocaleString
  }
})
