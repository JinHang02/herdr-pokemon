// Balls that close in the same moment as a window's swap, release, move or sail, on this computer or on the other one of
// a shared party, over a line that is slow and drops: long random games, judged on every save that lands.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Act, Answer } from '../../src/game/desk'
import { displayName, emptySave, MAX_BOX, MAX_PARTY, newId, SAVE_VERSION } from '../../src/game/save'
import type { Member } from '../../src/game/save'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { seeded, world } from './far'

const released = (m: Member, s: any): Act => ({
  do: 'release',
  id: m.id,
  as: `${m.species}|${m.form}`,
  name: displayName(m.species, m.form),
  place: s.party.some((p: Member) => p.id === m.id) ? 'party' : 'box',
})
const done = async (work: Promise<unknown>) => {
  let isDone = false
  void work.then(() => (isDone = true))
  return () => isDone
}
const everyone = (s: any): Member[] => [...s.party, ...(s.box ?? [])]

async function play(t: any, seed: number, rounds: number, boxed: number) {
  const random = seeded(seed)
  t.mock.method(Math, 'random', random)
  const { cores, line, advance, until, player, now } = world(random)
  t.mock.method(Date, 'now', now)
  const own = (n: number) => Array.from({ length: n }, () => member('eevee', { id: newId(), gender: 'male', next: [] }))
  const starters = { kanto: { species: 'charmander' }, johto: { species: 'chikorita' } }
  const save = {
    ...emptySave(),
    version: SAVE_VERSION,
    party: own(2),
    box: own(boxed),
    journey: { current: 'kanto', tickets: ['johto'], starters },
  }
  const stored = (it: object) => ({ format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save: it }) })
  cores.put('a', stored(save))
  const saved = () => JSON.parse(cores.get('a').value.store).save
  const all = [await player('a'), await player('b')]

  // Judged on each save as it lands: nobody twice, nobody back who has left, no more than there is room for.
  const [met, left] = [new Set<string>(), new Set<string>()]
  let last: string[] = []
  const { put } = cores
  // An error thrown here would pass for a line that fails.
  const wrong: string[] = []
  cores.put = (id, value) => {
    put(id, value)
    const s = saved()
    const ids = everyone(s).map(m => m.id)
    const has = new Set(ids)
    if (has.size !== ids.length) wrong.push('someone is there twice')
    if (s.party.length > MAX_PARTY || (s.box ?? []).length > MAX_BOX) wrong.push('more than there is room for')
    for (const m of last) if (!has.has(m)) left.add(m)
    for (const m of ids) (left.has(m) && wrong.push(`${m} is back`), met.add(m))
    last = ids
  }
  last = everyone(saved()).map(m => m.id)

  const tally = { caught: 0, refused: 0, released: 0, acts: 0 }
  for (let round = 0; round < rounds; round++) {
    const thrower = all[Math.floor(random() * 2)]!
    const other = all[Math.floor(random() * 2)]!
    const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)]!
    thrower.wild(random() < 0.5 ? 'caterpie' : '')
    await advance(6000)
    if (!thrower.glance().wild) continue
    let before = saved()
    for (let tries = 0; tries < 200 && thrower.glance().ball !== 'shrink'; tries++) {
      if (!thrower.glance().ball) await thrower.click()
      // No ball flies while there is no room: someone goes.
      if (/No room for a catch/.test(thrower.toasts.at(-1) ?? '')) {
        thrower.toasts.push('')
        await until(await done(other.act(released(pick(before.box), before))), 'one goes')
        await advance(12_000)
        before = saved()
      }
      await advance(50)
      if (!thrower.glance().wild) break
    }
    if (thrower.glance().ball !== 'shrink') {
      await until(() => !thrower.glance().wild && !thrower.glance().ball, 'it goes')
      continue
    }
    const { length } = thrower.toasts
    // The line is good, loses answers, or goes away with one for longer than a write is tried for.
    Object.assign(line, pick([{ drops: 0 }, { drops: 0.5, cutMs: 0 }, { drops: 1, cutMs: 45_000 }]))
    // Some time from here to a while after the ball has shut.
    await advance(random() * 3000)
    const s = saved()
    const fresh = everyone(s).find(m => !everyone(before).some(b => b.id === m.id))
    const box = s.box?.length ? s.box : s.party
    const act: Act = fresh
      ? released(fresh, s)
      : pick<Act>([
          { do: 'swap', out: pick<Member>(s.party).id, in: pick<Member>(box).id },
          released(pick(box), s),
          { do: 'move', id: pick<Member>(s.party).id, to: 'box' },
          { do: 'move', id: pick<Member>(box).id, to: 'party' },
          { do: 'sail', to: s.journey.current === 'kanto' ? 'johto' : 'kanto' },
        ])
    // Another one comes on the other computer, for the last place perhaps.
    const isAdded = !fresh && random() < 0.25
    let said: Answer | null = null
    void (isAdded ? other.add() : other.act(act)).then(it => (said = it))
    if (random() < 0.3) (await advance(random() * 4000), thrower.again())
    await advance(random() * 20_000)
    Object.assign(line, { drops: 0, cutMs: 0 })
    await until(() => said && !thrower.glance().ball, `seed ${seed}, round ${round}: it ends`)
    await advance(60_000)
    assert.deepEqual(wrong, [], `seed ${seed}, round ${round}, ${JSON.stringify(act)}`)
    const told = thrower.toasts.slice(length)
    const isCaught = told.filter(text => text.startsWith('Gotcha')).length
    const newcomers = [...met].filter(
      id => !everyone(before).some(m => m.id === id) && !everyone(save).some(m => m.id === id),
    )
    const mine = newcomers.filter(id => !seen.has(id))
    mine.forEach(id => seen.add(id))
    assert.ok(isCaught <= 1, `seed ${seed}, round ${round}: told once`)
    const added = isAdded && (said as Answer | null)?.isDone ? 1 : 0
    assert.equal(
      mine.length - added,
      isCaught,
      `seed ${seed}, round ${round}: told as it is, ${told}, ${JSON.stringify(act)}`,
    )
    tally.acts += (said as Answer | null)?.isDone ? 1 : 0
    if (isCaught) tally.caught++
    else tally.refused++
    // Only who was released is gone.
    const gone = everyone(before).filter(m => !everyone(saved()).some(n => n.id === m.id))
    assert.ok(
      gone.every(m => !isAdded && act.do === 'release' && act.id === m.id),
      `seed ${seed}, round ${round}: ${gone.map(m => m.id)} lost by ${JSON.stringify(act)}`,
    )
    if (!isAdded && act.do === 'release' && (said as any).isDone) {
      tally.released++
      assert.ok(!everyone(saved()).some(m => m.id === act.id), `seed ${seed}, round ${round}: released, and there`)
    }
  }
  t.diagnostic(JSON.stringify(tally))
  return tally
}
const seen = new Set<string>()

for (const [name, seed, rounds, boxed] of [
  ['a small box', 1, 30, 4],
  ['a small box, other games', 2, 30, 4],
  ['a box that is full but for one', 3, 25, MAX_BOX - 1],
] as const)
  test(`${name}: nobody is lost, doubled or back, and what is told is so`, async t => {
    const { caught, released, acts } = await play(t, seed, rounds, boxed)
    assert.ok(caught && released && acts)
  })
