// Random games of three computers, with whatever can go wrong, held against what must always be so (model.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { emptySave, loadLedger, SAVE_VERSION } from '../../src/game/save'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { play, shorten, stepsOf } from './model'
import { createWorld, HOOKS, seeded, STORE } from './world'

// More of them, or one again: SEEDS=1-500 or SEEDS=42.
const [from = 1, to = from] = (process.env.SEEDS ?? '1-8').split('-').map(Number)
test('whatever three computers do at once, nobody and nothing is lost or counted twice', async () => {
  for (let seed = from; seed <= to; seed++) {
    const steps = stepsOf(seed, 40, 3)
    const [wrong] = await play(seed, steps)
    if (!wrong) continue
    const least = await shorten(steps.slice(0, wrong.step + 1), async less => (await play(seed, less)).length > 0)
    const log: string[] = []
    await play(seed, least, 3, text => log.push(text))
    assert.fail(`seed ${seed}: ${wrong.what}\n${log.join('\n')}`)
  }
})

const moneyIn = (store: object) =>
  Object.entries(store).reduce((n, [key, it]) => n + (key.startsWith('xp:') ? loadLedger(it).money : 0), 0)

test('a computer that falls asleep at any moment of paying a shared party pays once, with a line on waking or without', async t => {
  const world = createWorld(['a', 'b'], Date.UTC(2026, 11, 28, 4))
  t.mock.method(Date, 'now', () => world.date())
  t.mock.method(console, 'warn', () => {})
  t.mock.method(console, 'error', () => {})
  Object.assign(world, { random: seeded(1), lineMs: 100, diskMs: 5 })
  const [a, b] = world.macs as [(typeof world.macs)[0], (typeof world.macs)[0]]
  const save = (id: string) => ({ ...emptySave(), party: [member('eevee', { id })], version: SAVE_VERSION })
  a.doc = {
    value: { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save: save('p') }) },
    version: 1,
  }
  b.files.set(STORE, JSON.stringify({ save: save('own'), shared: { id: 'a', name: 'mac-a' } }))
  b.agents = [{ address: 't1', status: 'idle', focused: true, folder: null, isLocal: true }]
  const paid = () => moneyIn(JSON.parse(a.doc.value.store))
  await world.open(b)
  await world.advance(15_000)
  let earned = 0
  for (const isCutOff of [false, true])
    // The hooks' file is read every 2 s, and what it tells of is paid well within one more.
    for (let ms = 0; ms < 3000; ms += 20) {
      const line = JSON.stringify({ t: Math.floor(world.now), terminal: 't1', happenings: [], tests: true })
      b.files.set(HOOKS, `${b.files.get(HOOKS) ?? ''}${line}\n`)
      earned += 50
      await world.advance(ms)
      b.isAsleep = true
      await world.advance(2 * 60_000)
      Object.assign(b, { isAsleep: false, isCutOff })
      await world.advance(2500)
      b.isCutOff = false
      for (let s = 0; s < 90 && paid() < earned; s++) await world.advance(1000)
      assert.equal(paid(), earned, `asleep after ${ms} ms, ${isCutOff ? 'without a line' : 'with one'} on waking`)
    }
  await world.advance(60_000)
  const { owed } = JSON.parse(b.files.get(STORE)!)
  assert.deepEqual([paid(), owed.xp, owed.sent], [earned, 0, {}])
  world.kill(b)
})

test('two games side by side that read of a test run at the same moment pay it once', async t => {
  const world = createWorld(['a'], Date.UTC(2026, 11, 28, 4))
  t.mock.method(Date, 'now', () => world.date())
  t.mock.method(console, 'warn', () => {})
  t.mock.method(console, 'error', () => {})
  Object.assign(world, { random: seeded(1), diskMs: 5 })
  const [a] = world.macs as [(typeof world.macs)[0]]
  const save = { ...emptySave(), party: [member('eevee', { id: 'own' })], version: SAVE_VERSION }
  a.files.set(STORE, JSON.stringify({ save }))
  a.agents = [{ address: 't1', status: 'idle', focused: true, folder: null, isLocal: true }]
  await world.open(a)
  await world.advance(3500)
  await world.open(a, 'twin')
  await world.advance(15_000)
  let paid = 0
  for (let ms = 0; ms < 1000; ms += 50) {
    await world.advance(ms)
    // On waking, both look at once.
    a.isAsleep = true
    const line = JSON.stringify({ t: Math.floor(world.now), terminal: 't1', happenings: [], tests: true })
    a.files.set(HOOKS, `${a.files.get(HOOKS) ?? ''}${line}\n`)
    await world.advance(60_000)
    a.isAsleep = false
    await world.advance(5000)
    assert.equal(moneyIn(JSON.parse(a.files.get(STORE)!)), (paid += 50), `asleep after ${ms} ms`)
  }
  world.kill(a)
})
