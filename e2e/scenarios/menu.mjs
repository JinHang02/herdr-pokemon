// The party menu, as a person uses it: each of its ten rows, by click or by key, with its no's and its limits.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, LV16, member } from '../party.mjs'
import { person } from '../person.mjs'

const species = ['mr-mime', 'flabebe', ...Array(11).fill('eevee'), 'pikachu']
const stored = species.map((name, i) => member(`pc${i}`, name, 100 + i * 60))
const bag = {
  'fire-stone': 1,
  'water-stone': 2,
  'leaf-stone': 1,
  'metal-coat': 1,
  'rare-candy': 2,
  'soothe-bell': 1,
  'lucky-egg': 2,
}
export const store = {
  save: {
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', LV16)],
    box: stored,
    bag,
    earned: 12_345,
    journey,
  },
}

export default async function (box) {
  const { run, shot, restart } = box
  const w = person(box)
  const { now, till, says, told, key, click, hover, type, saved, isSaved, isShut, menuOf, doubleClick } = w
  const of = (s, id) => s.party.find(m => m.id === id)
  await w.ready()

  await menuOf('pikachu')
  await till(s => s.hasKeys)
  assert.doesNotMatch(w.words(), /LEAD/, 'the lead has no such row')
  shot('menu-rows')
  const { draws } = now()
  await sleep(1500)
  assert.ok(now().draws > 0)
  assert.equal(now().draws, draws, 'a menu that stands still is not drawn again')

  // A click elsewhere: on another one the menu moves there, on the sky it closes. On its own one it stays.
  const { overlay } = now()
  await w.menuNow('eevee')
  await says('EEVEE')
  assert.notEqual(now().overlay, overlay)
  assert.equal(w.windows(), 1, 'the one before it is gone')
  shot('menu-moved')
  run('pokemon.click 5 1')
  await isShut()
  for (let tries = 0; ; tries++) {
    assert.ok(tries < 10, 'no click met the same one twice')
    await menuOf('pikachu')
    const { overlay, party } = now()
    run(`pokemon.click ${Math.round(party.find(m => m.species === 'pikachu').x) + 9} 20`)
    await sleep(500)
    if (now().menu !== 'a') {
      run('pokemon.click 5 1')
      continue
    }
    assert.equal(now().overlay, overlay)
    break
  }

  // SUMMARY, by key.
  key('enter')
  await says('Lv 20', 'friendship', '#25')
  shot('menu-summary')
  await sleep(600)
  key('enter')
  await says('What will you do')

  // ITEM: its pages, one refused, one held, one taken back.
  await hover('PET')
  await says('▸ PET')
  key('up')
  await says('▸ ITEM')
  // The second of two at once would give the first thing in the list.
  key('enter')
  key('enter')
  await says('BAG: give to PIKACHU', '1/2', 'Fire Stone ×1')
  await sleep(700)
  await says('BAG: give to PIKACHU')
  assert.equal(saved().bag['fire-stone'], 1)
  shot('menu-items')
  await click('▸')
  await says('2/2', 'Soothe Bell ×1')
  shot('menu-items-2')
  key(',')
  await says('1/2')
  await click('Water Stone')
  await told("can't use")
  shot('menu-item-refused')
  assert.equal(saved().bag['water-stone'], 2)
  await isShut()
  await menuOf('pikachu')
  await click('ITEM')
  key('>')
  await click('Soothe Bell')
  await isSaved(s => of(s, 'a').heldItem === 'soothe-bell' && !s.bag['soothe-bell'])
  await menuOf('pikachu')
  await click('ITEM')
  await says('TAKE Soothe Bell')
  shot('menu-take')
  await click('TAKE')
  await isSaved(s => !of(s, 'a').heldItem && s.bag['soothe-bell'] === 1)

  const onItsPage = async item => {
    if (!w.words().includes(item)) key('>')
    await says(item)
  }
  // Holding one thing, given another: the first goes back into the Bag. A Rare Candy is used up.
  for (const [item, back] of [
    ['Lucky Egg', 'lucky-egg'],
    ['Soothe Bell', 'soothe-bell'],
  ]) {
    await menuOf('pikachu')
    await click('ITEM')
    await says('1/2')
    await onItsPage(item)
    await click(item)
    await isSaved(s => of(s, 'a').heldItem === back)
    if (back === 'lucky-egg') continue
    shot('menu-item-swapped')
    assert.deepEqual([saved().bag['lucky-egg'], saved().bag['soothe-bell']], [2, undefined])
  }
  await menuOf('pikachu')
  const { level } = of(now(), 'a')
  await click('ITEM')
  await says('1/2')
  await onItsPage('Rare Candy')
  await click('Rare Candy')
  await isSaved(s => s.bag?.['rare-candy'] === 1)
  await till(s => of(s, 'a').level === level + 1)
  shot('menu-rare-candy')

  // PET writes nothing.
  await menuOf('eevee')
  const before = saved()
  await click('PET')
  await till(s => !s.menu)
  shot('menu-pet')
  assert.deepEqual(saved(), before)

  // EVOLVE: ready, kept from it, and let again. Evolving itself is the scenario evolve's.
  // The second press of a double click would stop it from evolving.
  await menuOf('charmander')
  await says('READY')
  shot('menu-ready')
  await doubleClick('EVOLVE')
  await says('EVOLVE INTO CHARMELEON NOW')
  await sleep(700)
  await says('EVOLVE INTO CHARMELEON NOW')
  assert.ok(!of(saved(), 'c').heldItem)
  shot('menu-evolve')
  await click('STOP EVOLVING')
  await isSaved(s => of(s, 'c').heldItem === 'everstone')
  await menuOf('charmander')
  await click('EVOLVE')
  await says("Won't evolve by itself while it holds the", 'Everstone')
  shot('menu-evolve-stopped')
  await click('LET IT EVOLVE AGAIN')
  await isSaved(s => !of(s, 'c').heldItem)

  // LEAD
  await menuOf('eevee')
  await click('LEAD')
  await isSaved(s => s.party[0].id === 'b')
  await till(s => s.party[0].id === 'b')
  shot('menu-lead')

  // SWAP W/ PC: pages, a search with no one, a search with one.
  await menuOf('pikachu')
  await click('SWAP')
  await says('1/3')
  key('left')
  await says('3/3')
  shot('menu-swap')
  type('zz')
  await says('Find: zz')
  assert.doesNotMatch(w.words(), /Lv\d+ /)
  shot('menu-swap-none')
  key('backspace')
  key('backspace')
  // Without the signs of its name.
  for (const [typed, name] of [
    ['mr mime', 'Mr. Mime'],
    ['flabebe', 'Flabébé'],
  ]) {
    type(typed)
    await says(`Find: ${typed}`, `▸ ${name}`)
    shot(`menu-swap-${typed.replace(' ', '-')}`)
    for (const _ of typed) key('backspace')
  }
  type('pika')
  await says('Find: pika', '▸ Pikachu')
  key('enter')
  await isSaved(s => s.party.some(m => m.id === 'pc13') && s.box.some(m => m.id === 'a') && s.box.length === 14)

  // NICKNAME: a species' name refused with the field still open, corrected, pasted, saved; and cancelled.
  await menuOf('charmander')
  await click('NICKNAME')
  await says('up to 12')
  type('Eevee')
  await says('Eevee▏')
  key('enter')
  await told('is a species name')
  shot('menu-nickname-refused')
  await says('Eevee▏')
  for (let i = 0; i < 5; i++) key('backspace')
  type('Mr')
  key('v', '')
  type('LongerThanItMayBe')
  // Too long: refused whole, not cut.
  await says('…ThanItMayBe▏')
  key('enter')
  await told('at most 12')
  for (let i = 0; i < 12; i++) key('backspace')
  await says('MrPasteLonge▏')
  shot('menu-nickname')
  key('enter')
  await isSaved(s => of(s, 'c').nickname === 'MrPasteLonge')
  await menuOf('charmander')
  await click('NICKNAME')
  await says('up to 12')
  key('backspace')
  await says('MrPasteLong▏')
  await click('CANCEL')
  await says('What will you do')
  key('escape')
  await isShut()
  assert.equal(of(saved(), 'c').nickname, 'MrPasteLonge')
  // Emptied, another one loses its nickname.
  await menuOf('eevee')
  await click('NICKNAME')
  await says('up to 12')
  type('Vee')
  await says('Vee▏')
  key('enter')
  await isSaved(s => of(s, 'b').nickname === 'Vee')
  await menuOf('eevee')
  await click('NICKNAME')
  await says('Vee▏')
  for (let i = 0; i < 3; i++) key('backspace')
  await says('│  ▏')
  key('enter')
  await told('has no nickname now.')
  await isSaved(s => of(s, 'b').nickname === undefined)

  // MOVE TO PC, RELEASE: no, then yes. Enter alone says no.
  await menuOf('eevee')
  await click('MOVE TO PC')
  await says('TO THE PC?')
  shot('menu-move')
  key('enter')
  await says('What will you do')
  await click('MOVE TO PC')
  await click('YES')
  await isSaved(s => !of(s, 'b') && s.box.some(m => m.id === 'b'))
  await isShut()
  await till(s => s.party.length === 2)
  await menuOf('pikachu')
  await click('RELEASE')
  await says("This can't be undone.")
  shot('menu-release')
  key('escape')
  await isShut()
  assert.equal(saved().party.length, 2, 'Escape releases no one')
  await menuOf('pikachu')
  await click('RELEASE')
  await click('YES')
  await isSaved(s => s.party.length === 1 && !s.box.some(m => m.id === 'pc13'))
  await till(s => s.party.length === 1)

  // The last one can't leave. CANCEL closes; a letter closes too, and goes to the command box, never to an agent.
  await menuOf('charmander')
  assert.doesNotMatch(w.words(), /MOVE TO PC|RELEASE/)
  shot('menu-last')
  await click('CANCEL')
  await isShut()
  await menuOf('charmander')
  key('q')
  await w.inBox('q')
  await isShut()

  // Left alone for a minute it closes by itself.
  await menuOf('charmander')
  run('pokemon.later 61000')
  await isShut()

  const was = saved()
  await w.again(restart)
  assert.deepEqual([saved().party, saved().box, saved().bag], [was.party, was.box, was.bag])
  await till(s => s.party.length === 1 && s.party[0].name.includes('MrPasteLonge'))
  shot('menu-restarted')
}
