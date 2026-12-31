// The Box and the Mart over a party that another computer keeps, as full as a save gets: opened before that one can be
// reached, swapped, bought and undone there, changed there meanwhile, and cut off in the middle of a change and back.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, member } from '../party.mjs'
import { sights } from '../windows.mjs'
import { store as THEIRS } from './windows.mjs'

export const cap = 280_000
export const store = { save: { party: [member('own', 'pidgey', 100)], journey } }

export default async function (box) {
  const { app, run, shot, until, quit, start } = box
  const { ask, look, desk, now, till, windows } = sights(box, 'box')
  await till(s => s.startedAt)
  const den = box.second()
  den.put({ format: 1, state: 'live', writers: {}, store: JSON.stringify(THEIRS) })
  // As long as it can take to find out that den is gone, or back.
  const slowly = async check => (await till(s => (shot('now'), s.desk && check(s.desk)), 30_000)).desk
  const theirs = () => den.store().save
  const party = () =>
    theirs()
      .party.map(m => m.id)
      .join()
  const isThere = async (what, check) => {
    const from = Date.now()
    await until(() => check(theirs()), 20_000)
    console.log(`${what}: there within ${Date.now() - from} ms`)
  }
  // Someone plays on den too.
  const there = change => {
    const all = den.get()
    const store = JSON.parse(all.store)
    change(store.save)
    den.put({ ...all, store: JSON.stringify(store) })
  }

  // Opened while den is away: it says so, and has the party once den is there.
  const file = `${app}/data/pokemon/store.json`
  const { startedAt } = now()
  await quit()
  fs.writeFileSync(file, JSON.stringify({ ...store, shared: { id: den.id, name: 'den' } }))
  den.cut()
  await start()
  await till(s => s.startedAt !== startedAt && s.trouble, 30_000)
  run('pokemon.watched yes')
  run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  await sleep(800)
  run('pokemon.box')
  await look('share-start-away')
  await desk(d => !d.s)
  den.mend()
  await desk(d => d.s && d.keys === THEIRS.save.box.length)
  await look('share-start-back')

  // Swapped there, and undone to the exact place.
  await ask('choose', 'x5')
  await ask('press', 'swap-0')
  await isThere('a swap', s => s.party[0].id === 'x5')
  await desk(d => d.line.canUndo && !d.isWaiting)
  await look('share-swapped')
  await ask('press', 'undo')
  await isThere('its Undo', s => s.party[0].id === 'a')
  const places = s => [s.party, s.box].map(all => all.map(m => m.id))
  assert.deepEqual(places(theirs()), places(THEIRS.save))
  await desk(d => d.line.text?.startsWith('Undone.'))

  await ask('press', 'tab-mart')
  await ask('choose', 'water-stone')
  await ask('press', 'count-more')
  await desk(d => d.tab === 'mart' && d.s.count === 2)
  await ask('press', 'main,main')
  await isThere('two bought', s => s.bag?.['water-stone'] === 2)
  await desk(d => !d.isWaiting && d.line.text?.startsWith('Bought 2'))
  await look('share-bought')
  assert.equal(theirs().spent, 6000)

  // Named there while its release is asked about here: it stays, and the window has the new name.
  await ask('press', 'tab-box')
  await ask('choose', 'x7')
  await ask('menu', 'Release')
  await desk(d => d.question)
  there(s => (s.box.find(m => m.id === 'x7').nickname = 'Tom'))
  await ask('press', 'yes')
  await desk(d => !d.isWaiting && /has changed since/.test(d.line.text))
  await look('share-renamed')
  assert.equal(theirs().box.find(m => m.id === 'x7').nickname, 'Tom')

  // Swapped back there: there is nothing left to undo here, and the line with Undo goes.
  await ask('choose', 'x5')
  await ask('press', 'swap-0')
  await isThere('another swap', s => s.party[0].id === 'x5')
  await desk(d => d.line.canUndo && !d.isWaiting)
  await look('share-swapped-again')
  there(s => {
    const at = s.box.findIndex(m => m.id === 'a')
    ;[s.party[0], s.box[at]] = [s.box[at], s.party[0]]
  })
  await slowly(d => !d.isWaiting && !d.line.canUndo && !d.line.text)
  await look('share-undo-gone')
  assert.equal(party(), 'a,b,c')

  // Released there while it is chosen here.
  await ask('choose', 'x9')
  await desk(d => d.s.at === 'x9')
  there(s => (s.box = s.box.filter(m => m.id !== 'x9')))
  await slowly(d => d.s.at === '' && d.line.text === 'Kadabra is no longer here.' && !d.line.canUndo)
  await look('share-released-there')

  // Taken out of the party there while it is chosen on the Party page: that is told, and the page
  // doesn't call the party empty.
  await ask('press', 'tab-party')
  await ask('choose', 'c')
  await desk(d => d.tab === 'party' && d.s.at === 'c')
  await look('share-party')
  const swapped = by => there(s => ([s.party[2], s.box[0]] = by(s.party[2], s.box[0])))
  swapped((mine, boxed) => [boxed, mine])
  await slowly(d => d.s.at === '' && /is in your PC Box now\.$/.test(d.line.text))
  await look('share-party-gone')
  swapped((mine, boxed) => [boxed, mine])
  await slowly(d => d.keys === 3)
  await ask('press', 'tab-box')

  // Taken out of the party there while one to take its place is looked for here: no more of that, and Undo is back.
  await ask('choose', 'x5')
  await ask('press', 'swap-0')
  await isThere('a swap before it', s => s.party[0].id === 'x5')
  await desk(d => d.line.canUndo && !d.isWaiting)
  await ask('choose', 'c')
  await ask('press', 'aim')
  await desk(d => d.s.aim === 'c')
  await look('share-aim')
  swapped((mine, boxed) => [boxed, mine])
  await slowly(d => !d.s.aim)
  await look('share-aim-gone')
  await slowly(d => d.line.canUndo)
  await look('share-aim-undo')
  swapped((mine, boxed) => [boxed, mine])
  await ask('press', 'undo')
  await isThere('its Undo', s => s.party.map(m => m.id).join() === 'a,b,c')
  await desk(d => !d.isWaiting)

  // Den goes in the middle of a change: nothing can be changed, all can be looked at, and what became of it is said.
  await ask('choose', 'x20')
  den.cut()
  await ask('press', 'swap-1')
  // The game may have looked for den in between: then nothing was asked.
  const { isWaiting } = await desk(d => d.isWaiting || d.off)
  await look('share-cut')
  const { line: first } = await slowly(d => d.off?.startsWith('Waiting for den.') && !d.isWaiting)
  await look('share-away')
  await ask('choose', 'x30')
  await ask('press', 'swap-2')
  await desk(d => d.s.at === 'x30' && !d.isWaiting)
  await ask('press', 'tab-mart')
  await ask('press', 'main')
  await desk(d => d.tab === 'mart' && !d.isWaiting && d.off)
  await look('share-away-mart')
  await ask('press', 'tab-box')
  den.mend()
  const { line } = await slowly(d => !d.off && !d.isWaiting && d.s.at === 'x30')
  // Told at once where the game had to read den's party first; else nobody can tell till den is back.
  if (isWaiting && !first.text?.startsWith('Nothing was changed: '))
    assert.equal(line.text, 'Your last change was not saved: nothing was changed.')
  await look('share-back')
  assert.deepEqual([party(), theirs().bag['water-stone']], ['a,b,c', 2])
  await ask('press', 'swap-2')
  await isThere('a swap after it', s => s.party[2].id === 'x30')
  await desk(d => d.line.canUndo && !d.isWaiting)
  await look('share-again')
  assert.equal(windows(), 1)
  assert.deepEqual(
    JSON.parse(fs.readFileSync(file, 'utf8')).save.party.map(m => m.id),
    ['own'],
  )
}
