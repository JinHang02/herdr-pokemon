// The strip and the ball together over the whole game, on a clock of their own: when the strip is drawn anew.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import type { Layers } from '../../src/game/scene'
import { ART, LIST } from '../game/world'
import { save } from './opened'

// Whose a layer is, as scene.ts has it.
const LEAD = 2
const files: Record<string, string> = { '/app/data/pokemon/store.json': JSON.stringify({ save, imported: true }) }
const herdr = {
  files,
  given: {},
  isVisible: true,
  isHidden: false,
  zoom: 1,
  reads: 0,
  opened: 0,
  // What was put into another element.
  children: [] as any[],
  px: 197,
  agents: [] as object[],
  // Timers end on a multiple of this many ms.
  step: 1,
  runs: [] as string[],
  // The programs started.
  programs: [] as string[],
}
// As on a Mac, wherever the tests run.
Object.defineProperty(process, 'platform', { ...Object.getOwnPropertyDescriptor(process, 'platform'), value: 'darwin' })
Object.assign(globalThis, {
  herdrs: herdr,
  fetch: async (url: string) => ({
    status: 200,
    text: async () => (url.endsWith('pokemon.json') ? JSON.stringify(LIST) : url.includes('colorscripts') ? ART : '{}'),
  }),
})
const KIT = `
  const h = globalThis.herdrs
  const el = new Proxy(() => {}, { get: (_, k) => k === 'then' ? undefined : k === 'child' ? it => (h.children.push(it), el) : () => el })
  export const div = () => el, h_flex = div, v_flex = div, image = div, Button = { new: div }, Input = {}, InputState = {}, ScrollHandle = { new: div }, PathBuilder = {}, VirtualListScrollHandle = ScrollHandle, Scrollbar = {}, Popup = {}, svg = div, v_virtual_list = div, View = class {}
  export const settings = () => (h.reads++, { zoom: h.zoom }), theme = () => (h.reads++, {}), window = () => ({ visible: h.isVisible }), props = () => h.given
  export const checking = () => false, nextCommand = () => new Promise(() => {}), focused = () => null, closeOverlay = () => {}, openOverlay = () => (h.opened++, 'o1'), run = name => void h.runs.push(name), notify = () => {}, setShared = () => {}, shared = () => null
  export const layout = () => ({ children: [{ id: 'pokemon', hidden: h.isHidden, size: { px: h.px }, content: { mod: 'pokemon' } }] })
  export const agents = () => h.agents, panes = () => [], terminals = panes, machines = panes, home = () => '/home', appHome = () => '/app'
  export const exec = async cmd => (h.programs.push(cmd), { code: 0, stdout: '' }), readTextFile = async name => h.files[name] ?? null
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
  // Noon wherever it runs: at night the stars have the landscape drawn more often.
  let now = new Date(2026, 11, 23, 12).getTime()
  t.mock.method(Date, 'now', () => now)
  const { mock: warned } = t.mock.method(console, 'warn', () => {})
  t.mock.method(Math, 'random', () => 0.5)
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1620, height: 820 }) } })

  type Copy = {
    frames: number[]
    /** Those of its layers, not let go of. */
    views: number
    close(): void
    view(): unknown
    render(): unknown
    press(element: string): void
    click(at: any): void
    /** How often the strip itself was asked for, with its signs, and not only a view in it. */
    wholes: number
    /** Herdr measures it anew. */
    resize(width: number): void
    /** Herdr stops the drawing of who walks in it. */
    stop(): void
    /** When each of its two views was asked for, since this was last asked. */
    parts(): Record<'land' | 'figures', number[]>
    /** Herdr ended a beat after the game had drawn, before the strip had taken it over. */
    cutShort(): void
    /** Herdr cut off the call its views were made in: they are gone. */
    die(): void
    /** Who walks in it, as last drawn. */
    shown(): Layers
    isDropped: boolean
  }
  // Herdr drops a closed copy's timers: the ones asked for while it ran something of that copy, whoever asked.
  let running: { isDropped: boolean }
  let timers: { due: number; fn: () => void; of: typeof running }[] = []
  let asked = 0
  async function add(view?: 'button', isRefused = false) {
    const of: Copy = {
      frames: [],
      views: 0,
      wholes: 0,
      resize: width => void (copy.width = width),
      stop: () => void (copy.cuts.figures.isCut = true),
      close: () => copy.close(),
      view: () => copy.view(),
      render: () => copy.render(cx),
      press: e => copy.press(e),
      click: at => copy.click(at, cx),
      shown: () => copy.figures,
      cutShort: () => void Object.assign(copy, { land: null, figures: null, signed: '' }),
      die: () => void Object.values(copy.parts).forEach((part: any) => (of.views--, (part.isDead = true))),
      parts: () => {
        const { land, figures } = copy.parts
        return { land: land.asked.splice(0), figures: figures.asked.splice(0) }
      },
      isDropped: false,
    }
    const cx: any = {
      spawn: (work: any) => void work(cx),
      new: (Part: any) => {
        if (isRefused) throw new Error('refused')
        of.views++
        return {
          asked: [],
          Part,
          release() {
            if (this.isDead) throw new TypeError('released already')
            of.views--
          },
          isDead: false,
        }
      },
      // Its views asked for at once are drawn in one frame.
      notify: (view?: { asked: number[]; Part: any; isDead?: boolean }) => {
        if (view?.isDead) throw new TypeError('no live Entity')
        if (view) {
          view.asked.push(now)
          // With pictures as well it would be drawn anew until they are loaded, which here they never are.
          if (!copy.figures) new view.Part().render()
        } else of.wholes++
        if (of.frames.at(-1) !== now) of.frames.push(now)
      },
      focus_handle: () => ({ release() {} }),
      timer: {
        after: (ms: number, fn: any) => {
          asked++
          timers.push({ due: Math.ceil((now + ms) / herdr.step) * herdr.step, fn: () => fn(cx), of: running })
        },
      },
    }
    herdr.given = { view }
    running = of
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
      const { due, fn, of } = timers.shift()!
      running = of
      now = Math.max(now, due)
      fn()
      for (let i = 0; i < 4; i++) await soon()
      if (seen) assert.ok(seen.view(), 'blank')
    }
  }
  const play = (what: string) => void game.command('pokemon-play', what)
  // The times between frames, once settled, in rain: it falls on in each of them.
  async function between(of: Copy, what: string) {
    play('night rain lake')
    play(what)
    await pass(2000)
    of.frames.length = 0
    await pass(3000)
    return new Set(of.frames.slice(1).map((at, i) => at - of.frames[i]!))
  }

  const leadIn = ({ layers }: Layers) => layers.find(l => l.who === LEAD)!
  const ball = await add('button')
  await pass(20)
  herdr.programs = []
  const strip = await add()
  // A program takes Windows up to 0.3 s, and a window opens only once it knows them.
  assert.ok(!herdr.programs.includes('printenv'), 'folders that never change are asked for once, not for each window')
  while (!strip.view()) await pass(10)
  const shownAt = now
  while (!(game.state() as any).ticks && now - shownAt < 500) await pass(10)
  assert.ok(now - shownAt <= 100, `the party stood still for ${now - shownAt} ms at first`)
  await pass(5000)
  const timersOf = async (ms: number) => ((asked = 0), await pass(ms), asked / (ms / 1000))
  assert.deepEqual(await between(strip, 'work'), new Set([100]), 'at work')
  // A beat each 50 ms, one a drawing and one of the ball: none for the screen while it shows nothing.
  assert.ok((await timersOf(5000)) <= 32, 'timers a second at work')
  // Herdr makes the whole of its settings and its theme anew each time.
  herdr.reads = 0
  await pass(10_000)
  assert.ok(herdr.reads <= 80, `settings and theme read ${herdr.reads / 10} times a second`)
  // Resized at any moment between two looks, without a render from Herdr, it snaps.
  for (let ms = 0; ms < 1000; ms += 100) {
    await pass(3000 + ms)
    herdr.runs = []
    herdr.px = 180
    await pass(350)
    assert.deepEqual(herdr.runs, [], 'it may still be held')
    await pass(850)
    assert.deepEqual(herdr.runs, ['layout.resize'], 'not back 1.2 s later')
    herdr.px = 197
  }
  // Strolling, fewer pictures of the same walk: how far they go in 10 s is what it was at 10 a second.
  play('work')
  await pass(8000)
  // In rain, as some of a stroll in clear weather looks the same twice and is drawn once.
  play('night rain lake')
  await pass(500)
  const lead = () => (game.state() as any).party[0].x
  strip.frames.length = 0
  let walked = 0
  for (let i = 0, x = lead(); i < 200; i++) {
    await pass(50)
    walked += Math.abs(lead() - x)
    x = lead()
  }
  assert.equal(walked.toFixed(4), '21.8500')
  assert.deepEqual(new Set(strip.frames.slice(1).map((at, i) => at - strip.frames[i]!)), new Set([200]), 'strolling')
  // The game may go on before Herdr draws: a frame shows the scene its views were made for, and Herdr's own the newest.
  strip.frames.length = 0
  while (!strip.frames.length) await pass(10)
  const { mock: newest } = t.mock.method(game, 'view')
  strip.render()
  assert.equal(newest.callCount(), 0, 'a frame asked for here')
  strip.render()
  assert.equal(newest.callCount(), 1, "Herdr's own")
  newest.restore()
  assert.deepEqual(await between(strip, 'sleep'), new Set([300]), 'asleep')
  assert.ok((await timersOf(5000)) <= 17, 'the same asleep')
  for (const what of ['work', 'stroll', 'sleep'])
    for (const target of ['shop', 'menu'])
      for (const wait of [0, 50, 100, 150]) {
        play(what === 'stroll' ? 'work' : what)
        // The work asked for is over after 6 s.
        await pass((what === 'stroll' ? 8000 : 3000) + wait)
        // The game may be a step ahead of what is seen.
        const ahead = () => leadIn((strip.view() as any).scene).glide!.left - leadIn(strip.shown()).glide!.left
        const at = now
        if (target === 'shop') strip.press('shop')
        else {
          const { img, glide } = leadIn(strip.shown())
          const runs = runsOf(img).map(([x, y, w]) => [x, x + w - 1, y] as const)
          let [x, , y] = runs[0]!
          // The edge it leaves behind.
          if (ahead() > 0) [x, , y] = runs.reduce((a, b) => (b[0] < a[0] ? b : a))
          if (ahead() < 0) [, x, y] = runs.reduce((a, b) => (b[1] > a[1] ? b : a))
          // Where it is seen, between two pixels of the game's, 7 of the strip's to one.
          const spot = { x: (glide!.left + x + 0.5) * 7, y: (glide!.floor + 1 - img.height + y + 0.5) * 7 }
          strip.click({ position: spot, local_position: spot })
        }
        // Its promises are done within the click, before any timer.
        for (let i = 0; i < 20; i++) await soon()
        while (!herdr.opened && now - at < 500) await pass(10)
        assert.ok(herdr.opened, `${target} is open, ${what}`)
        assert.ok(now - at <= (what === 'sleep' ? 150 : 100), `${target} opened ${now - at} ms after a click, ${what}`)
        // At any moment between two beats.
        await pass(1000 + wait / 2)
        // A key in the window, which then closes: what goes on is not the window's.
        const window = (running = { isDropped: false })
        const [was, from] = [game.changes('screen'), now]
        game.input('screen', { key: 'down' })
        while (game.changes('screen') === was && now - from < 300) await pass(10)
        assert.ok(now - from <= 60, `a key in the ${target} shows after ${now - from} ms, ${what}`)
        await pass(300)
        window.isDropped = true
        game.close()
        await pass(1000)
        herdr.opened = 0
      }
  assert.deepEqual(await between(strip, 'work'), new Set([100]), 'after its windows')
  assert.equal(warned.callCount(), 0, 'nothing was held up')

  herdr.isVisible = false
  await pass(500)
  const [seen, ticks] = [game.changes('strip'), (game.state() as any).ticks]
  strip.frames.length = 0
  assert.ok((await timersOf(60_000)) <= 8, 'timers a second out of sight')
  assert.equal(warned.callCount(), 0, 'nothing was held up out of sight')
  assert.deepEqual([strip.frames, ball.frames, game.changes('strip')], [[], [], seen], 'out of sight')
  assert.equal((game.state() as any).ticks, ticks, 'no one moves out of sight')
  // A file's answer, say, held up for longer than Herdr lets it go on, at any moment between two beats: a start each time.
  for (let i = 0; i <= 10; i++) {
    timers.push({ due: now + i * 100, fn: () => void (now += 600), of: strip })
    await pass(12_000)
    assert.equal(warned.callCount(), i + 1, `an answer cut off out of sight, ${i * 100} ms on`)
  }
  // Uncovered, or shown by the ball or the palette, also when Herdr doesn't render the strip for it.
  for (const what of ['isVisible', 'isHidden'] as const)
    for (let ms = 0; ms < 1000; ms += 50) {
      herdr[what] = what === 'isHidden'
      await pass(3000 + ms)
      strip.frames.length = 0
      herdr[what] = !herdr[what]
      const at = now
      while (!strip.frames.length && now - at < 1000) await pass(10)
      assert.ok(now - at <= 250, `${what}: drawn ${now - at} ms after it was shown again`)
      await pass(1000)
      const { wild } = game.state() as any
      const times = await between(strip, 'work')
      // The picture a visitor comes with is there at once.
      if ((game.state() as any).wild?.name === wild?.name) assert.deepEqual(times, new Set([100]), 'in sight again')
    }

  // A ball is drawn at every tick; once it is over, and beside a visitor alone, as seldom as before.
  const visited = async () => {
    if (!(game.state() as any).wild) play('wild caterpie')
    await pass(4000)
  }
  await visited()
  const gaps = () => {
    const all = strip.frames.splice(0)
    return new Set(all.slice(1).map((at, i) => at - all[i]!))
  }
  strip.frames.length = 0
  await pass(1000)
  assert.deepEqual(gaps(), new Set([100]), 'a visitor')
  const throwBall = () => strip.click({ position: { x: 700, y: 20 }, local_position: { x: 700, y: 20 } })
  const ballAt = () => (strip.view() as any).scene.layers.find((l: any) => l.glide?.id === 'ball')?.glide.left
  throwBall()
  for (let i = 0; i < 20; i++) await soon()
  const from = ballAt()
  assert.ok(Number.isFinite(from), 'no ball at once')
  strip.frames.length = 0
  await pass(60)
  assert.ok(strip.frames.length && ballAt() > from, 'it hangs where it was thrown')
  await pass(140)
  assert.equal((game.state() as any).ball, 'fly')
  strip.frames.length = 0
  await pass(350)
  assert.deepEqual(gaps(), new Set([50]), 'a ball')
  await pass(1500)
  assert.equal((game.state() as any).ball, null)
  strip.frames.length = 0
  await pass(1000)
  assert.deepEqual(gaps(), new Set([100]), 'the ball is gone')
  // Whatever happens while it flies, the one ball goes on along its arc and lands; out of sight it waits.
  for (const change of [{}, { zoom: 1.5 }, { px: 260 }, { isHidden: true }, { isVisible: false }]) {
    await visited()
    throwBall()
    await pass(200)
    throwBall()
    Object.assign(herdr, change)
    await pass(200)
    if ('isHidden' in change || 'isVisible' in change) {
      await pass(1500)
      assert.equal((game.state() as any).ball, 'fly', 'it waits')
    } else assert.equal(Math.round(ballAt()), 72, JSON.stringify(change))
    Object.assign(herdr, { zoom: 1, px: 197, isHidden: false, isVisible: true })
    await pass(3000)
    assert.equal((game.state() as any).ball, null, JSON.stringify(change))
  }
  await visited()
  // Where timers come up to 16 ms late, as on Windows, it flies for 600 ms all the same, not for 750.
  herdr.step = 15.625
  await pass(500)
  throwBall()
  await pass(100)
  const thrownAt = now - 100
  while ((game.state() as any).ball === 'fly') await pass(1)
  assert.ok(Math.abs(now - thrownAt - 600) <= 50, `it flew for ${now - thrownAt} ms`)
  herdr.step = 1
  now = Math.ceil(now)
  play('work')
  await pass(90_000)
  assert.equal((game.state() as any).wild, null)

  // In clear weather who walks is drawn over a landscape that is drawn anew only when a cloud has moved.
  const gapsOf = (all: number[]) => new Set(all.slice(1).map((at, i) => at - all[i]!))
  play('day clear meadow')
  play('work')
  await pass(1000)
  strip.parts()
  strip.frames.length = 0
  await pass(3000)
  const { land, figures } = strip.parts()
  assert.deepEqual(gapsOf(figures), new Set([100]), 'at work in clear weather')
  assert.ok(land.length > 2 && land.length < 15, `${land.length} landscapes in 3 s`)
  assert.deepEqual(gapsOf(strip.frames), new Set([100]), 'both in one frame')
  // From each picture to the next the lead is seen to go as far as before, until it slows down to turn or rest.
  const steady = async (what: string, gap = 100, least = 10) => {
    strip.parts()
    let [run, longest, was, step, seen] = [0, 0, NaN, 0, now]
    for (const end = now + 100 * gap; now < end;) {
      await pass(gap / 4)
      const [at] = strip.parts().figures
      if (at === undefined) continue
      const { left } = leadIn(strip.shown()).glide!
      const next = Math.abs(left - was)
      run = next > 0 && Math.abs(next - step) < 0.01 && at - seen === gap ? run + 1 : 1
      ;[longest, was, step, seen] = [Math.max(longest, run), left, next, at]
    }
    assert.ok(longest >= least, `${what}: no more than ${longest} even steps in a row`)
  }
  await steady('at work')
  assert.ok((await timersOf(2000)) <= 32, 'timers a second in clear weather')
  // The signs find their room by the strip's width: also where that changes by less than a column of the scene.
  strip.wholes = 0
  await pass(500)
  assert.equal(strip.wholes, 0, 'the signs are drawn anew though nothing on them changed')
  strip.resize(1623)
  await pass(500)
  assert.equal(strip.wholes, 1, 'the signs still lie as for the old width')
  // An agent waits: all stand still, and are not drawn again, but for the clouds behind them.
  await pass(2500)
  herdr.agents = [{ address: 't1', status: 'blocked', focused: true, app: 'claude' }]
  await pass(3000)
  strip.parts()
  await pass(3000)
  const still = strip.parts()
  assert.ok(
    still.figures.length === 0 && still.land.length < 15,
    `${still.figures.length} drawn of nobody walking, ${still.land.length} landscapes`,
  )
  assert.ok((await timersOf(5000)) <= 27, 'timers a second while an agent waits')
  strip.stop()
  await pass(1000)
  assert.equal(strip.parts().figures.length, 1, 'a stopped drawing is made up for, though nobody walks')
  herdr.agents = []
  // Strolling half as often; where nothing has moved there is no picture.
  await pass(8000)
  strip.parts()
  await pass(10_000)
  const gapsNow = [...gapsOf(strip.parts().figures)]
  assert.ok(gapsNow.includes(200) && gapsNow.every(gap => gap % 200 === 0), `strolling: ${gapsNow}`)
  // At full speed for 5 or 6 pictures, by where in the walk they fall.
  await steady('strolling', 200, 5)
  assert.ok((await timersOf(5000)) <= 27, 'timers a second strolling')
  play('work')
  herdr.step = 15.625
  // It turns sooner in some parts of the walk.
  await steady('where timers come late', 109.375, 6)
  herdr.step = 1
  now = Math.ceil(now)
  play('wild caterpie')
  await pass(4000)
  await steady('beside a visitor')
  strip.parts()
  await pass(3000)
  const beside = strip.parts()
  assert.ok(
    beside.land.length < 15,
    `${beside.land.length} landscapes and ${beside.figures.length} figures in 3 s beside a visitor`,
  )
  play('work')
  await pass(90_000)

  // Neither when the party stops for a moment, as it does by chance.
  let seed = 7
  t.mock.method(Math, 'random', () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 12; i++) {
    // The end of the work asked for before, 6 s on, would end this one too.
    await pass(2000)
    assert.deepEqual(await between(strip, 'work'), new Set([100]), 'the party stops')
  }
  t.mock.method(Math, 'random', () => 0.5)

  // Dropped at any moment between two looks of the one left.
  let [last, next] = [strip, strip]
  for (let ms = 0; ms < 250; ms += 50) {
    next = await add()
    await pass(3000 + ms)
    assert.deepEqual(await between(last, 'work'), new Set([100]), 'beside a second strip')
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
    const { scene } = game.view('strip', Math.ceil(1620 / zoom / 7), 14) as any
    return Math.max(...scene.layers.filter((l: any) => l.isLate).map((l: any) => l.img.height))
  }
  assert.equal(await rain(1), 62, 'a sheet there twice')
  assert.equal(await rain(2.5), 31, 'zoomed in, once')
  assert.equal(await rain(1), 62)

  // Not one picture of those who were there before, once the strip shows its Pokémon again.
  // Herdr stops the drawing of one of its views a few times: that one is asked for again seconds later.
  for (let n = 0; n < 5; n++) (next.stop(), await pass(60))
  next.parts()
  void game.command('pokemon', 'off')
  for (let n = 0; next.shown() && n < 100; n++) await pass(10)
  assert.equal(next.shown(), null)
  next.parts()
  await pass(9000)
  assert.ok(next.parts().figures.length > 0, 'asked for with nobody to draw')
  void game.command('pokemon', 'on')
  // Herdr may draw the strip at any moment: from the first one that has a scene, its views have it too.
  for (let n = 0; !game.view('strip', 232, 14) && n < 1000; n++) await pass(1)
  assert.ok(next.shown())
  next.cutShort()
  herdr.children = []
  next.render()
  assert.ok(!herdr.children.some(it => it.Part?.name === 'Part'), 'its views have nobody yet')
  await pass(2000)
  assert.ok(next.shown())

  // Its views died: it has new ones at once, and is drawn whole for them.
  next.die()
  next.wholes = 0
  await pass(1000)
  next.parts()
  await pass(1000)
  assert.ok(next.parts().figures.length > 2, 'the strip stands still')
  assert.ok(next.wholes > 0, 'the new views are in no drawing')

  // Herdr refuses a view: the strip draws its blocks itself from then on, and says so once.
  const { mock: told } = t.mock.method(console, 'error', () => {})
  const bare = await add(undefined, true)
  await pass(3000)
  assert.deepEqual(await between(bare, 'work'), new Set([100]), 'without views')
  assert.deepEqual([told.callCount(), bare.views], [1, 0])

  assert.ok(next.views > 0)
  next.close()
  assert.equal(next.views, 0, 'a closed strip lets go of its views')
  next.isDropped = true
  await pass(3000)
  assert.deepEqual(await between(bare, 'work'), new Set([100]), 'the one left leads')

  bare.isDropped = true
  await pass(3000)
  const at = (game.state() as any).ticks
  await pass(3000)
  assert.ok((game.state() as any).ticks > at, 'the ball alone keeps the game going')
})
