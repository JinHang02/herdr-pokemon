// A ball thrown over a line that is slow, goes away or comes back, and by two computers at once.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { CLEAR } from '../../src/game/sprite'
import { member } from '../game/world'
import { createCores } from './core'
import { away } from './opened'

const VISITOR = 1
type Played = Awaited<ReturnType<typeof away>>
const stateOf = ({ game }: Played) => game.state() as any
const gotchas = ({ box }: Played) => box.toasts.filter(t => t.startsWith('Gotcha'))
const kept = ({ doc }: Played) => {
  const { party, box = [] } = doc().save
  return [...party, ...box].filter((m: any) => m.isCaught).map((m: any) => m.species)
}
// A click on the visitor, once it is there and nobody stands in front of it.
async function throwAt(it: Played) {
  const { game, view, until } = it
  for (let tries = 0; tries < 200; tries++) {
    await sleep(50)
    let at: any
    await until(() => {
      const drawn = view()
      at = drawn?.kind === 'pixels' && !stateOf(it).ball && drawn.scene.layers.find(l => l.who === VISITOR)
      return at
    })
    const n = at.img.pixels.findIndex((c: number) => c !== CLEAR)
    const { width } = at.img
    // Every ball that hits catches. Ids are made of the same chance: no longer than the throw.
    const { random } = Math
    Math.random = () => 0
    await game.input('strip', { x: at.left + (n % width) + 0.5, y: at.top + Math.floor(n / width) + 0.5 })
    Math.random = random
    if (stateOf(it).ball !== 'fly') continue
    await until(() => stateOf(it).ball !== 'fly')
    if (stateOf(it).ball === 'shrink') return
  }
  assert.fail('no ball hit')
}
async function met(t: TestContext, name = 'raichu', me?: string, cores?: ReturnType<typeof createCores>) {
  const it = await away(false, me, cores)
  const close = it.copy()
  t.after(close)
  await it.until(it.view)
  await sleep(500)
  await it.game.command('pokemon-play', `wild ${name}`)
  return { ...it, close }
}

test('a click on the visitor shows the ball by the time it is answered, not a beat or two later', async t => {
  const it = await met(t)
  // Out of the grass.
  await sleep(3000)
  const drawn = () => {
    const { scene } = it.view() as any
    return scene.layers.length
  }
  const { ticks } = stateOf(it)
  const before = drawn()
  await it.game.input('strip', { x: 150.5, y: 1.5 })
  assert.equal(stateOf(it).ball, 'fly')
  assert.ok(stateOf(it).ticks <= ticks + 1)
  assert.ok(drawn() > before, 'the ball is drawn')
})

test('the ball wobbles on, never shut, while the write has no answer; a mod loaded anew meanwhile keeps the catch, once', async t => {
  const it = await met(t)
  const { cores, until, copy, close } = it
  let land: (() => void) | undefined
  cores.beforeSet = () => new Promise(resolve => (land = resolve))
  await throwAt(it)
  await until(() => land)
  assert.equal(stateOf(it).ball, 'wobble', 'the write is hidden in the wobble')
  for (let i = 0; i < 60; i++) {
    assert.equal(stateOf(it).ball, 'wobble')
    if (i === 20) (close(), t.after(copy()))
    await sleep(50)
  }
  assert.deepEqual([gotchas(it), kept(it)], [[], []])
  cores.beforeSet = async () => {}
  land!()
  await until(() => stateOf(it).ball === 'caught')
  assert.deepEqual(kept(it), ['raichu'])
  await until(() => !stateOf(it).ball && stateOf(it).party.length === 3)
  await sleep(500)
  assert.deepEqual([gotchas(it).length, kept(it), stateOf(it).wild], [1, ['raichu'], null])
})

test('kept but still in its ball, it walks with nobody, also after a new start', async t => {
  const it = await met(t)
  await throwAt(it)
  await it.until(() => kept(it).length)
  assert.equal(stateOf(it).ball, 'wobble')
  // Herdr is held up, and the game starts again.
  for (const end = Date.now() + 700; Date.now() < end;);
  await sleep(100)
  let looks = 0
  for (; stateOf(it).ball === 'wobble'; await sleep(20)) (looks++, assert.equal(stateOf(it).walkers, 2))
  assert.ok(looks > 20, `${looks} looks`)
  await it.until(() => stateOf(it).walkers === 3)
})

for (const drop of ['before', 'after'] as const)
  test(`the line drops in mid-throw, ${drop} the write lands, and comes back: caught once, and said once`, async t => {
    const it = await met(t)
    const { cores, until, game } = it
    cores.dropNext = drop
    cores.whenDropped = () => void (cores.isDown = true)
    // Not the ledger's or the clock's own.
    await throwAt(it)
    await until(() => cores.isDown)
    // Longer than a write is tried for, and the notice is up.
    for (let i = 0; i < 10; i++) ((it.box.later += 4000), await sleep(300))
    assert.ok(game.trouble())
    assert.deepEqual(gotchas(it), [])
    cores.isDown = false
    it.box.later += 10_000
    await until(() => !game.trouble())
    await until(() => gotchas(it).length)
    await sleep(1500)
    assert.deepEqual([gotchas(it).length, kept(it), stateOf(it).ball], [1, ['raichu'], null])
    assert.equal(stateOf(it).party.length, 3)
  })

test('two computers throw at the same time: both catches are kept, each once', async t => {
  const cores = createCores('a', 'b', 'c')
  const both = [await met(t, 'raichu', 'b', cores), await met(t, 'caterpie', 'c', cores)]
  await Promise.all(both.map(throwAt))
  for (const it of both) await it.until(() => gotchas(it).length)
  await sleep(1500)
  assert.deepEqual(kept(both[0]!).sort(), ['caterpie', 'raichu'])
})

test('two throw for the last place: one is kept, the other breaks free and says why', async t => {
  const cores = createCores('a', 'b', 'c')
  const party = ['p', 'e', 'x'].map(id => member('pikachu', { id }))
  const box = Array.from({ length: 959 }, (_, i) => member('eevee', { id: `pc${i}` }))
  cores.put('a', { format: 1, state: 'live', writers: {}, store: JSON.stringify({ save: { party, box } }) })
  const both = [await met(t, 'raichu', 'b', cores), await met(t, 'caterpie', 'c', cores)]
  await Promise.all(both.map(throwAt))
  for (const it of both)
    await it.until(() => it.box.toasts.some(t => /^Gotcha|No room for a catch/.test(t)) && !stateOf(it).ball)
  assert.equal(kept(both[0]!).length, 1)
  assert.equal(both.flatMap(gotchas).length, 1)
  assert.equal(both.filter(it => stateOf(it).wild).length, 1, 'the other is back')
})

test('nothing that can wait asks for the shared party while a ball is out', async t => {
  const it = await met(t)
  const { cores, box, until, xp } = it
  await throwAt(it)
  const { length } = cores.asked
  // The next look at the save is due, and an agent is done.
  box.later += 10_000
  const agent = { address: 'z', focused: true, folder: null, isLocal: true }
  box.agents = [{ ...agent, status: 'working' }]
  await until(() => stateOf(it).ball === 'wobble')
  await until(() => stateOf(it).ball === 'caught')
  assert.ok(cores.asked.length - length <= 2, cores.asked.slice(length).join())
  box.agents = [{ ...agent, status: 'done' }]
  await until(() => xp() === 2)
})
