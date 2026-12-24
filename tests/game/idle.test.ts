// An idle terminal: the band falls asleep and draws at its calm rate, whatever ran before, and each frame costs little.
import { expect, test } from 'claude-code/testing'

import { initialStatus, isAsleep, isCalm, newScene, SLEEP_TICKS, step } from '../../src/game/scene'
import type { Status } from '../../src/game/scene'
import { emptySave } from '../../src/game/save'
import { begin, cmd, decode, KIT, member, mountBand } from './world'

const BUBBLE = 0xf4f4f4

test('a Pokémon that fell asleep mid-skip lets the band draw at its calm rate', () => {
  const skipping = { ...newScene(10), roam: { kind: 'skip' as const, left: 5, age: 2 } }
  let s: Status = { ...initialStatus(), actors: [skipping], idleTicks: SLEEP_TICKS }
  for (let i = 0; i < 100; i++) s = step(s, 80, [8])
  expect([isAsleep(s), isCalm(s)]).toEqual([true, true])
})

test('asleep, the band still draws its Zs at the calm rate and wakes for a turn within a tick', KIT, async ($, on) => {
  const w = await begin($, on, { ...emptySave(), party: [member('pikachu', { next: [] })] })
  await cmd($, 'pokemon', 'party')
  const band = (await mountBand($)) as { drawn: () => Promise<unknown> }
  await band.drawn()
  for (let i = 0; i < 360; i++) await w.clock.advance(1000)
  const before = w.band.invalidated
  for (let i = 0; i < 20; i++) await w.clock.advance(1000)
  // Asleep: the Zs and the sky still move, at the calm rate.
  const asleep = (w.band.invalidated - before) / 20
  expect(asleep > 2 && asleep <= 3.5).toBe(true)
  await $.agent.mood({ mood: 'turn-start' })
  await w.clock.advance(100)
  expect(decode(w.band.cells).some((v, i) => i % 3 !== 0 && v === BUBBLE)).toBe(true)
})

// Half an hour of ticks: longer than a usual session test.
const HALF_HOUR = { timeoutMs: 90_000 }
test(
  'no wild Pokémon comes by while an agent waits, and the one due comes after the answer',
  HALF_HOUR,
  async ($, on) => {
    const w = await begin($, on, { ...emptySave(), party: [member('pikachu', { next: [] })] })
    await cmd($, 'pokemon', 'party')
    const band = (await mountBand($)) as { drawn: () => Promise<unknown> }
    await band.drawn()
    await $.agent.mood({ mood: 'blocked' })
    const told = [...w.toasts]
    for (let i = 0; i < 1800; i++) await w.clock.advance(1000)
    expect(w.toasts).toEqual(told)
    await $.agent.mood({ mood: 'wake' })
    for (let i = 0; i < 5; i++) await w.clock.advance(1000)
    expect(w.toasts.length).toBe(told.length + 1)
  },
)
