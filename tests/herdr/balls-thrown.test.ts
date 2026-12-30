// Bought balls on several computers of a shared party: which one flies, when it is used up, and what is told of it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import type { Act } from '../../src/game/desk'
import { FREE_BALL, itemById, ITEMS } from '../../src/game/items'
import { emptySave, MAX_BOX, SAVE_VERSION } from '../../src/game/save'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { seeded, world } from './far'
import { STORE } from './opened'

const NOON = new Date(2026, 11, 23, 12).getTime()
const NIGHT = new Date(2026, 11, 23, 22).getTime()
const CATCHES = () => 0
// It breaks free at once, and stays.
const FAILS = () => 0.999
// It breaks free, and runs.
const FLEES = () => {
  let n = 0
  return () => (n++ ? 0 : 0.999)
}

type Bag = Record<string, number>
const ALL = { 'great-ball': 5, 'ultra-ball': 3, 'net-ball': 2, 'dusk-ball': 2, 'timer-ball': 2 }
const ballsIn = (bag: Bag = {}) =>
  Object.fromEntries(Object.entries(bag).filter(([id]) => itemById(id)?.kind === 'ball'))
// What a version from before the balls leaves of a save: it knows no such item, and leaves every other key alone.
const OLD = new Set(ITEMS.filter(i => i.kind !== 'ball').map(i => i.id))
const byOlder = ({ bag, ...save }: any) => {
  const kept = Object.entries((bag ?? {}) as Bag).filter(([id]) => OLD.has(id))
  return { ...save, ...(kept.length ? { bag: Object.fromEntries(kept) } : {}) }
}

/** @param extra of the save the party on `a` starts with. */
async function shared(t: TestContext, extra: object = {}, { at = NOON, seed = 1, ids = ['a', 'b'] } = {}) {
  const random = seeded(seed)
  t.mock.method(Math, 'random', random)
  const w = world(random, at)
  t.mock.method(Date, 'now', w.now)
  const { cores, advance, until } = w
  const save = {
    ...emptySave(),
    version: SAVE_VERSION,
    earned: 40_000,
    party: [member('eevee', { id: 'e', gender: 'male', next: [] })],
    journey: {
      current: 'kanto',
      tickets: ['johto'],
      starters: { kanto: { species: 'charmander' }, johto: { species: 'chikorita' } },
    },
    ...extra,
  }
  cores.put('a', { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save }) })
  const store = () => JSON.parse(cores.get('a').value.store)
  const all = []
  // Somebody has fought on each before: the first time is the fight's test's.
  for (const id of ids) all.push(await w.player(id, new Map([[STORE, JSON.stringify({ fought: true })]])))
  type Player = (typeof all)[number]
  const meets = async (it: Player, name: string) => {
    it.wild(name)
    await until(() => it.glance().wild?.isOut, `${name} is out`)
  }
  // Until one hits: somebody may stand in front.
  const throws = async (it: Player, roll: () => number = CATCHES) => {
    for (let tries = 0; tries < 400 && it.glance().ball !== 'shrink'; tries++) {
      if (!it.glance().ball) await it.click(roll)
      await advance(50)
    }
    assert.equal(it.glance().ball, 'shrink', 'it hits')
  }
  const ends = async (it: Player) => {
    await until(() => !it.glance().ball, 'the throw ends')
    await advance(5000)
  }
  const asked = async <T>(work: Promise<T>): Promise<T> => {
    const end = { isIn: false }
    void work.finally(() => (end.isIn = true))
    await until(() => end.isIn, 'it answers')
    return work
  }
  const bagOf = () => store().save.bag ?? {}
  const caught = () => [...store().save.party, ...(store().save.box ?? [])].filter((m: any) => m.isCaught)
  // As when an older computer changes something: `change` made on what it understands of the save.
  const older = (change: (s: any) => any = s => s) => {
    const { value } = cores.get('a')
    const it = store()
    cores.put('a', { ...value, store: JSON.stringify({ ...it, save: change(byOlder(it.save)) }) })
  }
  return { ...w, all, store, meets, throws, ends, asked, bagOf, caught, older }
}
const countOf = (it: { sign(): any }, id: string) => it.sign()?.rows.find((r: any) => r.id === id).count
// Without the levels, which are another test's.
const news = (it: { toasts: string[] }) => it.toasts.splice(0).map(text => text.replace(/, Lv \d+| \(Lv \d+\)/, ''))

test('a ball that hits is used up, whether it keeps the Pokémon or not; one that misses comes back', async t => {
  const { all, meets, throws, ends, bagOf, caught, advance } = await shared(t, {
    bag: { 'great-ball': 5, 'fire-stone': 1 },
  })
  const [a] = all as any
  a.use('great-ball')
  await meets(a, 'eevee')
  assert.deepEqual([a.sign().next, countOf(a, 'great-ball')], ['great-ball', 5])
  news(a)
  await a.click(CATCHES, false)
  assert.equal(a.glance().thrown, 'great-ball')
  await advance(3000)
  assert.deepEqual(news(a), ['Missed. Your Great Ball came back.'])
  await throws(a, FAILS)
  news(a)
  await ends(a)
  assert.deepEqual([bagOf(), countOf(a, 'great-ball')], [{ 'great-ball': 4, 'fire-stone': 1 }, 4])
  assert.deepEqual(news(a), [], 'the sign has the count')
  await throws(a)
  news(a)
  await ends(a)
  assert.deepEqual([bagOf(), caught().length], [{ 'great-ball': 3, 'fire-stone': 1 }, 1])
  assert.deepEqual(news(a), [`Gotcha! Eevee joined your party.`])
})

test('the free ball flies when the chosen one would do no better, and nothing is used up', async t => {
  const { all, meets, throws, ends, bagOf } = await shared(t, { bag: { 'ultra-ball': 2, 'net-ball': 1 } })
  const [a] = all as any
  a.use('net-ball')
  await meets(a, 'eevee')
  await throws(a, FAILS)
  assert.equal(a.glance().thrown, FREE_BALL)
  await ends(a)
  assert.deepEqual(bagOf(), { 'ultra-ball': 2, 'net-ball': 1 })
})

test('each ball has its own chance: a throw that fails with the free one catches with a better one', async t => {
  // Between the free ball's chance of a wobble on an Eevee and that of the others.
  const LUCK = () => 0.42
  for (const [use, isCaught, at] of [
    [FREE_BALL, false, NIGHT],
    ['great-ball', true, NIGHT],
    ['ultra-ball', true, NIGHT],
    ['net-ball', false, NIGHT],
    ['dusk-ball', false, NOON],
    ['dusk-ball', true, NIGHT],
  ] as const) {
    const { all, meets, throws, ends, caught } = await shared(t, { bag: ALL }, { ids: ['a'], at })
    const [a] = all as any
    a.use(use)
    await meets(a, 'eevee')
    await throws(a, LUCK)
    await ends(a)
    assert.equal(caught().length, isCaught ? 1 : 0, use)
    t.mock.restoreAll()
  }
})

test('the last one: the free ball flies next, and the sign stays to say so until this visitor is gone', async t => {
  for (const [roll, said] of [
    [FAILS, 'Eevee broke free! Last Great Ball used. Poké Ball is next. Click Eevee again.'],
    [FLEES(), 'Eevee ran away. Last Great Ball used. Poké Ball is next.'],
    [CATCHES, `Gotcha! Eevee joined your party. Last Great Ball used. Poké Ball is next.`],
  ] as const) {
    const { all, meets, throws, ends, store } = await shared(t, { bag: { 'great-ball': 1 } })
    const [a] = all as any
    a.use('great-ball')
    await meets(a, 'eevee')
    await throws(a, roll)
    news(a)
    await ends(a)
    assert.deepEqual(news(a), [said])
    assert.deepEqual([store().save.bag, store().balls], [undefined, undefined])
    if (roll === FAILS) assert.deepEqual([a.sign().next, countOf(a, 'great-ball')], [FREE_BALL, 0])
    else assert.equal(a.sign(), null)
    t.mock.restoreAll()
  }
})

test("the count doesn't tell a catch before the ball has shut, and a ball that opened is gone at once", async t => {
  const { all, cores, meets, throws, until, bagOf, advance, ends } = await shared(t, { bag: { 'great-ball': 2 } })
  const [, b] = all as any
  b.use('great-ball')
  await meets(b, 'eevee')
  // A write takes its time.
  let land = () => {}
  cores.beforeSet = () => new Promise(resolve => (land = resolve))
  await throws(b, FAILS)
  await until(() => !b.glance().ball, 'it is out again')
  await advance(500)
  assert.deepEqual([bagOf()['great-ball'], countOf(b, 'great-ball')], [2, 1])
  assert.equal(b.desk().balls.rows.find((r: any) => r.id === 'great-ball').count, 1, 'the Mart says the same')
  assert.equal(
    b
      .desk()
      .shelf()
      .find((i: any) => i.id === 'great-ball').owned,
    1,
  )
  // The next flies at once all the same, and it is the last.
  news(b)
  await throws(b)
  assert.equal(b.glance().thrown, 'great-ball')
  cores.beforeSet = async () => {}
  land()
  while (b.glance().ball !== 'caught') {
    assert.equal(countOf(b, 'great-ball'), 1, `${b.glance().ball}`)
    await advance(50)
  }
  await ends(b)
  await advance(10_000)
  assert.equal(bagOf()['great-ball'], undefined)
  assert.match(news(b).at(-1)!, /^Gotcha! .* Last Great Ball used\. Poké Ball is next\.$/)
})

test('sent to rest while the ball wobbles, the count has it used up, and the catch is told once they are back', async t => {
  const { all, meets, throws, until, asked, bagOf, ends } = await shared(t, { bag: { 'great-ball': 2 } })
  const [a] = all as any
  const owned = () => a.desk().bag.find((i: any) => i.id === 'great-ball').count
  a.use('great-ball')
  await meets(a, 'eevee')
  await throws(a)
  await until(() => bagOf()['great-ball'] === 1, 'it is kept')
  assert.equal(owned(), 2, 'the ball is still shut')
  await asked(a.command('pokemon', 'off'))
  assert.equal(owned(), 1)
  news(a)
  await asked(a.command('pokemon', 'on'))
  await ends(a)
  assert.equal(owned(), 1)
  assert.deepEqual(news(a), ['Gotcha! Eevee joined your party.'])
})

test('two of a kind right after each other: the second is the last, though it is saved first', async t => {
  const { all, meets, throws, until, bagOf, ends } = await shared(t, { bag: { 'great-ball': 2 } })
  const [, b] = all as any
  b.use('great-ball')
  await meets(b, 'eevee')
  await throws(b, FAILS)
  await until(() => !b.glance().ball, 'it is out again')
  await throws(b)
  assert.deepEqual([b.glance().thrown, bagOf()], ['great-ball', { 'great-ball': 2 }], 'none is saved yet')
  news(b)
  await ends(b)
  assert.deepEqual(news(b), [`Gotcha! Eevee joined your party. Last Great Ball used. Poké Ball is next.`])
  assert.deepEqual(bagOf(), {})
})

test('a ball whose write Herdr cut off for good is used up once the game starts again', async t => {
  for (const isIn of [false, true]) {
    const { all, cores, meets, throws, until, bagOf, advance } = await shared(t, { bag: { 'great-ball': 2 } })
    const [, b] = all as any
    b.use('great-ball')
    await meets(b, 'eevee')
    await throws(b, FAILS)
    let isAsked = false
    const { put } = cores
    cores.beforeSet = (_, value) => {
      isAsked = true
      if (isIn) put('a', value)
      return new Promise(() => {})
    }
    await until(() => isAsked, 'it is being written')
    cores.beforeSet = async () => {}
    b.again()
    await advance(20_000)
    assert.deepEqual([bagOf(), countOf(b, 'great-ball')], [{ 'great-ball': 1 }, 1])
    t.mock.restoreAll()
  }
})

test('a ball that opens while the line is down already is used up, once, when it is back', async t => {
  const { all, cores, meets, throws, until, bagOf, advance } = await shared(t, { bag: { 'great-ball': 2 } })
  const [, b] = all as any
  b.use('great-ball')
  await meets(b, 'eevee')
  cores.isDown = true
  // What was read last is good for 5 s.
  await advance(5500)
  await throws(b, FAILS)
  await until(() => !b.glance().ball, 'it has opened')
  await advance(5000)
  assert.deepEqual([bagOf(), countOf(b, 'great-ball')], [{ 'great-ball': 2 }, 1])
  cores.isDown = false
  await advance(20_000)
  assert.deepEqual([bagOf(), countOf(b, 'great-ball')], [{ 'great-ball': 1 }, 1])
})

test('two computers throw the last one: both fly, both catches stay, and each is told who had it', async t => {
  const { all, meets, throws, ends, bagOf, caught, until } = await shared(t, { bag: { 'ultra-ball': 1 } }, {})
  const [a, b] = all as any
  for (const it of [a, b]) (it.use('ultra-ball'), await meets(it, 'eevee'))
  await throws(a)
  await throws(b)
  assert.deepEqual([a.glance().thrown, b.glance().thrown], ['ultra-ball', 'ultra-ball'])
  await ends(a)
  await until(() => !b.glance().ball, 'the other ends')
  assert.deepEqual([bagOf(), caught().length], [{}, 2])
  const who = [a, b].map(it => / (Last|Your other computer used the last) Ultra Ball/.exec(news(it).at(-1)!)?.[1])
  assert.deepEqual(who.sort(), ['Last', 'Your other computer used the last'])
})

for (const roll of [CATCHES, FAILS])
  for (const drop of ['before', 'after'] as const)
    test(`the answer is lost ${drop} the write lands, ${roll === CATCHES ? 'caught' : 'broken free'}: one ball, once`, async t => {
      const { all, cores, meets, throws, until, bagOf, caught, advance } = await shared(t, { bag: { 'great-ball': 3 } })
      const [, b] = all as any
      b.use('great-ball')
      await meets(b, 'eevee')
      await advance(3000)
      cores.dropNext = drop
      cores.whenDropped = () => void (cores.isDown = true)
      await throws(b, roll)
      await until(() => cores.isDown, 'the line goes')
      await advance(50_000)
      cores.isDown = false
      await until(() => !b.glance().ball && bagOf()['great-ball'] === 2, 'it is taken')
      await advance(60_000)
      assert.deepEqual([bagOf(), caught().length], [{ 'great-ball': 2 }, roll === CATCHES ? 1 : 0])
      if (b.sign()) assert.equal(countOf(b, 'great-ball'), 2)
    })

test('closed in mid-throw, no ball is used up; started again in it, one is', async t => {
  const { all, meets, throws, player, bagOf, caught, advance, until, cores } = await shared(t, {
    bag: { 'great-ball': 3 },
  })
  const [a, b] = all as any
  b.use('great-ball')
  await meets(b, 'eevee')
  await throws(b)
  b.close()
  await advance(30_000)
  assert.deepEqual([bagOf(), caught().length], [{ 'great-ball': 3 }, 0])
  const again: any = await player('b', b.files)
  assert.equal(again.desk().balls.inUse, 'great-ball')
  for (const [roll, left, n] of [
    [CATCHES, 2, 1],
    [FAILS, 1, 1],
  ] as const) {
    await meets(again, 'eevee')
    let land = () => {}
    cores.beforeSet = () => new Promise(resolve => (land = resolve))
    await throws(again, roll)
    await advance(3000)
    again.again()
    await advance(3000)
    cores.beforeSet = async () => {}
    land()
    await until(() => !again.glance().ball, 'it ends')
    await advance(20_000)
    assert.deepEqual([bagOf(), caught().length], [{ 'great-ball': left }, n])
  }
  assert.equal(a.desk().balls.rows[1].count, 1)
})

test('one that is not kept, for want of room or as the party sailed away, uses up no ball', async t => {
  const box = Array.from({ length: MAX_BOX }, (_, i) => member('eevee', { id: `pc${i}`, gender: 'male', next: [] }))
  const party = ['p', 'q'].map(id => member('eevee', { id, gender: 'male', next: [] }))
  const bag = { 'timer-ball': 1, 'great-ball': 3 }
  const { all, meets, throws, ends, bagOf, asked, until, advance } = await shared(t, { bag, party, box })
  const [a, b] = all as any
  b.use('great-ball')
  await meets(b, 'eevee')
  await throws(b)
  assert.match(await asked(a.command('pokemon', 'add caterpie')), /Caterpie/)
  news(b)
  await ends(b)
  assert.match(news(b)[0]!, /No room: /)
  assert.deepEqual([bagOf(), countOf(b, 'great-ball')], [bag, 3])
  const [free, , , , , timer] = b.sign().rows
  assert.equal(timer.chance, free.chance, 'nor did it break free, for the Timer Ball')

  // One of the region comes by itself, and the party sails off under the ball: told by the other computer as the catch is
  // written, or from this one.
  await asked(a.act({ do: 'release', id: 'pc0', as: 'eevee|regular', name: 'Eevee', place: 'box' }))
  await advance(30_000)
  await until(() => !b.glance().wild, 'it goes')
  for (const [roll, captain] of [
    [CATCHES, a],
    [FAILS, b],
  ]) {
    await until(() => !b.glance().wild, 'nobody is there')
    b.wild('')
    await until(() => b.glance().wild?.isOut, 'one is out')
    await throws(b, roll)
    news(b)
    const to = b.desk().regions.find((r: any) => r.isHere).id === 'kanto' ? 'johto' : 'kanto'
    assert.ok((await asked<any>(captain.act({ do: 'sail', to }))).isDone)
    await ends(b)
    await until(() => !b.glance().wild, 'it ran off')
    assert.match(news(b).join(' '), / ran off: you're in /)
    assert.deepEqual(bagOf(), bag)
  }
})

test('one that breaks free as the other computer sails away runs off, whichever change tells of it first', async t => {
  const { all, asked, throws, until, advance } = await shared(t, { bag: { 'great-ball': 40 } })
  const [a, b] = all as any
  b.use('great-ball')
  for (let ms = 0; ms <= 900; ms += 100) {
    b.wild('')
    await until(() => b.glance().wild?.isOut, 'one is out')
    await throws(b, FAILS)
    await until(() => b.glance().ball === 'burst', 'it breaks free')
    const to = b.desk().regions.find((r: any) => r.isHere).id === 'kanto' ? 'johto' : 'kanto'
    await advance(ms)
    assert.ok((await asked<any>(a.act({ do: 'sail', to }))).isDone)
    await until(() => / ran off: you're in /.test(b.toasts.at(-1) ?? ''), `it is told, sailed ${ms} ms after`)
    await until(() => !b.glance().wild, 'it is gone')
    await advance(20_000)
  }
})

test('an older computer that changes something, as guest or as host, takes no ball away', async t => {
  const { all, asked, older, store, bagOf, advance, meets, throws, ends, player } = await shared(t)
  const [a, b] = all as any
  assert.ok((await asked<any>(b.act({ do: 'buy', id: 'great-ball', qty: 2 }))).isDone)
  assert.deepEqual(bagOf(), { 'great-ball': 2 })
  const { spent } = store().save
  // It buys a stone with what it finds.
  older(s => ({ ...s, spent: s.spent + 3000, bag: { ...s.bag, 'fire-stone': 1 } }))
  assert.deepEqual(bagOf(), { 'fire-stone': 1 }, 'an older version keeps none')
  await advance(20_000)
  for (const it of [a, b, (await player('c')) as any]) {
    assert.equal(it.desk().balls.rows[1].count, 2)
    assert.equal(it.desk().money, 43_000 - spent - 3000)
  }
  // The next write has them again.
  b.use('great-ball')
  for (const left of [1, 0]) {
    older()
    await meets(b, 'eevee')
    await throws(b, FAILS)
    assert.equal(b.glance().thrown, 'great-ball')
    await ends(b)
    assert.deepEqual(bagOf(), { 'fire-stone': 1, ...(left ? { 'great-ball': left } : {}) })
    b.wild('')
    await advance(100_000)
  }
  // The last one is used: none comes back.
  older()
  await advance(20_000)
  assert.equal(a.desk().balls.rows[1].count, 0)
})

test('started over, there is no ball of the old game, on whichever computer it was', async t => {
  for (const isOlder of [false, true]) {
    const { all, asked, older, store, advance } = await shared(t)
    const [a, b] = all as any
    await asked(b.act({ do: 'buy', id: 'great-ball', qty: 2 }))
    if (isOlder)
      older(({ journey, size }) => ({ party: [], dex: {}, recent: [], size, journey, version: SAVE_VERSION }))
    else for (const answer of ['', ' yes']) await asked(a.command('pokemon', `restart${answer}`))
    await advance(20_000)
    assert.deepEqual([store().save.party.length, store().save.spent], [0, undefined])
    for (const it of [a, b]) assert.equal(it.desk().balls.rows[1].count, 0)
    await asked(b.act({ do: 'buy', id: 'fire-stone', qty: 1 }))
    assert.deepEqual([store().save.bag, store().balls], [isOlder ? { 'fire-stone': 1 } : store().save.bag, undefined])
    t.mock.restoreAll()
  }
})

test('the message of a visitor names the ball that flies, and why it is that one', async t => {
  const said = 'Click it to throw a'
  for (const [name, bag, use, more, at] of [
    ['eevee', {}, 'great-ball', ' ball.'],
    ['eevee', { 'fire-stone': 1 }, 'great-ball', ' ball.'],
    ['eevee', { 'great-ball': 5 }, 'great-ball', ' Great Ball.'],
    ['eevee', { 'ultra-ball': 5 }, 'ultra-ball', 'n Ultra Ball.'],
    ['eevee', { 'ultra-ball': 5 }, 'great-ball', ' Poké Ball.'],
    ['eevee', ALL, 'net-ball', ' Poké Ball. Net Ball waits for Bug and Water types.'],
    ['eevee', ALL, 'dusk-ball', ' Poké Ball. Dusk Ball waits for 5 pm.'],
    ['eevee', ALL, 'timer-ball', ' Poké Ball. Timer Ball waits until the Pokémon breaks free once.'],
    ['eevee', ALL, 'great-ball', ' Great Ball. Dusk Ball is better.', NIGHT],
    ['eevee', ALL, 'dusk-ball', ' Dusk Ball.', NIGHT],
    ['vaporeon', ALL, 'net-ball', ' Net Ball.'],
    ['vaporeon', ALL, 'dusk-ball', ' Dusk Ball. Net Ball is better.', NIGHT],
    ['caterpie', ALL, 'net-ball', ' Net Ball.'],
    ['caterpie', ALL, FREE_BALL, ' Poké Ball. Net Ball is better.', NIGHT],
  ] as [string, Bag, string, string, number?][]) {
    const { all, meets } = await shared(t, { bag }, { ids: ['a'], at: at ?? NOON })
    const [a] = all as any
    a.use(use)
    news(a)
    await meets(a, name)
    assert.deepEqual(news(a), [`Wild ${a.glance().wild.name}! ${said}${more}`])
    const { next } = a.sign() ?? { next: FREE_BALL }
    if (Object.keys(ballsIn(bag)).length) assert.ok(more.includes(itemById(next)?.name ?? 'Poké Ball'), 'as the sign')
    t.mock.restoreAll()
  }
})

test('the Timer Ball waits for the first break-out, then flies, better each time', async t => {
  const { all, meets, throws, ends, bagOf, until, advance } = await shared(
    t,
    { bag: { 'timer-ball': 5 } },
    { ids: ['a'] },
  )
  const [a] = all as any
  a.use('timer-ball')
  await meets(a, 'eevee')
  const chance = () => Math.round((a.sign().rows[5].chance / a.sign().rows[0].chance) * 10) / 10
  const seen = []
  for (let n = 0; n < 4; n++) {
    seen.push([a.sign().next, chance(), bagOf()['timer-ball']])
    news(a)
    await throws(a, FAILS)
    await until(() => !a.glance().ball, 'it is out')
    await advance(1000)
    assert.deepEqual(
      news(a).filter(text => !text.startsWith('Missed')),
      n ? [] : ['Eevee broke free! Timer Ball is next. Click Eevee again.'],
    )
  }
  assert.deepEqual(seen, [
    [FREE_BALL, 1, 5],
    ['timer-ball', 2, 5],
    ['timer-ball', 3, 4],
    ['timer-ball', 4, 3],
  ])
  // The next one has not broken free yet.
  await throws(a)
  await ends(a)
  await meets(a, 'eevee')
  assert.deepEqual([a.sign().next, chance()], [FREE_BALL, 1])
  await throws(a)
  await ends(a)
  await meets(a, 'pikachu')
  await throws(a, FAILS)
  await until(() => !a.glance().ball, 'it is out')
  assert.ok(news(a).includes('Pikachu broke free! Timer Ball is next. Click Pikachu again.'))
})

test('buying a ball is choosing it, here alone, and the answer says how it stands', async t => {
  const { all, asked, bagOf, store, meets } = await shared(t)
  const [a, b] = all as any
  const buy = (id: string, qty: number) => asked<any>(b.act({ do: 'buy', id, qty }))
  assert.deepEqual(await buy('great-ball', 10), {
    text: 'You bought 10 Great Balls. They are in use now.',
    isDone: true,
  })
  assert.equal((await buy('ultra-ball', 1)).text, 'You bought an Ultra Ball. It is in use now.')
  assert.equal((await buy('net-ball', 1)).text, 'You bought a Net Ball. It waits for Bug and Water types.')
  assert.equal((await buy('dusk-ball', 2)).text, 'You bought 2 Dusk Balls. They wait for 5 pm.')
  assert.equal((await buy('fire-stone', 1)).text, 'Bought a Fire Stone!')
  assert.equal(b.desk().balls.inUse, 'dusk-ball')
  assert.equal(a.desk().balls.inUse, FREE_BALL)
  assert.deepEqual(ballsIn(bagOf()), { 'great-ball': 10, 'ultra-ball': 1, 'net-ball': 1, 'dusk-ball': 2 })
  assert.equal(store().save.spent, 3000 + 600 + 1000 + 2000 + 3000)
  assert.equal(
    await asked(b.command('pokemon', 'buy 2 net ball')),
    'You bought 2 Net Balls. They wait for Bug and Water types. ₽31,400 left.',
  )
  // What isn't bought isn't chosen.
  assert.match((await buy('ultra-ball', 900)).text, /^Not enough ₽/)
  assert.equal(b.desk().balls.inUse, 'net-ball')
  await meets(b, 'vaporeon')
  assert.equal((await buy('net-ball', 1)).text, 'You bought a Net Ball. It is in use now.')
})

test('of two balls chosen one right after the other the second is in use, and is kept', async t => {
  const { all, advance, player } = await shared(t, { bag: ALL })
  const [a, b] = all as any
  for (const it of [a, b]) {
    news(it)
    for (const id of ['great-ball', 'net-ball', 'ultra-ball']) it.use(id)
    await advance(5000)
    assert.equal(it.desk().balls.inUse, 'ultra-ball')
    assert.deepEqual(news(it), ['Great Ball is in use.', 'Net Ball is in use.', 'Ultra Ball is in use.'])
    it.close()
    const again: any = await player(it === a ? 'a' : 'b', it.files)
    assert.equal(again.desk().balls.inUse, 'ultra-ball')
  }
})

test('a ball is not given to a Pokémon, nor offered for it', async t => {
  const { all, asked, bagOf } = await shared(t, { bag: { 'great-ball': 5 } }, { ids: ['a'] })
  const [a] = all as any
  assert.equal(
    await asked(a.command('pokemon', 'give great ball eevee')),
    "You can't give a Great Ball: it's thrown at a wild Pokémon.",
  )
  assert.equal((await asked<any>(a.act({ do: 'give', id: 'e', item: 'great-ball' }))).isDone, false)
  assert.deepEqual(bagOf(), { 'great-ball': 5 })
})

// Two computers buy, choose, throw and sail, close and start again, over a line that drops; an older one writes in
// between. Judged on every save that lands.
async function play(t: TestContext, seed: number, rounds: number) {
  const { all, cores, line, store, older, asked, until, advance, player } = await shared(
    t,
    { earned: 900_000 },
    { seed },
  )
  const random = seeded(seed * 1000)
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)]!
  const KINDS = Object.keys(ALL)
  const players = all as any[]
  // As every new version reads it.
  const standing = () => {
    const { save, balls } = store()
    return {
      balls: { ...balls?.bag, ...ballsIn(save.bag) } as Bag,
      spent: save.spent ?? 0,
      acts: save.acts ?? [],
      save,
    }
  }
  const tally = { bought: 0, used: 0, thrown: 0, free: 0, closed: 0, shared: 0, older: 0, again: 0, sailed: 0 }
  const wrong: string[] = []
  let last = standing()
  const { put } = cores
  cores.put = (id, value) => {
    put(id, value)
    const it = standing()
    const moved = KINDS.map(k => [k, (it.balls[k] ?? 0) - (last.balls[k] ?? 0)] as const).filter(([, n]) => n)
    const paid = it.spent - last.spent
    const news = it.acts.filter((a: string) => !last.acts.includes(a)).length
    if (moved.length > 1) wrong.push(`two kinds at once: ${moved}`)
    for (const [k, n] of moved)
      if (n > 0) {
        if (paid !== n * itemById(k)!.price) wrong.push(`${n} ${k} for ₽${paid}`)
        tally.bought += n
      } else if (n < -1 || paid || news !== 1) wrong.push(`${n} ${k}, ₽${paid}, ${news} acts`)
      else tally.used++
    if (paid < 0 || (paid && !moved.length)) wrong.push(`₽${paid} for nothing`)
    last = it
  }

  let charged = 0
  for (const id of KINDS) {
    await asked(pick(players).act({ do: 'buy', id, qty: 1 }))
    charged += itemById(id)!.price
  }
  for (let round = 0; round < rounds; round++) {
    const at = Math.floor(random() * 2)
    let me = players[at]
    const other = players[1 - at]
    const kind = pick(KINDS)
    if (random() < 0.5) {
      const qty = 1 + Math.floor(random() * 2)
      const id = `buy-${seed}-${round}`
      Object.assign(line, pick([{ drops: 0 }, { drops: 0.5, cutMs: 0 }, { drops: 1, cutMs: 45_000 }]))
      const answer = await asked<any>(pick(players).act({ do: 'buy', id: kind, qty }, id))
      Object.assign(line, { drops: 0, cutMs: 0 })
      await advance(60_000)
      const isMade = answer.isUnsure ? await asked(me.settle(id)) : answer.isDone
      if (isMade) charged += qty * itemById(kind)!.price
    }
    me.wild(pick(['eevee', 'vaporeon', 'raichu', 'caterpie', '']))
    if (random() < 0.5) other.wild('vaporeon')
    await advance(7000)
    if (!me.glance().wild) continue
    // One of those that would help, mostly the same on both.
    const good = (me.sign()?.rows ?? []).filter((b: any) => b.count && !b.off).map((b: any) => b.id)
    const choice = pick([...good, ...good, kind])
    for (const it of players) it.use(choice)
    if (random() < 0.3) (older(), tally.older++)
    Object.assign(line, pick([{ drops: 0 }, { drops: 0 }, { drops: 0.5, cutMs: 0 }, { drops: 1, cutMs: 45_000 }]))
    const throwers = other.glance().wild && random() < 0.6 ? [me, other] : [me]
    // Then a write can fail for sure, and the ball is kept.
    const isCut = line.drops === 1
    const thrown = new Map<any, string>()
    const stock = standing().balls
    const was = { ...tally }
    for (const it of throwers) {
      it.toasts.length = 0
      const roll = pick([CATCHES, FAILS, FAILS, FLEES()])
      if (random() < 0.2) (await it.click(roll, false), await advance(1500))
      for (let tries = 0; tries < 200 && it.glance().wild && it.glance().ball !== 'shrink'; tries++) {
        const { next } = it.sign() ?? { next: FREE_BALL }
        if (!it.glance().ball) {
          await it.click(roll)
          if (it.glance().thrown && it.glance().thrown !== next) wrong.push(`${it.glance().thrown} flew, not ${next}`)
        }
        await advance(50)
      }
      if (it.glance().ball === 'shrink') thrown.set(it, it.glance().thrown)
    }
    await advance(random() * 3000)
    // What is told once a throw is over is of what came after it: that the other sailed, say.
    const told = new Map(throwers.filter(it => !it.glance().ball).map(it => [it, it.toasts.length]))
    if (random() < 0.3) (older(), tally.older++)
    if (random() < 0.15) {
      const to = store().save.journey.current === 'kanto' ? 'johto' : 'kanto'
      void other.act({ do: 'sail', to }).then((it: any) => it.isDone && tally.sailed++)
    }
    if (random() < 0.2) (me.again(), tally.again++)
    else if (random() < 0.1) {
      me.close()
      // What became of its throw nobody tells any more.
      if ((thrown.get(me) ?? FREE_BALL) !== FREE_BALL) tally.closed++
      thrown.delete(me)
      Object.assign(line, { drops: 0, cutMs: 0 })
      await advance(60_000)
      players[at] = me = (await player(at ? 'b' : 'a', me.files)) as any
    }
    await advance(random() * 30_000)
    Object.assign(line, { drops: 0, cutMs: 0 })
    for (const it of players) await until(() => !it.glance().ball, `seed ${seed}, round ${round}: it ends`)
    await advance(60_000)
    for (const [it, ball] of thrown) {
      const isOff = it.toasts
        .slice(0, told.get(it))
        .some((x: string) => /couldn't be kept| ran off: |No room: /.test(x))
      if (ball === FREE_BALL) tally.free++
      else if (!isOff) tally.thrown++
    }
    const [first, second] = thrown.values()
    if (first === second && stock[first!] === 1) tally.shared++
    // Each that hit was used up once, but for a last one that two threw.
    const [used, hits, shut, twice] = (['used', 'thrown', 'closed', 'shared'] as const).map(k => tally[k] - was[k])
    assert.ok(
      (isCut || used! >= hits! - twice!) && used! <= hits! + shut!,
      `seed ${seed}, round ${round}: ${used} used, ${hits} hit`,
    )
    assert.deepEqual(wrong, [], `seed ${seed}, round ${round}`)
    // Everyone shows what there is.
    const { balls } = standing()
    for (const it of players)
      for (const row of it.desk().balls.rows.slice(1))
        assert.equal(row.count, balls[row.id] ?? 0, `seed ${seed}, round ${round}: ${row.id} as shown`)
  }
  const left = Object.values(standing().balls).reduce((sum, n) => sum + n, 0)
  t.diagnostic(JSON.stringify({ ...tally, left }))
  assert.equal(tally.bought, tally.used + left, 'bought = used + left')
  assert.equal(standing().spent, charged, 'paid = charged')
  return tally
}

for (const seed of [1, 2, 3])
  test(`long games ${seed}: what was bought was used or is left, and what was paid is what the Mart charged`, async t => {
    assert.ok((await play(t, seed, 25)).used)
  })

test('a catch and a purchase cut off for good are not left hanging once the game starts again', async t => {
  const { all, cores, asked, meets, throws, until, caught, advance, store } = await shared(t)
  const [, b] = all as any
  const hang = async (act: () => unknown) => {
    let isAsked = false
    cores.beforeSet = () => ((isAsked = true), new Promise(() => {}))
    await act()
    await until(() => isAsked, 'it is being written')
    cores.beforeSet = async () => {}
    b.again()
    await advance(20_000)
  }
  await meets(b, 'eevee')
  await hang(() => throws(b, CATCHES))
  assert.equal(caught().length, 1, 'the catch is kept')
  await hang(() => void b.act({ do: 'buy', id: 'great-ball', qty: 1 }))
  assert.ok((await asked<any>(b.act({ do: 'buy', id: 'fire-stone', qty: 1 }))).isDone)
  assert.equal(store().save.bag['fire-stone'], 1)
})
