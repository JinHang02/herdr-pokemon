// What a visitor, a fight with it and the balls thrown at it cost, on a large window with the screen unlocked: a table, no limit. The CPU
// time of Herdr's window and core, and how many pictures it showed a second, beside the party alone.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

import { bench, claudeStore } from '../party.mjs'
import { person } from '../person.mjs'

export { vars } from '../party.mjs'
export const claude = claudeStore
export const cap = 290_000
const SECONDS = 8

export default async function (box) {
  const { run, pids } = box
  const { now, till, say } = person(box)
  const count = bench()
  await till(s => s.startedAt)
  run('window.maximize')
  const seen = await till(s => s.isDrawn && s.frames > 5, 20_000).catch(() => null)
  assert.ok(seen, 'nothing is drawn: the screen is locked, or the window is covered')
  const spent = all =>
    execFileSync('ps', ['-o', 'time=', '-p', all], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .reduce((sum, t) => sum + t.split(':').reduce((n, part) => n * 60 + Number(part), 0), 0)
  async function measure(name, each = () => {}) {
    const all = pids().join()
    const [from, was, told] = [Date.now(), spent(all), count()]
    while (Date.now() - from < SECONDS * 1000) {
      each()
      await sleep(400)
    }
    const cpu = ((spent(all) - was) / (Date.now() - from)) * 100_000
    const [frames, script, elements, frame] = told().map(n => n.toFixed(1))
    console.log(`${name}: ${cpu.toFixed(1)}%, ${frames} frames, ${script} + ${elements} of ${frame} ms a second`)
  }

  for (let round = 0; round < 2; round++) {
    say('pokemon-play day clear meadow')
    await sleep(8000)
    await measure('the party alone')
    say('pokemon-play wild snorlax')
    await till(s => s.wild, 20_000)
    // In the grass for 2 s, then it steps out.
    await sleep(2000)
    await measure('a visitor comes and strolls')
    let hits = 0
    await measure('a fight, hit after hit', () => {
      const { wild, plays, signs, party } = now()
      if (!wild || plays) return
      const move = signs.filter(id => id.startsWith('move-')).at(-1)
      if (move) return void (hits++, run(`pokemon.sign ${move}`))
      const one = party.find(({ x }) => x < wild.x - 24 || x > wild.x + 24)
      if (one) run(`pokemon.click ${Math.round(one.x) + 8} 22`)
    })
    console.log(`  ${hits} moves pressed; the visitor is ${now().wild ? 'still there' : 'gone'}`)
    // Each breaks free and stays; one that misses is a flight as well.
    run('pokemon.dice 0.6 0.6 0.99 0.99')
    await measure('balls, one after another', () => {
      const { wild, ball } = now()
      if (wild && !ball) run(`pokemon.click ${Math.round(wild.x) + 8} 22`)
    })
    // It breaks free and runs.
    run('pokemon.dice 0.99 0.05')
    for (let tries = 0; tries < 30 && now().wild; tries++) {
      const { wild, ball } = now()
      if (wild && !ball) run(`pokemon.click ${Math.round(wild.x) + 5 + (tries % 3) * 3} 22`)
      await sleep(500)
    }
    run('pokemon.dice')
  }
}
