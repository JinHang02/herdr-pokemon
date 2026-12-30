// The screens that take the middle of the window: keep or fresh, the Mart, a crossing, a starter, a restart.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { SPECIES } from '../../src/game/species-data.ts'
import { member } from '../party.mjs'
import { person } from '../person.mjs'

// As a save from before the regions: no journey, and enough of Kanto seen for the first ticket.
const seen = Object.fromEntries(
  Object.keys(SPECIES)
    .slice(0, 120)
    .map(name => [name, { seen: 1, caught: 0, firstSeen: 1 }]),
)
export const store = {
  save: {
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100)],
    bag: { 'fire-stone': 998 },
    earned: 200_000,
    dex: seen,
  },
}

export default async function (box) {
  const { app, run, shot, start, quit, restart } = box
  const w = person(box)
  const { now, till, says, told, key, click, type, say, saved, isSaved, isShut, words } = w
  const mart = () => (run('pokemon.press shop'), says('POKé MART'))
  await w.ready()

  // Keep or fresh. It comes by itself, so it takes no keys; put off, it comes back with the next window.
  await says('Regions are here.', 'Start fresh', 'Keep my save')
  await sleep(500)
  assert.equal(now().hasKeys, false)
  shot('screens-keep-or-fresh')
  key('escape')
  await isShut()
  assert.equal(saved().journey?.isUndecided ?? true, true)
  await w.again(restart)
  await says('Keep my save')
  await click('Start fresh')
  await says('This wipes your party', 'Yes, wipe it')
  shot('screens-fresh-asked')
  await click('No, go back')
  await says('Keep my save')
  await click('Keep my save')
  await told('Kept your save.')
  await isSaved(s => s.journey && !s.journey.isUndecided && s.party.length === 2 && s.bag['fire-stone'] === 998)
  await isShut()

  // The Mart by click: a tab, an item, how many, Max, a buy; then what it refuses.
  const { balance } = now()
  await mart()
  await till(s => s.hasKeys)
  shot('screens-mart')
  const { draws } = now()
  await sleep(1500)
  assert.equal(now().draws, draws, 'a Mart that stands still is not drawn again')
  for (const it of ['Stones', 'Thunder Stone']) await click(it)
  await says('Thunder Stone · in bag: 0')
  for (let n = 0; n < 3; n++) (await click('▶'), await says(`×${n + 2}`))
  await click('◀')
  await says('×3')
  await click('Buy ₽')
  await isSaved(s => s.bag?.['thunder-stone'] === 3)
  await till(s => s.balance < balance)
  await says('Thunder Stone · in bag: 3')
  shot('screens-mart-bought')
  await click('Fire Stone')
  await click('Max')
  await says('×1 ')
  await click('Buy ₽')
  await isSaved(s => s.bag?.['fire-stone'] === 999)
  await click('Buy ₽')
  await sleep(500)
  assert.equal(saved().bag['fire-stone'], 999, 'no more than 999 of one')
  shot('screens-mart-bag-full')
  // A Pokémon clicked beside it opens no menu, then or once the Mart is shut.
  const clicks = () => now().party.flatMap(({ x }) => [7, 11, 15].map(dx => `pokemon.click ${Math.round(x) + dx} 20`))
  for (const line of clicks()) run(line)
  await sleep(500)
  shot('screens-mart-clicked-beside')
  assert.deepEqual([now().menu, now().screen], [null, 'mart'])
  await click('✕')
  await isShut()
  await sleep(1000)
  assert.equal(now().menu, null)
  // They do hit one: with the Mart shut, the same clicks open its menu.
  for (let n = 0; n < 6 && !now().menu; n++) (run(clicks()[n]), await sleep(400))
  assert.ok(now().menu)
  key('escape')
  await isShut()

  // By key: every tab, a tab's far end, a number, a buy, and x; a letter closes it and goes to the command box.
  await mart()
  const tabs = []
  for (let n = 0; n < 8; n++) {
    tabs.push(words().split('\n').slice(2, 4).join())
    if (n < 7) shot(`screens-mart-tab-${n + 1}`)
    key('right')
    await sleep(350)
  }
  assert.equal(new Set(tabs).size, 7, tabs.join('\n'))
  assert.equal(tabs[7], tabs[0], 'round again')
  await click('✕')
  await isShut()
  await mart()
  for (let n = 0; n < 2; n++) key('right')
  for (let n = 0; n < 18; n++) key('down')
  await says('above')
  shot('screens-mart-scrolled')
  key('left')
  key('down')
  await says('▶ Water Stone')
  key('+')
  await says('×2')
  key('-')
  key('enter')
  await isSaved(s => s.bag?.['water-stone'] === 1)
  key('q')
  await w.inBox('q')
  await isShut()

  // One buy in each other tab, and one there is no money for.
  await mart()
  for (const [tab, name, id] of [
    ['For evolving', 'Metal Coat', 'metal-coat'],
    ['Special', 'Linking Cord', 'linking-cord'],
    ['Hold items', 'Lucky Egg', 'lucky-egg'],
  ]) {
    await click(tab)
    await click(name)
    await says(`${name} · in bag: 0`)
    await click('Buy ₽')
    await isSaved(s => s.bag?.[id] === 1)
    await says(`${name} · in bag: 1`)
    shot(`screens-mart-${id}`)
  }
  const [wallet, was] = [now().balance, saved()]
  await click('Max')
  await sleep(300)
  await click('▶')
  await sleep(300)
  await click('Buy ₽')
  await says('Not enough ₽')
  shot('screens-mart-too-dear')
  assert.equal(now().balance, wallet)
  assert.deepEqual(saved().bag, was.bag)

  // A ticket, the crossing, and the starter at the other side. No ticket, no crossing.
  say('pokemon travel johto')
  await till(s => s.answer.includes('You have no Johto ferry ticket'))
  // From the region's name, which Herdr doesn't draw.
  run('pokemon.press region')
  await says('Johto ferry ticket')
  shot('screens-tickets')
  await click('Hoenn ferry ticket')
  await click('Buy ₽')
  await says('Get the Johto ferry ticket first.')
  shot('screens-ticket-refused')
  assert.deepEqual(saved().journey.tickets, [])
  // By key: what is said at the top names the ticket too, and a click would land there.
  key('up')
  await says('▶ Johto ferry ticket')
  await click('Buy ₽')
  await isSaved(s => s.journey.tickets.join() === 'johto')
  await says('Owned')
  await says('  Sail  ')
  assert.ok(!words().includes('/pokemon'), words())
  shot('screens-ticket-bought')
  key('x')
  await isShut()
  run('pokemon.press region')
  await says('▶ Kanto ferry ticket')
  key('down')
  await says('▶ Johto ferry ticket')
  await click('Sail')
  await till(s => s.screen === 'scene')
  const [from, at] = [now().draws + now().asked, Date.now()]
  await sleep(2500)
  shot('screens-ferry')
  await sleep(2500)
  shot('screens-ferry-late')
  const rate = ((now().draws + now().asked - from) * 1000) / (Date.now() - at)
  console.log(`ferry: ${rate.toFixed(1)} redraws a second`)
  assert.ok(rate > 1 && rate <= 10, `${rate} redraws a second`)
  await says('JOHTO · NEW PARTNER')
  await isSaved(s => s.journey.current === 'johto' && s.journey.starters.johto === 'due')
  await sleep(2500)
  assert.ok(words().includes('Pokemon… › choose <name>') && !words().includes('/pokemon'), words())
  shot('screens-starter')
  key('x')
  await isShut()
  // Put off, it says once how to come back to it, and the box does that, with the keys.
  const LATER = 'Choose your first partner later, in the Region window.'
  await told(LATER)
  await sleep(300)
  shot('screens-starter-later')
  await w.write('choose')
  await w.enter()
  await w.isBoxShut()
  await says('JOHTO · NEW PARTNER')
  await till(s => s.hasKeys)
  key('enter')
  await says('Yes, take it')
  key('escape')
  await isShut()
  await till(s => s.toasts.filter(t => t === LATER).length === 2)
  assert.equal(saved().journey.starters.johto, 'due')
  await w.again(restart)
  await till(s => s.region === 'johto')
  await says('JOHTO · NEW PARTNER')
  key('right')
  await says('CYNDAQUIL')
  key('enter')
  await says('Yes, take it')
  shot('screens-starter-asked')
  key('n')
  await says('◀')
  key('right')
  key('enter')
  await click('Yes, take it')
  await told('Totodile joined your party!')
  await isSaved(s => s.party[2]?.species === 'totodile' && s.journey.starters.johto.species === 'totodile')
  await till(s => s.party.length === 3)
  shot('screens-johto')

  // Back, the crossing closed early.
  say('pokemon travel kanto')
  await till(s => s.screen === 'scene')
  key('escape')
  await till(s => !s.lines.length)
  await till(s => s.region === 'kanto' && !s.screen, 20_000)

  // A restart: no, by key and by click; then yes, and a starter as on the first day.
  const kept = saved()
  say('pokemon restart')
  await says('Restart your journey from scratch?')
  await says('Pokemon… › restart yes or no')
  shot('screens-restart')
  key('n')
  await isShut()
  say('pokemon restart')
  await click('No, keep playing')
  await isShut()
  assert.deepEqual(saved(), kept)
  say('pokemon restart')
  await click('Yes, wipe it')
  await isSaved(
    s => !s.party.length && !s.box?.length && !s.journey.tickets.length && s.journey.starters.kanto === 'due',
  )
  await says('KANTO · NEW PARTNER')
  await till(s => s.balance === 3000)
  await sleep(1000)
  shot('screens-restarted')
  say('pokemon choose pikachu')
  await till(s => s.answer.includes("isn't one of Kanto's first partners"))
  await says('BULBASAUR')
  const ball = now()
    .hits.filter(h => h.act.pick === 1)
    .at(-2)
  run(`pokemon.move ${ball.x0 + 4} ${ball.y}`)
  await says('CHARMANDER')
  run(`pokemon.down ${ball.x0 + 4} ${ball.y}`)
  await click('Yes, take it')
  await isSaved(s => s.party.length === 1 && s.party[0].species === 'charmander')
  await isShut()

  // Fresh, from the save as it was at the start.
  await quit()
  fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify(store))
  await w.again(start)
  await click('Start fresh')
  await click('Yes, wipe it')
  await isSaved(s => !s.party.length && s.journey.starters.kanto === 'due' && !Object.keys(s.dex).length)
  await says('KANTO · NEW PARTNER')
  shot('screens-fresh')
}
