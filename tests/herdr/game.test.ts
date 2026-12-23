import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import type { Seen } from '../../src/herdr/feed'
import { piecesOf } from '../../src/herdr/grid'
import { runsOf } from '../../src/herdr/strip'
import { ART, member } from '../game/world'
import { CLAUDE, claude, open, save, STORE, stored } from './opened'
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
  assert.match(box.toasts.at(-1)!, /^Whose\? Pokémon… › nickname /)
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
  box.agents = [agent('a', 'working', true), agent('b', 'blocked', false)]
  await until(() => state().isWorking)
  box.agents = [agent('a', 'working', false), agent('b', 'blocked', true)]
  await until(() => state().isBlocked && !state().isWorking)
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
  box.later += 10 * 60_000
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
  add({ happenings: ['cheer'], tests: true, commit: id.slice(0, 7) })
  await until(() => xp() === 15)
  box.commit = `${id} HEAD@{${Math.ceil((Date.now() + box.later) / 1000)}} b commit: text`
  box.agents = [{ ...box.agents[0]!, status: 'done' }]
  await until(() => xp() === 17)
  await sleep(2500)
  assert.equal(xp(), 17, 'the turn, and no second 10')
  assert.deepEqual(stored(box.files).hooks, {
    head: box.files[file]!.slice(0, 80),
    offset: box.files[file]!.length,
    paid: [id.slice(0, 7)],
  })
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

test('an entry draws the strip or the screen, not both: on a slow Mac that would be more than Herdr lets it be', async t => {
  const { game, copy, until, view } = await open(claude(JSON.stringify({ save })))
  copy()()
  const beat = async () => {
    game.beat(() => {})
    await new Promise(setImmediate)
  }
  for (let i = 0; i < 300 && !view(); i++) await Promise.all([beat(), sleep(10)])
  game.view('screen', 100, 24)
  game.input('strip', { press: 'shop' })
  const both = { strip: 0, screen: 0 }
  for (let columns = 200; columns < 260; columns++) {
    const was = [game.changes('strip'), game.changes('screen')]
    game.view('strip', columns, 14)
    game.view('screen', columns - 120, 24)
    await beat()
    const drawn = [game.changes('strip') - was[0]!, game.changes('screen') - was[1]!]
    assert.ok(drawn[0]! + drawn[1]! <= 1, `${drawn} drawn in one entry`)
    both.strip += drawn[0]!
    both.screen += drawn[1]!
    await sleep(10)
  }
  assert.ok(both.strip > 10 && both.screen > 10, JSON.stringify(both))
})
