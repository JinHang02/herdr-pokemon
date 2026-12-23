// The strip and the ball together over the whole game, on a clock of their own: when the strip is drawn anew.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import { ART, LIST } from '../game/world'
import { save } from './opened'

// Whose a layer is, as scene.ts has it.
const LEAD = 2
const files: Record<string, string> = { '/app/data/pokemon/store.json': JSON.stringify({ save, imported: true }) }
const herdr = { files, given: {}, isVisible: true, zoom: 1, reads: 0, timers: 0, opened: 0 }
Object.assign(globalThis, {
  herdrs: herdr,
  fetch: async (url: string) => ({
    status: 200,
    text: async () => (url.endsWith('pokemon.json') ? JSON.stringify(LIST) : url.includes('colorscripts') ? ART : '{}'),
  }),
})
const KIT = `
  const h = globalThis.herdrs
  export const div = () => ({}), h_flex = div, v_flex = div, image = div, Button = {}, Input = {}, InputState = {}, ScrollHandle = {}, View = class {}
  export const settings = () => (h.reads++, { zoom: h.zoom }), theme = () => (h.reads++, {}), window = () => ({ visible: h.isVisible }), props = () => h.given
  export const checking = () => false, nextCommand = () => new Promise(() => {}), focused = () => null, closeOverlay = () => {}, openOverlay = () => (h.opened++, 'o1'), run = () => {}, notify = () => {}, setShared = () => {}
  export const layout = () => ({ children: [{ id: 'pokemon', size: { px: 141 }, content: { mod: 'pokemon' } }] })
  export const agents = () => [], panes = agents, terminals = agents, home = () => '/home', appHome = () => '/app'
  export const exec = async () => ({ code: 0, stdout: '' }), readTextFile = async name => h.files[name] ?? null
  export const writeTextFile = async (name, text) => void (h.files[name] = text)`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})

test('frames come evenly while the ball is there too, none while out of sight, and a leader dropped without a word stops nothing', async t => {
  const { default: Pokemon } = await import('../../src/herdr/main')
  const { game } = await import('../../src/herdr/game')
  const { runsOf } = await import('../../src/herdr/strip')
  let now = Date.UTC(2026, 11, 23, 4)
  t.mock.method(Date, 'now', () => now)
  t.mock.method(console, 'warn', () => {})
  t.mock.method(Math, 'random', () => 0.5)
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1620, height: 820 }) } })

  type Copy = {
    frames: number[]
    view(): unknown
    press(element: string): void
    click(at: any): void
    isDropped: boolean
  }
  let timers: { due: number; fn: () => void; of: Copy }[] = []
  async function add(view?: 'button') {
    const of: Copy = {
      frames: [],
      view: () => copy.view(),
      press: e => copy.press(e),
      click: at => copy.click(at),
      isDropped: false,
    }
    const cx: any = {
      spawn: (work: any) => void work(cx),
      notify: () => void of.frames.push(now),
      timer: {
        after: (ms: number, fn: any) => (herdr.timers++, void timers.push({ due: now + ms, fn: () => fn(cx), of })),
      },
    }
    herdr.given = { view }
    const copy = new (Pokemon as any)()
    copy.width = 1620
    copy.init({}, cx)
    for (let i = 0; i < 20; i++) await soon()
    return of
  }
  // Herdr can render a strip at any time, for a change of its own: `seen` is rendered after every step.
  async function pass(ms: number, seen?: Copy) {
    for (const end = now + ms; ;) {
      timers = timers.filter(timer => !timer.of.isDropped).sort((a, b) => a.due - b.due)
      if (!timers[0] || timers[0].due > end) return void (now = end)
      const { due, fn } = timers.shift()!
      now = Math.max(now, due)
      fn()
      for (let i = 0; i < 4; i++) await soon()
      if (seen) assert.ok(seen.view(), 'blank')
    }
  }
  const play = (what: string) => void game.command('pokemon-play', what)
  // Each timer costs as much as a fifth of a frame.
  async function timersOf(ms: number) {
    herdr.timers = 0
    await pass(ms)
    return (herdr.timers / ms) * 1000
  }
  // The times between frames, once settled, in rain: it falls on in each of them.
  async function between(of: Copy, what: string) {
    play('night rain lake')
    play(what)
    await pass(2000)
    of.frames.length = 0
    await pass(3000)
    return new Set(of.frames.slice(1).map((at, i) => at - of.frames[i]!))
  }

  const ball = await add('button')
  await pass(20)
  const strip = await add()
  await pass(5000)
  assert.deepEqual(await between(strip, 'work'), new Set([100]), 'at work')
  assert.ok((await timersOf(1000)) <= 12, 'one timer a frame at work, and one for the ball')
  // Herdr makes the whole of its settings and its theme anew each time.
  herdr.reads = 0
  await pass(10_000)
  assert.ok(herdr.reads <= 80, `settings and theme read ${herdr.reads / 10} times a second`)
  assert.deepEqual(await between(strip, 'sleep'), new Set([200]), 'asleep')
  assert.ok((await timersOf(5000)) <= 7, 'the same asleep')
  // A window opens as soon as with a beat every 50 ms, asleep too, and what stirs the party shows.
  for (const wait of [0, 30, 60, 90, 120, 150, 180]) {
    play('sleep')
    await pass(3000 + wait)
    const at = now
    void game.command('pokemon', 'mart')
    while (!herdr.opened && now - at < 500) await pass(10)
    assert.ok(herdr.opened, 'the Mart is open')
    assert.ok(now - at <= 50, `the Mart opened ${now - at} ms after it was asked for`)
    await pass(1000)
    game.close()
    await pass(1000)
    herdr.opened = 0
  }
  // A click as well: on the button, and on a Pokémon for its menu.
  for (const what of ['work', 'sleep'])
    for (const target of ['shop', 'menu'])
      for (const wait of [0, 50, 100, 150]) {
        play(what)
        await pass(3000 + wait)
        const at = now
        if (target === 'shop') strip.press('shop')
        else {
          const { scene } = strip.view() as any
          const { left, top, img } = scene.layers.find((l: any) => l.who === LEAD)
          const [x, y] = runsOf(img)[0]!
          // In the strip's pixels, 5 to one of the game's.
          const spot = { x: (left + x + 0.5) * 5, y: (top + y + 0.5) * 5 }
          strip.click({ position: spot, local_position: spot })
        }
        // Its promises are done within the click, before any timer.
        for (let i = 0; i < 20; i++) await soon()
        while (!herdr.opened && now - at < 500) await pass(10)
        assert.ok(herdr.opened, `${target} is open, ${what}`)
        assert.ok(now - at <= 100, `${target} opened ${now - at} ms after a click, ${what}`)
        await pass(1000)
        game.close()
        await pass(1000)
        herdr.opened = 0
      }
  for (const wait of [0, 50, 100, 150]) {
    play('sleep')
    await pass(3000 + wait)
    const [at, ticks] = [now, (game.state() as any).ticks]
    play('hop')
    while ((game.state() as any).ticks === ticks && now - at < 500) await pass(10)
    assert.ok(now - at <= 100, `the party stirred ${now - at} ms after it was asked to`)
  }

  herdr.isVisible = false
  await pass(500)
  const [seen, ticks] = [game.changes('strip'), (game.state() as any).ticks]
  strip.frames.length = 0
  assert.ok((await timersOf(60_000)) <= 6, 'few out of sight')
  assert.deepEqual([strip.frames, ball.frames, game.changes('strip')], [[], [], seen], 'out of sight')
  assert.equal((game.state() as any).ticks, ticks, 'no one moves out of sight')
  herdr.isVisible = true
  await pass(2000)
  assert.deepEqual(await between(strip, 'work'), new Set([100]), 'in sight again')

  // Neither when the party stops for a moment, as it does by chance.
  let seed = 7
  t.mock.method(Math, 'random', () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 12; i++) assert.deepEqual(await between(strip, 'work'), new Set([100]), 'the party stops')
  t.mock.method(Math, 'random', () => 0.5)

  // Dropped at any moment between two looks of the one left.
  let [last, next] = [strip, strip]
  for (let ms = 0; ms < 250; ms += 50) {
    next = await add()
    await pass(3000 + ms)
    assert.deepEqual(await between(last, 'work'), new Set([100]), 'beside a second strip')
    assert.deepEqual(await between(next, 'work'), new Set([100]), 'the second strip')
    last.isDropped = true
    await pass(3000, next)
    last = next
  }
  assert.deepEqual(await between(next, 'work'), new Set([100]), 'the next one leads')

  // How high the sheets of rain are, which are pictures as large as the zoom makes them.
  const rain = async (zoom: number) => {
    herdr.zoom = zoom
    play('night rain meadow')
    await pass(2000)
    const { scene } = game.view('strip', Math.ceil(1620 / zoom / 5), 14) as any
    return Math.max(...scene.layers.filter((l: any) => l.isLate).map((l: any) => l.img.height))
  }
  assert.equal(await rain(1), 62, 'a sheet there twice')
  assert.equal(await rain(2.5), 31, 'zoomed in, once')
  assert.equal(await rain(1), 62)

  next.isDropped = true
  await pass(3000)
  const at = (game.state() as any).ticks
  await pass(3000)
  assert.ok((game.state() as any).ticks > at, 'the ball alone keeps the game going')
})
