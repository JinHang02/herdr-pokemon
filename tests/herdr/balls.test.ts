// The kinds of Poké Balls in the whole game: what the strip and the Mart are told of them, and the one chosen.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { FREE_BALL } from '../../src/game/items'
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
const files = (bag: Record<string, number> = BAG) => ({ [STORE]: JSON.stringify({ save: { ...save, bag } }) })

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

test('the ball chosen on the strip is in use at once, and still after a restart', async t => {
  const it = await playing(t, files())
  await it.game.command('pokemon-play', 'wild vaporeon')
  await it.until(() => signOf(it))
  await it.game.input('strip', { ball: 'net-ball' })
  assert.deepEqual([signOf(it)!.inUse, signOf(it)!.next], ['net-ball', 'net-ball'])
  assert.equal(it.box.toasts.at(-1), 'Net Ball flies next.')
  // None of these is one to throw.
  for (const ball of ['ultra-ball', 'fire-stone', 'constructor']) await it.game.input('strip', { ball })
  assert.equal(signOf(it)!.inUse, 'net-ball')
  await it.until(() => stored(it.box.files).ball === 'net-ball')
  it.close()
  const again = await playing(t, it.box.files)
  assert.equal(again.game.desk()!.balls.inUse, 'net-ball')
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
