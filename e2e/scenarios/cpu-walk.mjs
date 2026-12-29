// What the walking party costs in some builds of the mod, one after the other in one Herdr window, taking turns:
// BUILDS="today=<folder> next=<folder>", each a built mods/pokemon. The same walk in all: chance is given. ROUNDS: 3 of
// two builds, or with SKIES=clear 2 of four, are what fits in one run.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { bench, claudeStore, follow } from '../party.mjs'

export { vars } from '../party.mjs'
export const claude = claudeStore
export const cap = 294_000
const { ROUNDS = 3, SKIES = 'clear rain' } = process.env
const BUILDS = Object.fromEntries(process.env.BUILDS.split(' ').map(it => it.split('=')))
const NAMES = Object.keys(BUILDS)
export const mod = BUILDS[NAMES[0]]
const DICE = '0.42 0.91 0.13 0.66 0.07 0.58 0.83 0.29 0.74 0.36 0.97 0.51 0.22'
// How long `work` lasts, and a little.
const WORK = 6300
// `warm`: until it has the pictures of a new sky.
const PARTS = [
  { name: 'at work, clear', sky: 'day clear meadow', isWork: true, warm: 5000, ms: 7000 },
  { name: 'at work, rain', sky: 'night rain meadow', isWork: true, warm: 5000, ms: 6500 },
  { name: 'strolling, clear', sky: 'day clear meadow', isWork: false, warm: 3500, ms: 7000 },
].filter(part => SKIES.includes(part.sky.split(' ')[1]))
const out = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const isLocked = () => out('sh', '-c', 'ioreg -n Root -d1 -a | plutil -extract IOConsoleLocked raw -') !== 'false'

export default async function (box) {
  const end = Date.now() + cap - 54_000
  const { app, run, pids, shot } = box
  const { now, till } = follow(box)
  const count = bench()
  if (isLocked()) throw new Error('the screen is locked')
  await till(s => s.startedAt)
  run('window.maximize')
  // `m:ss.cc` of each.
  const spent = () =>
    out('ps', '-o', 'time=', '-p', pids().join())
      .split('\n')
      .reduce((sum, t) => sum + t.split(':').reduce((n, part) => n * 60 + Number(part), 0), 0)
  const rows = {}
  let isFirst = true
  let began = 0
  for (let round = 0; round < ROUNDS; round++)
    for (const build of round % 2 ? NAMES.toReversed() : NAMES) {
      // Herdr's run is stopped after 5 minutes: better a turn less than no sums.
      if (Date.now() > end) break
      if (!isFirst) {
        const { startedAt } = now()
        // Herdr starts a mod anew when its files change.
        fs.cpSync(BUILDS[build], `${app}/mods/pokemon`, { recursive: true, force: true })
        await till(s => s.startedAt > startedAt, 20_000)
      }
      isFirst = false
      await sleep(1000)
      await till(s => s.isDrawn && s.frames > 5, 20_000)
      for (const { name, sky, isWork, warm, ms } of PARTS) {
        // The work asked for last would end this one early.
        if (!isWork) await sleep(WORK - ((Date.now() - began) % WORK))
        run(`pokemon.dice ${DICE}`)
        run(`pokemon.run pokemon-play ${sky}`)
        began = Date.now()
        const at = t => sleep(began + t - Date.now())
        const again = isWork ? Array.from({ length: Math.ceil((warm + ms) / WORK) }, (_, i) => i * WORK) : []
        const keep = async (from, to) => {
          for (const t of again.filter(t => t >= from && t < to)) {
            await at(t)
            run('pokemon.run pokemon-play work')
          }
          await at(to)
        }
        run('pokemon.quiet yes')
        await keep(0, warm)
        const [from, was, told] = [Date.now(), spent(), count()]
        await keep(warm, warm + ms)
        const cpu = ((spent() - was) / (Date.now() - from)) * 100_000
        const times = told()
        run('pokemon.quiet no')
        const load = out('sysctl', '-n', 'vm.loadavg').split(' ')[1]
        ;((rows[name] ??= {})[build] ??= []).push({ cpu, times })
        console.log(
          `${build}, ${name}: ${cpu.toFixed(1)}% | frames, script, element, frame ms a second: ${times.map(n => n.toFixed(1)).join(', ')} | load ${load}${isLocked() ? ' LOCKED' : ''}`,
        )
        if (round === 0) shot(`walk-${build}-${name.replaceAll(/\W+/g, '-')}`)
      }
    }
  const mean = all => all.reduce((a, b) => a + b, 0) / all.length
  for (const [name, of] of Object.entries(rows))
    for (const [build, all] of Object.entries(of)) {
      const cpus = all.map(r => r.cpu)
      const rate = mean(all.map(r => r.times[0]))
      console.log(
        `= ${name}, ${build}: ${mean(cpus).toFixed(1)}% (${Math.min(...cpus).toFixed(1)} to ${Math.max(...cpus).toFixed(1)}), ${rate.toFixed(1)} frames/s`,
      )
    }
}
