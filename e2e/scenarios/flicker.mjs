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
  const { ask, desk, ready } = sights(box, 'mart')
  await ready()
  run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  // What Windows does and macOS doesn't: a file that comes or goes changes its folder.
  const folder = `${app}/mods/pokemon-pictures`
  let changes = 0
  await until(() => (shot('flicker-first'), fs.existsSync(folder)), 30_000)
  const watch = fs.watch(folder, { recursive: true }, (_what, file) => {
    if (!file?.endsWith('.svg')) return
    changes++
    const at = path.dirname(path.join(folder, file))
    if (fs.existsSync(at)) fs.utimesSync(at, new Date(), new Date())
  })
  // The strip's pictures come first, so that there is something to lose.
  const has = isOurs => fs.readdirSync(folder, { recursive: true }).filter(it => it.endsWith('.svg') && isOurs(it))
  await until(() => (shot('flicker-first'), has(it => !it.includes('-art-')).length >= 4), 30_000)
  for (let i = 0; i < 12; i++) (shot('flicker-first'), await sleep(250))

  const names = []
  const film = async (what, count, act) => {
    for (let i = 0; i < count; i++) {
      if (i === 2) act()
      names.push(`flicker-${names.length}-${what}`)
      shot(names.at(-1))
      // The watcher's turn.
      await sleep(1)
    }
  }
  await film('open', 50, () => run('pokemon.mart'))
  await desk(d => d.tab === 'mart' && d.renders)
  await ask('press', 'shelves-balls')
  const colours = name => new Set(part(pixelsOf(name), 0.74, 0.98, 0.1, 0.42).map(c => c & 0xf0f0f0)).size
  await until(() => (shot('flicker-rest'), colours('flicker-rest') > 200), 30_000)
  const from = names.length
  for (const id of ['net-ball', 'ultra-ball', 'great-ball', 'net-ball'])
    await film(id, 26, () => run(`pokemon.desk choose ${id}`))
  watch.close()

  // In the large picture's place alone there are some 50 colours, with a ball in it 80 at least.
  const least = names.slice(from).map(name => [colours(name), name])
  least.sort(([a], [b]) => a - b)
  console.log(`fewest colours in the large picture's place: ${least[0]}; ${changes} changes of files`)
  assert.ok(changes > 20, 'pictures came meanwhile')
  assert.ok(least[0][0] > 100, `${least[0][1]}: the large picture is gone`)
  // Gone and back: much of it is another, and up to four pictures later it is as it was.
  for (const [what, ...where] of [
    ['the strip, right of the window', 0.965, 1, 0.77, 0.95],
    ['the balls on the shelf', 0.28, 0.58, 0.24, 0.3],
  ]) {
    const parts = names.map(name => part(pixelsOf(name), ...where))
    const changed = (a, b) => parts[a].filter((c, n) => c !== parts[b]?.[n]).length / parts[a].length
    const gone = names.filter((_, n) => {
      const share = n ? changed(n - 1, n) : 0
      return share > 0.05 && [1, 2, 3, 4].some(later => changed(n - 1, n + later) < share / 4)
    })
    console.log(`${what}: gone in ${gone.length} of ${names.length} pictures`)
    assert.deepEqual(gone, [], `${what}: gone for a moment`)
  }
}
