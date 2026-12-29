// The Mart's shelf of balls in a real window: the free one, buying ten and using them, the hour that comes and goes while
// a ball's page is open, who is out, an empty purse and a full Bag, at three sizes, light and dark.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { sights } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { SAVES } = await import('../../tests/desk-sample.ts')

const DAY = 86_400_000
// Everyone starts with ₽3,000.
const saveWith = (bag, money) => ({
  ...SAVES.kanto,
  bag,
  earned: Math.max(0, money - 3000),
  spent: Math.max(0, 3000 - money),
})
export const cap = 290_000
export const store = { save: saveWith({}, 41_600) }

export default async function (box) {
  const { app, run } = box
  const { ask, type, look, desk, till, saved, isSaved, anew, resize, light, open } = sights(box, 'mart')
  const inUse = () => JSON.parse(fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8')).ball
  const says = text => desk(d => !d.isWaiting && d.line.text === text)
  // To so many seconds before that hour, from where the game's clock is.
  let ahead = 0
  const before = (hour, seconds) => {
    const now = new Date(Date.now() + ahead)
    const ms = (new Date(now).setHours(hour, 0, -seconds, 0) - now + DAY) % DAY
    ahead += ms
    run(`pokemon.later ${ms}`)
  }

  // On the first day: ten are bought and in use at once, without a press more.
  await open()
  before(12, 0)
  await desk(d => d.s.tab === 'Balls' && d.s.at === 'great-ball' && d.keys === 6)
  await look('balls')
  assert.ok(!(await desk(d => d)).parts.includes('use'), 'there is none to use')
  await ask('press', 'ten')
  await desk(d => d.s.count === 10)
  await look('balls-ten')
  await ask('press', 'main,main')
  await isSaved(s => s.bag?.['great-ball'] === 10 && s.earned - (s.spent ?? 0) === 41_600 - 3000 - 3000)
  await says('You bought 10 Great Balls. They are in use now.')
  await look('balls-bought')
  assert.equal(inUse(), 'great-ball')

  // Back to the free one by keys: Enter leads to its button, and then does it. Nothing is paid.
  await ask('key', 'left')
  await desk(d => d.s.at === 'poke-ball' && !d.parts.includes('count-more'))
  await look('balls-free')
  await ask('key', 'enter')
  await desk(d => d.at === 'main')
  await sleep(550)
  await ask('key', 'enter')
  await says('Poké Ball is in use.')
  await desk(d => d.at === 'list' && !d.parts.includes('main'))
  await look('balls-free-used')
  assert.deepEqual([inUse(), saved().bag['great-ball'], saved().spent], ['poke-ball', 10, 3000])

  // Five of another kind, by keys alone.
  const tabTo = async id => {
    for (let { at } = await desk(d => d); at !== id;) {
      await ask('key', 'tab')
      const was = at
      at = (await desk(d => d.at !== was)).at
    }
  }
  await ask('key', 'right')
  await ask('key', 'right')
  await desk(d => d.s.at === 'ultra-ball')
  await tabTo('count-more')
  for (let n = 0; n < 4; n++) await ask('key', 'up')
  await desk(d => d.s.count === 5)
  await tabTo('main')
  await look('balls-five')
  await ask('key', 'enter')
  await isSaved(s => s.bag?.['ultra-ball'] === 5 && s.spent === 6000)
  await says('You bought 5 Ultra Balls. They are in use now.')
  await look('balls-five-bought')

  // 5 pm and 5 am come while the page is open.
  await ask('choose', 'dusk-ball')
  for (const hour of [17, 5]) {
    before(hour, 8)
    await sleep(1500)
    await look(`balls-before-${hour}`)
    await sleep(7500)
    await look(`balls-at-${hour}`)
  }

  // Found by a search, the free one too.
  await type('ball')
  await desk(d => d.s.q === 'ball' && d.keys === 6)
  await look('balls-found')

  // One is out: which ball is good now, one of each number, very much money, and one kind the Bag is full of.
  const bag = { 'great-ball': 5, 'ultra-ball': 999, 'net-ball': 1, 'dusk-ball': 2, 'timer-ball': 99 }
  await anew(saveWith(bag, 5_041_600), { ball: 'net-ball' })
  ahead = 0
  before(22, 0)
  run('pokemon.run pokemon-play wild squirtle')
  await till(s => s.wild, 20_000)
  await ask('choose', 'net-ball')
  await ask('press', 'most')
  await desk(d => d.s.count === 998)
  await look('balls-wild')
  await ask('choose', 'ultra-ball')
  await look('balls-full')
  await resize('small')
  for (const id of ['poke-ball', 'net-ball', 'ultra-ball']) {
    await ask('choose', id)
    await look(`balls-small-${id}`)
  }
  await light()
  await look('balls-small-light')
  await resize('normal')
  await ask('choose', 'net-ball')
  await look('balls-light')

  // One ₽ short of the cheapest, and exactly enough.
  for (const money of [299, 300]) {
    await anew(saveWith({}, money))
    await look(`balls-${money}`)
    if (money === 299) {
      await resize('small')
      for (const id of ['net-ball', 'timer-ball']) {
        await ask('choose', id)
        await look(`balls-small-poor-${id}`)
      }
      await ask('choose', 'great-ball')
      await resize('normal')
    }
    await ask('press', 'main')
    if (money === 300) await isSaved(s => s.bag?.['great-ball'] === 1 && s.spent === 3000)
    else {
      await sleep(1000)
      assert.deepEqual([saved().bag?.['great-ball'], saved().spent], [undefined, 2701], 'nothing bought')
    }
  }
  await says('You bought a Great Ball. It is in use now.')
  await look('balls-last')
}
