// What the strip costs, on a large window with the screen unlocked: the CPU time of Herdr's window and core, asleep and
// at work, under the skies that are dearest to draw and under the cheapest.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { claudeStore, follow } from '../party.mjs'

export const claude = claudeStore
export const cap = 240_000
// A new sky or pose costs more in its first seconds, drawn with blocks until its pictures are there: told, not judged.
const WARM = 10
const SECONDS = 10
const SKIES = ['day fog forest', 'night rain meadow', 'day clear meadow']
// Points of one core, over the strip hidden; the strip hidden, over a layout without it.
const MOST = { calm: 10, walking: 12, hidden: 1 }

export default async function (box, skies = SKIES) {
  const { app, run, pids, shot } = box
  const { now, till } = follow(box)
  await till(s => s.startedAt)
  // First, or the window of the app in use may cover all of it.
  run('window.maximize')
  const seen = await till(s => s.isDrawn && s.frames > 5 && Number.isFinite(s.party[0].x), 20_000).catch(() => null)
  assert.ok(seen, 'nothing is drawn: the screen is locked, or the window is covered')

  // `m:ss.cc` of each. Not `ps -o %cpu`, whose figure carries the minute before it.
  const spent = all =>
    execFileSync('ps', ['-o', 'time=', '-p', all], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .reduce((sum, t) => sum + t.split(':').reduce((n, part) => n * 60 + Number(part), 0), 0)
  // Shared only between two measurements, as sharing repaints the window.
  async function frames() {
    run('pokemon.quiet no')
    await sleep(500)
    run('pokemon.quiet yes')
    return now().frames
  }
  async function measure(each = () => {}) {
    const all = pids().join()
    const costs = []
    for (const [start, end] of [
      [0, WARM],
      [WARM, WARM + SECONDS],
    ]) {
      const [from, was] = [Date.now(), spent(all)]
      for (let s = start; s < end; s += 2) {
        each(s)
        await sleep(2000)
      }
      costs.push(((spent(all) - was) / (Date.now() - from)) * 100_000)
    }
    return costs
  }

  const rows = []
  for (const sky of skies)
    for (const name of ['calm', 'walking']) {
      const first = await frames()
      const from = Date.now()
      // A sky shown on demand lasts 15 s, and asking for it wakes the party.
      const [warming, cost] = await measure(s => {
        if (s % 10 === 0) run(`pokemon.run pokemon-play ${sky}`)
        if (name === 'walking' ? s % 4 === 0 : s % 10 === 0)
          run(`pokemon.run pokemon-play ${name === 'walking' ? 'work' : 'sleep'}`)
      })
      const seconds = (Date.now() - from) / 1000
      const drawn = (await frames()) - first
      assert.equal([now().sky[0], now().sky[2], now().sky[1]].join(' '), sky)
      assert.equal(now().isAsleep, name === 'calm')
      rows.push({ name, sky, warming, cost, rate: drawn / seconds })
      shot(`cpu-${name}-${sky.replaceAll(' ', '-')}`)
    }

  const pictures = fs.readdirSync(`${app}/mods/pokemon-pictures`).length
  assert.ok(pictures > 5 && pictures < 100, `${pictures} pictures: one a landscape and pose, not one a frame`)
  run('layout.hide', { id: 'pokemon' })
  // A hidden strip hears no command, so its frames aren't asked for: the strip scenario checks that there are none.
  const [, hidden] = await measure()
  const file = `${app}/layouts/e2e.json`
  const layout = JSON.parse(fs.readFileSync(file, 'utf8'))
  const work = layout.children[0].children.find(c => c.id === 'work')
  work.children = work.children.filter(c => c.id !== 'pokemon')
  const bar = layout.children.at(-1)
  bar.children = bar.children.filter(c => c.id !== 'ball')
  fs.writeFileSync(file, JSON.stringify(layout))
  await box.until(function layoutWithoutStripIsInUse() {
    try {
      run('layout.show', { id: 'pokemon' })
    } catch {
      return true
    }
  })
  const [, without] = await measure()

  console.log(`without the mod ${without.toFixed(1)}%, hidden ${hidden.toFixed(1)}%`)
  for (const row of rows) row.over = row.cost - hidden
  rows.push({ name: 'hidden', sky: 'over no mod', over: hidden - without })
  for (const { name, sky, over, rate, warming } of rows)
    console.log(
      `${name}, ${sky}: +${over.toFixed(1)}% of ${MOST[name]}%${rate === undefined ? '' : `, ${rate.toFixed(1)} frames/s; its first ${WARM} s +${(warming - hidden).toFixed(1)}%`}`,
    )
  assert.deepEqual(
    rows.filter(r => r.over > MOST[r.name]).map(r => `${r.name}, ${r.sky}`),
    [],
    'over what it may cost',
  )
}
