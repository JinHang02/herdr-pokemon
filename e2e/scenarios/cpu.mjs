// What the strip costs, on a large window with the screen unlocked: Herdr's CPU with the party asleep and at work, over
// what it takes with the strip hidden.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

import { claudeStore, follow } from '../party.mjs'

export const claude = claudeStore
const SECONDS = 30
const MOST = { calm: 4, walking: 8 }

export default async function (box) {
  const { run, pids, shot } = box
  const { till } = follow(box)
  await till(s => s.party?.[0].x !== null && s.isDrawn, 20_000).catch(err => {
    throw new Error(`nothing is drawn: is the screen locked, or the window covered? ${err.message}`)
  })
  run('window.maximize')
  await sleep(8000)
  shot('cpu')
  async function measure(name) {
    const all = pids().join()
    let sum = 0
    for (let i = 0; i < SECONDS; i++) {
      if (name === 'walking' && i % 4 === 0) run('pokemon.run pokemon-play work')
      sum += execFileSync('ps', ['-o', '%cpu=', '-p', all], { encoding: 'utf8' }).split('\n').reduce((n, s) => n + Number(s), 0)
      await sleep(1000)
    }
    return sum / SECONDS
  }
  // Whoever strolls is walking: only a party asleep is calm.
  run('pokemon.run pokemon-play sleep')
  await till(s => s.isAsleep)
  run('pokemon.quiet yes')
  const cost = { calm: await measure('calm'), walking: await measure('walking') }
  run('layout.hide', { id: 'pokemon' })
  await sleep(3000)
  const hidden = await measure('hidden')
  console.log(`hidden ${hidden.toFixed(1)}%`, Object.entries(cost).map(([k, v]) => `${k} +${(v - hidden).toFixed(1)}%`).join(', '))
  for (const [name, most] of Object.entries(MOST)) assert.ok(cost[name] - hidden <= most, `${name} costs over +${most}%`)
}
