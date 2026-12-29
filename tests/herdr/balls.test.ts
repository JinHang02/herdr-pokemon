// The kinds of Poké Balls in the whole game: what the strip and the Mart are told of them, and the one chosen.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { FREE_BALL } from '../../src/game/items'
import { CLEAR } from '../../src/game/sprite'
import { member } from '../game/world'
import { createCores } from './core'
import { away, open, save, STORE, stored } from './opened'

const BAG = { 'great-ball': 5, 'net-ball': 2 }
type Played = Awaited<ReturnType<typeof open>>
const signOf = (it: Played) => {
  const drawn = it.view()
  return drawn?.kind === 'pixels' ? drawn.balls : undefined
}
async function playing(t: TestContext, files: Record<string, string>, make = open) {
  const it = await make(files)
  const close = it.copy()
  t.after(close)
  await it.until(it.view)
  await it.until(() => it.game.desk()?.party.length)
  return { ...it, close }
}
// Clicks the visitor until a ball hits it. `roll`: every chance taken for it.
async function hits({ game, view }: Played, roll: number) {
  const state = () => game.state() as any
  for (let tries = 0; tries < 100 && state().ball !== 'shrink'; tries++, await sleep(50)) {
    const drawn = view()
    const at = drawn?.kind === 'pixels' && !state().ball && drawn.scene.layers.find((l: any) => l.who === 1)
    if (!at) continue
    const n = at.img.pixels.findIndex((c: number) => c !== CLEAR)
    const { random } = Math
    Math.random = () => roll
    await game.input('strip', {
      x: at.left + (n % at.img.width) + 0.5,
      y: at.top + Math.floor(n / at.img.width) + 0.5,
    })
    Math.random = random
  }
}
const files = (bag: Record<string, number> = BAG) => ({
  [STORE]: JSON.stringify({ save: { ...save, bag }, fought: true }),
})

test('the strip has a sign of the balls while a wild Pokémon is out, for those who have any', async t => {
  const none = await playing(t, files({ 'fire-stone': 1 }))
  await none.game.command('pokemon-play', 'wild raichu')
  await none.until(() => (none.game.state() as any).wild)
  await sleep(300)
  assert.equal(signOf(none), undefined)

  const it = await playing(t, files())
  assert.equal(signOf(it), undefined, 'nobody is there')
  await it.game.command('pokemon-play', 'wild vaporeon')
  await it.until(() => signOf(it))
  const { inUse, next, rows } = signOf(it)!
  assert.deepEqual([inUse, next], [FREE_BALL, FREE_BALL])
  assert.deepEqual(
    rows.filter(r => r.count !== 0).map(r => [r.id, r.count, r.isBest, r.on]),
    [
      [FREE_BALL, null, false, undefined],
      ['great-ball', 5, false, undefined],
      ['net-ball', 2, true, 'Vaporeon is a Water type'],
    ],
  )
  assert.deepEqual(it.game.desk()!.balls, signOf(it), 'the Mart says the same')
})

// The visitor as the messages name it.
/** The same one as the message of its coming names it. */
const stepped = (named: string) => named.replace(/ \((Lv \d+)\)$/, ', $1')
const named = ({ game }: { game: { state(): unknown } }) => {
  const { name, level } = (game.state() as any).wild
  return `${name} (Lv ${level})`
}

test('the ball chosen on the strip is in use at once, and still after a restart', async t => {
  const it = await playing(t, files())
  await it.game.command('pokemon-play', 'wild shiny vaporeon')
  await it.until(() => signOf(it))
  const asks = `✨ Shiny! A wild ${stepped(named(it))}! Click it to throw a Poké Ball. A Net Ball is better now.`
  assert.deepEqual([it.box.toasts, it.box.hidden], [[asks], []])
  await it.game.input('strip', { ball: 'net-ball' })
  assert.deepEqual([signOf(it)!.inUse, signOf(it)!.next], ['net-ball', 'net-ball'])
  // The sign says so. What still named the other ball goes.
  assert.deepEqual([it.box.toasts, it.box.hidden], [[asks], [asks]])
  // None of these is one to throw.
  for (const ball of ['ultra-ball', 'fire-stone', 'constructor']) await it.game.input('strip', { ball })
  assert.equal(it.box.toasts[1], 'You have no Ultra Ball.')
  assert.equal(signOf(it)!.inUse, 'net-ball')
  await it.until(() => stored(it.box.files).ball === 'net-ball')
  it.close()
  const again = await playing(t, it.box.files)
  assert.equal(again.game.desk()!.balls.inUse, 'net-ball')
})

test('a ball only a newer version knows stays in the Bag and chosen, while the free one flies', async t => {
  const box = { [STORE]: JSON.stringify({ save: { ...save, bag: { ...BAG, 'quick-ball': 3 } }, ball: 'quick-ball' }) }
  const it = await playing(t, box)
  assert.equal(it.game.desk()!.balls.inUse, FREE_BALL)
  assert.ok((await it.game.act({ do: 'buy', id: 'net-ball', qty: 1 })).isDone)
  assert.deepEqual(stored(it.box.files).save.bag, { ...BAG, 'net-ball': 3, 'quick-ball': 3 })
  await it.until(() => stored(it.box.files).ball === 'net-ball')
})

test("the Mart's choice changes nothing in the save", async t => {
  const it = await playing(t, files())
  const before = JSON.stringify(stored(it.box.files).save)
  const use = (id: string) => it.game.act({ do: 'ball', id })
  assert.deepEqual(await use('great-ball'), { text: 'Great Ball is in use.', isDone: true })
  assert.equal(it.game.desk()!.balls.inUse, 'great-ball')
  assert.deepEqual(await use('ultra-ball'), { text: 'You have no Ultra Ball.', isDone: false })
  assert.deepEqual(await use(FREE_BALL), { text: 'Poké Ball is in use.', isDone: true })
  assert.equal(it.game.desk()!.balls.inUse, FREE_BALL)
  await it.until(() => stored(it.box.files).ball === FREE_BALL)
  assert.equal(JSON.stringify(stored(it.box.files).save), before)
})

test('with a shared party the balls are shared, and each computer has its own choice', async t => {
  const cores = createCores('a', 'b', 'c')
  const party = [member('pikachu', { id: 'p' })]
  const store = JSON.stringify({ save: { ...save, party, bag: BAG } })
  cores.put('a', { format: 1, state: 'live', writers: {}, store })
  const both = []
  for (const me of ['b', 'c']) both.push(await playing(t, {}, () => away(false, me, cores)))
  const [b, c] = both as [Played, Played]
  await b.game.act({ do: 'ball', id: 'net-ball' })
  await c.game.act({ do: 'ball', id: 'great-ball' })
  await b.until(() => stored(b.box.files).ball && stored(c.box.files).ball)
  assert.deepEqual(
    [b, c].map(it => [it.game.desk()!.balls.inUse, stored(it.box.files).ball]),
    [
      ['net-ball', 'net-ball'],
      ['great-ball', 'great-ball'],
    ],
  )
  assert.equal(JSON.parse(cores.get('a').value.store).ball, undefined)
})

test('what a window held back names the ball that flies by then, and a word on a ball is not said again', async t => {
  const it = await playing(t, files({ 'great-ball': 1, 'ultra-ball': 1 }))
  await it.game.act({ do: 'ball', id: 'great-ball' })
  await it.game.command('pokemon-play', 'wild shiny raichu')
  await it.until(() => signOf(it))
  assert.equal(it.box.toasts.at(-1), `✨ Shiny! A wild ${stepped(named(it))}! Click it to throw a Great Ball.`)
  await it.game.input('strip', { ball: 'great-ball' })
  const { length } = it.box.toasts
  it.game.opened(true)
  await it.game.act({ do: 'ball', id: 'ultra-ball' })
  it.game.opened(false)
  assert.deepEqual(it.box.toasts.slice(length), [
    `✨ Shiny! A wild ${stepped(named(it))}! Click it to throw an Ultra Ball.`,
  ])
})

test('one message at a time while a wild Pokémon is out; what nobody had time to read comes once it is gone', async t => {
  const it = await playing(t, files({ 'great-ball': 1 }))
  const { game, box } = it
  const up = () => {
    const hidden = [...box.hidden]
    return box.toasts.filter(text => !hidden.includes(text) || !hidden.splice(hidden.indexOf(text), 1))
  }
  for (const text of ['Hello', 'Bo joined your party!']) game.toast(text)
  assert.deepEqual(up(), ['Hello', 'Bo joined your party!'])
  await game.command('pokemon-play', 'wild shiny raichu')
  await it.until(() => signOf(it))
  const raichu = named(it)
  const asks = `✨ Shiny! A wild ${stepped(raichu)}! Click it to throw a Poké Ball.`
  assert.deepEqual(up(), [asks])
  for (const text of ['Eevee evolved!', 'Eevee evolved!', 'Great Ball: not now.']) game.toast(text)
  assert.deepEqual(up(), ['Great Ball: not now.'])
  await it.until(() => (game.state() as any).wild?.isOut)
  const { length } = box.toasts
  await hits(it, 0)
  await it.until(() => box.toasts.length > length + 3)
  assert.deepEqual(box.toasts.slice(length), [
    `Gotcha! ✨ Shiny ${raichu} was caught! It joined your party.`,
    'Hello',
    'Bo joined your party!',
    'Eevee evolved!',
  ])
  await sleep(300)
  assert.equal(box.toasts.length, length + 4)
})

test('that it can be weakened is not said again of one that is gone', async t => {
  const it = await playing(t, { [STORE]: JSON.stringify({ save }) })
  const { game, box } = it
  await game.command('pokemon-play', 'wild raichu')
  await it.until(() => (game.state() as any).wild?.isOut)
  await hits(it, 0.999)
  const isFree = (text: string) => text.includes('broke free! Weaken it first')
  await it.until(() => box.toasts.some(isFree))
  // Takes its place before anybody has read it.
  game.toast('Hello')
  await it.until(() => !(game.state() as any).ball)
  await hits(it, 0)
  await it.until(() => box.toasts.some(text => text.startsWith('Gotcha!')))
  await sleep(300)
  assert.deepEqual([box.toasts.filter(isFree).length, box.hidden.filter(isFree).length], [1, 1])
})

test('while nothing can be saved no ball is used up, and none is called the last', async t => {
  const it = await playing(t, files({ 'great-ball': 1 }))
  await it.game.act({ do: 'ball', id: 'great-ball' })
  await it.until(() => stored(it.box.files).ball)
  const state = () => it.game.state() as any
  for (const [roll, said] of [
    [0.999, []],
    [0, ["Raichu couldn't be kept: the save can't be written now."]],
  ] as const) {
    if (!state().wild) await it.game.command('pokemon-play', 'wild raichu')
    await it.until(() => state().wild?.isOut)
    await sleep(500)
    it.box.full = true
    await hits(it, roll)
    assert.equal(state().thrown, 'great-ball')
    const { length } = it.box.toasts
    await it.until(() => !state().ball)
    await sleep(1000)
    const told = it.box.toasts.slice(length)
    assert.deepEqual(told, said)
    assert.equal(signOf(it)!.rows.find(r => r.id === 'great-ball')!.count, 1)
    it.box.full = false
  }
  assert.deepEqual(stored(it.box.files).save.bag, { 'great-ball': 1 })
})
