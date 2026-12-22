// The screens in a light theme, zoomed, closed by Herdr instead of the game, and left by their strip.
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

  // Over a terminal, which stays the pane in use. That it gets the keys back too, Herdr tells no one.
  run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  await sleep(1000)
  const pane = box.status().focused_pane
  assert.ok(pane)
  await menuOf('pikachu')
  await till(s => s.hasKeys)
  shot('look-light-menu')
  closes()
  await isShut()
  await sleep(300)
  assert.equal(box.status().focused_pane, pane)
  assert.equal(now().hasKeys, false)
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

  // Half as large again, with the menu open: it is opened anew at its place.
  await menuOf('eevee')
  await click('NICKNAME')
  await says('Up to 12')
  await sleep(300)
  const { overlay } = now()
  for (let n = 0; n < 5; n++) run('app.zoom_in')
  await till(s => s.overlay && s.overlay !== overlay)
  await sleep(800)
  assert.equal(w.windows(), 1)
  assert.equal(now().hasKeys, true)
  shot('look-zoomed-menu')
  key('z', 'Z')
  await says('Z▏')
  key('enter')
  await told('is now called Z.')
  await isSaved(s => s.party.some(m => m.nickname === 'Z'))
  run('pokemon.press shop')
  await says('POKé MART')
  await sleep(300)
  shot('look-zoomed-mart')
  key('escape')
  await isShut()

  // Nothing is left over the chat, and nothing that has the keys, once its mod is loaded anew or its strip is gone.
  const isGone = () => box.until(() => !w.windows(), 5000)
  await menuOf('pikachu')
  await w.again(async () => {
    fs.appendFileSync(`${app}/mods/pokemon/main.js`, '\n')
    await sleep(2000)
    shot('look-reloaded')
  })
  await isGone()
  assert.equal(now().hasKeys, false)
  shot('look-reloaded')
  await menuOf('pikachu')
  const layout = JSON.parse(fs.readFileSync(file, 'utf8'))
  const work = layout.children[0].children.find(c => c.id === 'work')
  work.children = work.children.filter(c => c.id !== 'pokemon')
  fs.writeFileSync(file, JSON.stringify(layout))
  await isGone()
  shot('look-strip-removed')
}
