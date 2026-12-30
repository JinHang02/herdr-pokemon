// The Party on sample saves: what is told of the three, everything that can be done with one, held against the save, the
// way to the PC Box and back for a swap, at three sizes, light and dark, with a free place and in the first minute.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { sights } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { SAVES } = await import('../../tests/desk-sample.ts')

export const cap = 290_000
export const store = { save: SAVES.kanto }

export default async function (box) {
  const { run, shot } = box
  const w = sights(box, 'party')
  const { ask, type, look, desk, saved, isSaved, anew, resize, light, open, till, now } = w
  const order = () =>
    saved()
      .party.map(m => m.id)
      .join()
  const of = id => [...saved().party, ...saved().box].find(m => m.id === id)
  const idle = check => desk(d => !d.isWaiting && check(d))
  // Tab to the ⋯, which opens on the nickname.
  const more = async () => {
    // Told of late, it would go one too far, to the button that closes the window.
    for (let n = 0, was; n < 40 && (was = now().desk.at) !== 'more'; n++) {
      await ask('key', 'tab')
      await desk(d => d.at !== was)
    }
    // An Enter at once after another would be the same press again.
    await sleep(600)
    await ask('key', 'enter')
    await sleep(600)
  }
  await open()

  // The lead is chosen and has the keyboard; the arrow keys go to the others, and Enter chooses.
  await desk(d => d.s.at === 'p0' && d.at === 'p0')
  await look('open')
  await ask('key', 'right')
  await desk(d => d.at === 'p1' && d.s.at === 'p0')
  await ask('key', 'enter')
  await desk(d => d.s.at === 'p1')
  await look('second')

  // To lead, and back by the keys.
  await ask('press', 'lead')
  await isSaved(() => order() === 'p1,p0,p2')
  await idle(d => d.line.canUndo && d.s.at === 'p1')
  await look('leads')
  await ask('key', 'cmd-z')
  await isSaved(() => order() === 'p0,p1,p2')

  // A free place, and Undo from the line.
  await idle(d => d.s.at === 'p1')
  await ask('press', 'tobox')
  await isSaved(() => order() === 'p0,p2')
  await idle(d => d.line.canUndo && d.s.at && d.s.at !== 'p1' && d.parts.includes('free-2'))
  await look('free')
  await ask('press', 'undo')
  await isSaved(() => order() === 'p0,p1,p2')

  // One held over another: told before, done when it is let go, and Undo.
  await idle(d => d.parts.includes('p2'))
  await ask('hold', 'p2,p0')
  await look('drag')
  await ask('letgo', 'now')
  await isSaved(() => order() === 'p2,p1,p0')
  await idle(d => d.line.canUndo && d.s.at === 'p2' && d.line.text.endsWith(' leads the party now.'))
  await look('dragged')
  await ask('press', 'undo')
  await isSaved(() => order() === 'p0,p1,p2')

  // Who takes its place is picked in the PC Box; the way back leads here.
  await idle(d => d.parts.includes('p2'))
  await ask('press', 'p2')
  await ask('press', 'aim')
  await desk(d => d.tab === 'box' && d.s.aim === 'p2' && d.at === 'list')
  await look('aim')
  await ask('choose', 'b90')
  await ask('press', 'swap-2')
  await isSaved(() => order() === 'p0,p1,b90')
  await idle(d => d.line.canUndo)
  await ask('press', 'back')
  await desk(d => d.tab === 'party' && d.parts.includes('b90') && d.line.canUndo)
  await look('swapped')
  await ask('press', 'undo')
  await isSaved(() => order() === 'p0,p1,p2')

  // The same with a nickname typed, for one that stays and for one that goes back to the box.
  for (const id of ['p0', 'b90']) {
    await idle(d => d.parts.includes('p2'))
    await ask('press', 'p2')
    await ask('press', 'aim')
    await desk(d => d.tab === 'box' && d.at === 'list')
    await ask('choose', 'b90')
    await ask('press', 'swap-2')
    await isSaved(() => order() === 'p0,p1,b90')
    await idle(d => d.line.canUndo)
    await ask('press', 'back')
    await desk(d => d.tab === 'party' && d.parts.includes('b90') && d.line.canUndo)
    await ask('press', id)
    await more()
    await ask('key', 'enter')
    await desk(d => d.at === 'name')
    await type('Bean')
    await look(`undo-name-${id}`)
    await ask('press', 'undo')
    await isSaved(() => order() === 'p0,p1,p2')
    await idle(d => (id === 'p0' ? d.s.name === 'Bean' && d.at === 'name' : /nickname wasn't saved/.test(d.toast)))
    await look(`undone-name-${id}`)
    assert.ok(![...saved().party, ...saved().box].some(m => m.nickname === 'Bean'))
    if (id === 'p0') await ask('key', 'escape')
  }

  // What it holds: taken, and given again from what is in the Bag.
  await idle(d => d.parts.includes('p2'))
  await ask('press', 'p0')
  await ask('press', 'item')
  await isSaved(() => !of('p0').heldItem)
  await idle(d => d.line.text?.includes('went back to your Bag'))
  // The window has it a moment after it says so, and is drawn for a capture.
  await sleep(400)
  shot('now')
  await ask('press', 'item')
  await desk(d => d.at === 'gift-lucky-egg')
  await look('gifts')
  await ask('key', 'escape')
  await desk(d => d.at === 'item' && !d.parts.includes('gift-lucky-egg'))
  await ask('press', 'item')
  await ask('press', 'gift-0')
  await isSaved(() => Boolean(of('p0').heldItem))

  // A nickname, letter by letter, and Enter.
  // Behind the ⋯, with the keys on it.
  await idle(d => d.parts.includes('more'))
  await more()
  await look('more')
  await ask('key', 'enter')
  await desk(d => d.at === 'name')
  await type('Blaze')
  await look('name')
  await ask('key', 'enter')
  await isSaved(() => of('p0').nickname === 'Blaze')
  await idle(d => !d.parts.includes('name') && d.at === 'more')

  // Its questions: No changes nothing, Yes evolves.
  await more()
  await ask('key', 'end')
  await ask('key', 'enter')
  await desk(d => d.question === 'Release Blaze, Lv\u00a024?')
  await look('release')
  await ask('key', 'escape')
  await desk(d => !d.question)
  await ask('press', 'p1')
  await ask('press', 'grow-0')
  await desk(d => d.question === 'Evolve Kakuna?')
  await look('evolve')
  await ask('press', 'yes')
  await isSaved(() => of('p1').species === 'beedrill')
  // Its screen plays over the window, where it is still a Kakuna, and has the keyboard until it is over.
  const plays = await till(s => s.screen === 'scene' && s.desk?.line.text === 'Evolving…')
  assert.deepEqual([plays.desk.hasKeys, plays.desk.line.canUndo], [false, false])
  shot('party-evolves')
  await sleep(4000)
  shot('party-evolves-late')
  const ended = await till(s => s.screen !== 'scene' && s.desk.hasKeys && !s.desk.isWaiting, 20_000)
  assert.match(ended.desk.line.text, /Kakuna.* evolved into Beedrill!/)
  await look('evolved')

  // Another one, with a stone: Escape ends its screen alone, not the window.
  await ask('press', 'p2')
  await ask('press', 'grow-0')
  await ask('press', 'yes')
  await w.evolves()
  await isSaved(() => of('p2').species === 'raichu')

  // By the menu of a right click, and to its page in the Pokédex and back.
  await ask('press', 'p2')
  await ask('menu', 'lead')
  await isSaved(() => order() === 'p2,p0,p1')
  await idle(d => d.s.at === 'p2')
  await ask('menu', 'Pokédex')
  await desk(d => d.tab === 'dex' && d.s.at === '26')
  await ask('press', 'back')
  await desk(d => d.tab === 'party' && d.s.at === 'p2')

  await resize('small')
  await look('small')
  await ask('hold', 'p2,p1')
  await look('small-drag')
  await ask('key', 'escape')
  await ask('letgo', 'now')
  await more()
  await look('small-more')
  await ask('key', 'enter')
  await look('small-name')
  await ask('key', 'escape')
  await resize('normal')
  await light()
  await look('light')
  await ask('hold', 'p2,p0')
  await look('light-drag')
  await ask('key', 'escape')
  await ask('letgo', 'now')

  await anew(SAVES.roomInParty)
  await look('room')
  // With a wild one out, which stands still under the window, an evolution plays all the same.
  run('pokemon.run pokemon-play wild pidgey')
  await till(s => s.wild, 30_000)
  await ask('press', 'p1')
  await ask('press', 'grow-0')
  await ask('press', 'yes')
  const { draws } = await till(s => s.screen === 'scene' && s.wild)
  // It is a film, not a slide show.
  await sleep(2000)
  assert.ok(now().draws - draws > 10, `${now().draws - draws} pictures in 2 s`)
  await look('evolves-middle')
  await w.evolves()
  assert.ok(now().wild)
  assert.equal(of('p1').species, 'beedrill')
  await anew(SAVES.sinnoh)
  await look('sinnoh')
  // By its command it closes again.
  run('pokemon.party')
  await w.isShut()
  // Herdr draws the window with every step on the strip: nobody walks here.
  await anew(SAVES.newPlayer)
  await desk(d => d.parts.some(id => id.startsWith('partner')))
  await look('new')
  await ask('press', 'partner-squirtle')
  await ask('press', 'partner')
  await desk(d => d.question === 'Choose Squirtle?')
  await look('sure')
  await ask('press', 'keep')
  await desk(d => !d.question)
  await w.rests()
}
