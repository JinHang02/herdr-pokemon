// A strip menu, a window's ⋯ menu, its buttons and the Mart's keyboard over a party that another computer keeps,
// changed there between what was shown here and the press.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'
import { sights } from '../windows.mjs'

export const cap = 280_000
export const store = { save: { party: [member('own', 'pidgey', 100)], journey } }
const THEIRS = {
  save: {
    party: [
      member('a', 'pikachu', 400, { heldItem: 'soothe-bell' }),
      member('b', 'eevee', 100),
      member('c', 'charmander', 100, { heldItem: 'everstone' }),
    ],
    box: [member('x0', 'mr-mime', 100), member('x1', 'flabebe', 100)],
    bag: { 'lucky-egg': 2, 'thunder-stone': 1 },
    earned: 12_345,
    journey,
  },
}

export default async function (box) {
  const { app, run, shot, until, quit, start } = box
  const w = person(box)
  const { till, now, says, key, hover, menuOf, isShut } = w
  const { ask, look, desk } = sights(box, 'box')
  await till(s => s.startedAt)
  const den = box.second()
  den.put({ format: 1, state: 'live', writers: {}, store: JSON.stringify(THEIRS) })
  const theirs = () => den.store().save
  const ids = list => list.map(m => m.id).join()
  const of = id => [...theirs().party, ...theirs().box].find(m => m.id === id)
  const there = change => {
    const all = den.get()
    const store = JSON.parse(all.store)
    change(store.save)
    den.put({ ...all, store: JSON.stringify(store) })
  }
  const order = (s, list) => {
    const all = [...s.party, ...s.box]
    s.party = [...list].map(id => all.find(m => m.id === id))
    s.box = all.filter(m => !list.includes(m.id))
  }

  const { startedAt } = now()
  await quit()
  fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ ...store, shared: { id: den.id, name: 'den' } }))
  await start()
  await till(s => s.startedAt !== startedAt)
  run('pokemon.watched yes')
  await till(
    s => (shot('ready'), s.isDrawn && s.party?.length === 3 && s.party.every(m => Number.isFinite(m.x))),
    30_000,
  )
  const fresh = theirs()
  const restore = () => there(s => Object.assign(s, structuredClone(fresh)))
  const words = () => now().lines?.join('\n') ?? ''

  // The strip's menu: the other computer makes another one lead, so LEAD comes in above the cursor.
  await menuOf('pikachu')
  await hover('SWAP')
  await says('▸ SWAP')
  shot('two-strip-swap')
  there(s => order(s, 'bac'))
  await till(s => s.lines?.join('\n').includes('LEAD'), 30_000)
  console.log(`strip, lead changed:\n${words()}`)
  shot('two-strip-lead-added')
  assert.match(words(), /▸ SWAP/)
  key('enter')
  await says('SWAP PIKACHU WITH')
  shot('two-strip-lead-enter')
  assert.equal(ids(theirs().party), 'b,a,c')
  key('escape')
  key('escape')
  await isShut()
  restore()
  await sleep(3000)

  // The other computer empties the box: SWAP goes, the cursor goes to CANCEL.
  await menuOf('pikachu')
  await hover('SWAP')
  await says('▸ SWAP')
  there(s => (s.box = []))
  await till(s => !s.lines?.join('\n').includes('SWAP'), 30_000)
  console.log(`strip, box emptied:\n${words()}`)
  shot('two-strip-box-emptied')
  assert.match(words(), /▸ CANCEL/)
  key('enter')
  await isShut()
  assert.equal(ids(theirs().party), 'a,b,c')
  restore()

  if (!box.status().focused_pane) run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  await sleep(800)
  run('pokemon.box')
  await desk(d => d.s && d.hasKeys)
  await ask('press', 'tab-party')
  await desk(d => d.tab === 'party' && d.parts.includes('a') && d.parts.includes('c'))
  const says2 = d => console.log(JSON.stringify({ at: d.at, chosen: d.s.at, line: d.line.text, question: d.question }))
  // Pressed before this window has heard of the change.
  const atOnce = async (change, how) => {
    await sleep(600)
    there(change)
    run(`pokemon.desk ${how}`)
    await sleep(150)
    shot('now')
  }
  const tabTo = async id => {
    let { at } = await desk(d => d)
    for (let n = 0; at !== id; n++) {
      assert.ok(n < 40, `the keyboard never came to ${id}`)
      const from = at
      await ask('key', 'tab')
      at = (await desk(d => d.at !== from)).at
    }
    // The state shared may be a step behind.
    await sleep(1000)
    assert.equal((await desk(d => d)).at, id)
  }
  const back = async () => {
    restore()
    await sleep(3000)
    const d = await desk(d => d.parts.includes('a') && d.parts.includes('c'))
    assert.ok(!d.question, 'nothing asks by itself')
  }

  // Tab to the ⋯, open it, and the cursor to its last row, Release.
  const release = async () => {
    await tabTo('more')
    await ask('key', 'enter')
    await ask('key', 'end')
  }

  // What was last said stays on screen: a new window says nothing yet, so the next words are of the next press.
  const anew = async () => {
    await ask('press', 'shut')
    await till(s => !s.desk)
    run('pokemon.box')
    await desk(d => d.s && d.hasKeys)
    await ask('press', 'tab-party')
    await desk(d => d.tab === 'party' && !d.line.text && d.parts.includes('a'))
  }

  // The ⋯ menu with Release under the cursor, and the others leave the party there: the last one can't be released.
  await ask('press', 'b')
  await release()
  await look('two-more-release')
  there(s => order(s, 'b'))
  await desk(d => !d.parts.includes('a') && !d.parts.includes('c'))
  await look('two-more-gone')
  await ask('key', 'enter')
  await sleep(1000)
  await look('two-more-gone-enter')
  const off = await desk(d => d.s.at === 'b')
  says2(off)
  assert.ok(!off.question)
  assert.equal(ids(theirs().party), 'b')
  await back()
  await look('two-more-back')
  await ask('key', 'escape')

  // The same, with Enter before this window has heard of it.
  await ask('press', 'b')
  await release()
  await atOnce(s => order(s, 'b'), 'key enter')
  says2(await desk(d => !d.parts.includes('a') && d.line.text === 'It has changed since: look again.' && !d.question))
  await look('two-release-late')
  assert.ok(of('b'))
  await back()

  // Evolve, pressed when the stone has left the Bag there.
  await anew()
  await ask('press', 'a')
  await desk(d => d.s.at === 'a' && d.parts.some(p => p.startsWith('grow-')))
  await atOnce(s => delete s.bag['thunder-stone'], 'press grow-0')
  says2(await desk(d => d.line.text === 'It has changed since: look again.' && !d.question))
  await look('two-evolve-late')
  assert.equal(of('a').species, 'pikachu')
  await back()

  // Take, and Let it evolve, when the other computer has given that one something else.
  for (const [id, name] of [
    ['a', 'take'],
    ['c', 'still'],
  ]) {
    await anew()
    await ask('press', id)
    await desk(d => d.s.at === id && d.parts.includes('item'))
    await look(`two-${name}-before`)
    await atOnce(s => (s.party.find(m => m.id === id).heldItem = 'lucky-egg'), 'press item')
    says2(await desk(d => !d.isWaiting && /has changed since.*Nothing was done/.test(d.line.text)))
    await sleep(2000)
    await look(`two-${name}-refused`)
    assert.equal(of(id).heldItem, 'lucky-egg', name)
    assert.equal(theirs().bag['lucky-egg'], 2)
    await back()
  }

  // The Mart, the keyboard on a Pokémon's button, and the party reordered there.
  await ask('press', 'tab-mart')
  const buttons = d => d.parts.filter(p => p.startsWith('works-do-')).join()
  const reorder = async to => {
    there(s => order(s, to))
    return desk(
      d =>
        buttons(d) ===
        [...to]
          .map(id => `works-do-${id}`)
          .filter(p => d.parts.includes(p))
          .join(),
    )
  }

  const back2 = async () => {
    restore()
    await desk(d => !d.question && buttons(d) === 'works-do-a,works-do-b')
  }

  await ask('choose', 'thunder-stone')
  await desk(d => d.parts.includes('works-do-a') && d.parts.includes('works-do-b'))
  await tabTo('works-do-a')
  await look('two-use')
  const used = await reorder('bac')
  await look('two-use-reordered')
  assert.equal(used.at, 'works-do-a', buttons(used))
  await ask('key', 'enter')
  const asked = await desk(d => d.question)
  says2(asked)
  await look('two-use-asked')
  assert.equal(asked.question, 'Evolve Pikachu?')
  await ask('key', 'escape')
  await back2()

  await ask('choose', 'lucky-egg')
  await desk(d => buttons(d) === 'works-do-a,works-do-b,works-do-c')
  await tabTo('works-do-b')
  await look('two-give')
  const given = await reorder('acb')
  await look('two-give-reordered')
  assert.equal(given.at, 'works-do-b', buttons(given))
  await ask('key', 'enter')
  await until(() => of('b').heldItem, 20_000)
  says2(await desk(d => !d.isWaiting && d.line.text))
  await look('two-given')
  assert.deepEqual(
    ['a', 'b', 'c'].map(id => of(id).heldItem),
    ['soothe-bell', 'lucky-egg', 'everstone'],
  )
}
