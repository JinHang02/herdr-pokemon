import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { frame, layersOf } from '../../src/game/scene'
import type { Pixels } from '../../src/game/sprite'
import { createPictures, svgOf } from '../../src/herdr/pictures'
import { colourOf, isSameScene, roughOf, runsOf } from '../../src/herdr/strip'
import before from './frames.json' with { type: 'json' }
import { digests, dice, pictureOf, shots, SIZES, TOTAL, WIDTH } from './scenes'

for (const size of SIZES) {
  // frames.json was made by the game before it knew of layers.
  test(`every pixel of the ${size.name} strip, and whose it is to a click, is as it always was`, () => {
    const now = digests(size)
    assert.deepEqual(now, Object.fromEntries(Object.entries(before).filter(([scene]) => scene.startsWith(size.name))))
  })

  test(`the ${size.name} strip's layers make the picture the game draws, the fog within 2 of 255`, () => {
    for (const { name, status, look } of shots(size)) {
      const drawn = frame(status, size.lefts, WIDTH, size.rows, look, TOTAL).pixels
      const layered = pictureOf(layersOf(status, size.lefts, WIDTH, size.rows, look, TOTAL)).pixels
      const most = look.weather === 'fog' ? 2 : 0
      drawn.forEach((c, i) => {
        const off = Math.max(...[16, 8, 0].map(s => Math.abs(((c >> s) & 255) - ((layered[i]! >> s) & 255))))
        if (off > most) assert.fail(`${name}: ${off} off at ${i % TOTAL}, ${Math.floor(i / TOTAL)}`)
      })
    }
  })
}

const lefts = SIZES[0]!.lefts
const at = (t: number, weather: 'clear' | 'fog' = 'clear') => {
  const { status } = shots(SIZES[0]!).next().value!
  return layersOf({ ...status, t }, lefts, WIDTH, 14, { phase: 'day', landscape: 'lake', weather }, TOTAL)
}

test('what stays the same from frame to frame is the same picture, and only a change is drawn again', () => {
  const [a, b] = [at(100, 'fog'), at(101, 'fog')]
  const kept = a.layers.filter(l => b.layers.some(m => m.img === l.img))
  // The landscape, the fog, the sun and the three of the party.
  assert.equal(kept.length, 6)
  assert.ok(isSameScene(at(100), at(101)))
  assert.ok(!isSameScene(at(100), at(140)), 'the lake glints')
})

// Herdr stops a render of some 60 ms, and says so on the strip: 7000 blocks can take that, on a Mac with little else to do.
test('no scene takes more than 4500 blocks on a large window, and fog in blocks is within 4 of 255', () => {
  for (const { name, status, look } of shots(SIZES[0]!)) {
    const scene = layersOf(status, lefts, 300, 14, look, 324)
    const layers = scene.layers.map(l => ({ ...l, img: l.tint === undefined ? l.img : roughOf(l.img) }))
    const blocks = layers.reduce((sum, l) => sum + runsOf(l.img).length, 0)
    assert.ok(blocks <= 4500, `${name}: ${blocks} blocks`)
    if (look.weather !== 'fog') continue
    const [fine, rough] = [pictureOf(scene).pixels, pictureOf({ ...scene, layers }).pixels]
    fine.forEach((c, i) => {
      for (const s of [16, 8, 0]) assert.ok(Math.abs(((c >> s) & 255) - ((rough[i]! >> s) & 255)) <= 4, `${name} at ${i}`)
    })
  }
})

test('blocks and pictures give each pixel the colour it has', () => {
  const img: Pixels = { width: 3, height: 2, pixels: [0xff0000, 0xff0000, -1, 0x00000a, 0xff0000, -1] }
  assert.deepEqual(runsOf(img), [[0, 0, 2, 0xff0000], [0, 1, 1, 10], [1, 1, 1, 0xff0000]])
  assert.equal(
    svgOf(img, 5 * 1.5000000238418579),
    '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="15" viewBox="0 0 4 2" shape-rendering="crispEdges">' +
      '<path fill="#ff0000" d="M0 0h2v1h-2zM1 1h1v1h-1z"/><path fill="#00000a" d="M0 1h1v1h-1z"/></svg>',
  )
  assert.equal(colourOf(0.5, 0x00d6dc), '#00d6dc80')
})

function home(t: { after(fn: () => void): void }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-pictures-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const folder = `${dir}/data/pokemon/pictures`
  // Herdr's calls, on this folder.
  const herdr = {
    appHome: () => dir,
    exec: async (cmd: string, args: string[] = []) => ({ code: 0, stdout: execFileSync(cmd, args, { encoding: 'utf8' }), stderr: '' }),
    async writeTextFile(file: string, text: string) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, text)
      return null
    },
  }
  return { dir, folder, herdr, files: () => (fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []) }
}
const noisy = (seed: number): Pixels => {
  const rand = dice(seed)
  return { width: 8, height: 8, pixels: Array.from({ length: 64 }, () => Math.floor(rand() * 0x1000000)) }
}

test('a picture is written once, and shown once it has had time to load', async t => {
  const { folder, herdr, files } = home(t)
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(`${folder}/old.svg`, 'left by the last start')
  fs.writeFileSync(`${folder}/notes.txt`, 'not ours')
  let now = 1000
  const pictures = createPictures(herdr, () => now)
  const draw = (img: Pixels, scale = 5, times = 10) => {
    const shown = Array.from({ length: times }, () => pictures.of(img, scale)).at(-1)
    pictures.make()
    return shown
  }
  const a = noisy(1)
  assert.equal(draw(a, 5, 9), null)
  await sleep(50)
  assert.deepEqual(files(), ['notes.txt'], 'a passing pose has none')
  draw(a)
  draw(noisy(1))
  await sleep(50)
  assert.equal(files().length, 2, 'one for equal pictures')
  assert.equal(draw(a)!.isLoaded, false)
  now += 1000
  assert.equal(draw(a)!.isLoaded, true)
  assert.equal(draw(a, 7.5), null, 'another zoom has its own')
  await sleep(50)
  assert.equal(draw(a, 7.5)!.isLoaded, false)
  assert.equal(files().length, 3)
  assert.equal(draw({ width: 2, height: 1, pixels: [1, 2] }), null, 'a few blocks need no picture')
})

// Herdr stops a render that takes too long, and says so on the strip.
test('a frame makes no picture itself, and a beat makes one at most', async t => {
  const { herdr, files } = home(t)
  const pictures = createPictures(herdr)
  for (let i = 0; i < 10; i++) for (const img of [first, second]) pictures.of(img, 5)
  await sleep(50)
  assert.equal(files().length, 0)
  for (const made of [1, 2, 2]) {
    pictures.make()
    await sleep(50)
    assert.equal(files().length, made)
  }
})
const [first, second] = [noisy(1), noisy(2)]

test('where nothing can be written, all is drawn with blocks, and that is said once', async t => {
  const { dir, herdr } = home(t)
  fs.writeFileSync(`${dir}/data`, 'a file in the way')
  const { error } = console
  const said: unknown[] = []
  console.error = text => void said.push(text)
  t.after(() => void (console.error = error))
  const pictures = createPictures(herdr)
  const imgs = [noisy(0), noisy(1), noisy(2)]
  const draw = (img: Pixels) => {
    assert.equal(pictures.of(img, 5), null)
    pictures.make()
  }
  for (let i = 0; i < 30; i++) draw(imgs[i % 3]!)
  await sleep(50)
  for (let i = 0; i < 30; i++) draw(imgs[1]!)
  assert.equal(said.length, 1)
})
