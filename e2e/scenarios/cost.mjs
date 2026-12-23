// What Herdr charges for each way of drawing, on a large window with the screen unlocked: a table, no limit. Two samples
// each, the second round backwards, so that what else the Mac does falls on all of them.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

export const mod = path.join(import.meta.dirname, 'cost-mod')
export const cap = 290_000
// Herdr's own count of its frames and of the time they take, a line a second.
const BENCH = '/private/tmp/herdr-cost.jsonl'
export const vars = { HERDR_APP_BENCH: BENCH }
const WAYS = ['still', 'empty', 'boxed', 'bare', 'tall', 'wide', 'frames', 'loop', 'timers']
const SETTLE = 3000
const JUDGED = 9000

// Drops of three pixels, `down` by `across` sheets of them.
function sheet(across, down) {
  const drops = Array.from({ length: 12 }, (_, i) => [(i * 37) % 62, (i * 17) % 28])
  let d = ''
  for (let a = 0; a < across; a++)
    for (let b = 0; b < down; b++) for (const [x, y] of drops) d += `M${x + a * 64} ${y + b * 31}h1v3h-1z`
  return svg(64 * across, 31 * down, `<path fill="#8fb4e099" d="${d}"/>`)
}
const svg = (w, h, inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 5}" height="${h * 5}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${inside}</svg>`

export default async function ({ app, run, pids, state, until }) {
  fs.mkdirSync(`${app}/mods/cost-pictures`)
  const files = {
    land: svg(324, 28, '<path fill="#203050" d="M0 0h324v20h-324z"/><path fill="#205030" d="M0 20h324v8h-324z"/>'),
    one: sheet(1, 1),
    two: sheet(1, 2),
    six: sheet(6, 2),
  }
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(`${app}/mods/cost-pictures/${name}.svg`, text)
  run('window.maximize')
  await until(function windowIsInSight() {
    return state()['cost.seen']
  }, 20_000)
  const spent = all =>
    execFileSync('ps', ['-o', 'time=', '-p', all], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .reduce((sum, t) => sum + t.split(':').reduce((n, part) => n * 60 + Number(part), 0), 0)
  const all = pids().join()
  const lines = () =>
    fs
      .readFileSync(BENCH, 'utf8')
      .trim()
      .split('\n')
      .map(line => JSON.parse(line))
  const rows = Object.fromEntries(WAYS.map(way => [way, []]))
  for (const way of [...WAYS, ...WAYS.toReversed()]) {
    run(`cost-mod.show ${way}`)
    await sleep(SETTLE)
    const [from, was, first] = [Date.now(), spent(all), lines().length]
    await sleep(JUDGED)
    const seconds = (Date.now() - from) / 1000
    const cpu = ((spent(all) - was) / seconds) * 100
    const bench = lines().slice(first)
    const each = key => bench.reduce((sum, line) => sum + line[key], 0) / bench.length
    rows[way].push([cpu, ...['window', 'script_ms', 'materialize_ms', 'frame_ms'].map(each)])
  }
  fs.rmSync(BENCH)
  const idle = (rows.still[0][0] + rows.still[1][0]) / 2
  console.log('way: points of a core over a still strip | frames, script ms, element ms, frame ms a second')
  for (const [way, samples] of Object.entries(rows))
    for (const [cpu, ...more] of samples)
      console.log(`${way}: +${(cpu - idle).toFixed(1)} | ${more.map(n => n.toFixed(1)).join(', ')}`)
  assert.ok(
    rows.empty.every(([, frames]) => frames > 8),
    'nothing is drawn: the screen is locked, or the window is covered',
  )
}
