import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { person } from './person.mjs'

// Herdr stops what takes a mod some 50: a busy computer needs room.
const MOST_MS = 30

/** Presses, types and looks in one of the four windows, on one save after the other. */
export function sights(box, tab) {
  const { app, run, shot, quit, start, until } = box
  const w = person(box)
  const { till, windows } = w
  let slowest = { ms: 0, name: '' }
  // Behind a locked screen Herdr draws only for a capture, and a picture new to it is there a capture later.
  const desk = check => {
    const nudge = setInterval(() => shot('now'), 1000)
    return till(s => s.desk && check(s.desk))
      .then(s => s.desk)
      .finally(() => clearInterval(nudge))
  }
  const look = async name => {
    for (let n = 0; n < 2; n++) (shot(`${tab}-${name}`), await sleep(300))
    shot(`${tab}-${name}`)
    for (const [what, ms] of Object.entries(w.now().longest ?? {}))
      if (/^window|^the rows/.test(what) && ms > slowest.ms) slowest = { ms, name: `${what}, by ${name}` }
  }
  // The kit takes a second press within half a second for the first.
  const ask = async (how, what, char = '') => {
    await sleep(how === 'press' ? 550 : 60)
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
    async type(text) {
      for (const c of text) await ask('key', c, c)
    },
    async anew(save) {
      await w.again(async () => {
        await quit()
        fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ save }))
        await start()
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
      await sleep(2500)
      const { renders } = await desk(d => d)
      await sleep(3000)
      const last = await desk(d => d)
      assert.equal(last.renders, renders)
      console.log(`${tab}: the longest render took ${slowest.ms} ms: ${slowest.name}`)
      assert.ok(slowest.ms && slowest.ms < MOST_MS)
    },
  }
}
