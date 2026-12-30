import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import type { KeyEvent } from 'gpui-kit'

import { emptySave } from '../../src/game/save'
import type { TextRun } from '../../src/game/sprite'
import type { Drawn } from '../../src/herdr/game'
import { focusOf, isStray, keyOf, piecesOf, placeOf, wordsOf } from '../../src/herdr/grid'
import type { Outside } from '../../src/herdr/host'
import { ART, CHAINS, LIST, member } from '../game/world'
import { NOON, pictureOf } from './scenes'

const NONE = { shift: false, control: false, alt: false, platform: false, function: false }
const pressed = (key: string, more: Partial<KeyEvent> = {}): KeyEvent => ({
  key,
  keystroke: key,
  modifiers: NONE,
  ...more,
})
const noPaste = () => undefined

// The cell each piece starts on.
const startsOf = (line: Parameters<typeof piecesOf>[0]) => {
  let x = 0
  return piecesOf(line).map(({ text, cells }) => [text, (x += cells) - cells])
}

test('every word starts on its own cell, whatever is drawn before it', () => {
  assert.deepEqual(
    startsOf([
      ['│ ₽ 99 ─┐', '#1', '#2'],
      ['go on', '', ''],
    ]),
    [
      ['│', 0],
      [' ', 1],
      ['₽', 2],
      [' ', 3],
      ['99', 4],
      [' ', 6],
      ['─', 7],
      ['┐', 8],
      ['go', 9],
      [' ', 11],
      ['on', 12],
    ],
  )
  assert.deepEqual(
    startsOf([['✨ Eevee', '', '']]),
    [
      ['✨', 0],
      [' ', 2],
      ['Eevee', 3],
    ],
    'the game gives ✨ two cells',
  )
  assert.deepEqual(startsOf([['▀▀▄', '#1', '']]), [
    ['▀▀', 0],
    ['▄', 2],
  ])
  assert.equal(
    wordsOf([
      [[' ▀▀ ', '', '']],
      [
        [' What? ', '', ''],
        ['▄', '', ''],
      ],
    ]),
    'What?',
  )
})

test('a screen stays clear of the notifications at the lower right, and inside a window too narrow for that', () => {
  const app = { width: 1280, height: 820 }
  const menu = { width: 480, height: 224 }
  // A click in shares of the window's width, over a scene whose top is so many points from the window's bottom.
  const at = (x: number, bottom = 154) => ({ x: x / app.width, bottom })
  assert.deepEqual(placeOf(menu, app, 1, at(400)), { x: 400, y: 442 })
  assert.deepEqual(placeOf(menu, app, 1, at(900)), { x: 420, y: 442 }, 'on the right half it ends at the click')
  assert.deepEqual(placeOf(menu, app, 1, at(1200)), { x: 440, y: 442 })
  assert.deepEqual(placeOf(menu, app, 1, at(600, 720)), { x: 440, y: 0 })
  assert.deepEqual(placeOf({ width: 800, height: 384 }, app, 1), { x: 120, y: 218 })
  assert.deepEqual(placeOf({ width: 320, height: 160 }, app, 1), { x: 480, y: 330 }, 'a small one is in the middle')
  assert.deepEqual(placeOf(menu, { width: 600, height: 400 }, 1, at(1200)), { x: 0, y: 22 }, 'the window made smaller')
  assert.deepEqual(placeOf(menu, app, 1.5, at(400)), { x: 20, y: 253 }, 'zoomed')
})

test('the second press of a double click acts only on the screen the first one met', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  assert.equal(isStray(1, w.screen()!), false)
  // Whose menu it is, the walking party decides.
  w.click('ITEM')
  await w.says('BAG: give to')
  assert.equal(isStray(2, w.screen()!), true, 'it would give what lies under the pointer')
  assert.equal(isStray(3, w.screen()!), true)
  assert.equal(isStray(1, w.screen()!), false, 'a click of its own')
  assert.equal(isStray(2, w.screen()!), false, 'twice on the same screen, as on the arrows of a long list')
})

test("a double click on the Mart's Buy doesn't press the Sail that takes its place", () => {
  const mart = (button: string) => ({
    element: 'mart',
    lines: [[[' Tickets ', '', '']], [[button, '', '']]] as TextRun[][],
  })
  assert.equal(isStray(1, mart('Buy ₽150,000')), false)
  assert.equal(isStray(2, mart('Buy ₽150,000')), false)
  assert.equal(isStray(2, mart(' Sail ')), true)
  assert.equal(isStray(1, mart(' Sail ')), false)
})

test('a key reaches the game under the name its screens know, and a shortcut never does', () => {
  const got = (e: KeyEvent, pasted = noPaste as () => string | undefined) => keyOf(e, pasted)
  assert.deepEqual(got(pressed('enter', { key_char: '\n' })), { key: 'return' })
  assert.equal(got(pressed('enter', { is_held: true })), null)
  for (const key of ['up', 'down', 'left', 'right', 'backspace', 'space']) assert.deepEqual(got(pressed(key)), { key })
  assert.deepEqual(got(pressed('s', { key_char: 'S', modifiers: { ...NONE, shift: true } })), { key: 'S', shift: true })
  assert.deepEqual(got(pressed(',', { key_char: '<', modifiers: { ...NONE, shift: true } })), { key: '<', shift: true })
  assert.equal(got(pressed('e', { modifiers: { ...NONE, alt: true } })), null, 'an accent waiting for its letter')
  // AltGr, as Windows tells of it: ż on a Polish keyboard, @ on a Czech one.
  const altGr = { ...NONE, control: true, alt: true }
  assert.deepEqual(got(pressed('z', { key_char: 'ż', modifiers: altGr })), { key: 'ż' })
  assert.deepEqual(
    got(pressed('v', { key_char: '@', modifiers: altGr }), () => 'pasted'),
    { key: '@' },
  )
  assert.equal(got(pressed('q', { modifiers: altGr })), null, 'a shortcut')
  const cmd = { modifiers: { ...NONE, platform: true } }
  assert.equal(got(pressed('q', cmd)), null)
  assert.equal(got(pressed('v', cmd)), null, 'nothing to paste')
  assert.equal(got(pressed('v', cmd), () => 'x'.repeat(999))!.key.length, 201)
})

const CLAUDE = '/claude/plugins/store/pokemon_claude-code-pokemon-a.json'
const party = [member('pikachu'), member('eevee'), member('charmander')]
// Each test's own copy of the game.
let copies = 0
async function open(save: object = {}) {
  const { game } = (await import(`../../src/herdr/game.ts?test=${++copies}`)) as typeof import('../../src/herdr/game')
  const files: Record<string, string> = { [CLAUDE]: JSON.stringify({ save: { ...emptySave(), party, ...save } }) }
  const toasts: string[] = []
  let filled = ''
  const outside: Outside = {
    read: async path => files[path] ?? null,
    write: async (path, text) => void (files[path] = text),
    exec: async cmd => ({ code: 0, stdout: cmd === 'sh' ? CLAUDE.split('/').at(-1)! : '' }),
    async fetch(url) {
      const name = url.split('/').filter(Boolean).at(-1)!
      const answer = url.endsWith('pokemon.json')
        ? LIST
        : url.includes('pokemon-species')
          ? {
              evolution_chain: {
                url: `https://pokeapi.co/api/v2/evolution-chain/${LIST.findIndex(s => s.name === name)}/`,
              },
            }
          : { chain: CHAINS[LIST[Number(name)]?.name ?? ''] }
      return { status: 200, text: url.includes('/colorscripts/') ? ART : JSON.stringify(answer) }
    },
    agents: () => [],
    now: () => Date.now() + NOON,
    toast: text => (toasts.push(text), () => {}),
    fill: text => void (filled += text),
    home: '/home',
    dataDir: '/data',
    claudeDir: '/claude',
    codexDir: '/codex',
    piDir: '/pi',
    hook: '/hook.mjs',
  }
  const timers: NodeJS.Timeout[] = []
  game.start(outside)
  timers.push(setInterval(game.beat, 50))
  const until = async (check: () => unknown, tries = 300) => {
    for (let i = 0; i < tries && !check(); i++) await sleep(20)
    assert.ok(
      check(),
      `still not so: ${check}\n${toasts.join('\n')}\n${JSON.stringify(game.state())}\n${screen() && wordsOf(screen()!.lines)}`,
    )
  }
  const strip = () => game.view('strip', 200, 14)
  const screen = () => game.view('screen', 100, 24) as Extract<Drawn, { kind: 'cells' }> | null
  const says = (text: string) => until(() => screen() && wordsOf(screen()!.lines).includes(text))
  const key = (e: KeyEvent, pasted = '') =>
    game.input(
      'screen',
      keyOf(e, () => pasted),
    )
  // As a pointer does: on the middle of the first control that has this text on it.
  const click = (text: string) => {
    const { lines, hits } = screen()!
    const at = lines.map(runs => runs.map(([t]) => t).join(''))
    const hit = hits.find(h => at[h.y]!.slice(h.x0, h.x1).includes(text))
    assert.ok(hit, `no ${text} among\n${at.join('\n')}`)
    game.input('screen', { type: 'down', button: 'left', x: (hit.x0 + hit.x1) >> 1, y: hit.y })
  }
  const menu = async () => {
    const red = () => (strip() ? pictureOf((strip() as any).scene).pixels.indexOf(0xff0000) : -1)
    await until(() => red() >= 0)
    const at = red()
    game.input('strip', { x: (at % 200) + 0.5, y: Math.floor(at / 200) + 0.5 })
    await says('SUMMARY')
  }
  const saved = () => JSON.parse(files['/data/store.json']!).save
  const isShut = () => until(() => screen() === null && !(game.state() as any).menu)
  return {
    game,
    toasts,
    filled: () => filled,
    until,
    screen,
    says,
    key,
    click,
    menu,
    saved,
    isShut,
    stop: () => timers.forEach(clearInterval),
  }
}

test('the menu by pointer: a row opens its screen, a question takes its answer', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  w.click('MOVE TO PC')
  await w.says('TO THE PC?')
  w.click('NO')
  await w.says('SUMMARY')
  w.click('MOVE TO PC')
  await w.says('TO THE PC?')
  w.click('YES')
  await w.until(() => w.saved().party.length === 2 && w.saved().box?.length === 1)
  await w.isShut()
})

test('a name typed, corrected, pasted into and saved; a key after a letter in the same moment is not lost', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  w.click('NICKNAME')
  await w.says('up to 12')
  for (const c of 'Sparx') w.key(pressed(c.toLowerCase(), { key_char: c }))
  w.key(pressed('backspace'))
  await w.says('Spar▏')
  w.key(pressed('v', { modifiers: { ...NONE, platform: true } }), 'ky')
  w.key(pressed('enter'))
  await w.until(() => w.saved().party.some((m: any) => m.nickname === 'Sparky'))
  await w.isShut()
})

test('a pasted word is text, even one that names a key', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  w.click('NICKNAME')
  await w.says('up to 12')
  w.key(pressed('v', { modifiers: { ...NONE, platform: true } }), 'up')
  await w.says('up▏')
})

test('closing the window closes what it shows, from any depth, and changes nothing', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  w.click('RELEASE')
  await w.says("can't be undone")
  w.game.close()
  await w.isShut()
  w.game.input('strip', { press: 'shop' })
  await w.says('MART')
  w.game.close()
  await w.isShut()
  assert.match(await w.game.command('pokemon', 'restart'), /confirmation is open/)
  await w.says('Restart your journey')
  w.game.close()
  await w.isShut()
  assert.equal(w.saved().party.length, 3)
  assert.deepEqual(
    w.toasts.filter(text => text.startsWith('Pokémon')),
    [],
  )
})

test('a click beside the panel closes the menu, however deep it is', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  w.click('SUMMARY')
  await w.says('friendship')
  const { x1 } = w.screen()!.box!
  w.game.input('screen', { type: 'down', button: 'left', x: x1 + 3, y: 2 })
  await w.isShut()
})

test('an evolution over a window is drawn at full speed, takes no letters, and is over once it is closed', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  w.game.close()
  await w.isShut()
  w.game.opened(true)
  await sleep(100)
  await w.game.command('pokemon-play', 'evolve white')
  await w.until(() => w.screen()?.element === 'scene')
  assert.ok(w.screen()!.film)
  const from = w.game.changes('screen')
  for (let i = 0; i < 50; i++) (w.screen(), await sleep(20))
  assert.ok(w.game.changes('screen') - from > 4)
  w.key(pressed('l'))
  await sleep(200)
  assert.equal(w.filled(), '')
  w.game.close()
  await w.until(() => !w.game.state().film && w.screen() === null)
})

// A stone used in one of Herdr's windows.
const EVOLVES = { party: [member('eevee', { id: 'e', gender: 'male' })], bag: { 'water-stone': 1 } }
const INTO = { number: 134, form: 'regular' }
const STARTERS = { kanto: { species: 'eevee' }, johto: { species: 'chikorita' } }
const evolve = ({ game }: Awaited<ReturnType<typeof open>>) =>
  game.act({ do: 'evolve', id: 'e', as: 'eevee|regular', into: INTO, item: 'water-stone' }, 'an-act')
const isSoon = async (answer: ReturnType<typeof evolve>) =>
  assert.equal((await Promise.race([answer, sleep(1500)]))?.text, 'Eevee evolved into Vaporeon!')

test("a window doesn't give away what comes of an evolution that still plays", async t => {
  const w = await open(EVOLVES)
  t.after(w.stop)
  const species = () => w.game.desk()?.party[0]!.species
  await w.menu()
  w.game.close()
  await w.isShut()
  assert.equal(species(), 'eevee')
  w.game.opened(true)
  await sleep(100)
  const answer = evolve(w)
  await w.until(() => w.screen()?.film)
  await sleep(1000)
  assert.equal(species(), 'eevee')
  w.game.close()
  assert.equal((await answer)!.text, 'Eevee evolved into Vaporeon!')
  assert.equal(species(), 'vaporeon')
})

test('nor of one asked for by a command, not even for a moment before it plays', async t => {
  const w = await open(EVOLVES)
  t.after(w.stop)
  const species = () => w.game.desk()?.party[0]!.species
  await w.menu()
  w.game.close()
  await w.isShut()
  w.game.opened(true)
  await sleep(100)
  const seen = new Set([species()])
  const look = setInterval(() => seen.add(species()), 5)
  t.after(() => clearInterval(look))
  void w.game.command('pokemon', 'give water-stone eevee')
  await w.until(() => w.screen()?.film)
  await sleep(1000)
  assert.deepEqual([...seen], ['eevee'])
  w.game.close()
  await w.until(() => species() === 'vaporeon')
})

test('an evolution that can have no screen now is told at once: the strip hidden, or a question of the game open', async t => {
  const hidden = await open(EVOLVES)
  t.after(hidden.stop)
  await hidden.menu()
  hidden.game.close()
  await hidden.isShut()
  hidden.game.opened(true)
  await sleep(100)
  const answer = evolve(hidden)
  await hidden.until(() => hidden.screen()?.film)
  hidden.game.view('strip', 0, 14)
  await isSoon(answer)

  const journey = { current: 'johto', tickets: ['johto'], starters: { kanto: { species: 'eevee' }, johto: 'due' } }
  const asks = await open({ ...EVOLVES, journey })
  t.after(asks.stop)
  await asks.until(() => asks.game.view('strip', 200, 14) && asks.screen()?.element === 'dialog')
  asks.game.opened(true)
  await sleep(100)
  await isSoon(evolve(asks))
})

test('one asked for during a crossing that was closed plays after it', async t => {
  const w = await open({ ...EVOLVES, journey: { current: 'kanto', tickets: ['johto'], starters: STARTERS } })
  t.after(w.stop)
  await w.menu()
  w.game.close()
  await w.isShut()
  await w.game.act({ do: 'sail', to: 'johto' }, 'a-crossing')
  await w.until(() => w.screen()?.element === 'scene')
  w.game.close()
  await w.until(() => w.screen() === null)
  w.game.opened(true)
  await sleep(100)
  void evolve(w)
  await w.until(() => w.screen()?.film, 600)
})

test('one who closes a crossing and sails again at once sees the next one', async t => {
  const w = await open({ ...EVOLVES, journey: { current: 'kanto', tickets: ['johto'], starters: STARTERS } })
  t.after(w.stop)
  await w.menu()
  w.game.close()
  await w.isShut()
  await w.game.act({ do: 'sail', to: 'johto' }, 'there')
  await w.until(() => w.screen()?.element === 'scene')
  w.game.close()
  await w.until(() => w.screen() === null)
  await sleep(300)
  assert.equal(w.screen(), null, 'the closed one stays away')
  await w.game.act({ do: 'sail', to: 'kanto' }, 'and-back')
  await w.until(() => w.screen()?.element === 'scene')
})

test('one asked for by a command plays over an open window too', async t => {
  const w = await open(EVOLVES)
  t.after(w.stop)
  await w.menu()
  w.game.close()
  await w.isShut()
  w.game.opened(true)
  await sleep(100)
  await w.game.command('pokemon', 'give water-stone eevee')
  await w.until(() => w.screen()?.film)
})

test('an evolution closed while it plays stays away', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  await w.game.command('pokemon-play', 'evolve white')
  await w.until(() => w.screen()?.element === 'scene')
  w.game.close()
  await w.until(() => w.screen() === null)
  await sleep(500)
  assert.equal(w.screen(), null)
})

test('a screen that stands still asks for no new drawing while the party walks on', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  await sleep(300)
  const [screen, strip] = [w.game.changes('screen'), w.game.changes('strip')]
  await sleep(1500)
  assert.equal(w.game.changes('screen'), screen)
  assert.ok(w.game.changes('strip') > strip)
})

test('a letter typed where the Mart had the keys goes to the command box', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  w.game.close()
  await w.isShut()
  w.game.input('strip', { press: 'shop' })
  await w.says('MART')
  w.key(pressed('q'))
  await w.isShut()
  await w.until(() => w.filled() === 'q')
  assert.deepEqual(w.toasts, ['Brought your party over from Claude Code. The two saves are separate from now on.'])
})

test('letters typed to an evolution that took the keys go to the command box, and its other keys nowhere', async t => {
  const w = await open()
  t.after(w.stop)
  await w.menu()
  await w.game.command('pokemon-play', 'evolve white')
  await w.until(() => w.screen()?.element === 'scene')
  for (const key of ['enter', 'up', 'l', 's']) w.key(pressed(key))
  await sleep(200)
  assert.equal(w.filled(), 'ls')
})

test('Backspace and Enter in the same moment save the cleared name', async t => {
  const w = await open({ party: party.map(m => ({ ...m, nickname: 'X' })) })
  t.after(w.stop)
  await w.menu()
  w.click('NICKNAME')
  await w.says('X▏')
  w.key(pressed('backspace'))
  w.key(pressed('enter'))
  await w.isShut()
  assert.equal(w.saved().party.filter((m: any) => m.nickname).length, 2)
})

test('the keyboard goes back to the pane it came from, a terminal alone only where there is no pane', () => {
  assert.deepEqual(focusOf({ pane: 'p', terminal: 't' }), { pane: 'p' })
  assert.deepEqual(focusOf({ pane: null, terminal: 't' }), { terminal: 't' })
  assert.equal(focusOf({ pane: null, terminal: null }), null)
  assert.equal(focusOf(null), null)
})
