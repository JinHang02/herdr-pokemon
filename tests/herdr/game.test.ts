import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { mock, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import type { Seen } from '../../src/herdr/feed'
import { piecesOf } from '../../src/herdr/grid'
import { xpForLevel } from '../../src/game/save'
import { runsOf } from '../../src/herdr/strip'
import { ART, member } from '../game/world'
import { createCores } from './core'
import { away, CLAUDE, claude, copies, open, save, STORE, stored } from './opened'
import { pictureOf } from './scenes'

test('the party comes over, is drawn, and a click on it opens its menu on the screen', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  const red = () => {
    const drawn = view()
    return drawn?.kind === 'pixels' ? pictureOf(drawn.scene).pixels.indexOf(0xff0000) : -1
  }
  await until(() => red() >= 0)
  assert.equal(stored(box.files).imported, true)
  const drawn = view()
  assert.deepEqual(drawn?.kind === 'pixels' && drawn.pills.map(p => p.element), ['region', 'shop'])
  const at = red()
  game.input('strip', { x: (at % 200) + 0.5, y: Math.floor(at / 200) + 0.5 })
  // Open before anything shows the screen, it waits for one.
  await until(() => (game.state() as { menu: string }).menu)
  await sleep(200)
  assert.equal(game.view('screen', 100, 24), null)
  await until(() => game.state().screen === 'menu')
  const menu = game.view('screen', 100, 24)
  assert.ok(menu?.kind === 'cells' && menu.lines.flat().some(([text]) => text.includes('SUMMARY')), 'its rows')
  game.input('screen', { key: 'x' })
  await until(() => game.state().screen === null)
  game.input('strip', { press: 'shop' })
  await until(() => game.state().screen === 'mart')
  const mart = game.view('screen', 100, 24)
  const close = mart?.kind === 'cells' && mart.hits.find(h => h.act === 'close')
  assert.ok(close)
  game.input('screen', { type: 'down', button: 'left', x: close.x0, y: close.y })
  await until(() => game.state().screen === null)
})

test('the first partner put off, the empty strip says so and a click on it asks again; with a party it says nothing', async t => {
  const journey = { current: 'kanto', tickets: [], starters: { kanto: 'due' } }
  const of = (party: object[]) => ({ [STORE]: JSON.stringify({ save: { ...save, party, journey }, imported: true }) })
  const { game, copy, until, view } = await open(of([]))
  t.after(copy())
  const isDue = () => {
    const drawn = view()
    return drawn?.kind === 'pixels' && drawn.isDue
  }
  const asks = (is: boolean) =>
    until(() => (view(), game.view('screen', 100, 24), (game.state().screen === 'dialog') === is))
  await asks(true)
  await until(() => view() && !isDue())
  game.close()
  await asks(false)
  await until(isDue)
  game.input('strip', { x: 100, y: 10 })
  await asks(true)
  await until(() => !isDue())

  const other = await open(of([member('eevee')]))
  t.after(other.copy())
  await other.until(() => other.view() && other.game.state().screen === null)
  const drawn = other.view()
  assert.equal(drawn?.kind === 'pixels' && drawn.isDue, false)
})

test('one without a sprite, from a newer version, leaves the others in the strip, and is told of once', async t => {
  const party = [member('pecharunt'), member('eevee')]
  const { game, box, copy, until, view } = await open({
    [STORE]: JSON.stringify({ save: { ...save, party }, imported: true }),
  })
  box.isGone = url => url.includes('pecharunt')
  t.after(copy())
  await until(() => view() && (game.state() as { walkers: number }).walkers === 1)
  // A click on the one that walks is for it, not for the first of the party.
  game.view('screen', 100, 24)
  const { pixels } = pictureOf((view() as any).scene)
  const at = pixels.indexOf(0xff0000)
  await game.input('strip', { x: (at % 200) + 0.5, y: Math.floor(at / 200) + 0.5 })
  await until(() => (game.state() as { menu: string }).menu === party[1]!.id)
  const [gone, eevee] = (game.state() as { party: { x?: number }[] }).party
  assert.ok(gone!.x === undefined && Number.isFinite(eevee!.x))
  await until(() => box.toasts.includes('Pokémon: no sprite for pecharunt'))
  await sleep(500)
  assert.equal(box.toasts.filter(text => text.includes('no sprite')).length, 1)
})

// Its `party` as the state has it: a place in the strip for each that is drawn.
const walking = (game: { state(): unknown }) =>
  (game.state() as { party: { id: string; x?: number }[] }).party.filter(m => Number.isFinite(m.x)).map(m => m.id)

for (const [what, download, again] of [
  ['never answers', () => new Promise<void>(() => {}), 24_000],
  ['fails', async () => Promise.reject(new Error("gitlab.com doesn't answer")), 10_000],
  ['answers late', () => sleep(1500), 0],
] as const) {
  for (const kinds of [['mew'], ['mew', 'abra'], ['mew', 'abra', 'kakuna']])
    test(`a sprite that ${what} leaves out only its own, ${kinds.length} of three`, async t => {
      const ids = ['mew', 'abra', 'kakuna']
      const party = ids.map(id => member(id, { id }))
      const { game, box, copy, until, view } = await open({ [STORE]: JSON.stringify({ save: { ...save, party } }) })
      let asked = 0
      box.download = url => (kinds.some(kind => url.endsWith(`regular/${kind}`)) ? (asked++, download()) : null)
      const late = () => Date.now() - since
      const since = Date.now()
      t.after(copy())
      const there = ids.filter(id => !kinds.includes(id))
      await until(() => view() && walking(game).length === there.length)
      assert.ok(late() < 1000, `the others wait ${late()} ms`)
      assert.deepEqual(walking(game), there)
      // The game goes on without them.
      const { ticks } = game.state() as { ticks: number }
      await until(() => (game.state() as { ticks: number }).ticks > ticks)
      if (again) {
        await until(() => asked >= kinds.length)
        assert.deepEqual(walking(game), there)
        // Its time runs out, and the next look at the save asks again: once more each, not at every look.
        for (let gone = 0; gone < again + 10_000; gone += 1000) (await sleep(60), (box.later += 1000))
        await until(() => asked >= 2 * kinds.length)
        assert.ok(asked <= 4 * kinds.length, `asked ${asked} times`)
        const told = box.toasts.filter(text => text.startsWith('Pokémon: '))
        assert.deepEqual(told, ["Pokémon: gitlab.com doesn't answer. Missing pictures come by themselves."])
        assert.deepEqual(walking(game), there)
        box.download = () => null
        for (let gone = 0; gone < again + 12_000; gone += 1000) (await sleep(60), (box.later += 1000))
      }
      await until(() => walking(game).length === 3)
      assert.deepEqual(walking(game), ids, 'in the order of the party')
    })

  test(`a visitor whose sprite ${what} is told of only once it is there, and one of the party without its own waits for nobody`, async t => {
    const party = [member('pikachu', { id: 'pikachu' }), member('mew', { id: 'mew' })]
    const { game, box, copy, until, view } = await open({ [STORE]: JSON.stringify({ save: { ...save, party } }) })
    box.download = url => (/(mew|vaporeon)$/.test(url) ? download() : null)
    t.after(copy())
    await until(() => view() && walking(game).length)
    const wild = () => (game.state() as { wild: { name: string } | null }).wild?.name
    const isTold = () => box.toasts.some(text => /A wild Vaporeon, Lv \d+!/.test(text))
    const asked = game.command('pokemon-play', 'wild vaporeon')
    await sleep(500)
    assert.deepEqual([wild(), isTold(), walking(game)], [undefined, false, ['pikachu']])
    if (again) {
      for (let gone = 0; gone < 22_000; gone += 1000) (await sleep(60), (box.later += 1000))
      await asked
      assert.deepEqual([wild(), isTold(), walking(game)], [undefined, false, ['pikachu']])
      box.download = url => (url.endsWith('regular/mew') ? download() : null)
      void game.command('pokemon-play', 'wild vaporeon')
    }
    await until(() => wild() === 'Vaporeon' && isTold())
  })
}

test('one that is ready to evolve is told to be clicked in the strip only if it is there', async t => {
  const next = [{ species: 'charmeleon', form: 'regular', way: { kind: 'level' as const, level: 16 } }]
  const party = ['a', 'b'].map((id, i) =>
    member(i ? 'charmander' : 'mew', { id, xp: xpForLevel(60), next, gender: 'male', nickname: i ? 'Here' : 'Gone' }),
  )
  const { game, box, copy, until, view } = await open({ [STORE]: JSON.stringify({ save: { ...save, party } }) })
  box.download = url => (url.endsWith('regular/mew') ? new Promise(() => {}) : null)
  t.after(copy())
  await until(() => view() && walking(game).length)
  for (let gone = 0; gone < 8000; gone += 1000) (await sleep(60), (box.later += 1000))
  await until(() => box.toasts.length >= 2)
  assert.deepEqual(box.toasts.slice(0, 2), [
    'Gone is ready to evolve!',
    'Here is ready to evolve! Click it in the strip, then EVOLVE.',
  ])
})

test('a full PC Box is not worked out anew for each picture of an open menu', async t => {
  const box = Array.from({ length: 960 }, (_, i) => member('eevee', { id: `pc${i}` }))
  const { game, copy, until, view } = await open({
    [STORE]: JSON.stringify({ save: { ...save, box }, imported: true }),
  })
  t.after(copy())
  await until(view)
  const at = pictureOf((view() as any).scene).pixels.indexOf(0xff0000)
  game.view('screen', 100, 24)
  await game.input('strip', { x: (at % 200) + 0.5, y: Math.floor(at / 200) + 0.5 })
  await until(() => game.state().screen === 'menu')
  await sleep(500)
  // Each member's XP and time are looked up by its id.
  const { mock: asked } = t.mock.method(Object, 'hasOwn')
  await sleep(1000)
  assert.ok(asked.callCount() < 4 * 960, `${asked.callCount()} looks in a second`)
  assert.equal(game.state().screen, 'menu')
})

test('every copy of the mod starts the game, and there is one', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  const { lists } = box
  t.after(copy())
  t.after(copy())
  await until(() => view())
  assert.equal(box.lists, lists + 1, 'the party is brought over once')
  assert.equal(box.toasts.length, 1)
  const ticks = () => (game.state() as { ticks: number }).ticks
  await until(ticks)
  const at = ticks()
  await sleep(1000)
  assert.ok(ticks() - at <= 21, `${ticks() - at} ticks in a second`)
})

test('the party walks on under an open Mart', async t => {
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  game.view('screen', 100, 24)
  game.input('strip', { press: 'shop' })
  await until(() => game.state().screen === 'mart')
  const seen = game.changes('strip')
  await until(() => (view(), game.changes('strip') > seen + 5))
})

test('a toast says where in Herdr to type what the game asks for, and the box keeps its own words', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  const answer = await game.command('pokemon', 'nickname')
  assert.match(answer, /\/pokemon nickname <pokémon> <name>/)
  game.toast(answer)
  assert.match(box.toasts.at(-1)!, /^Whose\? Pokemon… › nickname /)
})

test('a scene is ready to draw before it is shown: Herdr stops a render that has more to work out', async t => {
  const { copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  const drawn = view()
  assert.ok(drawn?.kind === 'pixels')
  for (const { img } of drawn.scene.layers) {
    Object.defineProperty(img, 'pixels', { get: () => assert.fail('worked out in the render') })
    assert.ok(runsOf(img))
  }
})

test("a screen's lines are cut up before it is shown, too", async t => {
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  game.view('screen', 100, 24)
  game.input('strip', { press: 'shop' })
  await until(() => game.view('screen', 100, 24))
  const drawn = game.view('screen', 100, 24)
  assert.ok(drawn?.kind === 'cells')
  for (const line of drawn.lines) {
    // Nothing to cut any more: what is there was cut before.
    line.length = 0
    assert.ok(piecesOf(line).length, 'cut up in the render')
  }
})

test('a failed import starts nothing: Try again brings the party over once it can be read', async t => {
  const { game, box, copy, until, view } = await open(claude('{"save":'))
  t.after(copy())
  await until(() => game.trouble())
  assert.match(game.trouble()!.text, /damaged/)
  assert.equal(view(), null)
  assert.deepEqual(Object.keys(box.files), [CLAUDE])
  box.files[CLAUDE] = JSON.stringify({ save })
  // Pressed twice before the view shows that the first one counted.
  const before = box.lists
  game.tryAgain()
  game.tryAgain()
  await until(() => view())
  assert.equal(box.lists, before + 1)
  assert.equal(game.trouble(), null)
  assert.equal(stored(box.files).save.party.length, 2)
})

test('a damaged save that a full disk keeps from being put right is told as that, and Try again brings the last good one', async t => {
  const { game, box, copy, until, view } = await open({
    [STORE]: '{"save":',
    [`${STORE}.last`]: JSON.stringify({ save, imported: true }),
  })
  box.full = true
  t.after(copy())
  await until(() => game.trouble())
  assert.equal(game.trouble()!.text, "Couldn't load your party: No space left on device")
  box.full = false
  game.tryAgain()
  await until(() => view())
  assert.deepEqual([game.trouble(), stored(box.files).save.party.length], [null, 2])
})

test('Start new asks, however often it is pressed; only the yes starts, says so when refused, and stays chosen', async t => {
  const { game, box, copy, until } = await open(claude('{"save":'))
  t.after(copy())
  await until(() => game.trouble())
  await game.confirmNew()
  assert.equal(game.trouble()!.isAsking, false, 'a yes to nothing')
  game.startNew()
  game.startNew()
  assert.equal(game.trouble()!.isAsking, true)
  await sleep(100)
  game.back()
  assert.equal(game.trouble()!.isAsking, false)
  assert.equal(box.writes, 0)
  box.full = true
  game.startNew()
  await game.confirmNew()
  assert.match(game.trouble()!.text, /new game: No space left/)
  box.full = false
  game.startNew()
  await Promise.all([game.confirmNew(), game.confirmNew()])
  assert.equal(game.trouble(), null)
  assert.equal(stored(box.files).imported, true)
  assert.ok('ticks' in game.state(), 'the game runs')
})

test('a copy closed in the middle of a save leaves the others a game that saves on', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  const close = copy()
  await until(() => view())
  box.hold = true
  const answer = game.command('pokemon', 'size small')
  const isSmall = () => stored(box.files).save.size === 'small'
  await until(isSmall)
  close()
  box.hold = false
  t.after(copy())
  await answer
  await game.command('pokemon', 'size normal')
  await until(() => !isSmall())
  const { ticks } = game.state() as { ticks: number }
  await until(() => (game.state() as { ticks: number }).ticks > ticks + 5)
  assert.deepEqual(
    box.toasts.filter(text => text.startsWith('Pokémon')),
    [],
  )
})

test('a write the closing copy still made after it was cut off is made again too', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  const close = copy()
  await until(() => view())
  // The copy is closing, and its last beats are still to come.
  game.cutOff()
  await sleep(20)
  box.hold = true
  const answer = game.command('pokemon', 'size small')
  const isSmall = () => stored(box.files).save.size === 'small'
  await until(isSmall)
  box.hold = false
  t.after(close)
  await answer
  await game.command('pokemon', 'size normal')
  await until(() => !isSmall())
})

const LEDGERS = (files: Record<string, string>) =>
  Object.entries(stored(files)).flatMap(([key, value]) => (key.startsWith('xp:') ? [value as any] : []))

test('agents move the party and earn, looked at once a second, with the strip out of sight too', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(() => view())
  const state = () => game.state() as any
  const agent = (address: string, status: Seen['status'], focused: boolean): Seen => ({
    address,
    status,
    focused,
    folder: '/work',
    isLocal: true,
  })
  const xp = () =>
    LEDGERS(box.files)
      .map(l => Object.values(l.xp))
      .flat()
  box.agents = [agent('a', 'working', true), agent('b', 'working', false)]
  await until(() => state().isWorking)
  box.agents = [agent('a', 'working', true), agent('b', 'blocked', false)]
  await until(() => state().isBlocked && !state().isWorking)
  box.agents = [agent('a', 'working', false), agent('b', 'working', true)]
  await until(() => state().isWorking && !state().isBlocked)
  // Out of sight.
  game.view('strip', 0, 14)
  box.agents = [agent('a', 'done', false), agent('b', 'working', true)]
  await until(() => xp().length)
  assert.deepEqual(xp(), [2, 2], 'the whole party, once')
  const friendship = () => LEDGERS(box.files).flatMap(l => Object.values(l.friendship ?? {}))
  assert.deepEqual(friendship(), [], 'a turn alone builds none')
  await until(() => view())
  const at = Math.floor(box.later + Date.now()) / 1000
  box.commit = `${'a'.repeat(40)} HEAD@{${Math.ceil(at)}} b commit: text`
  box.agents = [agent('a', 'done', false), agent('b', 'idle', true)]
  await until(() => state().mood === 'cheer')
  await until(() => xp()[0] === 14)
  assert.deepEqual(xp(), [14, 14])
  assert.deepEqual(friendship(), [600_000, 600_000], 'work does')
  const { looks } = box
  await sleep(2000)
  assert.ok(box.looks - looks <= 2, `${box.looks - looks} looks in 2 s`)
  box.later += 5 * 60_000
  await until(() => state().isAsleep)
  game.view('strip', 0, 14)
  view()
  await until(() => !state().isAsleep)
  // The fire is of the turn looked at, from its own start.
  box.agents = [agent('a', 'working', true), agent('b', 'idle', false)]
  await until(() => state().isWorking)
  await sleep(300)
  assert.equal(state().isCamping, false)
  box.later += 9 * 60_000
  await sleep(300)
  assert.equal(state().isCamping, false, 'not before 10 minutes')
  box.later += 60_000
  await until(() => state().isCamping)
  box.agents = [agent('a', 'working', false), agent('b', 'working', true)]
  await until(() => !state().isCamping)
  assert.equal(state().isWorking, true)
  box.agents = [agent('a', 'working', true), agent('b', 'working', false)]
  await until(() => state().isCamping)
  box.agents = [agent('a', 'done', true), agent('b', 'working', false)]
  await until(() => !state().isCamping && !state().isWorking)
  assert.deepEqual(
    box.toasts.filter(text => text.startsWith('Pokémon')),
    [],
  )
})

test("what an agent's hook wrote down shows, is paid once, and its commit is not paid again by git", async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(() => view())
  const state = () => game.state() as any
  const xp = () =>
    LEDGERS(box.files)
      .map(l => Object.values(l.xp)[0] as number)
      .reduce((a, b) => a + b, 0)
  const file = '/home/.local/state/pokemon-herdr/events.jsonl'
  const add = (more: object) =>
    (box.files[file] = `${box.files[file] ?? ''}${JSON.stringify({ t: Date.now(), terminal: 'a', ...more })}\n`)
  const id = 'abcdef1'.padEnd(40, '0')
  box.agents = [{ address: 'a', status: 'working', focused: true, folder: '/work', isLocal: true }]
  await until(() => state().isWorking)
  add({ happenings: ['push', 'clone-start'] })
  await until(() => state().shows.includes('flight') && state().clones === 1)
  assert.equal(xp(), 0)
  // While another agent waits the party stands still; what is earned then is paid all the same.
  const [a] = box.agents
  box.agents = [a!, { ...a!, address: 'b', status: 'blocked', focused: false }]
  await until(() => state().isBlocked && state().clones === 0)
  add({ happenings: ['cheer'], tests: true, commit: id.slice(0, 7) })
  await until(() => xp() === 15)
  box.agents = [a!]
  await until(() => state().isWorking && state().clones === 1)
  add({ happenings: [], reply: true })
  await until(() => xp() === 17)
  box.commit = `${id} HEAD@{${Math.ceil((Date.now() + box.later) / 1000)}} b commit: text`
  box.agents = [{ ...box.agents[0]!, status: 'done' }]
  await sleep(2500)
  assert.equal(xp(), 17, 'the reply is not paid again at the end, nor the commit')
  const { game: _, ...mark } = stored(box.files).hooks
  assert.deepEqual(mark, {
    head: box.files[file]!.slice(0, 18),
    offset: box.files[file]!.length,
    paid: [id.slice(0, 7)],
    helped: [],
  })
})

test("a subagent's tests are paid once with two copies of the mod in one Herdr, its commit by git alone, and no more after a restart", async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  const closes = [copy(), copy()]
  closes.forEach(close => t.after(close))
  await until(() => view())
  const file = '/home/.local/state/pokemon-herdr/events.jsonl'
  const earned = () => LEDGERS(box.files).reduce((n, l) => n + ((Object.values(l.xp)[0] as number) ?? 0), 0)
  const money = () => LEDGERS(box.files).reduce((n, l) => n + l.money, 0)
  const add = () => {
    const line = { t: Date.now(), terminal: 'a', happenings: [], tests: 'subagent' }
    box.files[file] = `${box.files[file] ?? ''}${JSON.stringify(line)}\n`
  }
  const agent = { address: 'a', status: 'working', focused: true, folder: '/work', isLocal: true } as const
  box.agents = [agent]
  await until(() => (game.state() as any).isWorking)
  // `npm test && git commit`: the hook tells of the tests, git of the commit.
  add()
  await until(() => (game.state() as any).mood === 'cheer')
  await until(() => earned() === 5)
  assert.equal(money(), 50)
  add()
  box.commit = `${'c'.repeat(40)} HEAD@{${Math.ceil((Date.now() + box.later) / 1000)}} b commit: text`
  box.agents = [{ ...agent, status: 'done' }]
  await until(() => earned() === 17)
  await sleep(2500)
  assert.equal(earned(), 17, 'the tests, the commit and the turn, each once')
  closes.forEach(close => close())
  const next = await open(box.files)
  t.after(next.copy())
  await next.until(() => next.view())
  next.box.agents = [agent]
  add()
  const read = () => stored(box.files).hooks.offset === box.files[file]!.length
  await next.until(read)
  await sleep(1500)
  assert.deepEqual([earned(), money()], [17, 170])
})

test('a preview leaves the party as the agent has it: at work, waiting, squeezed or at its camp', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(() => view())
  const state = () => game.state() as any
  const agent = (status: 'working' | 'blocked') =>
    (box.agents = [{ address: 'a', status, focused: true, folder: '/work', isLocal: true }])
  const preview = async (word: string) => {
    assert.equal(await game.command('pokemon-play', word), `Playing ${word}.`)
    await sleep(150)
    box.later += 9000
    await sleep(150)
  }
  for (const [status, is] of [
    ['working', 'isWorking'],
    ['blocked', 'isBlocked'],
  ] as const) {
    agent(status)
    await until(() => state()[is])
    for (const word of ['hop', 'work']) {
      await preview(word)
      assert.ok(state()[is], `${status}, after ${word}`)
    }
  }
  const file = '/home/.local/state/pokemon-herdr/events.jsonl'
  box.files[file] = `${JSON.stringify({ t: Date.now(), terminal: 'a', happenings: ['compact-start'] })}\n`
  agent('working')
  await until(() => state().isWorking && state().isCompacting)
  await preview('squash')
  assert.ok(state().isCompacting, 'squeezed')
  box.later += 11 * 60_000
  await until(() => state().isCamping)
  await preview('camp')
  assert.ok(state().isCamping, 'at its camp')
})

test("a late answer from before the hooks' last mark does not get the next one refused", async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(() => view())
  const file = '/home/.local/state/pokemon-herdr/events.jsonl'
  const add = () =>
    (box.files[file] = `${box.files[file] ?? ''}${JSON.stringify({ t: Date.now(), terminal: 'a', happenings: [] })}\n`)
  const isMarked = () => stored(box.files).hooks?.offset === box.files[file]!.length
  box.agents = [{ address: 'a', status: 'working', focused: true, folder: null, isLocal: true }]
  add()
  await until(isMarked)
  let answer: (() => void) | undefined
  box.answer = path => (path === STORE && !answer ? new Promise(resolve => (answer = resolve)) : null)
  void game.command('pokemon', 'box')
  await until(() => answer)
  add()
  await until(isMarked)
  // It comes right before the next mark, and the game's own next read, which would put it right, only later.
  let next: (() => void) | undefined
  box.answer = path => {
    if (path === file) return (answer!(), new Promise(setImmediate))
    return path === STORE && !next ? new Promise(resolve => (next = resolve)) : null
  }
  add()
  await until(isMarked)
  assert.ok(next)
  next()
})

test("a file of the hooks' that is a link, or not in this user's folder, is not read", async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(() => view())
  // What the game asks the shell, asked of a folder that is there.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon game '))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const dir = `${root}/.local/state/pokemon-herdr`
  fs.mkdirSync(dir, { recursive: true })
  let asked = 0
  box.sh = args => (
    asked++,
    Number(
      spawnSync(
        '/bin/sh',
        args.map(a => a.replace(/^\/home/, root)),
      ).status,
    )
  )
  box.agents = [{ address: 'a', status: 'working', focused: true, folder: null, isLocal: true }]
  const file = '/home/.local/state/pokemon-herdr/events.jsonl'
  const shows = () => (game.state() as any).shows.includes('flight')
  box.files[file] = `${JSON.stringify({ t: Date.now(), terminal: 'a', happenings: ['push'] })}\n`
  fs.writeFileSync(`${root}/theirs`, '')
  fs.symlinkSync(`${root}/theirs`, `${dir}/events.jsonl`)
  await until(() => asked > 1)
  assert.ok(!shows())
  fs.rmSync(`${dir}/events.jsonl`)
  fs.writeFileSync(`${dir}/events.jsonl`, '')
  await until(shows)
})

test("a clock set back holds nothing up: the game's waits, the looks at the agents and a call to make again", async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  const close = copy()
  t.after(close)
  // Looked at before the step too, or there is no last look to come back with it.
  await until(() => view() && box.looks > 1)
  const ticks = () => (game.state() as { ticks: number }).ticks
  box.later -= 60 * 60_000
  const [at, { looks }] = [ticks(), box]
  await until(() => ticks() > at + 5 && box.looks > looks + 1)
  // Again between a copy's end and the next one's calls.
  box.hold = true
  let isAnswered = false
  void game.command('pokemon', 'size small').then(() => (isAnswered = true))
  await until(() => stored(box.files).save.size === 'small')
  close()
  box.hold = false
  box.later -= 60 * 60_000
  t.after(copy())
  await until(() => isAnswered)
})

test('a sprite is read once, however often the party changes', async t => {
  let reads = 0
  const { replace } = String.prototype
  t.mock.method(String.prototype, 'replace', function (this: string, ...args: any) {
    if (String(this) === ART) reads++
    return Reflect.apply(replace, this, args)
  })
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  const names = () => (game.state() as unknown as { party: { species: string }[] }).party.length
  const before = reads
  assert.equal(before, 2)
  for (const [command, n] of [
    ['deposit', 1],
    ['add', 2],
  ] as const) {
    await game.command('pokemon', `${command} eevee`)
    await until(() => names() === n)
  }
  assert.equal(reads, before)
})

test('a strip hidden in the entry of a tick breaks nothing', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  for (let i = 0; i < 10; i++) {
    // Late, so that a tick is due.
    for (const end = Date.now() + 210; Date.now() < end;);
    game.beat()
    game.view('strip', 0, 14)
    await sleep(20)
    await until(view)
  }
  assert.deepEqual(box.toasts.slice(1), [])
})

test('a crossing plays on the first screen there is: the game has been told its size', async t => {
  const journey = {
    ...save.journey,
    current: 'kanto',
    tickets: ['johto'],
    starters: { johto: { species: 'chikorita' } },
  }
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save: { ...save, journey } })))
  t.after(copy())
  game.view('screen', 100, 24)
  await until(view)
  await sleep(500)
  await game.command('pokemon', 'travel johto')
  await until(() => game.screen() === 'scene')
})

const WAITING =
  "Waiting for den. Your Pokémon are safe there, and what your agents earn is kept. To play with this computer's own: “Pokemon: stop sharing”."
const EVENTS = '/home/.local/state/pokemon-herdr/events.jsonl'
const agent = (status: Seen['status']): Seen => ({ address: 'a', status, focused: true, folder: null, isLocal: true })

test('a start without the Mac that keeps the party waits: no starter, and it begins by itself, with all that was earned', async t => {
  const { game, box, copy, until, view, cores, own, xp, party } = await away(true)
  t.after(copy())
  await until(() => game.trouble()?.text === WAITING)
  assert.deepEqual([game.trouble()!.isAway, view(), party()], [true, null, undefined])
  assert.equal(await game.command('pokemon', 'party'), WAITING)
  assert.deepEqual(await game.suggest('pa'), [])
  // A turn and a test run while it waits, and a reply from before it looked.
  const other = (status: Seen['status']) => ({ ...agent(status), address: 'b', focused: false })
  box.agents = [agent('working'), other('working')]
  box.files[EVENTS] = `${JSON.stringify({ t: Date.now(), terminal: 'a', happenings: [], tests: true, reply: true })}\n`
  await until(() => stored(box.files).hooks?.offset === box.files[EVENTS]!.length)
  box.agents = [agent('working'), other('done')]
  await until(() => stored(box.files).owed?.xp === 7)
  const { hooks, owed, ...rest } = stored(box.files)
  assert.deepEqual([owed.work, owed.sent], [1, {}])
  assert.deepEqual(rest, JSON.parse(JSON.stringify({ ...own, shared: { id: 'a', name: 'den' } })))
  const asked = cores.asked.length
  await sleep(1000)
  assert.equal(cores.asked.length, asked, 'asked again only after 10 s')
  cores.isDown = false
  box.later += 10_000
  await until(() => party())
  assert.deepEqual([party(), game.trouble(), box.toasts], [['p', 'e'], null, []])
  await until(() => (game.state() as any).isWorking)
  await until(() => xp() === 7)
  box.files[EVENTS] += `${JSON.stringify({ t: Date.now(), terminal: 'a', happenings: [], reply: true })}\n`
  await until(() => xp() === 9)
  await sleep(1500)
  assert.equal(xp(), 9, 'once')
})

test('an older start, held up, ends once the game plays: it takes nothing from it', async t => {
  const { game, box, copy, until, cores, party } = await away(true)
  const answers: (() => void)[] = []
  const { cores: exec } = box
  t.after(copy())
  await until(() => game.trouble()?.text === WAITING)
  // The next start asks for this Mac's id for a minute, in vain; the one after it is answered, and plays.
  box.cores = async (cmd, args) => {
    if (args.includes('status')) await new Promise<void>(resolve => answers.push(resolve))
    return args.includes('status') ? { code: 1, stdout: '' } : exec!(cmd, args)
  }
  cores.isDown = false
  box.later += 10_000
  await until(() => answers.length)
  Object.assign(box, { cores: exec, later: box.later + 60_000 })
  await sleep(200)
  // Its turn to ask comes 15 s after the one with no answer.
  box.later += 15_000
  await until(party)
  answers.forEach(answer => answer())
  await sleep(500)
  box.later += 10_000
  assert.match(await game.command('pokemon', 'nickname pikachu Zap'), /Zap/)
  await sleep(500)
  assert.equal(game.trouble(), null)
})

test('one read that fails is no reason to wait, nor a toast', async t => {
  const { game, box, copy, until, view, cores } = await away(false)
  t.after(copy())
  await until(view)
  const texts = new Set<unknown>()
  const watch = setInterval(() => texts.add(game.trouble()), 10)
  t.after(() => clearInterval(watch))
  await sleep(1500)
  cores.refuseNext = true
  box.later += 10_000
  await until(() => !cores.refuseNext)
  await sleep(2000)
  assert.deepEqual([[...texts], box.toasts], [[null], []])
})

test('the line drops: the game rests behind the notice, takes nothing, and comes back by itself with what changed and what was earned', async t => {
  const { game, box, copy, until, view, cores, doc, xp, party } = await away(false)
  t.after(copy())
  await until(view)
  game.view('screen', 100, 24)
  game.input('strip', { press: 'shop' })
  await until(() => game.state().screen === 'mart')
  box.agents = [agent('working')]
  await until(() => (game.state() as any).isWorking)
  cores.isDown = true
  box.later += 10_000
  await until(() => game.trouble())
  assert.equal(game.trouble()!.text, WAITING)
  await until(() => game.state().screen === null)
  const isSeen = () => (game.state() as any).isDrawn
  await until(() => !isSeen())
  const { version } = cores.get('a')
  game.input('strip', { press: 'shop' })
  assert.equal(await game.command('pokemon', 'buy fire stone'), WAITING)
  box.agents = [agent('done')]
  await sleep(2500)
  const store = doc()
  store.save.party.reverse()
  cores.isDown = false
  cores.put('a', { ...cores.get('a').value, store: JSON.stringify(store) })
  await sleep(200)
  assert.deepEqual([cores.get('a').version, game.trouble()?.text], [version + 1, WAITING])
  // The person needn't wait for the next try.
  game.tryAgain()
  assert.equal(game.trouble()!.isTrying, true)
  await until(() => !game.trouble() && party()?.join() === 'e,p' && isSeen())
  box.later += 10_000
  await sleep(1000)
  assert.deepEqual([xp(), box.toasts, doc().save.party[0].id], [2, [], 'e'])
  assert.match(await game.command('pokemon', 'buy fire stone'), /^(Bought|Not enough)/)
})

test('a press on Try again shows for a moment that it tries, though the answer is there at once', async t => {
  const { game, copy, until } = await away(true)
  t.after(copy())
  await until(() => game.trouble())
  game.tryAgain()
  await sleep(300)
  assert.deepEqual(game.trouble(), { text: WAITING, isAsking: false, isAway: true, isTrying: true })
  await until(() => !game.trouble()!.isTrying)
})

test('a write nobody asked for that gets no answer is not told of: the notice does', async t => {
  const { game, box, copy, until, view, cores } = await away(false)
  t.after(copy())
  await until(view)
  let sets = 0
  cores.beforeSet = async () => void (sets++, (cores.isDown = true))
  box.files[EVENTS] = `${JSON.stringify({ t: Date.now(), terminal: 'a', happenings: [], reply: true })}\n`
  box.agents = [agent('working')]
  await until(() => game.trouble())
  await until(() => sets >= 5)
  await sleep(1500)
  assert.deepEqual([game.trouble()?.text, box.toasts], [WAITING, []])
})

test('it does not come back in the middle of a write', async t => {
  const { game, box, copy, until, view, cores, doc } = await away(false)
  t.after(copy())
  await until(view)
  await sleep(500)
  // The write goes on trying while the notice goes up.
  cores.beforeSet = async () => void (cores.isDown = true)
  const answer = game.command('pokemon', 'nickname eevee Bo')
  await until(() => game.trouble())
  let land: (() => void) | undefined
  cores.beforeSet = () => new Promise(resolve => (land = resolve))
  cores.isDown = false
  await until(() => land)
  const { asked } = cores
  game.tryAgain()
  // A request waits 15 s at most for the one before it.
  box.later += 16_000
  await until(() => asked.at(-1) === 'doc.get')
  await sleep(500)
  assert.equal(game.trouble()?.text, WAITING, 'the write is not over')
  land!()
  await until(() => !game.trouble())
  await answer
  assert.deepEqual(
    doc().save.party.map((m: any) => m.nickname),
    [undefined, 'Bo'],
  )
})

test('each reason has its notice, by the name Herdr has now, and the party stays where it is', async t => {
  const { game, box, copy, until, cores, party } = await away(false)
  const { value } = cores.get('a')
  cores.put('a', { ...value, state: 'stopped' })
  t.after(copy())
  await until(() => game.trouble())
  assert.match(game.trouble()!.text, /^den no longer shares a party/)
  assert.equal(party(), undefined)
  cores.put('a', { ...value, store: '{"sav' })
  box.later += 10_000
  await until(() => game.trouble()!.text.startsWith("The party on den can't be read. Nothing there was changed."))
  cores.forgotten = ['a']
  box.later += 10_000
  await until(() => game.trouble()!.text.startsWith("Herdr doesn't know den any more"))
  await game.wish({ do: 'stop' })
  assert.deepEqual(stored(box.files).wish, { do: 'stop' })
})

test('a Mac that needs a login is named so, with no other notice in between, and comes back by itself after it', async t => {
  const { game, box, copy, until, cores, party } = await away(false)
  Object.assign(cores, { isDown: true, downAs: 'needs_login' })
  t.after(copy())
  const login = 'den needs a login. In a terminal: hc machine login den'
  await until(() => game.trouble()?.text === login)
  const { length } = cores.asked
  const texts = new Set<unknown>()
  const watch = setInterval(() => texts.add(game.trouble()?.text), 1)
  t.after(() => clearInterval(watch))
  box.later += 10_000
  await until(() => cores.asked.length > length)
  await sleep(300)
  clearInterval(watch)
  assert.deepEqual([...texts], [login])
  cores.isDown = false
  box.later += 10_000
  await until(() => party() && !game.trouble())
})

test("this Mac's own shared party is played on, and nothing is brought over from Claude Code", async t => {
  const cores = createCores('a')
  const theirs = { ...save, party: [member('pikachu', { id: 'p' })] }
  cores.put('a', { format: 1, state: 'live', writers: {}, store: JSON.stringify({ save: theirs }) })
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  box.cores = cores.execOn('a', { read: async () => box.request })
  t.after(copy())
  await until(view)
  assert.deepEqual([(game.state() as any).party.map((m: any) => m.id), box.lists, box.toasts], [['p'], 0, []])
  assert.equal(stored(box.files).shared, 'here')
  await game.command('pokemon', 'nickname pikachu Zap')
  assert.equal(JSON.parse(cores.get('a').value.store).save.party[0].nickname, 'Zap')
})

test("each agent is paid by one: the main Mac pays for a Mac that doesn't play, the one that plays for its own", async t => {
  const there = (status: Seen['status']): Seen => ({ ...agent(status), address: 'den/t1', isLocal: false })
  const turn = async (box: { agents: Seen[]; looks: number }, until: (check: () => unknown) => Promise<void>) => {
    for (const status of ['working', 'done'] as const) {
      box.agents = [{ ...agent(status), focused: false }, there(status)]
      const { looks } = box
      await until(() => box.looks > looks + 2)
    }
  }
  const mine = await away(false)
  t.after(mine.copy())
  await mine.until(() => mine.party())
  assert.deepEqual(Object.keys(mine.cores.get('a').value.writers), ['b'])
  await turn(mine.box, mine.until)
  await mine.until(() => mine.xp())
  assert.equal(mine.xp(), 2, "its own, not den's")

  for (const [writers, xp] of [
    [{ b: '1' }, 2],
    [{}, 4],
  ] as const) {
    const cores = createCores('a', 'b')
    cores.names.b = 'den'
    const theirs = { ...save, party: [member('pikachu', { id: 'p' })] }
    cores.put('a', { format: 1, state: 'live', writers, store: JSON.stringify({ save: theirs }) })
    const { box, copy, until, view } = await open({})
    box.cores = cores.execOn('a', { read: async () => box.request })
    t.after(copy())
    await until(view)
    await turn(box, until)
    const files = () => ({ [STORE]: cores.get('a').value.store })
    const paid = () => LEDGERS(files()).reduce((sum, l) => sum + (l.xp.p ?? 0), 0)
    await until(() => paid() >= xp)
    await sleep(300)
    assert.equal(paid(), xp)
  }
})

// docs/SHARE.md's "Move the party to another Mac by hand", on b: the copy in the place of the party of its own.
test('a copy of the shared party put in store.json is played on, with nothing lost, brought over or paid again, and shared', async t => {
  const theirs = {
    save: {
      ...save,
      party: [member('pikachu', { id: 'p' })],
      box: [member('rattata', { id: 'r' })],
      bag: { 'fire-stone': 2 },
      earned: 7000,
      spent: 500,
      journey: { current: 'johto', tickets: ['johto'], starters: { kanto: { species: 'pikachu' } } },
    },
    'xp:one': { at: Date.now(), xp: { p: 30 }, money: 300 },
  }
  const play = async (files: Record<string, string>, cores = createCores('a', 'b')) => {
    const opened = await open(files)
    opened.box.cores = cores.execOn('b', { read: async () => opened.box.request })
    const close = opened.copy()
    t.after(close)
    const state = () => opened.game.state() as any
    await opened.until(() => state().party)
    return { ...opened, cores, close, state }
  }
  const cores = createCores('a', 'b')
  cores.put('a', { format: 1, state: 'live', writers: {}, store: JSON.stringify(theirs) })
  // One test run counted long ago.
  const ran = () => `${JSON.stringify({ t: Date.now(), terminal: 'a', happenings: [], tests: true })}\n`
  const old = ran()
  const own = { save, hooks: { head: old.slice(0, 80), offset: old.length, paid: [] }, imported: true }
  const files = {
    ...claude(JSON.stringify({ save })),
    [STORE]: JSON.stringify({ ...own, shared: { id: 'a', name: 'a' } }),
    [EVENTS]: old,
  }
  const using = await play(files, cores)
  await using.until(() => using.box.files['/data/shared.json.last'])
  // Earned after the copy was made, so it isn't in there.
  using.box.agents = [agent('idle')]
  using.box.files[EVENTS] += ran()
  const xpIn = (text: string) => LEDGERS({ [STORE]: text }).reduce((sum, l) => sum + (l.xp.p ?? 0), 0)
  await using.until(() => xpIn(cores.get('a').value.store) === 35)
  await using.game.wish({ do: 'stop' })
  using.close()
  const stopped = await play(using.box.files, cores)
  await stopped.until(() => !stored(stopped.box.files).shared)
  stopped.close()

  const copy = stopped.box.files['/data/shared.json.last']!
  assert.equal(xpIn(copy), 30)
  const { box, game, state, close, until } = await play({ ...stopped.box.files, [STORE]: copy })
  assert.deepEqual([state().party.map((m: any) => m.id), box.lists, box.toasts, game.screen()], [['p'], 0, [], null])
  const parts = ({ box: [{ id }], bag, earned, spent, journey }: any) => ({ id, bag, earned, spent, journey })
  assert.deepEqual(parts(stored(box.files).save), parts(theirs.save))
  assert.deepEqual(stored(box.files)['xp:one'], theirs['xp:one'])
  box.agents = [agent('idle')]
  const xp = () => xpIn(box.files[STORE]!)
  await until(() => xp() > 30)
  assert.equal(xp(), 35, 'what the copy lacks, and nothing from before it')
  box.files[EVENTS] += ran()
  await until(() => xp() > 35)
  assert.equal(xp(), 40)
  await game.wish({ do: 'share' })
  close()
  const shared = await play(box.files)
  assert.deepEqual(JSON.parse(shared.cores.get('b').value.store).save.box[0].id, 'r')
  shared.close()

  // Everyone gone, by choice.
  const { save: last, ...rest } = JSON.parse(copy)
  const empty = JSON.stringify({ ...rest, save: { ...last, party: [], box: [] } })
  const over = await open({ ...stopped.box.files, [STORE]: empty })
  t.after(over.copy())
  await over.until(() => over.game.state().trouble === null && (over.game.state() as any).ticks !== undefined)
  assert.deepEqual([over.box.lists, stored(over.box.files).save.party, over.box.toasts], [0, [], []])
})

test("the game's own first-partner dialog waits while a window is open, also one opened before the save was there", async t => {
  const due = { ...save, journey: { current: 'kanto', tickets: [], starters: { kanto: 'due' } } }
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save: due })))
  game.opened(true)
  t.after(copy())
  await until(view)
  await sleep(300)
  game.view('screen', 100, 24)
  await sleep(300)
  assert.equal(game.screen(), null)
  game.opened(false)
  await until(() => game.screen() === 'dialog')
})

test('a crossing plays only over a strip in sight, with the party out', async () => {
  const journey = {
    current: 'kanto',
    tickets: ['johto'],
    starters: { kanto: { species: 'eevee' }, johto: { species: 'chikorita' } },
  }
  for (const [name, isOff, columns, plays] of [
    ['out', false, 160, true],
    ['at rest', true, 160, false],
    ['strip hidden', false, 0, false],
  ] as const) {
    const { game, copy, until, view } = await open(claude(JSON.stringify({ save: { ...save, journey, isOff } })))
    const close = copy()
    game.view('screen', 100, 24)
    await until(() => (isOff ? game.desk() : view()))
    await sleep(500)
    game.opened(true)
    game.view('strip', columns, 14)
    await sleep(200)
    const answer = await game.act({ do: 'sail', to: 'johto' }, 'id')
    assert.deepEqual([name, answer!.isDone, game.isCrossing()], [name, true, plays])
    close()
  }
})

test('a crossing under an open window, which nobody sees, is drawn once a second; closed, at once again', async t => {
  const tickets = {
    ...save,
    journey: { current: 'kanto', tickets: ['johto'], starters: { johto: { species: 'chikorita' } } },
  }
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save: tickets })))
  t.after(copy())
  game.view('screen', 100, 24)
  await until(view)
  await sleep(500)
  game.opened(true)
  await game.command('pokemon', 'travel johto')
  const drawn = async (ms: number) => {
    const from = game.changes('screen')
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) game.view('screen', 100, 24)
    return game.changes('screen') - from
  }
  await until(() => game.screen() === 'scene')
  const under = await drawn(1500)
  game.opened(false)
  const seen = await drawn(1500)
  assert.ok(under <= 2 && seen > 4, `${under} under it, ${seen} after it`)
})

test("the game's messages wait while a window is open; after it those come that are still so, each once", async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  const [a] = game.desk()!.party
  box.later += 3000
  box.toasts.length = 0
  game.opened(true)
  for (const text of [
    'Eevee evolved!',
    'Eevee evolved!',
    'Nobody is ready to evolve! Click it in the strip, then EVOLVE.',
  ])
    game.toast(text)
  // The words as that copy of the game makes them: it notes there what asks for a click.
  const { askText } = (await import(
    `../../src/game/register.ts?test=${copies()}`
  )) as typeof import('../../src/game/register')
  for (const [name, level] of [
    ['Mew', 50],
    ['Abra', 7],
  ] as const)
    game.toast(askText({ name, level, ball: 'a ball' }))
  const { state } = game
  mock.method(game, 'state', () => ({ ...state(), wild: { name: 'Abra', level: 7 } }))
  game.toast('Gotcha! Abra was caught!')
  mock.method(game, 'desk', () => ({ party: [{ ...a, name: 'Kakuna', ready: 'yes' }] }))
  game.toast('Kakuna is ready to evolve! Click it in the strip, then EVOLVE.')
  assert.deepEqual(box.toasts, [])
  game.opened(false)
  assert.deepEqual(box.toasts, [
    'Eevee evolved!',
    'A wild Abra, Lv 7! Click it to throw a ball.',
    'Kakuna is ready to evolve! Click it in the strip, then EVOLVE.',
  ])
  game.toast('Hello')
  assert.equal(box.toasts.at(-1), 'Hello')
  // A shiny one goes by that first.
  box.later += 3000
  box.toasts.length = 0
  game.opened(true)
  mock.method(game, 'desk', () => ({ party: [{ ...a, name: 'Kakuna', isShiny: true, ready: 'yes' }] }))
  for (const who of ['Kakuna', 'Shiny Kakuna'])
    game.toast(`${who} is ready to evolve! Click it in the strip, then EVOLVE.`)
  game.opened(false)
  assert.deepEqual(box.toasts, ['Shiny Kakuna is ready to evolve! Click it in the strip, then EVOLVE.'])
  // Put to rest in the window meanwhile, it can't be clicked.
  box.later += 3000
  box.toasts.length = 0
  game.opened(true)
  game.toast('Kakuna is ready to evolve! Click it in the strip, then EVOLVE.')
  mock.method(game, 'desk', () => ({ party: [{ ...a, name: 'Kakuna', ready: 'yes' }], isResting: true }))
  game.opened(false)
  assert.deepEqual(box.toasts, [])
  // Chosen in the window meanwhile, or still to be chosen.
  const later = 'Choose your first partner later, in the Region window.'
  for (const partner of [null, { region: 'johto', choices: [] }]) {
    box.later += 3000
    box.toasts.length = 0
    game.opened(true)
    game.toast(later)
    mock.method(game, 'desk', () => ({ party: [], partner }))
    game.opened(false)
    assert.deepEqual(box.toasts, partner ? [later] : [])
  }
})

test('a window takes down what the game has just said, and what nobody had time to read comes after it', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  game.toast('Eevee evolved!')
  box.later += 3000
  const full = "There's no more room in your PC Box! Your party is full too. Make room in the PC Box."
  for (const text of ['Gotcha! Abra was caught!', full, 'Bo joined your party!']) game.toast(text)
  const were = [...box.toasts]
  game.opened(true)
  assert.deepEqual(box.hidden, were)
  // Drawn anew in the middle of it, as when the window is moved.
  game.opened(true)
  game.opened(false)
  assert.deepEqual(box.toasts, [...were, 'Bo joined your party!'])
  assert.deepEqual(box.hidden, were)
})

test('what is said again takes the place of the one before', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  const were = [...box.hidden]
  for (const text of ['Missed.', 'Hello', 'Missed.']) game.toast(text)
  assert.deepEqual(box.toasts.slice(-3), ['Missed.', 'Hello', 'Missed.'])
  assert.deepEqual(box.hidden, [...were, 'Missed.'])
})

// The visitor, and where it is.
const wildIn = (game: { state(): object }) =>
  (game.state() as { wild: { name: string; x: number; isOut: boolean } | null }).wild
const DUE_MS = 10 * 60_000

test('a wild Pokémon due while a window is open comes a moment after it, once, however long that was', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  // Asleep it has no visitors.
  box.agents = [agent('working')]
  await until(() => (game.state() as any).isWorking)
  box.later += 3000
  game.opened(true)
  box.later += 5 * 60 * 60_000
  await sleep(800)
  assert.equal(wildIn(game), null)
  box.toasts.length = 0
  game.opened(false)
  await sleep(800)
  assert.equal(wildIn(game), null, 'not at the same instant')
  box.later += 5000
  await until(() => wildIn(game))
  assert.match(
    box.toasts.join(),
    /^(✨ Shiny! )?A wild \S.*, Lv \d+! Click it to throw a ball, or click \S+ to weaken it first\.$/,
  )
})

test('a party that dozed off under an open window is up again once it closes, and has its visitor; one at rest stays so', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  // Its first look at the clock, from which the visitor is due.
  await until(() => (game.state() as any).ticks)
  const isAsleep = () => (game.state() as any).isAsleep
  game.opened(true)
  await game.command('pokemon-play', 'sleep')
  box.later += DUE_MS
  await sleep(300)
  assert.deepEqual([isAsleep(), wildIn(game)], [true, null])
  game.opened(false)
  await until(() => !isAsleep())
  box.later += 5000
  await until(() => wildIn(game))
  await game.command('pokemon', 'off')
  game.opened(true)
  game.opened(false)
  await sleep(300)
  assert.ok((game.state() as any).isOff)
})

test('a window opened while a visitor is still being drawn: it comes after the window, no other ten minutes later', async t => {
  // No visitor of Kanto's is one of the party: its picture has to be downloaded.
  const { game, copy, until, view, box } = await open(
    claude(JSON.stringify({ save: { ...save, party: [member('mantyke')] } })),
  )
  t.after(copy())
  await until(view)
  box.agents = [agent('working')]
  await until(() => (game.state() as any).isWorking)
  const answers: (() => void)[] = []
  box.download = () => new Promise(resolve => answers.push(resolve))
  box.later += DUE_MS
  await until(() => answers.length)
  game.opened(true)
  await sleep(200)
  box.download = () => null
  answers.forEach(answer => answer())
  await sleep(500)
  assert.equal(wildIn(game), null)
  game.opened(false)
  await sleep(200)
  box.later += 5000
  await until(() => wildIn(game))
})

test('a visitor that is there waits under an open window, but not for good', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  await game.command('pokemon-play', 'wild raichu')
  const at = () => wildIn(game)!.x
  const from = at()
  await until(() => at() !== from)
  game.opened(true)
  await sleep(300)
  const stood = at()
  await sleep(1000)
  assert.equal(at(), stood)
  box.later += 5 * 60_000
  await until(() => at() !== stood)
  game.opened(false)
})

test('with the clock set back an hour a visitor under an open window walks on, and the camp comes', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  await game.command('pokemon-play', 'wild raichu')
  const at = () => wildIn(game)!.x
  const from = at()
  await until(() => at() !== from)
  box.agents = [agent('working')]
  await until(() => (game.state() as any).isWorking)
  game.opened(true)
  await sleep(300)
  const stood = at()
  box.later -= 60 * 60_000
  await sleep(200)
  box.later += 10 * 60_000
  await until(() => at() !== stood)
  await until(() => (game.state() as any).isCamping)
  game.opened(false)
})

test('one asked for under an open window comes at once, and is told of after it', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  box.later += 3000
  game.opened(true)
  await sleep(300)
  box.toasts.length = 0
  await game.command('pokemon-play', 'wild raichu')
  await until(() => wildIn(game))
  // It steps out of the grass there, and waits.
  await sleep(3000)
  assert.ok(wildIn(game)!.isOut)
  assert.deepEqual(box.toasts, [])
  game.opened(false)
  assert.match(box.toasts.join(), /^(✨ Shiny! )?A wild Raichu, Lv \d+!/)
})

test('a change from a window is made and answered though the window has closed, one at a time', async t => {
  const { game, copy, until, view, box } = await open(claude(JSON.stringify({ save })))
  assert.equal(game.desk(), null)
  const close = copy()
  await until(view)
  const desk = game.desk()!
  assert.equal(game.desk(), desk, 'the same until something changes')
  const [a, b] = desk.party
  const swap = game.act({ do: 'move', id: b!.id, to: 'party', at: 0 })
  assert.equal(await game.act({ do: 'name', id: a!.id, name: 'Bo' }), null)
  close()
  t.after(copy())
  const read = game.settle('another')
  assert.equal((await swap)!.isDone, true)
  assert.equal(await read, false)
  assert.deepEqual(
    stored(box.files).save.party.map((m: any) => m.id),
    [b!.id, a!.id],
  )
  assert.equal(game.desk()!.party[0]!.id, b!.id)
  assert.equal((await game.act({ do: 'name', id: a!.id, name: 'Bo' }))!.isDone, true)
})

test('no answer for 40 s: the next change can be asked for, and it is said that the last may have been saved', async t => {
  const { game, box, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  box.hold = true
  const lost = game.act({ do: 'name', id: game.desk()!.party[0]!.id, name: 'Bo' })
  await until(() => box.writes)
  box.later += 41_000
  const answer = await lost
  assert.deepEqual([answer!.isDone, answer!.isUnsure], [false, true])
  assert.match(answer!.text, /may have been saved/)
})

test('while they rest or nobody sees them nothing is drawn faster for a wild one that stands there', async t => {
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  await game.command('pokemon-play', 'wild raichu')
  const isSeen = () => (view() as any)?.scene.layers.some((l: any) => l.who === 1)
  await until(isSeen)
  for (const [ends, back] of [
    [() => game.command('pokemon', 'off'), () => game.command('pokemon', 'on')],
    [() => game.view('strip', 0, 14), view],
  ] as const) {
    assert.equal(game.isVisited(), true)
    await ends()
    await until(() => !game.isVisited())
    await back()
    await until(() => isSeen() && game.isVisited())
  }
})

test('a thousand visitors leave nothing behind of what their messages asked for', async t => {
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(view)
  const { askText, asksClick } = (await import(
    `../../src/game/register.ts?test=${copies()}`
  )) as typeof import('../../src/game/register')
  for (let level = 1; level <= 1000; level++) game.toast(askText({ name: 'Abra', level, ball: 'a ball' }))
  // Those still on the screen, until the strip is drawn again.
  await until(() => asksClick.size <= 10)
})
