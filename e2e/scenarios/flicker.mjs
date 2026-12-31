// Nothing blinks: the strip while its folder of pictures changes, as it does on Windows with each new file, and the Mart's
// large picture while one goes along the shelf.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { inflateSync } from 'node:zlib'

import { sights } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { SAVES } = await import('../../tests/desk-sample.ts')

export const cap = 180_000
export const store = { save: SAVES.kanto }

/** A capture's pixels, 8 bits a channel. */
function pixelsOf(name) {
  const file = fs.readFileSync(path.join(import.meta.dirname, `../captures/${name}.png`))
  const data = []
  for (let at = 8; at < file.length; at += file.readUInt32BE(at) + 12)
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT')
      data.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)))
  const [width, height, n] = [file.readUInt32BE(16), file.readUInt32BE(20), file[25] === 6 ? 4 : 3]
  const [raw, row] = [inflateSync(Buffer.concat(data)), width * n]
  const px = Buffer.alloc(row * height)
  for (let y = 0; y < height; y++)
    for (let x = 0, at = y * row; x < row; x++, at++) {
      const left = x < n ? 0 : px[at - n]
      const up = y ? px[at - row] : 0
      const corner = x < n || !y ? 0 : px[at - row - n]
      const by = [left, up, corner].map(it => Math.abs(left + up - corner - it))
      const paeth = by[0] <= by[1] && by[0] <= by[2] ? left : by[1] <= by[2] ? up : corner
      px[at] = raw[at + y + 1] + [0, left, up, (left + up) >> 1, paeth][raw[y * (row + 1)]]
    }
  return { width, height, at: (x, y) => px.readUIntBE((y * width + x) * n, 3) }
}
// Every fourth pixel of a part of the window, from 0 to 1.
function part({ width, height, at }, x0, x1, y0, y1) {
  const all = []
  for (let y = Math.round(y0 * height); y < y1 * height; y += 4)
    for (let x = Math.round(x0 * width); x < x1 * width; x += 4) all.push(at(x, y))
  return all
}

export default async function (box) {
  const { app, run, shot, until } = box
  const { ask, open } = sights(box, 'mart')
  await open()

  // The Mart. In its place alone there are some 50 colours, with a ball in it 80 at least.
  await ask('press', 'shelves-balls')
  const colours = name => new Set(part(pixelsOf(name), 0.74, 0.98, 0.1, 0.42).map(c => c & 0xf0f0f0)).size
  await until(() => (shot('flicker-rest'), colours('flicker-rest') > 200), 30_000)
  const names = []
  for (const id of ['net-ball', 'ultra-ball', 'great-ball', 'net-ball'])
    for (let i = 0; i < 26; i++) {
      if (i === 2) run(`pokemon.desk choose ${id}`)
      names.push(`flicker-${names.length}-${id}`)
      shot(names.at(-1))
    }
  const least = names.map(name => [colours(name), name]).sort(([a], [b]) => a - b)[0]
  console.log(`fewest colours in the large picture's place: ${least}`)
  assert.ok(least[0] > 100, `${least[1]}: the large picture is gone`)
  await ask('key', 'escape')

  // The strip, on pictures by now.
  const folder = ['data', 'mods'].map(it => `${app}/${it}/pokemon-pictures`).find(it => fs.existsSync(it))
  for (let i = 0; i < 12; i++) (shot('flicker-strip'), await sleep(250))
  assert.ok(
    fs.readdirSync(folder).some(name => !name.includes('-art-')),
    'the strip has made its pictures',
  )
  await sleep(2500)
  let was
  let most = 0
  for (let i = 0; i < 40; i++) {
    if (i % 4 === 1) fs.utimesSync(folder, new Date(), new Date())
    shot(`flicker-strip-${i}`)
    const now = part(pixelsOf(`flicker-strip-${i}`), 0.25, 1, 0.75, 0.95)
    if (was) most = Math.max(most, now.filter((c, n) => c !== was[n]).length / now.length)
    was = now
  }
  console.log(`most of the strip that changed from one picture to the next: ${Math.round(most * 100)}%`)
  // Three that walk change some 25%, the landscape 100%.
  assert.ok(most < 0.5, 'the strip was gone for a moment')
}
