// The window with the Pokédex, the PC Box, the Mart and the Region: ways in and out, links and back, changes and Undo,
// closed in the middle of one, a smaller app window, a crossing over it, and the mod loaded again under it.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { SPECIES } from '../../src/game/species-data.ts'
import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'

const names = Object.keys(SPECIES)
export const cap = 240_000
export const store = {
  save: {
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', 100)],
    box: Array.from({ length: 300 }, (_, i) => member(`x${i}`, names[(i * 7) % 600], 100 + i)),
    earned: 200_000,
    journey: { ...journey, tickets: ['johto'], starters: { ...journey.starters, johto: { species: 'cyndaquil' } } },
    dex: Object.fromEntries(names.slice(0, 120).map(name => [name, { seen: 1, caught: 1, firstSeen: 1 }])),
  },
}

export default async function (box) {
  const { app, run, shot, state, until } = box
  const w = person(box)
  const { now, till, saved, isSaved, told, windows } = w
  const desk = check => till(s => s.desk && check(s.desk))
  // Behind a locked screen Herdr draws only for a capture, and a key goes by what was drawn last.
  const look = async name => {
    for (let n = 0; n < 2; n++) (shot(name), await sleep(300))
    if (now()?.desk)
      console.log(`${name}: drawn in at most ${now().desk.slowest[0]} ms, read in ${now().desk.slowest[1]}`)
    // Herdr stops a drawing after some 60 ms, a timer after 500; the first read after a start is the longest.
    const [draw, read] = now()?.desk?.slowest ?? [0, 0]
    assert.ok(draw < 50 && read < 150, `drawn in ${draw} ms, read in ${read}`)
  }
  // The kit takes a second press within half a second for the first.
  const ask = async (...how) => {
    await sleep(550)
    run(`pokemon.desk ${how.join(' ')}`)
    // Drawn, then scrolled, then shared.
    for (let n = 0; n < 2; n++) (await sleep(250), shot('windows-now'))
    await sleep(250)
  }
  const isShut = async () => (await till(s => !s.desk), await until(() => !windows()))
  await w.ready()
  run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  await sleep(1000)
  const pane = box.status().focused_pane
  await look('windows-signs')

  // In by the palette's command, out by the same: the keys are the terminal's again.
  run('pokemon.box')
  await desk(d => d.tab === 'box')
  await look('windows-box')
  await desk(d => d.at === 'list' && d.hasKeys)
  assert.equal(windows(), 1)
  await sleep(600)
  run('pokemon.box')
  await isShut()
  assert.equal(box.status().focused_pane, pane)

  // Links three deep, and back to where the list stood.
  run('pokemon.box')
  await look('windows-now')
  await desk(d => d.renders)
  await ask('choose', 'x200')
  await ask('key', 'down')
  const { desk: was } = await desk(d => d.s.at === 'x204' && d.offset > 0)
  await ask('press', 'see')
  await look('windows-dex')
  await ask('press', 'on')
  await look('windows-mart')
  await ask('press', 'on')
  await look('windows-region')
  await desk(d => d.tab === 'region' && d.steps === 3)
  for (const tab of ['mart', 'dex', 'box']) {
    await ask('press', 'back')
    await desk(d => d.tab === tab)
  }
  const { desk: back } = await desk(d => d.steps === 0)
  assert.equal(back.s.at, was.s.at)
  assert.ok(Math.abs(back.offset - was.offset) < 70, `${back.offset} for ${was.offset}`)
  await look('windows-back')

  // Typed, searched, and Escape a layer at a time.
  for (const c of 'pi') await ask('key', c, c)
  await desk(d => d.s.q === 'pi' && d.keys < 300)
  await look('windows-search')
  await ask('key', 'escape')
  await desk(d => d.s.q === '' && d.keys === 300)
  await ask('press', 'release')
  await desk(d => d.question)
  await look('windows-question')
  await ask('key', 'escape')
  await desk(d => !d.question)

  // A swap, and its Undo.
  const order = () => saved().party.map(m => m.id)
  await ask('choose', 'x5')
  await ask('press', 'swap')
  await isSaved(() => order().join() === 'x5,b,c')
  await desk(d => d.line.canUndo && !d.isWaiting)
  await look('windows-swapped')
  await ask('press', 'undo')
  await isSaved(() => order().join() === 'a,b,c')
  await desk(d => !d.line.canUndo && d.line.text?.startsWith('Undone.'))

  // At rest nothing is drawn.
  await sleep(2500)
  const { renders } = now().desk
  await sleep(4000)
  assert.equal(now().desk.renders, renders)

  // Closed in the middle of a change: it is made, and a toast tells.
  await ask('press', 'swap,shut')
  await isShut()
  await isSaved(() => order().join() === 'x5,b,c')
  await told('joined the party')

  // Half as many points to draw on: it opens anew to fit, where it was.
  run('pokemon.mart')
  await look('windows-now')
  await desk(d => d.tab === 'mart' && d.renders)
  const { size } = now().desk
  for (let n = 0; n < 9; n++) run('app.zoom_in')
  await sleep(500)
  shot('windows-now')
  await desk(d => d.tab === 'mart' && d.size[0] < size[0])
  await look('windows-small')
  assert.equal(windows(), 1)
  for (let n = 0; n < 9; n++) run('app.zoom_out')
  await sleep(500)
  shot('windows-now')
  await desk(d => d.size[0] === size[0])

  // A crossing over the open window, which is there again after it.
  run('pokemon.run pokemon travel johto')
  await till(s => s.screen === 'scene')
  await sleep(1500)
  await look('windows-crossing')
  await till(s => !s.screen, 30_000)
  await desk(d => d.tab === 'mart')
  await look('windows-after-crossing')

  // The mod loaded again.
  const { startedAt } = now()
  fs.appendFileSync(`${app}/mods/pokemon/main.js`, '\n')
  await till(s => s.startedAt !== startedAt)
  run('pokemon.watched yes')
  await until(() => (shot('windows-now'), now()?.isDrawn && now().desk?.renders))
  await desk(d => d.tab === 'mart' && d.s)
  await look('windows-reloaded')
  assert.equal(windows(), 1)
  await sleep(700)
  run('pokemon.mart')
  await isShut()
  assert.ok(state()['pokemon.state'])

  // From the command box.
  await w.write('dex')
  await w.enter()
  await desk(d => d.tab === 'dex')
  await look('windows-from-the-box')
  await ask('key', 'escape')
  await isShut()
  assert.equal(box.status().focused_pane, pane)
}
