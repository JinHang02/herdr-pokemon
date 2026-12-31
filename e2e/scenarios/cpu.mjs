// What the strip costs, on a large window with the screen unlocked: the CPU time of Herdr's window and core, asleep and
// at work, two skies a scenario: rain over a meadow, among the dearest to draw, and the cheapest. Everything is measured
// twice, the second time in reverse order, so that what else the Mac does falls on all of it; the mean is judged.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { bench, claudeStore, follow } from '../party.mjs'

export { vars } from '../party.mjs'
export const claude = claudeStore
export const cap = 290_000
// A new sky or pose costs more in its first seconds, drawn with blocks until its pictures are there: told, not judged.
const WARM = 8
const SECONDS = 10
// Nothing is drawn while the strip is hidden or gone.
const SETTLE = 4
const SKIES = ['night rain meadow', 'day clear meadow']
// Points of one core, over the strip hidden; the strip hidden, over a layout without it.
const MOST = { calm: 10, walking: 12, hidden: 1 }
// Frames a second, under the usual 3 and 9: a strip that isn't drawn costs little too.
const LEAST = { calm: 2.5, walking: 8 }
// How long `work` lasts. Its end, up to a frame late, stops any other as well, so each is asked for a little after it.
const WORK = 6
const CLEAR = 300

export default async function (box, skies = SKIES) {
  const { app, run, pids, shot } = box
  const { now, till } = follow(box)
  const count = bench()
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
    return { count: now().frames, at: Date.now() }
  }
  async function measure(start, end, each = () => {}) {
    const all = pids().join()
    const [from, was] = [Date.now(), spent(all)]
    for (let s = start; s < end; s += 2) {
      await each(s)
      await sleep(2000)
    }
    return ((spent(all) - was) / (Date.now() - from)) * 100_000
  }

  async function judge({ name, sky }) {
    // The end of the work asked for last would wake the party for all of calm's warm-up.
    if (name === 'calm') {
      run('pokemon.quiet no')
      await till(s => !s.isWorking)
    }
    const worked = []
    // A sky shown on demand lasts 15 s, and asking for it wakes the party.
    const each = async s => {
      if (s % 10 === 0) run(`pokemon.run pokemon-play ${sky}`)
      if (name === 'calm' && s % 10 === 0) run('pokemon.run pokemon-play sleep')
      // One begins with the judged half.
      if (name === 'walking' && (s - WARM) % WORK === 0) {
        await sleep(CLEAR)
        run('pokemon.run pokemon-play work')
        worked.push(Date.now())
      }
    }
    await frames()
    const warming = await measure(0, WARM, each)
    const first = await frames()
    const told = count()
    const cost = await measure(WARM, WARM + SECONDS, each)
    const times = told()
    const last = await frames()
    assert.equal([now().sky[0], now().sky[2], now().sky[1]].join(' '), sky)
    assert.equal(now().isAsleep, name === 'calm')
    const since = worked.map(at => last.at - at)
    assert.equal(now().isWorking, name === 'walking', `${name}, ${sky}: "work" was asked for ${since} ms before`)
    const rate = ((last.count - first.count) / (last.at - first.at)) * 1000
    assert.ok(rate > LEAST[name], `${name}, ${sky}: ${rate.toFixed(1)} frames/s: is the window covered?`)
    // The part of the judged half at work: all but from one's end to the next.
    const [began, again] = worked.filter(at => at > first.at)
    const share = 1 - Math.max(0, again - began - WORK * 1000) / (last.at - first.at)
    if (name === 'walking') assert.ok(share > 0.85, `at work in ${share} of the judged half`)
    shot(`cpu-${name}-${sky.replaceAll(' ', '-')}`)
    return { warming, cost, rate, times }
  }
  const rows = skies.flatMap(sky => ['calm', 'walking'].map(name => ({ name, sky, samples: [] })))
  for (const row of [...rows, ...rows.toReversed()]) row.samples.push(await judge(row))

  const pictures = fs
    .readdirSync(`${app}/mods/pokemon-pictures`, { recursive: true })
    .filter(it => it.endsWith('.svg')).length
  const memory = execFileSync('ps', ['-o', 'rss=', '-p', pids().join()], { encoding: 'utf8' }).trim().split('\n')
  console.log(
    `${pictures} pictures; memory of Herdr's programs: ${memory.map(kb => Math.round(kb / 1024)).join(' + ')} MB`,
  )
  assert.ok(pictures > 5 && pictures < 100, `${pictures} pictures: one a landscape and pose, not one a frame`)

  const file = `${app}/layouts/e2e.json`
  const layout = fs.readFileSync(file, 'utf8')
  const bare = JSON.parse(layout)
  const work = bare.children[0].children.find(c => c.id === 'work')
  work.children = work.children.filter(c => c.id !== 'pokemon')
  const bar = bare.children.at(-1)
  bar.children = bar.children.filter(c => c.id !== 'ball')
  const hasStrip = () => {
    try {
      run('layout.hide', { id: 'pokemon' })
      return true
    } catch {
      return false
    }
  }
  const [hidden, without] = [[], []]
  async function rest(costs) {
    await sleep(SETTLE * 1000)
    costs.push(await measure(0, SECONDS))
  }
  // A hidden strip hears no command, so its frames aren't asked for: the strip scenario checks that there are none.
  await box.until(hasStrip)
  await rest(hidden)
  fs.writeFileSync(file, JSON.stringify(bare))
  await box.until(() => !hasStrip())
  await rest(without)
  await rest(without)
  fs.writeFileSync(file, layout)
  await box.until(hasStrip)
  await rest(hidden)

  const mean = all => all.reduce((sum, n) => sum + n, 0) / all.length
  const [hides, none] = [mean(hidden), mean(without)]
  const told = (all, digits = 1) => all.map(n => n.toFixed(digits)).join(' and ')
  const ms = all => all.map(n => n.toFixed(1)).join(', ')
  console.log(`without the mod ${told(without)}%, hidden ${told(hidden)}%`)
  rows.push({ name: 'hidden', sky: 'over no mod', samples: hidden.map(cost => ({ cost: cost - none + hides })) })
  for (const row of rows) {
    const costs = row.samples.map(({ cost }) => cost - hides)
    row.over = mean(costs)
    const { name, sky, over, samples } = row
    console.log(
      `${name}, ${sky}: +${over.toFixed(1)}% of ${MOST[name]}% (${told(costs)})${name === 'hidden' ? '' : `, ${told(samples.map(s => s.rate))} frames/s; its first ${WARM} s ${told(samples.map(s => s.warming - hides))}%`}`,
    )
    if (name !== 'hidden')
      console.log(`  frames, script ms, element ms, frame ms a second: ${samples.map(s => ms(s.times)).join(' and ')}`)
  }
  assert.deepEqual(
    rows.filter(r => r.over > MOST[r.name]).map(r => `${r.name}, ${r.sky}`),
    [],
    'over what it may cost',
  )
}
