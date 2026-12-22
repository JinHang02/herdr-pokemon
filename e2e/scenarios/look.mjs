// The screens in a light theme, zoomed, and closed by Herdr instead of the game.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { claudeStore } from '../party.mjs'
import { person } from '../person.mjs'

export const claude = claudeStore

export default async function (box) {
  const { app, run, shot } = box
  const w = person(box)
  const { now, till, says, told, key, click, say, isSaved, isShut, menuOf } = w
  await w.ready()
  const file = `${app}/layouts/e2e.json`
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('atom-one-dark', 'paper'))
  const closes = () => run('overlay.close', { id: now().overlay })
  await sleep(500)

  await menuOf('pikachu')
  shot('look-light-menu')
  closes()
  await isShut()
  run('pokemon.press shop')
  await says('POKé MART')
  await sleep(300)
  shot('look-light-mart')
  closes()
  await isShut()
  say('pokemon restart')
  await says('Restart your journey')
  shot('look-light-restart')
  closes()
  await isShut()
  assert.equal(now().party.length, 3, 'closed by Herdr, it wipes nothing')

  // Half as large again: fewer cells fit, and a click still meets what is drawn under it.
  for (let n = 0; n < 5; n++) run('app.zoom_in')
  await sleep(800)
  await till(s => s.isDrawn)
  await menuOf('eevee')
  shot('look-zoomed-menu')
  await click('NICKNAME')
  await says('Up to 12')
  key('z', 'Z')
  await says('Z▏')
  key('enter')
  await told('is now called Z.')
  await isSaved(s => s.party.some(m => m.nickname === 'Z'))
  run('pokemon.press shop')
  await says('POKé MART')
  await sleep(300)
  shot('look-zoomed-mart')
  assert.ok(now().lines.length <= 24)
  key('escape')
  await isShut()
}
