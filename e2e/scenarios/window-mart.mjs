// The Mart on sample saves: every way through it by keys and by its parts, what is paid, at three sizes, light and dark.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { sights } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { inParty, SAVES } = await import('../../tests/desk-sample.ts')

export const cap = 290_000
export const store = { save: SAVES.kanto }

export default async function (box) {
  const w = sights(box, 'mart')
  const { ask, type, look, desk, saved, isSaved, anew, resize, light, open } = w
  const money = () => saved().earned - (saved().spent ?? 0)
  const has = id => saved().bag[id] ?? 0
  const idle = check => desk(d => !d.isWaiting && check(d))
  // The large picture keeps clear of the longest names; real ones are downloaded first.
  const longest = async name => {
    for (const [shelf, id] of [
      ['special', 'scroll-of-darkness'],
      ['special', 'galarica-wreath'],
      ['for', 'strawberry-sweet'],
      ['for', 'metal-coat'],
    ]) {
      await ask('press', `shelves-${shelf}`)
      await ask('choose', id)
      await sleep(2500)
      await look(`${name}-${id}`)
    }
  }
  await open()
  await ask('press', 'shelves-stones')
  // Along the shelf by keys; Enter leads to the button and pays nothing.
  await desk(d => d.s.at === 'fire-stone' && d.keys === 10)
  await look('open')
  await ask('key', 'right')
  await desk(d => d.s.at === 'water-stone')
  const before = money()
  await ask('key', 'enter')
  await desk(d => d.at === 'main')
  await look('keys')
  assert.equal(money(), before)

  // Three, paid once however often it is pressed.
  await ask('press', 'count-more')
  await ask('press', 'count-more')
  await desk(d => d.s.count === 3)
  await look('three')
  await ask('press', 'main,main,main')
  await isSaved(() => has('water-stone') === 3)
  await idle(d => d.line.text?.startsWith('Bought 3'))
  await sleep(1500)
  assert.deepEqual([has('water-stone'), money()], [3, before - 9000])
  await look('bought')

  // As many as the money allows, and then none.
  await ask('press', 'most')
  await desk(d => d.s.count === 3)
  await look('most')
  await ask('press', 'main')
  await isSaved(() => has('water-stone') === 6 && money() === before - 18_000)
  await idle(d => d)
  await look('poor')
  await ask('press', 'main')
  await sleep(500)
  assert.equal(money(), before - 18_000)

  // A search over all shelves; nothing found, and out of it.
  await type('kings')
  await desk(d => d.s.q === 'kings' && d.keys === 1)
  await look('search')
  await ask('key', 'enter')
  await desk(d => d.at === 'list' && d.s.at === 'kings-rock')
  await ask('key', 'escape')
  await desk(d => d.s.q === '' && d.s.at === 'kings-rock' && d.keys === 18)
  await type('zzz')
  await desk(d => d.keys === 0)
  await look('nothing')
  await ask('press', 'main')
  assert.equal(money(), before - 18_000)
  await ask('press', 'empty')
  await desk(d => d.s.q === '' && d.s.tab === 'For evolving' && d.keys === 18)

  // A stone on one of the party, after its question.
  await ask('press', 'shelves-stones')
  await ask('choose', 'thunder-stone')
  await look('works-on')
  await ask('press', 'works-do-p2')
  await desk(d => d.question === 'Evolve Volt?')
  await look('question')
  await ask('key', 'escape')
  await desk(d => !d.question && d.tab === 'mart')
  assert.equal(has('thunder-stone'), 1)
  await ask('press', 'works-do-p2')
  await ask('press', 'yes')
  await isSaved(() => saved().party.some(m => m.species === 'raichu'))
  await w.evolves('mart-evolves')
  await idle(d => !d.parts.includes('works-do-p2'))
  assert.equal(has('thunder-stone'), 0)
  await look('evolved')

  // The games' own words, behind the "?", and shut again.
  await ask('press', 'about')
  await desk(d => d.s.about === d.s.at)
  await look('about')
  await ask('press', 'about')
  await desk(d => !d.s.about)

  // One to hold, given to whom one likes.
  await ask('press', 'shelves-other')
  await ask('choose', 'lucky-egg')
  await look('to-give')
  await ask('press', 'works-do-p1')
  await isSaved(() => saved().party[1].heldItem === 'lucky-egg' && !has('lucky-egg'))
  await idle(d => d.line.text && !d.parts.includes('works-do-p1'))
  await look('given')

  // Links, there and back.
  await ask('choose', 'leaf-stone')
  await ask('press', 'works-0')
  await desk(d => d.tab === 'box')
  await ask('press', 'back')
  await desk(d => d.tab === 'mart' && d.s.at === 'leaf-stone')
  await ask('press', 'uses-0')
  await desk(d => d.tab === 'dex')
  await ask('press', 'back')
  await ask('press', 'shelves-tickets')
  await desk(d => d.s.at === 'ticket-johto' && d.keys === 8)
  await look('tickets')
  await ask('press', 'main')
  await desk(d => d.tab === 'region' && d.s.at === 'johto')
  await ask('press', 'back')
  await desk(d => d.tab === 'mart' && d.s.at === 'ticket-johto')
  for (const shelf of ['for', 'special', 'hold', 'other']) {
    await ask('press', `shelves-${shelf}`)
    await look(shelf)
  }

  // A ticket, bought: the map says so.
  await anew(SAVES.sinnoh)
  await ask('press', 'shelves-tickets')
  await desk(d => d.s.at === 'ticket-unova')
  await look('unova')
  await ask('press', 'main')
  await isSaved(() => saved().journey.tickets.includes('unova'))
  await idle(d => d.line.text)
  await look('unova-bought')
  await ask('press', 'main')
  await desk(d => d.tab === 'region' && d.s.at === 'unova')
  await look('to-sail')
  await ask('press', 'main')
  await isSaved(() => saved().journey.current === 'unova')
  await w.crosses()
  await sleep(9000)
  await open()

  // Smaller, in light, and larger.
  await ask('press', 'shelves-stones')
  await resize('small')
  await look('small')
  await longest('small')
  await ask('press', 'shelves-tickets')
  await look('small-tickets')
  await light()
  await look('small-light')
  await ask('press', 'shelves-special')
  await look('small-light-rows')
  await resize('normal')
  await look('light-tickets')
  await ask('press', 'shelves-stones')
  await ask('choose', 'thunder-stone')
  await look('light')
  await longest('light')

  // A bag that is full, all that is owned, and the first minute.
  await anew(SAVES.allRegions)
  await ask('press', 'shelves-stones')
  await look('full')
  await ask('press', 'shelves-special')
  await ask('choose', 'linking-cord')
  await look('many')
  await ask('press', 'shelves-tickets')
  await look('all-owned')
  // What works only at some time says so before it is paid, and very much money has its place in the smallest window.
  const party = [inParty('p0', 'ursaring', 40), inParty('p1', 'sneasel', 40)]
  await anew({ ...SAVES.kanto, party, earned: 1_000_000_000_002 })
  for (const to of ['normal', 'small']) {
    if (to === 'small') await resize(to)
    await ask('press', 'shelves-special')
    await ask('choose', 'peat-block')
    await look(`moon-${to}`)
    await ask('press', 'shelves-for')
    await ask('choose', 'razor-claw')
    await ask('press', 'most')
    await look(`night-${to}`)
  }
  await resize('normal')
  await anew(SAVES.newPlayer)
  await look('first')
  await w.rests()
}
