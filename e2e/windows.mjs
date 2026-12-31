import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { person } from './person.mjs'

// Herdr stops what takes a mod some 50: a busy computer needs room.
const MOST_MS = 30
// Some 25 s after its start macOS leaves an app nobody sees little of the Mac: from then on it stands for a slow computer,
// where only what Herdr had to stop counts, and that fails the run by its log.
const JUDGED_MS = 20_000

// Waits for what the window shows. Behind a locked screen or another window Herdr draws only for a capture, and a picture
// new to it is there a capture later.
export const deskOf =
  ({ shot }, till) =>
  check => {
    const nudge = setInterval(() => shot('now'), 1000)
    // As long as macOS can keep such a Herdr waiting for what another computer changed.
    return till(s => s.desk && check(s.desk), 30_000)
      .then(s => s.desk)
      .finally(() => clearInterval(nudge))
  }

/** Nothing is drawn while nothing changes. `desk`: waits for what the window shows. */
export async function stands({ run }, desk, tab) {
  await sleep(2500)
  const { renders } = await desk(d => d)
  // Whatever a mod shares, as the state for this test, makes Herdr draw every mod in sight anew.
  run('pokemon.quiet yes')
  await sleep(8000)
  run('pokemon.quiet no')
  const last = await desk(d => d.renders > renders)
  console.log(`${tab}: drawn ${last.renders - renders} times in 8 s at rest`)
  assert.ok(last.renders - renders <= 2)
}

/** Presses, types and looks in one of the five windows, on one save after the other. */
export function sights(box, tab) {
  const { app, run, shot, quit, start, until } = box
  const w = person(box)
  const { till, windows } = w
  const slowest = { first: { ms: 0, name: '' }, later: { ms: 0, name: '' } }
  let from = Date.now()
  const desk = deskOf(box, till)
  const look = async name => {
    for (let n = 0; n < 2; n++) (shot(`${tab}-${name}`), await sleep(300))
    shot(`${tab}-${name}`)
    const when = Date.now() - from < JUDGED_MS ? 'first' : 'later'
    for (const [what, ms] of Object.entries(w.now().longest ?? {}))
      if (/^window|^the rows/.test(what) && ms > slowest[when].ms) slowest[when] = { ms, name: `${what}, by ${name}` }
    run('pokemon.timed')
  }
  // The kit takes a second press within half a second for the first.
  const ask = async (how, what, char = '') => {
    await sleep(how === 'press' ? 550 : 60)
    // On a locked screen Herdr draws for a capture alone, and a press counts for what is drawn.
    shot('now')
    run(`pokemon.desk ${how} ${what} ${char}`.trim())
    await sleep(150)
    shot('now')
  }
  const show = async () => {
    run(`pokemon.${tab}`)
    await sleep(400)
    shot('now')
    await desk(d => d.tab === tab && d.renders && d.hasKeys)
  }
  const open = async () => {
    await w.ready()
    if (!box.status().focused_pane) run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
    await sleep(800)
    await show()
  }
  let normal
  return {
    ...w,
    desk,
    look,
    ask,
    open,
    isShut: () => until(() => !windows()),
    // Sailed: the window makes room for the crossing, which has one of its own, at once.
    crosses: () => till(s => !s.desk && s.screen === 'scene'),
    async type(text) {
      for (const c of text) await ask('key', c, c)
    },
    async anew(save, more = {}) {
      await w.again(async () => {
        await quit()
        fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ save, ...more }))
        await start()
        from = Date.now()
      })
      await open()
    },
    async resize(to) {
      const now = (await desk(d => d.size)).size[0]
      normal ??= now
      for (let n = 0; n < 9; n++) run(to === 'small' ? 'app.zoom_in' : 'app.zoom_out')
      for (let n = 0; n < 5; n++) (await sleep(350), shot('now'))
      await desk(d => d.tab === tab && (to === 'small' ? d.size[0] < normal : d.size[0] === normal))
    },
    async light() {
      const file = `${app}/settings.json`
      fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), appearance: 'light' }))
      run('app.theme', { name: 'paper' })
      await sleep(700)
    },
    // Nothing is drawn while nothing changes, and no drawing took long.
    async rests() {
      await stands(box, desk, tab)
      const { first, later } = slowest
      console.log(
        `${tab}: the longest render took ${first.ms} ms: ${first.name}; late in a run ${later.ms} ms: ${later.name}`,
      )
      assert.ok(first.ms && first.ms < MOST_MS)
    },
  }
}
