// The signs over the strip: Menu, which opens into the five pages, stays open for a moment without the pointer or until it is
// pressed again, and leads into each; and the money, with what was just earned. On a wide strip and on a narrow one.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { crew } from '../crew.mjs'

export { store, vars } from '../crew.mjs'

export default async function (box) {
  const { home, run, shot, until } = box
  const { w, now, till, earns, agent, agents } = crew(box)
  await w.ready()
  const plain = `${home}/plain`
  fs.mkdirSync(plain)
  run('space.new', { name: 'e2e', folder: home })
  const a = await agent('a', plain, 'idle working done')
  a.look()
  const is = isOut => till(s => s.isMenuOut === isOut, 4000)
  // Behind other windows Herdr draws for a capture alone, and goes on sliding for the next.
  const drawn = (check, name = 'now') => {
    const nudge = setInterval(() => shot(name), 300)
    return till(check).finally(() => clearInterval(nudge))
  }
  const look = async name => {
    for (let n = 0; n < 3; n++) (shot(name), await sleep(250))
  }
  await is(false)
  await drawn(s => s.signs.includes('shop'))
  const { signs } = now()
  assert.deepEqual(signs.sort(), ['menu', 'shop'])
  await look('signs-shut')

  // The pointer comes, and the pages slide out.
  run('pokemon.point over')
  await is(true)
  await look('signs-out')
  // It slips off for a second and comes back: they never went.
  run('pokemon.point off')
  await sleep(1000)
  run('pokemon.point over')
  await sleep(2500)
  assert.equal(now().isMenuOut, true, 'back within the time')
  // It leaves: they stay a while, then go.
  run('pokemon.point off')
  await sleep(900)
  assert.equal(now().isMenuOut, true, 'still there after 0.9 s')
  await is(false)
  await look('signs-in')

  // Pressed, they stay without the pointer until it is pressed again, or the scene is.
  run('pokemon.sign menu')
  await is(true)
  run('pokemon.point over')
  run('pokemon.point off')
  await sleep(2500)
  assert.equal(now().isMenuOut, true, 'pinned')
  run('pokemon.sign menu')
  await is(false)
  run('pokemon.sign menu')
  await is(true)
  run('pokemon.click 199 1')
  await is(false)

  // On a narrow strip the pages are their pictures, and the money makes room for them.
  for (let n = 0; n < 10; n++) run('app.zoom_in')
  await sleep(1500)
  run('pokemon.point over')
  await drawn(s => s.signs.includes('menu-region') && !s.signs.includes('shop'))
  await look('signs-narrow')
  run('pokemon.point off')
  for (let n = 0; n < 10; n++) run('app.zoom_out')
  await is(false)

  // Each leads to its page, and they are gone once it has opened.
  for (const tab of ['party', 'dex', 'box', 'mart', 'region']) {
    run('pokemon.point over')
    await is(true)
    await drawn(s => s.signs.includes(`menu-${tab}`))
    run(`pokemon.sign menu-${tab}`)
    await till(s => s.desk?.tab === tab && s.isMenuOut === false)
    if (tab === 'party') await look('signs-party')
    // The same twice within half a second is one.
    await sleep(600)
    run(`pokemon.${tab}`)
    await till(s => !s.desk)
    await until(() => !w.windows())
  }
  run('pokemon.sign shop')
  await till(s => s.desk?.tab === 'mart')
  await sleep(600)
  run('pokemon.mart')
  await till(s => !s.desk)

  // What a turn earned stands beside the money for a moment.
  const { balance } = now()
  a.next()
  await agents('working*')
  await sleep(1500)
  a.next()
  const { money } = await drawn(s => s.balance > balance && s.money.length === 2, 'signs-earned')
  assert.equal(money[1], `+${now().balance - balance}`)
  await earns('a turn', 2)
  await drawn(s => s.money.length === 1)
  await look('signs-after')
}
