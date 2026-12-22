import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import type { Outside } from '../../src/herdr/host'
import type { Seen } from '../../src/herdr/feed'
import { emptySave } from '../../src/game/save'
import { piecesOf } from '../../src/herdr/grid'
import { runsOf } from '../../src/herdr/strip'
import { ART, LIST, member } from '../game/world'
import { NOON, pictureOf } from './scenes'

const STORE = '/data/store.json'
const CLAUDE = '/claude/plugins/store/pokemon_claude-code-pokemon-a.json'
const save = { ...emptySave(), party: [member('pikachu'), member('eevee')] }

let copies = 0
// The game over files in memory, its copy of the module its own. `hold`: writes made while it is set never settle.
async function open(files: Record<string, string>) {
  const { game } = (await import(`../../src/herdr/game.ts?test=${++copies}`)) as typeof import('../../src/herdr/game')
  const box = {
    files,
    hold: false,
    full: false,
    writes: 0,
    lists: 0,
    looks: 0,
    later: NOON,
    commit: '',
    agents: [] as Seen[],
    sh: null as null | ((args: string[]) => number),
    toasts: [] as string[],
  }
  const outside: Outside = {
    read: async path => box.files[path] ?? null,
    async write(path, text, expected) {
      box.writes++
      if (box.full) throw new Error('No space left on device')
      if ((box.files[path] ?? null) !== expected) throw new Error('The file changed outside Herdr')
      box.files[path] = text
      if (box.hold) await new Promise(() => {})
    },
    agents: () => (box.looks++, box.agents),
    exec: async (cmd, args) =>
      (cmd === 'sh' && box.lists++, cmd === 'sh' && box.sh)
        ? { code: box.sh(args), stdout: '' }
        : { code: 0, stdout: cmd === 'env' ? box.commit : cmd === 'sh' ? `${CLAUDE.split('/').at(-1)}\n` : '' },
    fetch: async url => ({
      status: 200,
      text: url.endsWith('pokemon.json') ? JSON.stringify(LIST) : url.includes('colorscripts') ? ART : '{}',
    }),
    now: () => Date.now() + box.later,
    toast: text => void box.toasts.push(text),
    fill: () => {},
    home: '/home',
    dataDir: '/data',
    claudeDir: '/claude',
    codexDir: '/codex',
    hook: '/hook.mjs',
  }
  // One copy of the mod: its timers end with it.
  const copy = () => {
    const timers: NodeJS.Timeout[] = []
    game.start(outside)
    timers.push(setInterval(game.beat, 50))
    return () => {
      timers.forEach(clearInterval)
      game.cutOff()
    }
  }
  const until = async (check: () => unknown) => {
    for (let i = 0; i < 300 && !check(); i++) await sleep(20)
    assert.ok(check(), `still not so: ${check}`)
  }
  const view = () => game.view('strip', 200, 14)
  return { game, box, copy, until, view }
}
const claude = (text: string) => ({ [CLAUDE]: text })
const stored = (files: Record<string, string>) => JSON.parse(files[STORE] ?? '{}')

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
