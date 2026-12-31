import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { registerHooks } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { ballOverlays, startThrow } from '../../src/game/catch'
import type { Throw } from '../../src/game/catch'
import { initialStatus, layersOf, newScene, phaseAt, step } from '../../src/game/scene'
import type { Layers, Look, Status } from '../../src/game/scene'
import type { Pixels } from '../../src/game/sprite'
import { fitSheets } from '../../src/game/weather'
import { createPictures, folderFor, svgOf } from '../../src/herdr/pictures'
import type { Pictures } from '../../src/herdr/pictures'
import { boxesOf, colourOf, isSameScene, runsOf, P } from '../../src/herdr/strip'
import type { PictureOf } from '../../src/herdr/strip'
import { frame } from './flat'
import before from './frames.json' with { type: 'json' }
import { creature, digests, dice, pictureOf, shots, SIZES, TOTAL, WIDTH } from './scenes'

// Each layer's picture itself, in the place of its path.
const allPictures: PictureOf = (img, tint) => ({ path: svgOf(img, 5, tint), isLoaded: true })

for (const size of SIZES) {
  // frames.json was made by the game before it knew of layers; rain, snow and the lake since they are drawn in sheets.
  test(`every pixel of the ${size.name} strip, and whose it is to a click, is as it always was`, () => {
    const now = digests(size)
    assert.deepEqual(now, Object.fromEntries(Object.entries(before).filter(([scene]) => scene.startsWith(size.name))))
  })

  test(`the ${size.name} strip, in blocks or in pictures, shows what the game draws, what may be late in pictures alone, the fog within 2 of 255, a rebase within 1`, () => {
    for (const { name, status, look } of shots(size)) {
      const drawn = frame(status, size.lefts, WIDTH, size.rows, look, TOTAL).pixels
      const layers = layersOf(status, size.lefts, WIDTH, size.rows, look, TOTAL)
      const isFog = look.weather === 'fog'
      const overLand: PictureOf = (img, tint) =>
        layers.layers.some((l, i) => l.img === img && (l.isLate || i === 0)) ? allPictures(img, tint) : null
      const isLate = layers.layers.some(l => l.isLate)
      const least = name.startsWith('rebase') ? 1 : 0
      for (const [how, shown, most] of [
        ['blocks', isLate ? overLand : undefined, least],
        ['pictures', allPictures, isFog ? 2 : least],
      ] as const) {
        // The pictures of a pose take long to paint: one of each three moments will do.
        if (how === 'pictures' ? Number(name.split(' ').at(-1)) % 3 : isFog) continue
        const seen = pictureOf(layers, shown).pixels
        drawn.forEach((c, i) => {
          const off = Math.max(...[16, 8, 0].map(s => Math.abs(((c >> s) & 255) - ((seen[i]! >> s) & 255))))
          if (off > most) assert.fail(`${name}, ${how}: ${off} off at ${i % TOTAL}, ${Math.floor(i / TOTAL)}`)
        })
      }
    }
  })
}

const lefts = SIZES[0]!.lefts
const at = (t: number, weather: 'clear' | 'rain' | 'snow' | 'fog' = 'clear') => {
  const { status } = shots(SIZES[0]!).next().value!
  return layersOf({ ...status, t }, lefts, WIDTH, 14, { phase: 'day', landscape: 'lake', weather }, TOTAL)
}

test('what stays the same from frame to frame is the same picture, and only a change is drawn again', () => {
  const [a, b] = [at(100, 'fog'), at(101, 'fog')]
  const kept = new Set(a.layers.filter(l => b.layers.some(m => m.img === l.img)).map(l => l.img))
  // The landscape, the glints on the lake, the fog, the sun, the three of the party and the lead's bubble.
  assert.equal(kept.size, 8)
  assert.ok(isSameScene(at(100), at(101)))
  assert.ok(!isSameScene(at(100), at(140)))
})

test('the boxes of a visitor know its place between two pixels, and a move within a pixel is drawn', () => {
  const visit = (x: number, more: Partial<Status> = {}, of = {}) => {
    const { status } = shots(SIZES[0]!).next().value!
    const wild = { x, facing: 1 as const, stride: 0, pause: 1, hasPaused: true, rustle: 0, ...of }
    return layersOf({ ...status, ...more, wild }, lefts, WIDTH, 14, { phase: 'day', wild: lefts[1]! }, TOTAL)
  }
  const glides = (x: number) => boxesOf(visit(x)).flatMap(({ glide }) => (glide?.id === 'wild' ? [glide] : []))
  assert.ok(glides(60.3).length > 20)
  for (const glide of glides(60.3))
    assert.deepEqual(glide, { id: 'wild', isSmooth: false, left: 60, top: 27, x: 60.3, y: 27 })
  // Moved by Herdr itself while it steps out, breaks free or runs, not for the minute of its stroll.
  const smooth = (more: Partial<Status>, wild = {}) => boxesOf(visit(60.3, more, wild)).some(box => box.glide?.isSmooth)
  assert.deepEqual(
    [
      smooth({}),
      smooth({ alert: 9 }),
      smooth({}, { isHeld: true, hop: 3 }),
      // It lands from its hop.
      smooth({}, { isHeld: true, hop: 0 }),
      smooth({}, { isFleeing: true }),
    ],
    [false, true, true, true, true],
  )
  assert.ok(isSameScene(visit(60.3), visit(60.3)))
  // Where drawings take long they are simpler, but not under a visitor: only a landscape without its picture is.
  const scene = visit(60.3)
  const overLand: PictureOf = (img, tint) => (img === scene.layers[0]!.img ? allPictures(img, tint) : null)
  assert.deepEqual(boxesOf(scene, overLand, true), boxesOf(scene, overLand))
  assert.ok(!isSameScene(visit(60.3), visit(60.4)))
})

test('the ball opens where it lies: a picture of another height stands on the same ground', () => {
  const { status } = shots(SIZES[0]!).next().value!
  const ballIn = (phase: Throw['phase']) => {
    const rest = { x: 100, y: 25 }
    const overlays = ballOverlays({ ...startThrow({ x: -3, y: 26 }, rest, rest, true, 1), phase, t: 0 })
    const boxes = boxesOf(layersOf(status, lefts, WIDTH, 14, { phase: 'day', overlays }, TOTAL))
    const ball = boxes.filter(box => box.glide?.id === 'ball')
    const { x, y, top } = ball[0]!.glide!
    return { height: overlays[0]!.img.height, at: [x, y], lowest: Math.max(...ball.map(box => box.y - top)) }
  }
  const [shut, open] = [ballIn('wobble'), ballIn('burst')]
  assert.notEqual(shut.height, open.height)
  assert.deepEqual([open.at, open.lowest], [shut.at, shut.lowest])
})

// Herdr stops a render of some 60 ms, and says so on the strip: a block takes some 10 µs, twice that on a Mac that saves power.
test('no scene takes more than 1700 blocks, nor 2700 on a window as wide as they come at half the zoom', () => {
  for (const [total, most] of [
    [324, 1700],
    [688, 2700],
  ] as const)
    for (const { name, status, look } of shots(SIZES[0]!)) {
      const boxes = boxesOf(layersOf(status, lefts, total - 24, 14, look, total))
      assert.ok(boxes.length <= most, `${name}, ${total} columns: ${boxes.length} blocks`)
      assert.ok(
        boxes.every(({ x, y, w }) => y >= 0 && x < total && x + w > 0),
        `${name}, ${total} columns: blocks out of sight`,
      )
    }
})

test('no weather and no landscape takes many boxes a frame, in both sizes and on a wide window', () => {
  for (const { rows, lefts } of SIZES)
    for (const [total, most] of [
      [324, 90],
      [1024, 190],
    ] as const)
      for (const { name, status, look } of shots(SIZES[0]!)) {
        if (!name.endsWith(' 137')) continue
        const counts = [0, 7, 14].map(more => {
          const scene = layersOf({ ...status, t: status.t + more }, lefts, total - 24, rows, look, total)
          const later = layersOf({ ...status, t: status.t + more + 40 }, lefts, total - 24, rows, look, total)
          // Only what is there again later can be a picture.
          const isKept = (img: Pixels) => runsOf(img).length >= 20 && later.layers.some(l => l.img === img)
          return boxesOf(scene, img => (isKept(img) ? { path: 'a.svg', isLoaded: true } : null)).length
        })
        assert.ok(Math.max(...counts) <= most, `${name}, ${total} columns: ${counts} boxes`)
      }
})

test('rain, snow, glints and fog come after their landscape, the fog with its own picture, which loads under the landscape', () => {
  for (const weather of ['clear', 'rain', 'snow', 'fog'] as const) {
    const scene = at(100, weather)
    const early = scene.layers.filter(l => !l.isLate)
    assert.ok(early.length < scene.layers.length)
    assert.deepEqual(boxesOf(scene), boxesOf({ ...scene, layers: early }))
    // Over the landscape's picture, only what is too small for a picture of its own.
    const overLand = (layers: Layers['layers']) =>
      boxesOf({ ...scene, layers }, img =>
        img === scene.layers[0]!.img ? { path: 'land.svg', isLoaded: true } : null,
      ).filter(box => box.colour)
    assert.deepEqual(overLand(scene.layers), overLand(scene.layers.filter(l => !l.isLate || runsOf(l.img).length < 20)))
  }
  const scene = at(100, 'fog')
  const fogIs = (isLoaded: boolean) => boxesOf(scene, img => (img.width > TOTAL ? { path: 'fog.svg', isLoaded } : null))
  const overLand = boxesOf(scene, img => (img === scene.layers[0]!.img ? { path: 'land.svg', isLoaded: true } : null))
  assert.ok(
    overLand.length < 1000,
    `${overLand.length} blocks once the landscape has its picture: the fog's own are too many`,
  )
  assert.equal(fogIs(false)[0]!.picture!.path, 'fog.svg')
  assert.deepEqual(fogIs(false).slice(1), boxesOf(scene))
  assert.equal(fogIs(true).filter(box => box.picture?.path === 'fog.svg').length, 1)
})

// Throws once, at the `n`th call from now, as Herdr stops a render that takes too long.
function stopAt(name: 'sin' | 'round', n: number, work: () => void) {
  const real = Math[name]
  Math[name] = x => {
    if (--n === 0) throw new Error('interrupted')
    return real(x)
  }
  try {
    assert.throws(work, /interrupted/)
  } finally {
    Math[name] = real
  }
}

test('a render stopped midway leaves nothing cut off for good', () => {
  let left = 20
  const { width, height, pixels } = noisy(5)
  const stopping = {
    width,
    height,
    pixels: new Proxy([...pixels], {
      get: (all, k) => (k === '40' && left-- === 20 ? assert.fail('interrupted') : Reflect.get(all, k)),
    }),
  }
  assert.throws(() => runsOf(stopping), /interrupted/)
  assert.deepEqual(runsOf(stopping), runsOf(noisy(5)))

  const { status } = shots(SIZES[0]!).next().value!
  const foggy = (columns: number) =>
    layersOf({ ...status, t: 5 }, lefts, WIDTH, 14, { phase: 'day', landscape: 'lake', weather: 'fog' }, columns)
  const whole = pictureOf(foggy(TOTAL)).pixels
  foggy(TOTAL + 1)
  stopAt('sin', 2000, () => foggy(TOTAL))
  assert.deepEqual(pictureOf(foggy(TOTAL)).pixels, whole)
})

test('blocks and pictures give each pixel the colour it has', () => {
  const img: Pixels = { width: 3, height: 2, pixels: [0xff0000, 0xff0000, -1, 0x00000a, 0xff0000, -1] }
  assert.deepEqual(runsOf(img), [
    [0, 0, 2, 0xff0000],
    [0, 1, 1, 10],
    [1, 1, 1, 0xff0000],
  ])
  assert.equal(
    svgOf(img, 5 * 1.5000000238418579),
    '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="15" viewBox="0 0 4 2" shape-rendering="crispEdges">' +
      '<path fill="#ff0000" d="M0 0h2v1h-2zM1 1h1v1h-1z"/><path fill="#00000a" d="M0 1h1v1h-1z"/></svg>',
  )
  assert.equal(colourOf(0.5, 0x00d6dc), '#00d6dc80')
})

const FOLDER = 'mods/pokemon-pictures'
function home(t: { after(fn: () => void): void }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-pictures-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const folder = `${dir}/${FOLDER}`
  // Herdr's calls, on this folder.
  const herdr = {
    appHome: () => dir,
    exec: async (cmd: string, args: string[] = []) => ({
      code: 0,
      stdout: execFileSync(cmd, args, { encoding: 'utf8' }),
      stderr: '',
    }),
    async writeTextFile(file: string, text: string) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, text)
      return null
    },
  }
  return {
    dir,
    folder,
    herdr,
    files: () =>
      fs.existsSync(folder)
        ? fs
            .readdirSync(folder, { recursive: true, encoding: 'utf8' })
            .filter(it => /\.\w+$/.test(it))
            .sort()
        : [],
  }
}
const noisy = (seed: number): Pixels => {
  const rand = dice(seed)
  return { width: 8, height: 8, pixels: Array.from({ length: 64 }, () => Math.floor(rand() * 0x1000000)) }
}
// `times` renders, each shown and followed by a beat.
function drawer(pictures: Pictures) {
  return (img: Pixels, scale = 5, times = 10) => {
    let shown: ReturnType<Pictures['of']> = null
    for (let i = 0; i < times; i++) {
      shown = pictures.of(img, scale)
      pictures.shown()
      pictures.make()
    }
    return shown
  }
}
function errors(t: { after(fn: () => void): void }) {
  const { error } = console
  const said: unknown[] = []
  console.error = text => void said.push(text)
  t.after(() => void (console.error = error))
  return said
}

test('a picture is written once, and shown once it has had time to load', async t => {
  const { folder, herdr, files } = home(t)
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(`${folder}/old.svg`, 'left by the last start')
  fs.writeFileSync(`${folder}/notes.txt`, 'not ours')
  let now = 1_000_000_000
  const draw = drawer(createPictures(herdr, () => now))
  const a = noisy(1)
  assert.equal(draw(a, 5, 9), null)
  await sleep(50)
  assert.deepEqual(files(), ['notes.txt'], 'drawn a few times, it has none')
  draw(a)
  draw(noisy(1))
  await sleep(50)
  assert.equal(files().length, 2, 'one for equal pictures')
  assert.equal(draw(a)!.isLoaded, false)
  now += 2000
  assert.equal(draw(a)!.isLoaded, true)
  now -= 60 * 60_000
  assert.equal(draw(a)!.isLoaded, true, 'the clock set back')
  assert.equal(draw(a, 7.5), null, 'another zoom has its own')
  await sleep(50)
  assert.equal(draw(a, 7.5)!.isLoaded, false)
  assert.equal(files().length, 3)
  assert.equal(draw({ width: 2, height: 1, pixels: [1, 2] }), null, 'a few blocks need no picture')
})

test('cleared, the pictures and their folder are gone, and what is drawn after it makes new ones', async t => {
  const { herdr, files } = home(t)
  const pictures = createPictures(herdr)
  const draw = drawer(pictures)
  const a = noisy(1)
  draw(a)
  await sleep(50)
  assert.equal(files().filter(f => f.endsWith('.svg')).length, 1)
  await pictures.clear()
  assert.deepEqual(
    files().filter(f => f.endsWith('.svg')),
    [],
  )
  assert.equal(pictures.of(a, 5), null)
  draw(a)
  await sleep(50)
  assert.equal(files().filter(f => f.endsWith('.svg')).length, 1)
})

test('a picture has begun to load only in a render that was not stopped', async t => {
  const { herdr } = home(t)
  let now = 1000
  const pictures = createPictures(herdr, () => now)
  const draw = drawer(pictures)
  const a = noisy(1)
  draw(a)
  await sleep(50)
  assert.equal(pictures.of(a, 5)!.isLoaded, false)
  pictures.make()
  now += 5000
  assert.equal(draw(a, 5, 1)!.isLoaded, false, 'the first render that asked for it was stopped')
  now += 2000
  assert.equal(draw(a, 5, 1)!.isLoaded, true)
})

// Herdr stops a render that takes too long, and says so on the strip.
test('a frame makes no picture itself, and a beat makes one at most', async t => {
  const { herdr, files } = home(t)
  const pictures = createPictures(herdr)
  for (let i = 0; i < 10; i++) for (const seed of [first, second]) pictures.of(seed, 5)
  await sleep(50)
  assert.equal(files().length, 0)
  for (const made of [1, 2, 2]) {
    pictures.make()
    await sleep(50)
    assert.equal(files().length, made)
  }
})
const [first, second] = [noisy(1), noisy(2)]

for (const [total, phase, landscape, weather, limit] of [
  [324, 'day', 'forest', 'fog', 4000],
  [324, 'day', 'forest', 'fog', 2000],
  [324, 'night', 'mountains', 'rain', 2000],
  [1024, 'night', 'forest', 'rain', 6000],
  [1024, 'night', 'forest', 'rain', 2000],
] as const)
  test(`where Herdr stops a render at ${limit} blocks, ${weather} over a ${phase} ${landscape} on ${total} columns is simpler, then right, and never empty`, async () => {
    let now = 1000
    const pictures = createPictures(
      { appHome: () => '', exec: async () => ({ code: 0, stdout: '', stderr: '' }), writeTextFile: async () => null },
      () => now,
    )
    const { status } = shots(SIZES[0]!).next().value!
    let [stopped, loadsFrom, isRight] = [0, Infinity, false]
    for (let i = 0; i < 60; i++) {
      now += 100
      const scene = layersOf(
        { ...status, t: 100 + i * 2 },
        lefts,
        total - 24,
        14,
        { phase, landscape, weather, moon: 4 },
        total,
      )
      let land: ReturnType<Pictures['of']> = null
      const shown: PictureOf = (img, tint) => {
        const file = pictures.of(img, 5, tint)
        if (img === scene.layers[0]!.img) land = file
        return file
      }
      const boxes = boxesOf(scene, shown, pictures.isSlow())
      if (boxes.length > limit) stopped++
      else {
        const { isLoaded = false } = (land as ReturnType<Pictures['of']>) ?? {}
        if (land) loadsFrom = Math.min(loadsFrom, now)
        // The slowest load measured took 1.2 s.
        if (isLoaded) assert.ok(now - loadsFrom >= 1200, `render ${i} shows a landscape not loaded yet`)
        else
          assert.equal(new Set(boxes.filter(box => box.colour).map(box => box.y)).size, 28, `render ${i} has bare rows`)
        isRight = isLoaded && boxes.length === boxesOf(scene, shown).length
        pictures.shown()
      }
      for (let beat = 0; beat < 2; beat++) pictures.make()
      await new Promise(setImmediate)
    }
    assert.ok(stopped <= 3, `${stopped} of 60 renders stopped`)
    assert.ok(isRight, 'the last is as on a fast Mac')
  })

test('where Herdr stops even the simpler renders, the pictures show all the same', async t => {
  const pictures = createPictures(home(t).herdr)
  for (let i = 0; i < 12; i++) {
    pictures.of(first, 5)
    pictures.make()
    await sleep(20)
  }
  assert.equal(pictures.of(first, 5)?.isLoaded, true)
})

// Elements that keep what they are given. Making one takes the time that `makes` lets pass.
let makes = () => {}
Object.assign(globalThis, { makes: () => makes() })
async function cells() {
  const kit = `const el = of => (globalThis.makes(), new Proxy(of, { get: (_, k) => k === 'of' ? of : v => ((of[k] = v), el(of)) }))
    export const div = () => el({}), h_flex = div, v_flex = div, image = path => el({ path })
    export const theme = () => ({}), settings = () => ({})`
  registerHooks({
    resolve: (name, context, next) =>
      /^gpui-|^herdr$/.test(name)
        ? { url: `data:text/javascript,${encodeURIComponent(kit)}`, format: 'module', shortCircuit: true }
        : next(name, context),
  })
  return import('../../src/herdr/cells')
}

// The Windows PC it was slow on: a block takes some 20 µs there.
for (const [how, write] of [
  ['its picture has loaded', async () => null],
  ['it is clear that its picture never comes', () => Promise.reject(new Error('No space left'))],
] as const)
  test(`where drawing is slow, the old sky stands for a new one until ${how}`, async t => {
    t.mock.method(console, 'error', () => {})
    const { scene } = await cells()
    let clock = 1000
    let isFull = false
    const pictures = createPictures(
      {
        appHome: () => '',
        exec: async () => ({ code: 0, stdout: '', stderr: '' }),
        writeTextFile: (): Promise<any> => (isFull ? write() : Promise.resolve(null)),
      },
      () => clock,
    )
    t.after(() => void (makes = () => {}))
    const { status } = shots(SIZES[0]!).next().value!
    let ticks = 100
    const frames = async (look: Look, ms: number) => {
      const seen: { ms: number; land: string; isBehind: boolean }[] = []
      for (const end = clock + ms; clock < end;) {
        const drawn = layersOf({ ...status, t: ticks++ }, lefts, 300, 14, look, 324)
        makes = () => void (clock += 0.004)
        const from = clock
        const out = scene(drawn, 5, 5, pictures, 60).map(e => (e as any).of)
        const land = out.filter(o => o.w === 324 * 5 && o.path)
        const rows = new Set(out.filter(o => o.bg && o.w === 324 * 5).map(o => o.top)).size
        const blocks = out.filter(o => o.bg).length
        seen.push({
          ms: clock - from,
          land: land.at(-1)?.path ?? (blocks > 400 ? 'whole' : `${rows} stripes`),
          isBehind: pictures.isBehind(),
        })
        makes = () => {}
        clock += 100
        for (let beat = 0; beat < 2; beat++) pictures.make()
        await new Promise(setImmediate)
      }
      return seen
    }
    const night = { phase: 'night', landscape: 'mountains', weather: 'clear', moon: 4 } as const
    const start = await frames(night, 6000)
    const first = start.at(-1)!.land
    assert.match(first, /svg$/)
    assert.deepEqual([...new Set(start.map(f => f.land))], ['whole', first])
    assert.ok(Math.max(...start.map(f => f.ms)) >= 20, 'as slow as that PC')
    isFull = true
    const day = await frames({ ...night, phase: 'day', landscape: 'forest' }, 12_000)
    const lands = [...new Set(day.map(f => f.land))]
    const stood = day.filter(f => f.land === first)
    assert.equal(lands[0], first)
    assert.equal(lands.length, 2, lands.join())
    const most = (of: { ms: number }[]) => Math.max(...of.map(f => f.ms))
    // What is left is the party, whose own pictures are made anew for the new light.
    assert.ok(most(stood) < most(start) * 0.6, `${most(stood)} ms, ${most(start)} at the start`)
    assert.ok(stood.every(f => f.isBehind) && !day.at(-1)!.isBehind, 'drawn on until the new one shows')
    if (how.startsWith('its')) assert.ok(/svg$/.test(lands[1]!) && stood.length < 40, lands.join())
    else assert.ok(lands[1] === 'whole' && stood.length < 90, lands.join())
  })

test("over an old sky that stands nothing of the new one's is drawn, but for the party", () => {
  const { status } = shots(SIZES[0]!).next().value!
  for (const weather of ['clear', 'rain'] as const) {
    const drawn = layersOf(status, lefts, 300, 14, { phase: 'day', landscape: 'lake', weather }, 324)
    const land = drawn.layers[0]!
    const party = drawn.layers.filter(l => l === land || (l.img.width < 324 && !l.isLate))
    assert.deepEqual(
      boxesOf(drawn, undefined, false, 'old.svg'),
      boxesOf({ ...drawn, layers: party }, img => (img === land.img ? { path: 'old.svg', isLoaded: true } : null)),
    )
  }
})

test('where drawing is fast a new sky shows at once', async () => {
  const { scene } = await cells()
  const pictures = createPictures(
    { appHome: () => '', exec: async () => ({ code: 0, stdout: '', stderr: '' }), writeTextFile: async () => null },
    () => 1000,
  )
  const { status } = shots(SIZES[0]!).next().value!
  for (const phase of ['day', 'night'] as const) {
    const look = { phase, landscape: 'forest', weather: 'clear' } as const
    assert.ok(scene(layersOf(status, lefts, 300, 14, look, 324), 5, 5, pictures, 60).length > 400)
    assert.ok(!pictures.isBehind())
  }
})

test('the strip puts each box where it belongs, in points', async () => {
  const { scene } = await cells()
  const [img, other] = [noisy(1), { width: 1, height: 1, pixels: [0xff0000] }]
  const layers = [
    { img, left: 2, top: 3, clip: 6, who: 0 },
    { img: other, left: 4, top: 1, clip: 9, who: 0 },
    { img, left: 9, top: 2, clip: 9, who: 0 },
    { img, left: 1, top: 0, clip: 6, who: 0 },
    { img, left: 9, top: 5, clip: 6, who: 0 },
  ]
  let isSlow = false
  let shown = 0
  const pictures = {
    of: (it: Pixels) => (it === img ? { path: 'a.svg', isLoaded: true } : null),
    isSlow: () => isSlow,
    before: () => null,
    isBehind: () => false,
    shown: () => void shown++,
    make() {},
  }
  const seen = scene({ layers, width: 20, height: 10 }, 5, 5, pictures).map(e => {
    const { children, ...it } = (e as any).of
    return children ? { ...it, children: children.map((c: any) => c.of) } : it
  })
  const at = (left: number, top: number) => ({ path: 'a.svg', absolute: undefined, left, top, w: 40, h: 40 })
  const cut = { absolute: undefined, left: 0, top: 0, w: 100, h: 35, overflow_hidden: undefined }
  // Those cut off at the same row, one after another, are cut off together, and a whole one by nothing.
  assert.deepEqual(seen, [
    { ...cut, children: [at(10, 15)] },
    { absolute: undefined, left: 20, top: 5, w: 5.5, h: 5.5, bg: '#ff0000' },
    at(45, 10),
    { ...cut, children: [at(5, 0), at(45, 25)] },
  ])
  assert.equal(shown, 1, 'the pictures are told that the render got to its end')
  isSlow = true
  const large = { width: 40, height: 40, pixels: Array.from({ length: 1600 }, (_, i) => i) }
  assert.equal(
    scene({ layers: [{ img: large, left: 0, top: 0, clip: 40, who: 0 }], width: 40, height: 40 }, 5, 5, pictures)
      .length,
    40,
    'drawn simpler on a slow Mac',
  )
})

test('drawn simpler, no scene takes more than 1200 blocks, however wide the window', () => {
  for (const total of [324, 688])
    for (const { name, status, look } of shots(SIZES[0]!)) {
      const { length } = boxesOf(layersOf(status, lefts, total - 24, 14, look, total), undefined, true)
      assert.ok(length <= 1200, `${name}, ${total} columns: ${length} blocks`)
    }
})

test('a picture whose making was stopped is made later, whole', async t => {
  const { folder, herdr, files } = home(t)
  const pictures = createPictures(herdr)
  for (let i = 0; i < 10; i++) pictures.of(first, 5)
  stopAt('round', 1, () => pictures.make())
  drawer(pictures)(first)
  await sleep(50)
  assert.deepEqual(
    files().map(f => fs.readFileSync(`${folder}/${f}`, 'utf8')),
    [svgOf(first, 5)],
  )
})

test('a write that fails stops new pictures for a minute, not those there are, and is said once', async t => {
  const { herdr, files } = home(t)
  const said = errors(t)
  let isFull = false
  let now = 1000
  const write = herdr.writeTextFile
  herdr.writeTextFile = async (file, text) => (isFull ? assert.fail('no space left on device') : write(file, text))
  const draw = drawer(createPictures(herdr, () => now))
  draw(first)
  await sleep(50)
  draw(first)
  now += 2000
  isFull = true
  for (const img of [second, noisy(3)]) {
    draw(img)
    await sleep(50)
    assert.equal(draw(img), null)
  }
  assert.equal(draw(first)!.isLoaded, true, 'a picture shown before the failure is still shown')
  assert.equal(said.length, 1)
  isFull = false
  draw(second)
  await sleep(50)
  assert.equal(files().length, 1, 'not tried again at once')
  now -= 24 * 60 * 60_000
  draw(second)
  now += 60_000
  draw(second)
  await sleep(50)
  assert.ok(draw(second), 'tried again, as there is room, also with the clock set back')
  assert.equal(files().length, 2)
})

test('files that cannot be removed stop nothing', async t => {
  const { herdr } = home(t)
  const said = errors(t)
  herdr.exec = async () => assert.fail('timed out')
  const draw = drawer(createPictures(herdr))
  draw(first)
  await sleep(50)
  assert.ok(draw(first))
  assert.deepEqual(said, [])
})

test('on the widest windows the pictures of rain and snow settle, however far zoomed in', async () => {
  const [normal] = SIZES
  for (const [points, zoom, landscape, weather] of [
    [1620, 1, 'lake', 'rain'],
    [5120, 1, 'forest', 'snow'],
    [3840, 2, 'forest', 'snow'],
    [5120, 2, 'forest', 'snow'],
    [5120, 2.2, 'forest', 'snow'],
    [3840, 2.3, 'forest', 'snow'],
    [3600, 2.4, 'forest', 'snow'],
    [3840, 2.5, 'forest', 'snow'],
    [3840, 2.5, 'lake', 'rain'],
  ] as const) {
    let [now, written] = [0, 0]
    const herdr = {
      appHome: () => '',
      exec: async () => ({ code: 0, stdout: '', stderr: '' }),
      writeTextFile: async () => (written++, null),
    }
    const pictures = createPictures(herdr, () => now)
    const total = Math.ceil(points / zoom / P)
    fitSheets(P * zoom)
    let status: Status = {
      ...initialStatus(),
      isWorking: true,
      actors: normal!.lefts.map((_, i) => newScene(20 + i * 40)),
    }
    const rand = dice(3)
    for (let i = 0; i < 700; i++) {
      now += 100
      const widths = normal!.lefts.map(l => l.width)
      for (let tick = 0; tick < 2; tick++) status = step(status, total - 24, widths, 0, rand, total)
      const look: Look = { phase: 'night', landscape, weather, moon: 4 }
      const drawn = layersOf(status, normal!.lefts, total - 24, 14, look, total)
      const loaded = new Set<Pixels>()
      boxesOf(drawn, (img, tint) => {
        const picture = pictures.of(img, P * zoom, tint)
        if (picture?.isLoaded) loaded.add(img)
        return picture
      })
      if (i === 250) written = 0
      if (i > 250)
        assert.ok(
          drawn.layers.every(l => !l.isLate || loaded.has(l.img)),
          `${points} points at ${zoom * 100}%: ${weather} is missing after ${now / 1000} s`,
        )
      pictures.shown()
      pictures.make()
      await new Promise(setImmediate)
    }
    assert.equal(written, 0, `${points} points at ${zoom * 100}%`)
  }
  fitSheets(P)
})

test('through a week of hours, on several widths and zooms and with a new party each day, the pictures stay under 128 MB', async () => {
  // What Herdr holds: a picture until its file is deleted, four bytes a pixel of a Retina screen.
  const held = new Map<string, number>()
  let [most, written] = [0, 0]
  const herdr = {
    appHome: () => '/home',
    async exec(_: string, args: string[] = []) {
      if (!args[1]!.includes('*'))
        for (const f of args.slice(3)) assert.ok(held.delete(f), `${f} is removed once, after it was written`)
      return { code: 0, stdout: '', stderr: '' }
    },
    async writeTextFile(file: string, text: string) {
      const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(text)!
      held.set(file, Number(w) * Number(h) * 16)
      written++
      most = Math.max(
        most,
        [...held.values()].reduce((sum, n) => sum + n, 0),
      )
      return null
    },
  }
  let now = 0
  const pictures = createPictures(herdr, () => now)
  const weathers = ['clear', 'rain', 'snow', 'fog'] as const
  const landscapes = ['meadow', 'hills', 'mountains', 'lake', 'forest'] as const
  for (let hour = 0; hour < 24 * 7; hour++) {
    const day = Math.floor(hour / 24)
    const party = [0, 1, 2].map(i => creature(21 - i, 20 - i, day * 3 + i + 1))
    // Windows of 1200 to 3000 points: 58 to 858 columns.
    const scale = P * [1, 1.2999999523, 1, 0.5, 3][hour % 5]!
    const total = Math.ceil([1620, 1200, 1620, 3000][Math.floor(hour / 6) % 4]! / scale)
    fitSheets(scale)
    const look = {
      phase: phaseAt(hour % 24),
      landscape: landscapes[(day + hour) % 5]!,
      weather: weathers[Math.floor(hour / 3) % 4]!,
      moon: day,
    }
    const status = { ...initialStatus(), actors: party.map((_, i) => newScene(10 + i * 40)) }
    for (let i = 0; i < 24; i++) {
      now += 200
      const actors = status.actors.map((a, k) => ({ ...a, facing: (Math.floor(i / 12) + k) % 2 ? 1 : -1 }) as typeof a)
      const boxes = boxesOf(
        layersOf({ ...status, actors, t: hour * 72_000 + i }, party, total - 24, 14, look, total),
        (img, tint) => pictures.of(img, scale, tint),
      )
      for (const { picture } of boxes)
        assert.ok(!picture || held.has(`/home/${picture.path}`), 'no picture is drawn whose file is gone')
      if (i === 23)
        assert.ok(
          boxes.some(b => b.picture && b.w === total),
          `the landscape of hour ${hour} is a picture`,
        )
      pictures.shown()
      pictures.make()
      await new Promise(setImmediate)
    }
  }
  fitSheets(P)
  // A picture has whole points: a little more than the room it was given.
  assert.ok(most <= 128.1 * 2 ** 20, `${most / 2 ** 20} MB`)
  assert.ok(most > 96 * 2 ** 20 && written > held.size, 'the limit was met')
})

test('a new file never goes into the folder of one that is on screen while another is free', () => {
  const held: [string, number][] = []
  for (let nth = 0; nth < 128; nth++) {
    const folder = folderFor('strip', held, nth * 7)
    assert.ok(!held.some(([file]) => file.startsWith(`${folder}/`)), folder)
    held.push([`${folder}/${nth}.svg`, nth])
  }
  // All are taken: the one that was longest out of sight, by the last drawn of those in it.
  const [first, second] = held.map(([file]) => file.slice(0, file.indexOf('/')))
  assert.equal(folderFor('strip', held, 50), first)
  assert.equal(folderFor('strip', [...held, [`${first}/new.svg`, 500]], 50), second)
  assert.equal(folderFor('art', held, 5), 'art-5', 'the windows have their own')
})
