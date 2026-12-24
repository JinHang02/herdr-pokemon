// The window with the Pokédex, the PC Box, the Mart and the Region: ways in and out, links and back, changes and Undo,
// closed in the middle of one, a smaller app window, a crossing under it, and the mod loaded again under it.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { SPECIES } from '../../src/game/species-data.ts'
import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'

const names = Object.keys(SPECIES)
const MAX_BOX = 960
export const cap = 240_000
// Herdr stops a drawing after some 50 ms, and a timer after 500. A busy Mac makes any of them long once: only what is
// so in two steps or more is slow. Some 25 s after its start macOS leaves an app nobody sees little of the Mac: from then
// on it stands for a slow computer, where only what Herdr had to stop counts, and that fails the run by its log.
const JUDGED_MS = 20_000
const mostOf = what => (['a beat', 'a look at the save'].includes(what) ? 100 : 30)
// As full as a save gets.
export const store = {
  save: {
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', 100)],
    box: Array.from({ length: MAX_BOX }, (_, i) => member(`x${i}`, names[(i * 7) % 900], 100 + i)),
    earned: 200_000,
    journey: {
      ...journey,
      tickets: ['johto', 'hoenn'],
      starters: { ...journey.starters, johto: { species: 'cyndaquil' } },
    },
    dex: Object.fromEntries(names.slice(0, 905).map(name => [name, { seen: 1, caught: 1, firstSeen: 1 }])),
  },
}

export default async function (box) {
  const { app, run, shot, state, until } = box
  const w = person(box)
  const { now, till, saved, isSaved, told, windows } = w
  const desk = check => till(s => s.desk && check(s.desk))
  // Behind a locked screen Herdr draws only for a capture, and a key goes by what was drawn last.
  const slow = {}
  const from = Date.now()
  const look = async name => {
    for (let n = 0; n < 2; n++) (shot(name), await sleep(300))
    const { longest } = now()
    const isJudged = Date.now() - from < JUDGED_MS
    console.log(`${name}: at most ${Object.entries(longest).map(([what, ms]) => `${ms} ms for ${what}`)}`)
    for (const [what, ms] of Object.entries(longest))
      if (isJudged && ms > mostOf(what)) (slow[what.replace(/ at [\d.]+$/, '')] ??= []).push(`${ms} ms, ${name}`)
    run('pokemon.timed')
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
  const { desk: was } = await desk(d => d.s.at !== 'x200' && d.offset > 0)
  await ask('press', 'over')
  await look('windows-dex')
  await ask('choose', '133')
  await ask('press', 'way-0-134-regular-0')
  await look('windows-mart')
  await ask('press', 'shelves-tickets')
  await ask('press', 'map')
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
  await desk(d => d.s.q === 'pi' && d.keys < MAX_BOX)
  await look('windows-search')
  // Who leaves the party under a search that doesn't find it is told of.
  const order = () => saved().party.map(m => m.id)
  await ask('choose', 'x18')
  await ask('press', 'swap-2')
  await isSaved(() => !order().includes('c'))
  await desk(d => d.toast === 'Charmander is in the box, hidden by your filter.')
  await look('windows-hidden')
  await ask('press', 'undo')
  await isSaved(() => order().join() === 'a,b,c')
  await ask('key', 'escape')
  await desk(d => d.s.q === '' && d.keys === MAX_BOX)
  await ask('press', 'release')
  await desk(d => d.question)
  await look('windows-question')
  await ask('key', 'escape')
  await desk(d => !d.question)

  // A swap, and its Undo.
  await ask('choose', 'x5')
  await ask('press', 'swap-0')
  await isSaved(() => order().join() === 'x5,b,c')
  await desk(d => d.line.canUndo && !d.isWaiting)
  await look('windows-swapped')
  await ask('press', 'undo')
  await isSaved(() => order().join() === 'a,b,c')
  await desk(d => !d.line.canUndo && d.line.text?.startsWith('Undone.'))

  // An answer that is lost: found out, and said. Then with a save that can't be written, until it can.
  await ask('lose', 'answer')
  await ask('press', 'swap-0')
  await desk(d => !d.off && d.line.text === 'Your last change was saved.')
  assert.equal(order().join(), 'x5,b,c')
  await ask('choose', 'a')
  const folder = `${app}/data/pokemon`
  fs.chmodSync(folder, 0o555)
  try {
    await ask('press', 'swap-0')
    await desk(d => d.off?.startsWith("Your save can't be written now"))
    console.log(now().desk.off)
    await look('windows-unwritten')
  } finally {
    fs.chmodSync(folder, 0o755)
  }
  await desk(d => !d.off && d.line.text === 'Your last change was not saved: nothing was changed.')
  assert.equal(order().join(), 'x5,b,c')
  await ask('lose', '')
  await ask('press', 'swap-0')
  await isSaved(() => order().join() === 'a,b,c')
  await ask('choose', 'x5')

  // At rest nothing is drawn.
  await sleep(2500)
  const { renders } = now().desk
  await sleep(4000)
  assert.equal(now().desk.renders, renders)

  // Closed in the middle of a change: it is made, and a toast tells.
  await ask('press', 'swap-0,shut')
  await isShut()
  await isSaved(() => order().join() === 'x5,b,c')
  await told('joined the party')
  await look('windows-shut')

  // Half as many points to draw on: it opens anew to fit, where it was.
  run('pokemon.mart')
  await look('windows-again')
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
  await look('windows-large-again')

  // A crossing asked for elsewhere: the window tells where the party is, and nothing lies over it.
  run('pokemon.run pokemon travel johto')
  await till(s => s.screen === 'scene')
  await sleep(1500)
  await look('windows-crossing')
  assert.equal(windows(), 1)
  await till(s => !s.screen, 30_000)
  await desk(d => d.tab === 'mart')
  await look('windows-after-crossing')

  // The mod loaded again under half a word, in the middle of a change: the word can be typed to its end, and what became
  // of the change is said.
  await ask('press', 'tab-box')
  await ask('choose', 'a')
  for (const c of 'pi') await ask('key', c, c)
  await desk(d => d.s.q === 'pi' && d.at === 'search')
  const were = order().join()
  await ask('lose', 'late')
  await ask('press', 'swap-0')
  await isSaved(() => order().join() !== were)
  await desk(d => d.isWaiting && d.at === 'search')
  const { startedAt } = now()
  fs.appendFileSync(`${app}/mods/pokemon/main.js`, '\n')
  await till(s => s.startedAt !== startedAt)
  run('pokemon.watched yes')
  await until(() => (shot('windows-now'), now()?.isDrawn && now().desk?.renders))
  await desk(d => d.tab === 'box' && d.s?.q === 'pi' && d.at === 'search')
  await desk(d => !d.off && d.line.text === 'Your last change was saved.')
  await look('windows-reloaded')
  assert.equal(windows(), 1)
  await ask('key', 'k', 'k')
  await desk(d => d.s.q === 'pik')

  // Each window follows the theme at once, to light and back.
  const file = `${app}/settings.json`
  const appear = appearance =>
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), appearance }))
  for (const tab of ['dex', 'box', 'mart', 'region']) {
    await ask('press', `tab-${tab}`)
    await desk(d => d.tab === tab && d.isDark)
    appear('light')
    run('app.theme', { name: 'paper' })
    await sleep(700)
    await look(`windows-light-${tab}`)
    await desk(d => !d.isDark)
    appear('dark')
    await sleep(700)
    await look(`windows-dark-${tab}`)
    await desk(d => d.isDark)
  }
  await ask('press', 'shut')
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

  // Sailed while the Pokémon rest: no crossing plays, so the window stays, says so and offers the first
  // partner. With this full box there is no room for it, and that is said too.
  run('pokemon.run pokemon off')
  await till(s => s.isOff)
  run('pokemon.region')
  await look('windows-at-rest')
  await desk(d => d.tab === 'region' && d.renders)
  await ask('choose', 'hoenn')
  await ask('press', 'main')
  await isSaved(s => s.journey.current === 'hoenn')
  await desk(d => d.line.text === 'Sailed to Hoenn.')
  await look('windows-sailed-at-rest')
  await ask('press', 'partner-treecko')
  await ask('press', 'main')
  await desk(d => d.question)
  await ask('press', 'yes')
  await desk(d => d.line.text?.startsWith("There's no more room in your PC Box!"))

  assert.deepEqual(
    Object.entries(slow).filter(([, times]) => times.length > 1),
    [],
  )
}
