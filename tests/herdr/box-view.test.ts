// The command box, the dialog of the agents, the ball and the strip's render themselves, on a stand-in for Herdr that remembers
// what was asked of it.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'
import { runInThisContext } from 'node:vm'

const herdr = {
  ran: [] as string[],
  closed: [] as string[],
  told: [] as string[],
  rows: [] as number[],
  waiting: [] as ((command: string) => void)[],
}
let isBroken = false
let isHidden = false
let zoomed = 1
let isChecking = false
let given: object = {}
// The window opened last, as it was asked for.
let asks: any
// As on a Mac, wherever the tests run.
Object.defineProperty(process, 'platform', { ...Object.getOwnPropertyDescriptor(process, 'platform'), value: 'darwin' })
Object.assign(globalThis, {
  herdrs: herdr,
  isBroken: () => isBroken,
  isHidden: () => isHidden,
  zoomed: () => zoomed,
  isChecking: () => isChecking,
  given: () => given,
  opens: (how: object) => (asks = how),
})
// An element keeps the last arguments of each call on it, and all its children.
const KIT = `
  const el = of => new Proxy(of, { get: (_, k) => (k === 'of' ? of : k === 'when' ? (is, then) => (is ? then(el(of)) : el(of)) : (...a) => ((of[k] = a), /^child/.test(k) && (of.kids ??= []).push(a), (typeof a[0] === 'string' && (of[k + ' ' + a[0]] = a[1])), el(of))) })
  export const div = () => el({}), h_flex = () => el({ isRow: true }), v_flex = div, image = div, Button = { new: div }, Input = { new: div }, Scrollbar = { vertical: div }, Popup = { new: div }, svg = src => el({ src }), v_virtual_list = div, View = class {}
  export const ScrollHandle = { new: () => ({ offset: () => ({ y: 0 }), viewport_size: () => ({ height: 90 }), scroll_to_item(i) { if (this.isGone) throw new Error('released'); globalThis.herdrs.rows.push(i) }, release() { this.isGone = true } }) }
  export const VirtualListScrollHandle = ScrollHandle, PathBuilder = {}
  export const InputState = { new() {
    let text = '', range = { start: 0, end: 0 }
    const on = {}
    return {
      on: (e, fn) => (on[e] = fn), focus() { if (on.gone) throw new Error('released') }, release() { on.gone = true }, value: () => text, set_value: t => void (text = t),
      selected_range: () => range, set_selected_range: r => void (range = r),
      replace(t) { text = text.slice(0, range.start) + t + text.slice(range.end); range = { start: range.start + t.length, end: range.start + t.length }; on.change() },
    }
  } }
  const h = globalThis.herdrs
  export const settings = () => ({ zoom: globalThis.zoomed(), font_family: 'Menlo' }), theme = () => ({ background: '#101010', foreground: '#eeeeee', muted: '#999999' })
  export const focused = () => ({ pane: 'p1', terminal: 't1' }), run = (name, args) => void h.ran.push([name, args?.id ?? args?.pane ?? args?.child].filter(Boolean).join(' '))
  export const notify = ({ title }) => void h.told.push(title), closeOverlay = id => void h.closed.push(id)
  export const openOverlay = ({ kind, props, ...how }) => (globalThis.opens(how), h.ran.push('open ' + (props.to ?? props.how ?? [kind, props.hasKeys])), 'o1')
  export const checking = () => globalThis.isChecking(), props = () => globalThis.given(), window = () => ({ visible: true }), setShared = () => {}, shared = () => null
  export const exec = async () => { await globalThis.held?.(); if (globalThis.isBroken()) throw new Error('no Git'); return { code: 0, stdout: '' } }, home = () => '/home', appHome = () => '/app'
  export const layout = () => globalThis.shows?.() ?? ({ children: [{ id: 'pokemon', hidden: globalThis.isHidden(), size: { px: 197 }, content: { mod: 'pokemon' } }] })
  export const nextCommand = () => new Promise(done => h.waiting.push(done))`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})
const { Box, fitting, giveWay, isBoxDue, openBox, rowsOf, scrollRows } = await import('../../src/herdr/box')
const { agentPages, ConnectView, connectState, openConnect } = await import('../../src/herdr/connect-view')
const { ballButton } = await import('../../src/herdr/button')
const { Cut, reread, slack, viewport } = await import('../../src/herdr/cells')
const { P } = await import('../../src/herdr/strip')
const { default: Pokemon } = await import('../../src/herdr/main')
const { closeScreen, hasKeys, openScreen, overlay, point, pressKey, Screen } = await import('../../src/herdr/screen')
const { game } = await import('../../src/herdr/game')
const { noticeOf, sharePages } = await import('../../src/herdr/shared')
const { connect } = await import('../../src/herdr/connect')
const { wordsOf } = await import('../../src/herdr/grid')
const { act: menuAct, menuHeight, menuView, openMenu } = await import('../../src/game/party-menu')
const { member } = await import('../game/world')
const { outcomeOf } = await import('../../src/hook/outcome')
const { folderKey } = await import('../../src/hook/folder')
const { after, before, event, RUNS } = await import('./payloads')
const { claude, open: openGame, save, stored } = await import('./opened')
const { ballsNow } = await import('../../src/game/catch')

// The game's own, before the tests' stand-in.
const play = game.command

let clock = 0
let asked: string[] = []
let answer: (line: string) => Promise<string> | string
beforeEach(t => {
  asked = []
  for (const list of Object.values(herdr)) list.length = 0
  answer = line => `${line} done.`
  clock = 1_000_000
  const { mock } = t as TestContext
  mock.method(Date, 'now', () => clock)
  mock.method(game, 'suggest', async () => [])
  mock.method(game, 'toast', (text: string) => void herdr.told.push(text))
  mock.method(
    game,
    'command',
    async (command: string, args: string) => (asked.push(`${command} ${args}`), answer(args)),
  )
})
let tick = () => {}
const open = () =>
  new Box('mod-pokemon', {
    bind_keys() {},
    focus_handle() {},
    timer: { every: (_: number, fn: any) => (tick = () => fn({ notify() {} })) },
  } as any)
const enter = async (box: InstanceType<typeof Box>, line = '') => {
  if (line) box.type('', line)
  box.type('enter', '')
  await soon()
}

test('Enter runs a line once: again only when it is typed again', async () => {
  const box = open()
  await enter(box, 'buy rare-candy')
  clock += 5000
  await enter(box)
  assert.deepEqual(asked, ['pokemon buy rare-candy'])
  await enter(box, 'buy rare-candy')
  assert.equal(asked.length, 2)
  box.close()
})

test("the palette's Enter, still held, runs nothing; pressed anew it shows the party, once", async () => {
  const box = open()
  clock += 300
  await enter(box)
  assert.deepEqual(asked, [])
  clock += 700
  await enter(box)
  clock += 700
  await enter(box)
  assert.deepEqual(asked, ['pokemon party'])
  box.close()
})

for (const [way, ms] of [
  ['back', -3_600_000],
  ['back', -86_400_000],
  ['forward', 3_600_000],
  ['forward', 86_400_000],
] as const)
  test(`with the clock set ${way} ${Math.abs(ms) / 3_600_000} h, the first Enter counts, and no old line gives the keys away`, async () => {
    const box = open()
    clock += ms
    await enter(box)
    assert.deepEqual(asked, ['pokemon party'])
    await enter(box, 'restart')
    clock += ms
    assert.equal(giveWay(), false)
    box.close()
  })

test('closed, it gives the keys back to the terminal; to a screen its own line opened, it leaves them', async () => {
  const box = open()
  box.press('escape')
  assert.deepEqual(herdr.closed, ['mod-pokemon'])
  box.close()
  assert.deepEqual(herdr.ran, ['pane.focus p1'])
  herdr.ran.length = 0
  const other = open()
  await enter(other, 'restart')
  assert.equal(giveWay(), true)
  other.close()
  assert.deepEqual(herdr.ran, [])
})

test('mart, dex and box alone open their window, which gets the keys; with a name behind them they are answered', async t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  t.after(() => Object.assign(globalThis, { window }))
  for (const [line, to] of [
    ['mart', 'mart'],
    ['Dex', 'dex'],
    ['/pokedex', 'dex'],
    ['/pokemon box', 'box'],
  ] as const) {
    herdr.ran.length = herdr.closed.length = 0
    const box = open()
    await enter(box, line)
    box.close()
    assert.deepEqual([herdr.closed, herdr.ran], [['mod-pokemon'], [`open ${to}`]], line)
    clock += 5000
  }
  assert.deepEqual(asked, [])
  const box = open()
  await enter(box, 'box eevee')
  assert.deepEqual(asked, ['pokemon box eevee'])
  box.close()
})

const partsOf = (el: any): any[] => [el, ...(el?.of?.kids ?? []).flat(9).flatMap(partsOf)]
const signs = () => {
  const copy = new (Pokemon as any)()
  copy.width = 1000
  const timers: (() => void)[] = []
  const waits: number[] = []
  const cx = {
    notify() {},
    stop_propagation() {},
    timer: { after: (ms: number, fn: any) => (waits.push(ms), timers.push(() => fn(cx))) },
  }
  const lines = [[['🛒 ₽ 50,000 ', '', '']], [[' +₽20 ', '', '']]]
  let drawn: any
  // The money has no place there while a wild Pokémon is out.
  const draw = (balls?: unknown) => (
    (drawn = copy.signs(balls ? [] : [{ element: 'shop', lines }], balls)),
    [...copy.presses.keys()].sort()
  )
  const parts = () => partsOf(drawn)
  // Herdr tells the element that listens for it.
  const edge = (row: string) => parts().find(el => el?.of?.id?.[0] === `${row}-edge`)
  const point = (isOver: boolean, row = 'menu') => edge(row).of.on_hover[0](isOver, cx)
  // What the balls say, the one that flies first, as a screen reader has it and as it is written.
  const said = () => partsOf(edge('balls')).flatMap(el => el?.of?.accessibility_label ?? [])
  const written = () => partsOf(edge('balls')).filter(el => typeof el === 'string')
  return {
    copy,
    cx,
    timers,
    waits,
    parts,
    edge,
    point,
    draw,
    said,
    written,
    press: (id: string) => copy.presses.get(id)(cx),
  }
}
const PAGES = ['menu-party', 'menu-dex', 'menu-box', 'menu-mart', 'menu-region']

test('Menu opens into the five pages, and stays open for a hand that slips off and comes back', () => {
  const { copy, timers, waits, parts, point, draw } = signs()
  assert.deepEqual(draw(), ['menu', 'shop'])
  for (const text of ['Menu', '50,000', '+20']) assert.ok(parts().includes(text), text)
  point(true)
  assert.deepEqual(draw(), ['menu', ...PAGES.toSorted(), 'shop'])
  assert.ok(parts().includes('PC Box'))
  point(false)
  assert.equal(copy.out, 'menu', 'not at once')
  point(true)
  timers.shift()!()
  assert.equal(copy.out, 'menu', 'it came back')
  point(false)
  timers.shift()!()
  assert.equal(copy.out, null)
  assert.deepEqual(waits, [1500, 1500])
  assert.deepEqual(draw(), ['menu', 'shop'])
  // On a narrow strip they are their pictures, named under the pointer, and the money makes room for them.
  copy.width = 300
  point(true)
  assert.deepEqual(draw(), ['menu', ...PAGES.toSorted()])
  assert.ok(!parts().includes('PC Box'))
  assert.ok(parts().some(el => el?.of?.tooltip?.[0] === 'PC Box'))
  // Beside Menu there is room for all of them, or they go on under it, none cut off.
  const lines = () => parts().filter(el => el?.of?.flex_wrap).length
  assert.equal(lines(), 1)
  copy.width = 200
  assert.deepEqual(draw(), ['menu', ...PAGES.toSorted()])
  assert.equal(lines(), 2)
})

test("Menu has a picture of its own, none of the five pages'", () => {
  const { copy, parts, point, draw } = signs()
  const pictures = () => parts().flatMap(el => JSON.stringify(el?.of ?? null).match(/icons\/\w+\.svg/g) ?? [])
  draw()
  assert.ok(pictures().includes('icons/menu.svg'))
  copy.width = 300
  point(true)
  draw()
  const seen = pictures()
  assert.equal(seen.filter(p => p === 'icons/dex.svg').length, 1, 'the Pokédex page alone')
  assert.equal(seen.filter(p => p === 'icons/menu.svg').length, 1)
})

test('the money is off a strip too narrow for it, and what was earned goes before it', () => {
  const { copy, parts, draw } = signs()
  const shows = (width: number) => {
    copy.width = width
    return [draw().includes('shop'), parts().includes('+20')]
  }
  assert.deepEqual([1000, 215, 130].map(shows), [
    [true, true],
    [true, false],
    [false, false],
  ])
})

test('Menu pressed keeps its pages without the pointer, until it is pressed again or one is chosen', t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  const { copy, timers, point, draw, press } = signs()
  t.after(() => Object.assign(globalThis, { window }))
  draw()
  // As a mouse does it: it is over Menu before it presses.
  point(true)
  press('menu')
  point(false)
  timers.shift()!()
  assert.equal(copy.out, 'menu')
  press('menu')
  assert.equal(copy.out, null)
  press('menu')
  draw()
  press('menu-box')
  assert.deepEqual([copy.out, copy.isPinned, herdr.ran], [null, false, ['open box']])
})

const BAG = { 'great-ball': 5, 'ultra-ball': 99, 'net-ball': 999, 'timer-ball': 1 }
const ballsFor = (bag: Record<string, number>, chosen: string, name = 'Squirtle', rate = 45, broke = 0) =>
  ballsNow(bag, chosen, { phase: 'day', wild: { name, types: [name === 'Eevee' ? 'normal' : 'water'], rate, broke } })

test('while a wild Pokémon is out, the ball that flies has the place of the money, and shows the others you have', () => {
  const { copy, timers, point, draw, said, written, press } = signs()
  const balls = ballsFor(BAG, 'great-ball')
  assert.deepEqual(draw(balls), ['balls', 'menu'])
  // No chance anywhere: a throw keeps its tension.
  assert.deepEqual(written(), ['Great Ball', '×5'])
  assert.deepEqual(said(), ['Great Ball flies next, 5 left. Change the ball'])

  // Shut as Menu is, by a hand that has left for long enough.
  point(true, 'balls')
  assert.deepEqual(draw(balls), [
    'ball-net-ball',
    'ball-poke-ball',
    'ball-timer-ball',
    'ball-ultra-ball',
    'balls',
    'menu',
  ])
  assert.deepEqual(written(), [
    ...['Great Ball', '×5'],
    ...['Poké', 'free', 'Ultra', '×99', 'Net', 'best', '×999', 'Timer', '×1'],
  ])
  assert.deepEqual(said(), [
    'Great Ball flies next, 5 left. Change the ball',
    'Poké Ball, free',
    'Ultra Ball, 99 left',
    'Net Ball, 999 left, your best',
    'Timer Ball, 1 left, it waits until the Pokémon breaks free once',
  ])
  point(false, 'balls')
  point(true, 'balls')
  timers.shift()!()
  assert.equal(copy.out, 'balls', 'it came back')
  point(false, 'balls')
  timers.shift()!()
  assert.equal(copy.out, null)

  // One is open at a time, and the pointer that goes from one to the other shuts neither the wrong one nor late.
  press('balls')
  assert.deepEqual([copy.out, copy.isPinned], ['balls', true])
  point(true)
  assert.deepEqual([copy.out, copy.isPinned], ['menu', false])
  draw(balls)
  point(true, 'balls')
  point(false)
  timers.shift()!()
  assert.equal(copy.out, 'balls')
})

test('no chance is told on the strip, however sure or small it is', () => {
  const { copy, point, draw, parts } = signs()
  draw(ballsFor(BAG, 'net-ball'))
  point(true, 'balls')
  for (const [name, rate] of [
    ['Eevee', 0.5],
    ['Eevee', 254],
    ['Squirtle', 45],
  ] as const)
    for (const chosen of ['great-ball', 'poke-ball', 'net-ball']) {
      draw(ballsFor(BAG, chosen, name, rate))
      const all = parts().flatMap(el =>
        typeof el === 'string' ? [el] : [el?.of?.accessibility_label?.[0], el?.of?.tooltip?.[0]].filter(Boolean),
      )
      assert.ok(all.length > 9)
      assert.deepEqual(
        all.filter(text => /%|chance|sure/.test(text)),
        [],
      )
    }
  assert.equal(copy.out, 'balls')
})

const MOVES = [
  { id: 'flamethrower', name: 'Flamethrower', type: 'fire', note: 'super effective' },
  { id: 'struggle', name: 'Struggle', type: null, note: 'no effect' },
] as const
const FIGHT = {
  foe: { name: 'Pidgey', level: 9, isShiny: true, hp: 46 },
  party: [{ name: 'Charmander', level: 12, hp: 83, isDown: false }],
  moves: { actor: 0, of: 'Charmander', rows: MOVES },
  hint: null,
  words: null,
}
// The strip with a fight on it, its one Pokémon in the middle at `x`.
const fighting = (t: TestContext, width = 1000, x = 60) => {
  const it = signs()
  const { copy, cx } = it
  copy.width = width
  copy.handle = { focus() {} }
  copy.figures = { width: Math.ceil(width / P), height: 28, layers: [], spots: { party: [{ x, up: 0 }], pops: [] } }
  t.mock.method(copy, 'watch', () => {})
  Object.assign(cx, { spawn: (work: any) => work(cx) })
  const asked = t.mock.method(game, 'input', async () => {})
  const balls = ballsFor(BAG, 'great-ball')
  let line: any
  const draw = (fight: object) => {
    copy.layRow({ kind: 'pixels', scene: copy.figures, pills: [], balls, fight, isDue: false })
    it.draw(balls)
    ;[line] = copy.fightRow()
    return partsOf(line).filter(el => typeof el === 'string')
  }
  const sent = () => asked.mock.calls.map(call => (call.arguments as unknown[])[1])
  return { ...it, draw, sent, line: () => line.of }
}

test('the moves say their type, their name and how they strike, and no number; pressed, the game is told which', t => {
  const { copy, draw, press, sent, line } = fighting(t)
  assert.deepEqual(draw(FIGHT), ['Flamethrower', 'super effective', 'Struggle', 'no effect'])
  assert.deepEqual(copy.said.slice(-3), [
    'Flamethrower, Fire type, super effective',
    'Struggle, no type, no effect',
    "More: Charmander's menu",
  ])
  press('move-flamethrower')
  press('more')
  line().on_key_down[0]({ key: 'escape' }, { spawn: (work: any) => work({}) })
  assert.deepEqual(sent(), [{ move: 'flamethrower' }, { more: 0 }, { shut: true }])
  // Something happens: its words have the place of the moves.
  assert.deepEqual(draw({ ...FIGHT, words: { actor: 0, text: 'Charmander used Struggle!' } }), [
    'Charmander used Struggle!',
  ])
  assert.deepEqual(draw({ ...FIGHT, moves: null, hint: 'Fight with Charmander' }), ['Fight'])
  press('hint')
  assert.deepEqual(sent().at(-1), { moves: 0 })
})

test('a move that asks stays where it is under the second press, and so does the row though its Pokémon walks on', t => {
  const { copy, draw, line } = fighting(t)
  const rows = (isAsking: boolean) => MOVES.map(move => ({ ...move, name: 'Bite', isAsking }))
  const at = () => [line().left[0], line().w[0]]
  draw({ ...FIGHT, moves: { ...FIGHT.moves, rows: rows(false) } })
  const before = at()
  copy.figures.spots.party[0].x += 20
  const asks = draw({ ...FIGHT, moves: { ...FIGHT.moves, rows: rows(true) } })
  assert.deepEqual(at(), before)
  assert.ok(asks.includes('Press again'))
  assert.ok(copy.said.some((text: string) => text.endsWith('It would make Pidgey faint. Press again to do it')))
})

test('the row lies between Menu and the balls, or under them where there is no room, and never past the edge', t => {
  for (let width = 260; width <= 1400; width += 20)
    for (const x of [0, width / P / 2, width / P]) {
      const { copy, draw, line } = fighting(t, width, x)
      draw(FIGHT)
      const { left, w, top } = line()
      assert.ok(left[0] >= 6 && left[0] + w[0] <= width - 6, `${left} and ${w} in ${width}`)
      assert.equal(top[0], copy.row.isLow ? 38 : 6)
      // The picture of the ball with its count at least, and Menu.
      if (!copy.row.isLow) assert.ok(left[0] >= 100 && left[0] + w[0] <= width - 70, `${left} and ${w} in ${width}`)
      t.mock.restoreAll()
    }
})

test('a click on the name over its head is a click on it, one at the feet of yours opens its moves', t => {
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  const { copy, cx, draw, sent } = fighting(t)
  const img = { pixels: [-1, 1, 1, 1], width: 2, height: 2 }
  copy.figures.layers = [{ img, left: 30, top: 20, clip: 26, who: 1 }]
  copy.figures.spots.foe = { x: 31, up: 6, width: 2 }
  draw(FIGHT)
  const [foe, feet] = ['wild', 0].map(who => copy.tagsIn(copy.figures).find((it: any) => it.tag.who === who).tag)
  for (const { left, top, w, h } of [foe, feet]) {
    const at = { x: left + w / 2, y: top + h / 2 }
    copy.click({ position: at, local_position: at }, cx)
  }
  const beside = { x: foe.left - 5, y: foe.top }
  copy.click({ position: beside, local_position: beside }, cx)
  assert.deepEqual(sent(), [{ foe: true }, { moves: 0 }, { x: beside.x / P, y: beside.y / P }])
})

test('with the moves open the pointer opens nothing beside them, and a press there shuts them', t => {
  const { copy, draw, point, press, sent } = fighting(t)
  draw(FIGHT)
  point(true, 'balls')
  point(true)
  assert.equal(copy.out, null)
  press('balls')
  assert.deepEqual([copy.out, sent()], ['balls', [{ shut: true }]])
})

test('a press on a ball uses it, and on one that would do no better only says why', async t => {
  const { copy, cx, point, draw, press } = signs()
  const asked = t.mock.method(game, 'input', async () => {})
  t.mock.method(copy, 'watch', () => {})
  Object.assign(cx, { spawn: (work: any) => work(cx) })
  const balls = ballsFor(BAG, 'great-ball')
  draw(balls)
  point(true, 'balls')
  draw(balls)
  press('ball-timer-ball')
  assert.deepEqual(herdr.told, ['Timer Ball: it waits until the Pokémon breaks free once.'])
  assert.deepEqual([copy.out, asked.mock.callCount()], ['balls', 0])
  press('ball-net-ball')
  assert.equal(copy.out, null)
  assert.deepEqual(asked.mock.calls[0]!.arguments, ['strip', { ball: 'net-ball' }])
})

test('the balls go with the visitor: the next one finds them shut; with the last one used the free one stays', () => {
  const { copy, point, draw, said, written, press } = signs()
  draw(ballsFor(BAG, 'great-ball'))
  press('balls')
  assert.deepEqual(draw(), ['menu', 'shop'])
  assert.equal(copy.out, null)
  // Nor are they open after a notice in their place, such as of a shared party out of reach.
  draw(ballsFor(BAG, 'great-ball'))
  press('balls')
  copy.scroll = { scroll_to_item() {} }
  copy.notice('Away', [])
  assert.equal(copy.out, null)
  const none = ballsFor({}, 'great-ball')
  assert.deepEqual(draw(none), ['balls', 'menu'])
  assert.deepEqual(said(), ['Poké Ball flies next, free'])
  point(true, 'balls')
  draw(none)
  assert.deepEqual([written(), said()], [['Poké Ball', 'free'], ['Poké Ball flies next, free']])
})

test('on a narrow strip the balls lose their names, then Menu makes way, then they go on under it', () => {
  const { copy, cx, point, draw, edge, parts, written } = signs()
  const balls = ballsFor({ ...BAG, 'dusk-ball': 5 }, 'great-ball')
  const at = (width: number) => {
    copy.width = width
    const signs = draw(balls)
    return [signs.includes('menu'), signs.length > 5, written().includes('Ultra'), written().includes('×99')]
  }
  // Shut, it goes as the money does.
  copy.width = 300
  assert.deepEqual(
    [draw(balls), written()],
    [
      ['balls', 'menu'],
      ['Great Ball', '×5'],
    ],
  )
  copy.width = 200
  assert.deepEqual([draw(balls), written()], [['balls', 'menu'], ['×5']])
  assert.ok(
    partsOf(edge('balls')).some(el => el?.of?.tooltip?.[0] === 'Great Ball flies next, 5 left. Change the ball'),
  )
  // Narrower still, as at 300%: its picture alone, then for as long Menu's too, so that it always says what flies.
  const words = () => parts().filter(el => typeof el === 'string')
  copy.width = 160
  assert.deepEqual([draw(balls), words()], [['balls', 'menu'], ['Menu']])
  copy.width = 126
  assert.deepEqual([draw(balls), words()], [['balls', 'menu'], []])
  copy.width = 90
  assert.deepEqual(draw(balls), ['menu'])
  copy.width = 1000
  draw(balls)
  point(true, 'balls')
  assert.deepEqual([1000, 800, 600, 300].map(at), [
    [true, true, true, true],
    [true, true, false, true],
    [false, true, false, true],
    [false, true, false, false],
  ])
  // Two to a line at least, or the last ones would be under the small strip's edge: at 126 their pictures alone.
  copy.width = 126
  assert.deepEqual([draw(balls).length, written()], [6, []])
  // With Menu open they make room for it, as the money does, and it keeps its word.
  copy.width = 320
  copy.fan(null, cx)
  draw(balls)
  point(true)
  assert.deepEqual([draw(balls), words()], [['menu', ...PAGES.toSorted()], ['Menu']])
})

test('by the keyboard a pick or Escape shuts the balls and leaves the keyboard on their sign', t => {
  const { copy, cx, point, draw, edge, press } = signs()
  t.mock.method(game, 'input', async () => {})
  t.mock.method(copy, 'watch', () => {})
  let focused = 0
  Object.assign(copy, { handle: { focus: () => focused++ } })
  Object.assign(cx, { spawn: (work: any) => work(cx) })
  const balls = ballsFor(BAG, 'great-ball')
  const key = (key: string) => edge('balls').of.on_key_down[0]({ key }, cx)
  draw(balls)
  // By the pointer the keys stay where the person was typing.
  point(true, 'balls')
  draw(balls)
  press('ball-net-ball')
  assert.equal(focused, 0)
  key('enter')
  press('balls')
  draw(balls)
  key('enter')
  press('ball-net-ball')
  assert.deepEqual([copy.out, focused], [null, 1])
  press('balls')
  key('escape')
  assert.deepEqual([copy.out, focused], [null, 2])
})

test('the money on the strip, and a right click on the ball, open the windows and leave the scene alone', t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  const { draw, press } = signs()
  t.after(() => Object.assign(globalThis, { window }))
  draw()
  press('shop')
  let stopped = 0
  clock += 5000
  ;(ballButton({ id: 'pokemon' }) as any).of['on_mouse_down right'](null, { stop_propagation: () => stopped++ })
  // Where the person was last.
  assert.deepEqual([herdr.ran, stopped], [['open mart', 'open mart'], 1])
})

test('shut right after it opened, it asks for the keys no more', () => {
  const box = open()
  tick()
  box.close()
  tick()
})

test('the clock set back, no box is waited for and no screen thought to have the keys until it has caught up', () => {
  openBox('')
  new Screen(
    { overlay: null } as any,
    {
      focus_handle: () => ({ is_focused: () => true }),
      timer: { every: (_: number, fn: any) => fn({ notify() {} }) },
    } as any,
  )
  assert.deepEqual([isBoxDue(), hasKeys()], [true, true])
  clock -= 3_600_000
  assert.deepEqual([isBoxDue(), hasKeys()], [false, false])
})

test('a screen that comes by itself leaves the box, its answer and the keys alone', async () => {
  const box = open()
  for (const line of ['party', 'nickname eevee Bo', 'release eevee', 'evolve auto']) {
    await enter(box, line)
    assert.equal(giveWay(), false, line)
  }
  await enter(box, '/pokemon-play evolve white')
  box.type('', 'x')
  assert.equal(giveWay(), false, 'the next line is being typed')
  assert.deepEqual(herdr.closed, [])
  box.close()
  assert.equal(giveWay(), null)
})

test('an answer that comes once the box is shut is told, a list is not', async () => {
  for (const [text, told] of [
    ['Bo it is.', ['Bo it is.']],
    ['Your party:\n  Pikachu', []],
  ] as const) {
    herdr.told.length = 0
    let done = (_: string) => {}
    answer = () => new Promise<string>(resolve => (done = resolve))
    const box = open()
    await enter(box, 'nickname eevee Bo')
    box.close()
    done(text)
    await soon()
    assert.deepEqual(herdr.told, told)
  }
})

test('a word that is no command and no Pokémon points to help', async () => {
  answer = () => 'No Pokémon called "hlep".'
  const box = open()
  await enter(box, 'hlep')
  assert.equal(box.answer, 'No Pokémon called "hlep".\nhelp lists every command.')
  box.close()
})

test('the caught part of a Pokédex bar is green, and the line is whole', async () => {
  answer = () => 'Pokédex\n  Gen 1  ██▓▓▓░░░░░  76/151 seen'
  const box = open()
  await enter(box, 'dex kanto')
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  const rows = partsOf(box.render()).find(el => el?.of?.id?.[0] === 'answer').of.children[0]
  Object.assign(globalThis, { window })
  box.close()
  const [title, bar] = rows.map((row: any) => row.of.child[0])
  assert.equal(title, 'Pokédex')
  assert.deepEqual(
    bar.of.children[0].map((run: any) => [run.of.child[0], run.of.text_color?.[0]]),
    [
      ['  Gen 1  ', undefined],
      ['██', '#3FA33F'],
      ['▓▓▓░░░░░  76/151 seen', undefined],
    ],
  )
})

test('the resting party can be let out from the strip', async t => {
  t.mock.method(game, 'state', () => ({ isOff: true }) as any)
  t.mock.method(game, 'trouble', () => null)
  t.mock.method(game, 'view', () => null)
  const view = new (Pokemon as any)()
  view.scroll = { scroll_to_item() {} }
  const button = partsOf(view.draw()).find(el => el?.of?.child?.[0] === 'Let them out').of
  button.on_click[0](null, {})
  assert.deepEqual(asked, ['pokemon on'])
})

test('the keys scroll by as many rows at any zoom, as Herdr tells how far in points', t => {
  t.after(() => ((zoomed = 1), reread()))
  const to = (key: [number, number]) => {
    const rows: number[] = []
    const scroll = {
      offset: () => ({ y: 40 }),
      viewport_size: () => ({ height: 100 }),
      scroll_to_item: (row: number) => rows.push(row),
    }
    scrollRows(scroll as any, ...key, 50, 20)
    return rows
  }
  for (zoomed of [1, 1.5, 3]) {
    reread()
    // Rows 2 to 6 are in sight: one more, a page more, one less.
    assert.deepEqual([to([1, 1]), to([1, 0]), to([-1, 1])], [[7], [10], [1]], `zoom ${zoomed}`)
  }
})

test('an answer is cut into rows as wide as the box is at that zoom, and nothing of it is lost', t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1200, height: 820 }) } })
  t.after(() => ((zoomed = 1), reread(), Object.assign(globalThis, { window })))
  const answer = `  give <item> <name>  evolve, level up or hold; ${'word '.repeat(30)}\n\n${'x'.repeat(200)}`
  for (const [at, columns] of [
    [1, 74],
    [2, 68],
    [3, 43],
  ] as const) {
    zoomed = at
    reread()
    assert.equal(fitting(74), columns)
    const rows = rowsOf(answer, columns)
    assert.equal(rows.join(''), answer.replaceAll('\n', ''))
    assert.ok(rows.includes('') && rows.every(row => row.length <= columns))
    assert.ok(
      rows.slice(0, 3).every(row => !row.endsWith('wor')),
      'broken at a space',
    )
  }
})

test('a notice is all there on any strip: what is too long scrolls, by keys too, and its buttons stay', t => {
  const name = `the-mac-${'of-a-very-long-name-'.repeat(3)}`.slice(0, 63)
  const kinds = ['gone', 'machine_unknown', 'needs_login', 'needs_update', 'damaged', 'silent'] as const
  const texts = kinds.flatMap(kind => [name, 'den', null].map(who => noticeOf({ kind } as any, who)))
  let text = ''
  t.mock.method(game, 'trouble', () => ({ text, isAsking: false }))
  for (text of texts)
    for (const width of [980, 378, 126, 60]) {
      const view = new (Pokemon as any)()
      Object.assign(view, { width, scroll: { offset: () => ({ y: 0 }), viewport_size: () => ({ height: 40 }) } })
      herdr.rows.length = 0
      view.scroll.scroll_to_item = (row: number) => void herdr.rows.push(row)
      const all = partsOf(view.draw())
      const words = all.find(el => el?.of?.overflow_y_scroll)
      assert.ok(words, 'it scrolls')
      const rows: string[] = words.of.children[0].map((row: any) => row.of.child[0])
      const bare = (line: string) => line.replace(/\s/g, '')
      assert.equal(bare(rows.join('')), bare(text), 'no word or name is cut')
      for (const row of rows) assert.ok(row.length === 1 || row.length * 7 <= width - 24, `${width}: ${row}`)
      const labels = ['Try again', 'Start new']
      const inside = partsOf(words)
      for (const label of labels) assert.ok(all.includes(label) && !inside.includes(label), label)
      herdr.rows.length = 0
      const press = all.find(el => el?.of?.on_key_down).of.on_key_down[0]
      const cx = { notify() {}, stop_propagation() {} }
      for (const key of ['down', 'pagedown', 'up', 'a']) press({ key }, cx)
      assert.deepEqual(
        herdr.rows,
        [2, 2, 0].map(row => Math.min(row, rows.length - 1)),
      )
    }
})

test('the hidden ball is an outline in one grey, without a colour', () => {
  const colours = (hidden: boolean) => {
    const { child } = (ballButton({ id: 'pokemon', hidden }) as any).of
    return new Set(child[0].of.children[0].map((block: any) => block.of.bg[0]))
  }
  assert.deepEqual([...colours(true)], ['#999999'])
  assert.ok(colours(false).has('#e83a30'))
})

test('the ball hides and shows the strip; the keys go back to the terminal after a click, and stay after a key', () => {
  const press = (hidden: boolean, how: 'pointer' | 'key' | 'slip') => {
    herdr.ran.length = 0
    const { on_mouse_down, on_key_down, on_click } = (
      ballButton({ id: 'pokemon', hidden, opens: [['layout.show', { id: 'pokemon' }]] }) as any
    ).of
    if (how !== 'key') on_mouse_down[1]()
    if (how !== 'pointer') on_key_down[0]()
    on_click[0]()
    return herdr.ran
  }
  assert.deepEqual(press(false, 'pointer'), ['layout.hide pokemon', 'pane.focus p1'])
  assert.deepEqual(press(true, 'key'), ['layout.show pokemon'])
  assert.deepEqual(press(false, 'slip'), ['layout.hide pokemon'], 'a press let go elsewhere is forgotten')
})

test('the dialog of the agents: No comes first and writes nothing, a yes writes its one file, once', async t => {
  const wrote: string[] = []
  const files: Record<string, string> = { '/c/settings.json': '{}', '/x/hooks.json': '{}' }
  const PI = '/p/extensions/pokemon-herdr.js'
  const io = {
    claudeDir: '/c',
    codexDir: '/x',
    piDir: '/p',
    hook: '/app/mods/pokemon/hook.mjs',
    read: async (file: string) => files[file],
    write: async (file: string, text: string) => (wrote.push(file), void (files[file] = text)),
    exec: async (cmd: string) => ({ code: 0, stdout: cmd === 'node' ? 'v22.18.0' : 'ok' }),
  }
  const settle = async () => {
    for (let n = 0; n < 20; n++) await soon()
  }
  let [isReleased, focuses] = [false, 0]
  const show = async (how: 'connect' | 'disconnect') => {
    const handle = { focus: () => (focuses++, assert.ok(!isReleased)), release: () => (isReleased = true) }
    isReleased = false
    const view = new ConnectView('mod-connect', agentPages(how as any), {
      focus_handle: () => handle,
      timer: { every() {} },
    } as any)
    void view.show(io as any)
    assert.deepEqual(connectState()!.buttons, [])
    view.press('enter')
    await settle()
    return view
  }
  const press = async (view: InstanceType<typeof ConnectView>, ...keys: string[]) => {
    for (const key of keys) view.press(key)
    await settle()
  }
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  t.after(() => Object.assign(globalThis, { window }))
  openConnect('connect')
  assert.deepEqual(herdr.ran, ['open connect'])
  let view = await show('connect')
  openConnect('connect')
  assert.equal(herdr.ran.length, 1, 'one at a time')
  assert.deepEqual(
    [connectState()!.buttons, connectState()!.at, connectState()!.file],
    [['No', 'Yes, connect'], 0, '/c/settings.json'],
  )
  await press(view, 'right', 'enter')
  assert.deepEqual(wrote, [], 'the Enter that led here')
  herdr.rows.length = 0
  await press(view, 'left', 'down', 'up')
  assert.ok(herdr.rows[0]! >= 90 / 17, 'the first press already reveals a row below the 90 points in sight')
  assert.equal(herdr.rows[1], 0)
  assert.ok(!connectState()!.notes.join().includes('Codex'))
  assert.match(connectState()!.notes.join(), /failed edits, each finished reply/)
  clock += 700
  herdr.rows.length = 0
  await press(view, 'enter')
  assert.deepEqual([wrote, connectState()!.file, connectState()!.at], [[], '/x/hooks.json', 0])
  assert.deepEqual(herdr.rows, [0], 'its entries from the first')
  for (const fact of [/until you trust it: .*\/hooks/, /read from Codex's own log/])
    assert.match(connectState()!.notes.join(), fact, 'before the yes')
  assert.doesNotMatch(
    connectState()!.notes.join(),
    /failed edits|each finished reply|Claude/,
    'Codex never reports one',
  )
  clock += 700
  focuses = 0
  await press(view, 'right', 'enter', 'escape', 'enter', 'enter')
  assert.deepEqual(herdr.closed, [], 'what a yes does is seen to its end')
  assert.ok(focuses > 0, 'the button a click had is gone, and the keys with it')
  assert.deepEqual(wrote, ['/x/hooks.json'])
  assert.match(connectState()!.text, /trust these entries: .*\/hooks/)
  assert.doesNotMatch(
    (view.render() as any).of.accessibility_label[0],
    /hooks\.json/,
    'which file is no longer the question',
  )
  clock += 700
  await press(view, 'enter')
  assert.deepEqual([connectState()!.file, connectState()!.at], [PI, 0])
  for (const fact of [/failed edits, subagents/, /Pi extensions/, /not pi -p/])
    assert.match(connectState()!.notes.join(), fact)
  assert.match(connectState()!.entries!, /pokemon\/pi\.mjs/)
  // An empty line is a row as well.
  const lines = view.rows().rows.map(row => row.text)
  assert.deepEqual([lines.join(''), lines.includes('')], [connectState()!.entries!.replaceAll('\n', ''), true])
  clock += 700
  await press(view, 'right', 'enter')
  assert.deepEqual(wrote, ['/x/hooks.json', PI])
  assert.match(connectState()!.text, /type \/reload in each Pi/)
  clock += 700
  await press(view, 'enter')
  assert.deepEqual(herdr.closed, ['mod-connect'])
  view.render()
  view.close()
  assert.equal(connectState(), null)
  assert.equal(herdr.ran.at(-1), 'pane.focus p1')

  view = await show('disconnect')
  view.render()
  assert.match(connectState()!.text, /Claude Code isn't connected/)
  clock += 700
  await press(view, 'enter')
  const ours = { type: 'command', command: "node '/app/mods/pokemon/hook.mjs' " }
  const shared = JSON.stringify({
    hooks: { PostToolUse: [{ hooks: [ours, { type: 'command', command: './mine.sh' }] }] },
  })
  for (const how of ['connect', 'disconnect'] as const) {
    const { notes } = await agentPages(how)[1]!.look({ ...io, read: async () => shared } as any)
    assert.match(notes[0]!, /trust your own hooks again; until then they don't run/)
  }
  files['/x/hooks.json'] += ' '
  clock += 700
  await press(view, 'right', 'enter')
  assert.match(connectState()!.text, /It didn't work: The file has changed meanwhile.*Choose /)
  assert.equal(wrote.length, 2)
  herdr.closed.length = 0
  await press(view, 'escape')
  assert.deepEqual(herdr.closed, ['mod-connect'])
  view.close()
})

test('a screen that comes by itself waits until the dialog is closed', t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  t.after(() => Object.assign(globalThis, { window }))
  t.mock.method(game, 'view', () => ({
    kind: 'cells',
    element: 'dialog',
    lines: [[['NEW PARTNER', '', '']]],
    hits: [],
  }))
  const view = new ConnectView('mod-connect', agentPages('connect'), {
    focus_handle: () => ({ focus() {}, release() {} }),
    timer: { every() {} },
  } as any)
  const opened = () => herdr.ran.filter(what => what.startsWith('open')).length
  openScreen({ x: 0, bottom: 0 })
  assert.equal(opened(), 0)
  view.close()
  openScreen({ x: 0, bottom: 0 })
  assert.equal(opened(), 1)
  closeScreen()
})

test('an evolution or a crossing never lies over an open window', t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  t.after(() => (game.opened(false), closeScreen(), Object.assign(globalThis, { window })))
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'scene', lines: [[['~~~', '', '']]], hits: [] }))
  const opened = () => herdr.ran.filter(what => what.startsWith('open')).length
  const was = opened()
  openScreen({ x: 0, bottom: 0 })
  assert.equal(opened(), was + 1)
  herdr.closed.length = 0
  game.opened(true)
  openScreen({ x: 0, bottom: 0 })
  assert.deepEqual([opened(), herdr.closed.length], [was + 1, 1], 'one that plays already goes too')
  game.opened(false)
  openScreen({ x: 0, bottom: 0 })
  assert.equal(opened(), was + 2, 'and plays on after it')
})

test('each evolution opens a screen of its own, also right behind one that was closed', t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  t.after(() => (game.opened(false), closeScreen(), Object.assign(globalThis, { window })))
  let film = 'a Charmeleon'
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'scene', film, lines: [[['~~~', '', '']]], hits: [] }))
  const opened = () => herdr.ran.filter(what => what.startsWith('open')).length
  game.opened(true)
  const was = opened()
  for (let n = 0; n < 3; n++) openScreen({ x: 0, bottom: 0 })
  assert.equal(opened(), was + 1, 'over an open window, once')
  assert.equal(
    herdr.ran.findLast(what => what.startsWith('open')),
    'open dialog,true',
  )
  const view = new Screen({ view: 'screen', overlay: overlay()! }, {
    focus_handle: () => ({ focus() {}, is_focused: () => false }),
    timer: { every() {} },
  } as any)
  view.close()
  openScreen({ x: 0, bottom: 0 })
  assert.equal(opened(), was + 1, 'the one closed stays away')
  film = 'b Raichu'
  openScreen({ x: 0, bottom: 0 })
  assert.equal(opened(), was + 2)
})

test('a dialog that only changes its words stays open, and the first partner after a wipe opens one of its own', t => {
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  t.after(() => (closeScreen(), Object.assign(globalThis, { window })))
  let asks = {}
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'dialog', asks, lines: [[['Hi', '', '']]], hits: [] }))
  const opened = [
    { kind: 'fresh', isConfirming: false },
    { kind: 'fresh', isConfirming: true },
    { kind: 'starter', isAsking: false },
    { kind: 'starter', isAsking: true },
  ].map(next => {
    asks = next
    openScreen({ x: 0, bottom: 0 })
    return herdr.ran.filter(what => what.startsWith('open')).length
  })
  assert.deepEqual(opened, [1, 1, 2, 2], 'and the box makes way for it')
})

// Every screen of the menu as the game draws it, of the longest names; and one that takes all the cells it gets.
const long = { nickname: 'Wwwwwwwwwwww', isShiny: true, gender: 'male', heldItem: 'scroll-of-darkness' } as const
const caramel = { ...long, nickname: undefined, form: 'caramel-swirl-strawberry' }
const menu = {
  member: member('alcremie', caramel),
  level: 100,
  isLead: false,
  partySize: 3,
  box: [caramel, long].map(more => member('alcremie', { ...more, xp: 1e9 })),
  bag: Array.from({ length: 9 }, () => ['x', 'Galarica Wreath', 999, 'Slowking (Galar)'] as any),
  evolvesNow: ['Alcremie (Caramel Swirl Strawberry)'],
  canEvolve: true,
  isStopped: true,
  evolves: 'Evolves holding a Strawberry Sweet by day or holding a Strawberry Sweet at night or at dusk',
  summary: Array.from({ length: 10 }, (_, i) => `${i} Lv 50 ▰▰▰▰▰▰▰▰▱▱ 12,345 xp to Lv 51`),
}
const screens = {
  ...Object.fromEntries(
    (['cmd', 'summary', 'items', 'evolve', 'swap', 'name', 'deposit', 'release'] as const).map(screen => [
      screen,
      (columns: number, rows: number, data = menu) => {
        const at = { ...openMenu('p', 0), screen }
        const empty = Array.from({ length: Math.min(rows, menuHeight(at, data, columns)) }, () => [
          [' '.repeat(columns), '', ''] as [string, string, string],
        ])
        const panel = menuView(at, data, empty)
        return panel && { kind: 'cells', element: 'menu', ...panel }
      },
    ]),
  ),
  // The first partner is the tallest of the others: 22 rows, and at least 14 for its pictures.
  dialog: (columns: number, rows: number) => {
    const lines = Array.from({ length: Math.min(rows, 22) }, () => [['x'.repeat(columns), '', '']])
    return { kind: 'cells', element: 'dialog', lines, hits: [{ y: lines.length - 1, x0: columns - 1, x1: columns }] }
  },
} as Record<string, (columns: number, rows: number, data?: typeof menu) => any>

// What is wrong with a screen in a window of the app: past which side it goes, what it doesn't say, where a press lands.
// `scale`: of the computer's screen. Herdr makes every part of a drawing whole pixels of it.
function faultsOf(t: TestContext, name: string, draw: (columns: number, rows: number) => any, side: number, scale = 1) {
  const { width, height } = viewport()
  let shown: any
  let pressed: any
  const views = t.mock.method(game, 'view', (_: string, ...size: [number, number]) => (shown = draw(...size))).mock
  const inputs = t.mock.method(game, 'input', (_: string, data: unknown) => (pressed = data)).mock
  closeScreen()
  openScreen({ x: side, bottom: 197 })
  const view = new Screen({ view: 'screen', overlay: overlay()!, isRight: side > 0.5 }, {
    focus_handle: () => ({ focus() {} }),
    timer: { every() {} },
  } as any)
  const cells = partsOf(view.render()).find(el => el?.of?.id?.[0] === 'cells')
  const faults: string[] = []
  if (!cells) faults.push('is not there')
  else {
    const { of } = cells
    const [across, down] = [of.text_size[0] * 0.6, parseFloat(of.line_height[0])].map(
      size => Math.round(size * zoomed * scale) / scale / zoomed,
    ) as [number, number]
    const { x0, x1, y0, y1 } = shown.box ?? {
      x0: 0,
      y0: 0,
      x1: [...shown.lines[0][0][0]].length,
      y1: shown.lines.length,
    }
    const left = of.left[0]
    const top = of.top?.[0] ?? asks.height - of.bottom[0] - shown.lines.length * down
    const near = 0.01
    const [x, y] = [asks.at.x / zoomed, asks.at.y / zoomed]
    if (Math.min(left, x + left) + x0 * across < -near) faults.push('is cut at the left')
    if (Math.min(top, y + top) + y0 * down < -near) faults.push('is cut at the top')
    if (left + x1 * across > Math.min(asks.width, width / zoomed - x) + near) faults.push('is cut at the right')
    if (top + y1 * down > Math.min(asks.height, height / zoomed - y) + near) faults.push('is cut at the bottom')
    // The columns and rows of the game's own words: at 60 by 14 none of them gives way.
    if (wordsOf(shown.lines) !== wordsOf(draw(100, 24).lines) && name !== 'dialog') faults.push('says less')
    if (name === 'dialog' && (x1 < 60 || y1 < 14)) faults.push(`has ${x1} by ${y1} cells`)
    const hit = shown.hits.at(-1)
    of['on_mouse_down left'](
      { local_position: { x: (hit.x0 + 0.5) * across * zoomed, y: (hit.y + 0.5) * down * zoomed } },
      { stop_propagation() {} },
    )
    if (pressed?.x !== hit.x0 || pressed.y !== hit.y) faults.push('takes a press for another')
  }
  views.restore()
  inputs.restore()
  return faults.map(
    fault =>
      `${name} at ${width} x ${height}, ${Math.round(zoomed * 100)}%, ${side > 0.5 ? 'right' : 'left'}, scale ${scale}: ${fault}`,
  )
}
const sized = (t: TestContext) => {
  const { window } = globalThis
  t.after(() => (closeScreen(), (zoomed = 1), reread(), Object.assign(globalThis, { window })))
  return (width: number, height: number, zoom: number) => {
    zoomed = zoom
    reread()
    Object.assign(globalThis, { window: { viewport_size: () => ({ width, height }) } })
  }
}

test("the strip's blocks leave no line between them, at any zoom and on any screen", t => {
  const size = sized(t)
  for (let tenths = 5; tenths <= 30; tenths++) {
    const zoom = Math.fround(tenths / 10)
    size(1281, 819, zoom)
    for (const scale of [1, 1.25, 1.5, 1.75, 2, 3]) {
      const [made, step] = [P + slack(), P].map(points => points * zoom * scale) as [number, number]
      // From one block's place to the next one's, both rounded, it is never more.
      assert.ok(Math.round(made) >= Math.ceil(step - 1e-4), `${zoom * 100}%, scale ${scale}: ${made} for ${step}`)
    }
  }
})

test('every screen beside the strip is whole in the window, at any zoom', t => {
  const size = sized(t)
  const faults: string[] = []
  for (const [width, height] of [
    [1281, 819],
    [1000, 700],
    [900, 600],
    [640, 480],
  ] as const)
    // Herdr's own steps, from 50% to 300%, a little beside them as it tells them.
    for (let tenths = 5; tenths <= 30; tenths++) {
      size(width, height, Math.fround(tenths / 10))
      for (const [name, draw] of Object.entries(screens))
        for (const side of [0.2, 0.9])
          for (const scale of [1, 2]) faults.push(...faultsOf(t as TestContext, name, draw, side, scale))
    }
  assert.deepEqual(faults, [])
})

test("a screen without the keys shows its line for that, and the keys' own once it has them", t => {
  still(t)
  const drawn = { kind: 'cells', element: 'dialog', lines: [[['Hi', '', '']], [['Enter', '', '']]], hits: [] }
  t.mock.method(game, 'view', () => ({ ...drawn, idle: [['Click', '', '']] }))
  let [isFocused, notified] = [false, 0]
  let watch = () => {}
  const view = new Screen(
    { view: 'screen', overlay: null } as any,
    {
      focus_handle: () => ({ focus() {}, is_focused: () => isFocused }),
      timer: { every: (_: number, fn: any) => (watch = () => fn({ notify: () => notified++ })) },
    } as any,
  )
  const says = () => (view.render() as any).of.accessibility_label[0]
  watch()
  assert.equal(says(), 'Hi\nClick')
  const was = notified
  watch()
  assert.equal(notified, was, 'nothing is drawn while nothing changes')
  isFocused = true
  watch()
  assert.deepEqual([says(), notified], ['Hi\nEnter', was + 1])
})

test('Enter twice at once asks and takes nothing, as a double click; a second Enter of its own is a yes', t => {
  still(t)
  let title = 'Look at each'
  const pressed: string[] = []
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'dialog', lines: [[[title, '', '']]], hits: [] }))
  t.mock.method(game, 'input', (_: string, { key }: any) => (pressed.push(key), (title = 'Take it?')))
  const enter = () => pressKey({ key: 'enter', modifiers: {} } as any, () => undefined)
  enter()
  for (let n = 0; n < 3; n++) ((clock += 200), enter())
  assert.deepEqual(pressed, ['return'])
  clock += 600
  enter()
  assert.deepEqual(pressed, ['return', 'return'])
  // With another key between them they are two of their own, however fast.
  pressKey({ key: 'right', modifiers: {} } as any, () => undefined)
  enter()
  assert.deepEqual(pressed, ['return', 'return', 'right', 'return'])
})

test("Enter twice at once in a Pokémon's menu opens a list and takes nothing from it, nor evolves anybody", t => {
  still(t)
  const eevee = member('eevee')
  const data = {
    member: { ...eevee, heldItem: 'lucky-egg' },
    level: 20,
    isLead: false,
    partySize: 2,
    box: [member('pidgey')],
    bag: [['rare-candy', 'Rare Candy', 1]],
    evolvesNow: ['Espeon'],
    canEvolve: true,
    isStopped: false,
    evolves: '',
    summary: ['Lv 20'],
  } as Parameters<typeof menuAct>[2]
  let menu: ReturnType<typeof openMenu> | null
  const ran: unknown[] = []
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'menu', lines: [[['EEVEE', '', '']]], hits: [] }))
  t.mock.method(game, 'input', (_: string, { key }: any) => {
    if (key !== 'return') return
    const next = menu && menuAct(menu, 'enter', data, clock)
    if (next?.run) ran.push(next.run)
    menu = next?.menu ?? null
  })
  const enter = () => pressKey({ key: 'enter', modifiers: {} } as any, () => undefined)
  for (const [sel, screen] of [
    [1, 'items'],
    [3, 'evolve'],
    [5, 'swap'],
  ] as const) {
    clock += 5000
    menu = { ...openMenu('b', clock), sel }
    enter()
    clock += 150
    enter()
    assert.deepEqual([menu?.screen, ran], [screen, []])
  }
  // Another key or a click between them makes the second one of its own, however soon.
  const swap = { kind: 'swap', boxId: data.box[0]!.id }
  for (const [n, between] of [
    () => (clock += 600),
    () => pressKey({ key: 'left', modifiers: {} } as any, () => undefined),
    () => point('down', { x: 0, y: 0 }),
  ].entries()) {
    clock += 5000
    menu = { ...openMenu('b', clock), sel: 5 }
    enter()
    between()
    enter()
    assert.deepEqual([menu, ran.length, ran.at(-1)], [null, n + 1, swap])
  }
})

test('after a yes to one of several shared parties there is no next one', async () => {
  const doc = { format: 1, state: 'live', writers: {}, store: '{"save":{}}' }
  const wished: unknown[] = []
  const pages = sharePages('use', {
    core: () =>
      ({
        machines: async () => ['ant', 'bee'].map(name => ({ id: name, name, state: 'connected' })),
        get: async () => ({ value: doc, version: 1 }),
      }) as any,
    wish: async wish => void wished.push(wish),
    restart() {},
  })
  const view = new ConnectView('mod-connect', pages, {
    focus_handle: () => ({ focus() {}, release() {} }),
    timer: { every() {} },
  } as any)
  await view.show({ read: async () => null, dataDir: '/d' } as any)
  assert.equal(pages.length, 2)
  clock += 700
  view.press('right')
  view.press('enter')
  await soon()
  assert.deepEqual([view.buttons(), wished], [['Close'], [{ do: 'use', id: 'ant', name: 'ant' }]])
  clock += 700
  view.press('enter')
  assert.deepEqual(herdr.closed, ['mod-connect'])
  view.close()
})

test('two looks at the shared parties, as after a cut, name each computer once', async () => {
  const doc = { format: 1, state: 'live', writers: {}, store: '{"save":{}}' }
  const core = {
    machines: async () => ['ant', 'bee'].map(name => ({ id: name, name, state: 'connected' })),
    get: async () => ({ value: doc, version: 1 }),
  }
  const pages = sharePages('use', { core: () => core as any, wish: async () => {}, restart() {} })
  const io = { read: async () => null, dataDir: '/d' } as any
  const { look } = pages[0]!
  await Promise.all([look(io), look(io)])
  assert.deepEqual(
    pages.map(page => page.id),
    ['ant', 'bee'],
  )
})

test('with the clock set back an hour, the buttons of an open dialog still work', async () => {
  const plan = { file: '', entries: '', notes: [], refusal: '' }
  const page = { name: 'it', verb: 'do it', look: async () => plan, apply: async () => 'Done.' }
  const view = new ConnectView('mod-connect', [page as any], {
    focus_handle: () => ({ focus() {}, release() {} }),
    timer: { every() {} },
  } as any)
  await view.show({} as any)
  clock -= 3_600_000
  view.press('right')
  view.press('enter')
  await soon()
  assert.equal(view.text(), 'Done.')
  view.close()
})

test('with the clock set back an hour, an open command box leaves the keyboard where the person puts it', () => {
  const box = open()
  let taken = 0
  box.input.focus = () => void taken++
  clock += 700
  tick()
  clock -= 3_600_000
  tick()
  assert.equal(taken, 0)
  box.close()
})

test('with the clock set back a day in the middle of a yes, its wait ends and Escape closes it all the same', async () => {
  let look = () => {}
  let came: boolean | undefined
  const plan = { file: '', entries: '', notes: [] }
  const apply = async (_io: any, _plan: any, until: any) => ((came = await until(() => false)), new Promise(() => {}))
  const page = { name: 'it', verb: 'do it', look: async () => plan, apply }
  const view = new ConnectView('mod-connect', [page as any], {
    focus_handle: () => ({ focus() {}, release() {} }),
    timer: { every: (_: number, fn: any) => (look = () => fn({ notify() {} })) },
  } as any)
  await view.show({} as any)
  clock += 700
  view.press('right')
  view.press('enter')
  clock -= 24 * 3_600_000
  for (let ms = 0; ms < 30_000; ms += 50) (look(), (clock += 50))
  await soon()
  assert.equal(came, false)
  view.press('escape')
  assert.deepEqual(herdr.closed, ['mod-connect'])
  view.close()
})

test('a yes that hangs holds no one longer than 30 s', async () => {
  let isHung = false
  const io = {
    claudeDir: '/c',
    hook: '/hook.mjs',
    read: async () => (isHung ? new Promise(() => {}) : '{}'),
    exec: async (cmd: string) => ({ code: 0, stdout: cmd === 'node' ? 'v22.18.0' : 'ok' }),
  }
  const view = new ConnectView('mod-connect', agentPages('connect'), {
    focus_handle: () => ({ focus() {}, release() {} }),
    timer: { every() {} },
  } as any)
  await view.show(io as any)
  isHung = true
  clock += 60_000
  view.press('right')
  view.press('enter')
  view.press('escape')
  clock += 29_000
  view.press('escape')
  assert.deepEqual([herdr.closed, view.text()], [[], 'One moment…'])
  clock += 1000
  view.press('escape')
  assert.deepEqual(herdr.closed, ['mod-connect'])
  view.close()
})

// How tall what can't give way is, by its letters: half as wide as they are high, or 0.61 in the font of the terminals.
const tallOf = (el: any, width: number, size = 13, wide = 0.5): number => {
  if (typeof el === 'string') {
    const inLine = Math.floor(width / (size * wide))
    return el.split('\n').reduce((n, line) => n + Math.ceil(line.length / inLine) * Math.round(size * 1.618), 0)
  }
  const { of } = el ?? {}
  if (!of || of.overflow_y_scroll) return 0
  if (of.h) return of.h[0]
  const pads = 2 * (of.p?.[0] ?? of.py?.[0] ?? 0) + (of.border ? 2 : 0)
  const [room, letters] = [width - 2 * (of.p?.[0] ?? 0), of.text_size?.[0] ?? size]
  const tall = (of.kids ?? [])
    .flat(9)
    .filter(Boolean)
    .map((kid: any) => tallOf(kid, room, letters, of.font_family ? 0.61 : wide))
  if (of.isRow) return pads + Math.max(0, ...tall)
  return pads + tall.reduce((n: number, h: number) => n + h, 0) + (of.gap?.[0] ?? 0) * Math.max(0, tall.length - 1)
}

test('the buttons of a dialog and the line of the box stay in the 85% of the window that Herdr gives, at any zoom', t => {
  const { window } = globalThis
  t.after(() => ((zoomed = 1), reread(), Object.assign(globalThis, { window })))
  const cx: any = { bind_keys() {}, focus_handle: () => ({ focus() {}, release() {} }), timer: { every() {} } }
  const file = '/Users/someone/.config/herdr-app/layouts/the-one-I-made-myself.json'
  const note = 'It keeps only what happened, when, in which terminal, and how many failed in a row. '.repeat(2)
  const entries = '{\n  "hooks": 1\n}\n'.repeat(30)
  const plans = [
    { file, entries, notes: [note, note, note, note], refusal: '' },
    { file: '', entries: 'den · Pikachu, Eevee', notes: [note, 'Yes restarts Herdr.'], refusal: '' },
    { file, entries: '', notes: [], refusal: note + note },
    { file: '', entries: '', notes: [], refusal: 'Nothing is shared: this computer has a party of its own.' },
  ]
  const view = new ConnectView('mod-connect', agentPages('connect'), cx)
  const box = new Box('mod-box', cx) as any
  t.after(() => (view.close(), box.close()))
  box.rows = Array.from({ length: 8 }, (_, i) => ({ text: `row ${i}` }))
  for (const [width, height] of [
    [1280, 820],
    [1000, 700],
  ] as const)
    for (zoomed of [1, 1.5, 2, 3]) {
      Object.assign(globalThis, { window: { viewport_size: () => ({ width, height }) } })
      reread()
      const [across, down] = [Math.min(720, width / zoomed), (height / zoomed) * 0.85]
      const fits = (root: any, least: number, what: string) => {
        const tall = tallOf(root, across)
        assert.ok(tall + least <= down, `${what} at ${width} x ${height}, zoom ${zoomed}: ${tall} of ${down}`)
        assert.equal(root.of.max_h[0], down, 'and what scrolls gives way')
      }
      for (const plan of plans) {
        view.rest(plan)
        const root = view.render() as any
        const scrolled = partsOf(root).filter(el => el?.of?.overflow_y_scroll)
        // Something to read and a line of it at least, over the buttons.
        fits(root, scrolled.length ? 17 : 0, `plan ${plans.indexOf(plan)}`)
        const inside = scrolled.flatMap(partsOf)
        for (const label of view.buttons())
          assert.ok(partsOf(root).includes(label) && !inside.includes(label), `${label} stays`)
        const read = partsOf(root)
          .filter(el => typeof el === 'string')
          .join(' ')
          .replace(/\s/g, '')
        for (const words of [plan.file, plan.refusal, ...(plan.refusal ? [] : [...plan.notes, plan.entries])])
          assert.ok(read.includes(words.replace(/\s/g, '')), `all of it is there: ${words}`)
      }
      for (box.answer of ['', 'One line.\n'.repeat(60)]) fits(box.render(), 0, 'the box')
    }
})

test('before a yes each agent is told all that is read, kept and changed: in tiles, at any size', async t => {
  const { window } = globalThis
  t.after(() => ((zoomed = 1), reread(), Object.assign(globalThis, { window })))
  const HOME = /~\/\.local\/state\/pokemon-herdr/
  const COMMON = [/shell command and its result/, /subagents and compactions/, /Node\.js script on this computer/]
  const KEPT = [
    /Only what happened, when, in which terminal, failures in a row/,
    /a commit's short id/,
    HOME,
    /last 200/,
  ]
  const SHARED = [/entries below to this file, or renews them/, /The rest stays, and no copy is kept/]
  const HERE = /on this computer, inside Herdr/
  const facts = {
    connect: {
      claude: [/failed edits, each finished reply/, ...SHARED],
      codex: [
        /failed is read from Codex's own log of the session/,
        /code made from the folder/,
        /config\.toml/,
        ...SHARED,
      ],
      pi: [
        /failed edits/,
        /among your Pi extensions, or renews it/,
        /other extensions and your settings stay/,
        /not pi -p/,
      ],
    },
    disconnect: {
      claude: [/Takes the entries below out of this file/, /The rest stays, and no copy is kept/],
      codex: [/Takes the entries below out of this file/, /The rest stays, and no copy is kept/],
      pi: [/This file is deleted, as it is shown here/, /other extensions and your settings stay/],
    },
  }
  for (const how of ['connect', 'disconnect'] as const)
    for (const [i, agent] of (['claude', 'codex', 'pi'] as const).entries()) {
      const files: Record<string, string> = {}
      const io = {
        claudeDir: '/c',
        codexDir: '/x',
        piDir: '/p',
        hook: '/app/mods/pokemon/hook.mjs',
        read: async (file: string) => files[file] ?? null,
        write: async (file: string, text: string) => void (files[file] = text),
        exec: async (cmd: string) => ({ code: 0, stdout: cmd === 'node' ? 'v22.18.0' : 'ok' }),
      } as any
      if (how === 'disconnect') {
        const page = agentPages('connect')[i]!
        await page.apply(io, await page.look(io), async () => true)
      }
      const view = new ConnectView('mod-connect', [agentPages(how)[i]!], {
        focus_handle: () => ({ focus() {}, release() {} }),
        timer: { every() {} },
      } as any)
      await view.show(io)
      const all = [
        ...facts[how][agent],
        ...(how === 'connect'
          ? [...COMMON, ...KEPT, HERE, /react to tests, commits, pushes/, /Disconnect before you remove the mod/]
          : [
              HOME,
              /delete that folder if you like/,
              /last 200 commit ids stay in the game's save, with the time of the first note and how far they were read/,
            ]),
      ]
      for (const [width, height, zoom] of [
        [1280, 820, 1],
        [1280, 820, 1.5],
        [640, 480, 1],
        [1280, 820, 3],
      ] as const) {
        zoomed = zoom
        reread()
        Object.assign(globalThis, { window: { viewport_size: () => ({ width, height }) } })
        const parts = partsOf(view.render() as any)
        const what = `${how} ${agent} at ${width} x ${height}, ${zoom}`
        const read = parts
          .filter(el => typeof el === 'string')
          .join(' ')
          .replace(/\s+/g, ' ')
        for (const fact of all) assert.match(read, fact, what)
        const titles = parts.map(el => el?.of?.id?.[0]).filter(id => /^fact-/.test(id))
        const tiles = how === 'connect' ? ['fact-Reads', 'fact-Keeps', 'fact-Changes'] : ['fact-Removes', 'fact-Stays']
        assert.deepEqual(titles, tiles, what)
        // Rows of one height, or the keys would leave some out.
        for (const { of } of parts.filter(el => el?.of?.overflow_y_scroll).flatMap(el => el.of.kids.flat(9)))
          assert.deepEqual([of.min_h, partsOf(of.kids[0]).some(el => el?.of?.line_height)], [[17], false], what)
        assert.ok(read.includes(connectState()?.file ?? view.plan!.file), what)
        assert.deepEqual([view.buttons(), view.at], [['No', `Yes, ${how}`], 0], what)
      }
      view.close()
    }
})

// Each thing that is written of what a connected agent did, and the words by which the dialog and the guide name it.
const NAMED = {
  notes: {
    t: /\bwhen\b/,
    terminal: /in which terminal/,
    happenings: /what happened/,
    tests: /what happened/,
    reply: /what happened/,
    streak: /failures in a row/,
    commit: /a commit's short id/,
    folder: /short code made from the folder/,
  },
  save: {
    head: /the time of the first note/,
    offset: /how far the notes are read/,
    paid: /the (?:ids of the )?last 200/,
    helped: /for some minutes when and where subagents' tests passed/,
    unlisted: /notes of an agent Herdr doesn't show yet/,
    // When the game started: nothing of an agent's.
    game: /./,
  },
}
test('all that is written of what connected agents did is named before the yes and in the guide, and no more is written', async t => {
  t.mock.method(Date, 'now', () => Math.floor(performance.timeOrigin + performance.now()))
  const terminals = { claude: 'a', codex: 'b' }
  const lines = Object.entries(terminals).flatMap(([agent, HC_TERMINAL_ID]) =>
    [
      event(agent as 'claude', 'Stop'),
      event(agent as 'claude', 'SubagentStart', { agent_id: 'x', agent_type: 'y' }),
      ...Object.values(RUNS).flatMap(run => [
        before(agent as 'claude', run.command),
        after(agent as 'claude', run),
        after(agent as 'claude', { ...run, more: { ...run.more, agent_id: 'x' } }),
        after(agent as 'claude', { command: 'ls nope', fails: true }),
      ]),
    ].flatMap(payload => outcomeOf(payload, { HC_TERMINAL_ID }, 0) ?? []),
  )
  const codex = lines.filter(line => line.terminal === 'b').map(line => ({ ...line, folder: folderKey('/work') }))
  const notes = [...lines.filter(line => line.terminal === 'a'), ...codex]
  const { game: played, box, copy, until } = await openGame(claude(JSON.stringify({ save })))
  t.after(copy())
  await until(() => (played.state() as any).party)
  box.agents = [{ address: 'a', status: 'working', focused: true, folder: null, isLocal: true }]
  await until(() => (played.state() as any).isWorking)
  // No agent is in the folder of the Codex, as when Herdr doesn't list it yet.
  box.files['/home/.local/state/pokemon-herdr/events.jsonl'] = notes.map(line => `${JSON.stringify(line)}\n`).join('')
  await until(() => stored(box.files).hooks?.unlisted)
  const { hooks } = stored(box.files)
  const keysOf = (all: object[]) => [...new Set(all.flatMap(Object.keys))].sort()
  assert.deepEqual(keysOf(notes), Object.keys(NAMED.notes).sort())
  assert.deepEqual(keysOf([hooks]), Object.keys(NAMED.save).sort())
  assert.match(hooks.head, /^\{"t":\d{13}$/, 'a time alone')
  assert.deepEqual(keysOf(hooks.helped), ['t', 'terminal'])
  assert.deepEqual(keysOf(hooks.unlisted), ['o', 'until'])

  const io = { claudeDir: '/c', codexDir: '/x', piDir: '/p', hook: '/hook.mjs', read: async () => null } as any
  io.exec = async (cmd: string) => ({ code: 0, stdout: cmd === 'node' ? 'v22.18.0' : 'ok' })
  const guide = /\*\*A connected agent\*\*.*/.exec(fs.readFileSync('docs/INSTALL.md', 'utf8'))![0]
  const told = await Promise.all(agentPages('connect').map(async page => [page.id, await page.look(io)] as const))
  for (const [who, text] of [
    ...told.map(([id, plan]) => [id, plan.facts!.find(fact => fact.title === 'Keeps')!.text]),
    ['guide', guide],
  ] as [string, string][])
    for (const [what, words] of Object.entries({ ...NAMED.notes, ...NAMED.save }))
      if (what !== 'folder' || who === 'codex' || who === 'guide') assert.match(text, words, `${who}: ${what}`)
})

test('a row chosen in the box by the keys comes into sight', () => {
  const box = new Box('mod-box', {
    bind_keys() {},
    focus_handle: () => ({ release() {} }),
    timer: { every() {} },
  } as any) as any
  box.rows = Array.from({ length: 8 }, (_, i) => ({ text: `row ${i}` }))
  herdr.rows.length = 0
  for (const key of ['down', 'down', 'up', 'up', 'up']) box.press(key)
  assert.deepEqual(herdr.rows, [0, 1, 0, 0, 7])
  box.close()
})

// A dialog over one settings file. What Herdr cuts off never answers, and the dialog's next beat comes 500 ms late.
function cutting() {
  const file = { text: '{}', reads: 0, writes: 0 }
  // How many of the next reads or writes are cut off; a write lands all the same.
  const cut = { reads: 0, writes: 0 }
  const never = () => new Promise<never>(() => {})
  const io = {
    claudeDir: '/c',
    codexDir: '/x',
    piDir: '/p',
    hook: '/app/mods/pokemon/hook.mjs',
    read: async () => (file.reads++, cut.reads && cut.reads-- ? never() : file.text),
    write: async (_: string, text: string, was: string) => {
      assert.equal(was, file.text)
      file.writes++
      file.text = text
      if (cut.writes && cut.writes--) await never()
    },
    exec: async (cmd: string) => ({ code: 0, stdout: cmd === 'node' ? 'v22.18.0' : 'ok' }),
  }
  let beat = (_: object) => {}
  const view = new ConnectView('mod-connect', agentPages('connect'), {
    focus_handle: () => ({ focus() {}, release() {} }),
    timer: { every: (_: number, fn: typeof beat) => (beat = fn) },
  } as any)
  const pass = async (ms: number, step = 50) => {
    for (const end = clock + ms; clock < end;) {
      clock += step
      beat({ notify() {} })
      for (let n = 0; n < 20; n++) await soon()
    }
  }
  const held = () => pass(500, 500)
  const press = async (...keys: string[]) => {
    await pass(700)
    for (const key of keys) view.press(key)
    await pass(50)
  }
  return { view, io, file, cut, pass, held, press }
}

test('a dialog whose look Herdr cut off looks once more by itself; cut again, it says so and can be told to try again', async () => {
  const { view, io, file, cut, pass, held, press } = cutting()
  cut.reads = 1
  void view.show(io as any)
  await held()
  assert.equal(view.text(), 'One moment…')
  await pass(1100)
  assert.deepEqual([view.buttons(), file.reads], [['No', 'Yes, connect'], 2])

  cut.reads = 2
  void view.show(io as any)
  await held()
  await pass(1100)
  await held()
  await pass(1100)
  assert.match(view.text(), /took too long.*Try again: that only looks, and carries nothing out/)
  assert.deepEqual(view.buttons(), ['Try again', 'Next: Codex'])
  await pass(5000)
  assert.equal(file.reads, 4, 'no third time by itself')
  await press('enter')
  assert.deepEqual([view.buttons(), view.page, file.writes], [['No', 'Yes, connect'], 0, 0])

  cut.reads = 2
  void view.show(io as any)
  await held()
  await pass(1100)
  await held()
  await pass(1100)
  await press('right', 'enter')
  assert.deepEqual([view.page, file.writes], [1, 0], 'the other button goes on, and is no yes')
  view.close()
})

test('a yes that Herdr cut off is never carried out again by itself: a look tells whether it was', async () => {
  const { view, io, file, cut, pass, held, press } = cutting()
  await view.show(io as any)
  cut.reads = 1
  await press('right', 'enter')
  await held()
  await pass(5100)
  assert.deepEqual([view.buttons(), view.at, file.writes], [['No', 'Yes, connect'], 0, 0])
  assert.match(view.notes()[0]!, /Herdr stopped it before it was done/)

  // Cut off once the file is written.
  cut.writes = 1
  await press('right', 'enter')
  await held()
  await pass(5100)
  assert.equal(view.text(), 'Claude Code is already connected.')
  assert.equal(file.writes, 1)
  assert.equal(file.text, connect('{}', 'claude', io.hook), 'each entry once')
  view.close()
})

test('held up but not cut off, a dialog waits for its yes, and keeps what came of it also after its own look', async () => {
  const { view, io, file, pass, held, press } = cutting()
  await view.show(io as any)
  let land = () => {}
  const { write } = io
  io.write = async (...of) => {
    await new Promise<void>(done => (land = done))
    return write(...of)
  }
  await press('right', 'enter')
  await held()
  await pass(3000)
  view.press('escape')
  assert.deepEqual([view.text(), herdr.closed], ['One moment…', []], 'it may still be written')
  await pass(2100)
  assert.deepEqual(view.buttons(), ['No', 'Yes, connect'])
  land()
  await pass(50)
  assert.match(view.text(), /^Connected\./)
  assert.deepEqual([view.buttons(), file.writes], [['Next: Codex'], 1])

  // A page that waits for Herdr is not cut off, and may have a file to put back.
  view.pages = [{ ...view.pages[0]!, apply: async (_io, _plan, until) => `came: ${await until(() => false)}` }]
  file.text = '{}'
  void view.show(io as any)
  await press('right', 'enter')
  await held()
  await pass(4400)
  assert.equal(view.text(), 'One moment…')
  await pass(200)
  assert.equal(view.text(), 'came: false')
  view.close()
})

test('a look that is only slow still answers after the dialog has said that it took too long', async () => {
  const { view, io, pass, held } = cutting()
  const { read } = io
  const lands: (() => void)[] = []
  io.read = async () => (await new Promise<void>(done => lands.push(done)), read())
  void view.show(io as any)
  for (let n = 0; n < 2; n++) {
    await held()
    await pass(1100)
  }
  assert.deepEqual([view.buttons()[0], lands.length], ['Try again', 2])
  lands[1]!()
  await pass(50)
  assert.deepEqual(view.buttons(), ['No', 'Yes, connect'])
  view.close()
})

test('a start that fails is told in the dialog, which can be closed, and in the box', async t => {
  t.mock.method(console, 'error', () => {})
  t.after(() => (isBroken = false))
  isBroken = true
  const cx = {
    focus_handle: () => ({ focus() {}, release() {} }),
    timer: { every() {}, after() {} },
    notify() {},
  } as any
  const view = new Pokemon()
  view.box = new ConnectView('mod-connect', agentPages('connect'), cx)
  await view.start(cx)
  assert.match(connectState()!.text, /can't start: no Git/)
  assert.deepEqual(connectState()!.buttons, ['Close'])
  clock += 700
  view.box.press('enter')
  assert.deepEqual(herdr.closed, ['mod-connect'])
  view.box.close()
  assert.match(await play.call(game, 'pokemon', 'party'), /can't start: no Git/)
})

test('a render that Herdr stopped is told of at the next one, and one that threw is not called stopped', t => {
  const told: string[] = []
  t.mock.method(console, 'error', (text: string) => void told.push(text))
  const view = new Pokemon()
  const draws = (draw: () => unknown) => (Object.assign(view, { draw }), view.render(null as any))
  draws(() => null)
  assert.throws(() => draws(() => assert.fail('no such colour')), /no such colour/)
  draws(() => null)
  assert.ok(
    told.every(text => !text.includes('stopped')),
    told.join(),
  )
  told.length = 0
  // Node ends it as Herdr does: no `catch` and no `finally` runs.
  Object.assign(globalThis, {
    stopped: () =>
      draws(() => {
        for (;;);
      }),
  })
  assert.throws(() => runInThisContext('stopped()', { timeout: 50 }), /timed out/)
  assert.deepEqual(told, [])
  draws(() => null)
  assert.equal(told.length, 1)
  assert.match(told[0]!, /Herdr stopped a render/)
  draws(() => null)
  assert.equal(told.length, 1, 'once')
})

// For a strip of its own, whose game stands still.
function still(t: TestContext) {
  for (const name of ['start', 'beat', 'cutOff'] as const) t.mock.method(game, name, () => {})
  const { window } = globalThis
  Object.assign(globalThis, { window: { viewport_size: () => ({ width: 1280, height: 820 }) } })
  t.after(() => Object.assign(globalThis, { window }))
}
const copied: string[] = []
async function strip(of: any = Pokemon) {
  const view = new of()
  const due: (() => void)[] = []
  let timers = 0
  let asked = 0
  const cx: any = {
    spawn: (work: any) => void work(cx),
    notify: () => void asked++,
    timer: { after: (_: number, fn: any) => (timers++, due.push(() => fn(cx))) },
    write_to_clipboard: (text: string) => void copied.push(text),
    focus_handle: () => ({ release() {} }),
  }
  view.init({}, cx)
  for (let i = 0; i < 20; i++) await soon()
  const beat = () => ((clock += 1000), due.splice(0).forEach(fn => fn()))
  return { view, beat, timers: () => timers, asked: () => asked }
}

test('a strip Herdr closed leads and beats no more, though a timer of it that was due still runs', async t => {
  still(t)
  const old = await strip()
  old.beat()
  old.view.close()
  const was = old.timers()
  old.beat()
  assert.equal(old.timers(), was)
  herdr.waiting.length = 0
  const next = await strip()
  // Closed once more, or never quite made, it takes no other with it.
  old.view.close()
  next.beat()
  herdr.waiting.forEach(done => done('size'))
  await soon()
  assert.deepEqual(asked, ['pokemon size small'])
  // Where it stands is looked at again at once when the clock was set back, not when it has caught up.
  clock -= 3_600_000
  next.beat()
  assert.equal(next.view.lookedAt, clock)
  next.view.close()
})

test('one that Herdr stopped while it was drawn is drawn again, though nothing in it moves', async t => {
  still(t)
  t.mock.method(console, 'error', () => {})
  const { view, beat, asked } = await strip()
  view.draw = () => null
  for (let i = 0; i < 3; i++) beat()
  view.render(null)
  const was = asked()
  for (let i = 0; i < 3; i++) beat()
  assert.equal(asked(), was, 'nothing moves')
  view.draw = () => {
    for (;;);
  }
  Object.assign(globalThis, { stopped: () => view.render(null) })
  assert.throws(() => runInThisContext('stopped()', { timeout: 50 }), /timed out/)
  view.draw = () => null
  for (let i = 0; i < 2; i++) beat()
  assert.equal(asked(), was + 1, 'the red words go')
  view.render(null)
  for (let i = 0; i < 3; i++) beat()
  assert.equal(asked(), was + 1)
  view.close()
})

test('a start that Herdr cut off begins again by itself, wherever it waited', async t => {
  still(t)
  let asked = 0
  let cut = 0
  // Of what is cut off nothing after the wait ever runs.
  Object.assign(globalThis, { held: () => (asked++ === cut ? new Promise(() => {}) : null) })
  t.after(() => Object.assign(globalThis, { held: null }))
  for (; ; cut++) {
    asked = 0
    // A copy of its own: only the first start of all has to wait.
    const { default: First } = await import(`../../src/herdr/main.ts?cut=${cut}`)
    const { view, beat, timers } = await strip(First)
    const isCut = asked === cut + 1
    for (let i = 0; i < 4; i++) {
      beat()
      for (let j = 0; j < 20; j++) await soon()
    }
    assert.ok(view.beatAt, `cut at wait ${cut + 1}, it never beats`)
    const was = timers()
    beat()
    assert.equal(timers(), was + 1, 'one beat after the other')
    view.close()
    if (!isCut) break
  }
  assert.ok(cut >= 4, `${cut}`)
})

test('a strip hidden with the pointer on Menu comes back with Menu shut, unless it was pressed to stay', async t => {
  still(t)
  t.after(() => (isHidden = false))
  const { view, beat } = await strip()
  const hideAndShow = () => {
    // No word comes of the pointer: Menu is not there to be left.
    for (isHidden of [true, false]) beat()
    return view.out
  }
  beat()
  view.fan('menu', { notify() {} })
  assert.equal(hideAndShow(), null)
  view.pin('menu', { notify() {} })
  assert.equal(hideAndShow(), 'menu')
  view.close()
})

test('behind another tab or in something hidden the strip rests, the palette still works, and the ball brings it back', async t => {
  still(t)
  const block = (hidden = false) => ({ id: 'pokemon', hidden, content: { mod: 'pokemon' } })
  const stack = (active: string, child: object) => ({
    id: 'tabs',
    type: 'stack',
    active,
    children: [{ id: 'main' }, child],
  })
  let tree: object = stack('pokemon', block())
  Object.assign(globalThis, { shows: () => ({ children: [tree] }) })
  t.after(() => Object.assign(globalThis, { shows: null }))
  const view = await strip()
  given = { view: 'button' }
  const ball = await strip()
  t.after(() => ((given = {}), view.view.close(), ball.view.close()))
  const looks = () => (view.beat(), view.view.isInSight)
  assert.ok(looks(), 'the tab in front')
  for (const [what, it, opens] of [
    ['behind a tab', stack('main', block()), ['layout.select pokemon']],
    ['behind it and hidden', stack('pokemon', block(true)), ['layout.show pokemon', 'layout.select pokemon']],
    ['in a hidden column', { id: 'side', hidden: true, children: [block()] }, ['layout.show side']],
  ] as [string, object, string[]][]) {
    tree = it
    assert.ok(!looks(), what)
    herdr.ran.length = 0
    clock += 1000
    herdr.waiting.splice(0).forEach(done => done('mart'))
    await soon()
    assert.deepEqual(herdr.ran, ['open mart'], what)
    herdr.ran.length = 0
    ball.view.draw().of.on_click[0]()
    assert.deepEqual(herdr.ran, opens, what)
  }
  tree = stack('gone', block())
  assert.ok(!looks(), 'the one chosen is gone: the first shows')
  tree = stack('main', block())
  Object.assign((tree as any).children[0], { hidden: true })
  assert.ok(looks(), 'the one chosen is hidden: the next shows')
})

test("a size or a way out of the Poké Balls that can't be saved is told, and one that shows is not", async t => {
  still(t)
  const now = { size: 'normal', isOff: false }
  t.mock.method(game, 'state', () => now)
  const { view, beat } = await strip()
  beat()
  const told = async (act: () => void) => {
    herdr.told.length = 0
    act()
    await soon()
    return herdr.told
  }
  const refused = "Couldn't reach the Pokémon: No space left on device"
  answer = () => refused
  assert.deepEqual(await told(() => view.switchSize()), [refused])
  answer = () => ((now.size = 'small'), 'Pokémon size: small.')
  assert.deepEqual(await told(() => view.switchSize()), [])
  // Dragged from one size to the other, and let go.
  t.mock.method(game, 'view', () => (now.isOff ? null : ({ kind: 'pixels', scene: { height: 28 } } as any)))
  const drag = () => [0, 2000].forEach(ms => ((clock += ms), view.fit('pokemon', 120)))
  view.height = 197
  now.size = 'normal'
  answer = () => refused
  assert.deepEqual(await told(drag), [refused])
  // Asked for once, and with the clock set back in the middle of a drag it still snaps.
  assert.deepEqual(await told(drag), [])
  view.dragged = null
  for (const ms of [-3_600_000, -86_400_000, 3_600_000, 86_400_000])
    assert.deepEqual(
      await told(() => (view.fit('pokemon', 120), (clock += ms), view.fit('pokemon', 120), (view.dragged = null))),
      [refused],
      `${ms}`,
    )
  now.isOff = true
  const letOut = () =>
    partsOf(view.draw())
      .find(el => el?.of?.child?.[0] === 'Let them out')
      .of.on_click[0](null, {})
  assert.deepEqual(await told(letOut), [refused])
  answer = () => ((now.isOff = false), 'Your Pokémon are back in the meadow!')
  assert.deepEqual(await told(letOut), [])
  view.close()
})

test('every entry of the palette does something', async t => {
  const { palette } = JSON.parse(fs.readFileSync(new URL('../../mods/pokemon/mod.json', import.meta.url), 'utf8'))
  const [others, ours] = [false, true].map(isOurs =>
    palette.flatMap(({ command }: any) => (command.startsWith('pokemon.') === isOurs ? [command] : [])),
  )
  assert.deepEqual(others, ['mod.open', 'layout.toggle'], "Herdr's own")
  still(t)
  const { view, beat } = await strip()
  beat()
  for (const command of ours!) {
    clock += 100_000
    asked = []
    herdr.ran.length = herdr.told.length = 0
    herdr.waiting.splice(0).forEach(done => done(command.replace('pokemon.', '')))
    await soon()
    // The game asked here changes no size, which is told as well.
    const done = [...asked, ...herdr.ran, ...(command === 'pokemon.size' ? [] : herdr.told)]
    assert.equal(done.length, 1, command)
  }
  view.close()
})

test('an entry of the palette that Herdr refuses is told, and the next one works', async t => {
  still(t)
  const { view, beat } = await strip()
  beat()
  const choose = async (command: string) => {
    clock += 100_000
    herdr.ran.length = herdr.told.length = 0
    herdr.waiting.splice(0).forEach(done => done(command))
    await soon()
  }
  const { opens } = globalThis as any
  Object.assign(globalThis, { opens: () => assert.fail('no room') })
  t.after(() => Object.assign(globalThis, { opens }))
  for (const command of ['mart', 'connect', 'share']) {
    await choose(command)
    assert.deepEqual(herdr.told, ["Couldn't do that: no room"], command)
  }
  Object.assign(globalThis, { opens })
  await choose('mart')
  assert.deepEqual(herdr.ran, ['open mart'])
  view.close()
})

test('a click on the message of an update copies the line for an agent and says so; another entry turns the look for one off', async t => {
  const { LINE } = await import('../../src/herdr/update')
  still(t)
  const { mock: switched } = t.mock.method(game, 'switchUpdates', async () => 'It no longer looks.')
  const { view, beat } = await strip()
  beat()
  const choose = async (command: string) => {
    herdr.waiting.splice(0).forEach(done => done(command))
    await soon()
  }
  copied.length = 0
  await choose('update')
  assert.deepEqual([copied, switched.callCount()], [[LINE], 0])
  assert.match(herdr.told.join(), /^Pokémon: update line copied\. Paste it to an agent/)
  await choose('updates')
  assert.deepEqual([herdr.told.slice(1), copied.length], [['It no longer looks.'], 1])
  view.close()
})

test('about says which version this is, and nothing of it when it cannot tell', async t => {
  let version = 'Version 9. An update is available.'
  t.mock.method(game, 'version', async () => version)
  for (const says of [version, '']) {
    version = says
    const box = open()
    // Whom the message sends there may type its name.
    await enter(box, says ? 'about' : 'Update')
    await soon()
    assert.ok(
      box.answer.startsWith(
        `Pokémon Journey for Herdr\nYour party levels up while your coding agents work.\n${says && `${says}\n`}\nSprites`,
      ),
    )
    box.close()
  }
})

test('the box shows a command as it is typed there; an answer that comes once it is shut names the palette entry', async () => {
  answer = () => 'Which one? /pokemon release <name>'
  const box = open()
  await enter(box, 'release')
  assert.equal(box.answer, 'Which one? release <name>')
  box.type('', 'release')
  box.type('enter', '')
  box.close()
  await soon()
  assert.deepEqual(herdr.told, ['Which one? /pokemon release <name>'], 'as the game says it: its toasts are reworded')
})

// The last one: it starts the game for good.
test('a copy closes without a word however far it has come: only checked, or closed while it starts', async t => {
  t.after(() => ((isChecking = false), (given = {})))
  const failed: unknown[] = []
  const fails = (err: unknown) => failed.push(err)
  process.on('unhandledRejection', fails)
  t.after(() => process.off('unhandledRejection', fails))
  for (isChecking of [true, false])
    for (const [what, as] of Object.entries({
      strip: {},
      button: { view: 'button' },
      box: { overlay: 'o1' },
      connect: { view: 'connect', how: 'connect', overlay: 'o1' },
      share: { view: 'connect', how: 'share', overlay: 'o1' },
      add: { view: 'connect', how: 'add', overlay: 'o1' },
    })) {
      given = as
      const view = new (Pokemon as any)()
      const tasks: Promise<unknown>[] = []
      const cx: any = {
        notify() {},
        bind_keys() {},
        focus_handle: () => ({ focus() {}, release() {} }),
        timer: { every() {}, after() {} },
        spawn: (work: (cx: any) => unknown) => tasks.push(Promise.resolve(work(cx)).catch(fails)),
      }
      view.init({}, cx)
      assert.doesNotThrow(() => view.close(), `${what}, checking: ${isChecking}`)
      assert.equal(tasks.length > 0, !isChecking, what)
      for (let n = 0; n < 50; n++) await soon()
      assert.deepEqual(failed, [], what)
    }
})

test('a drawing that Herdr stopped is asked for again within 8 s, however the clock is set meanwhile or the Mac sleeps', () => {
  for (const jump of [-86_400_000, -3_600_000, 0, 3_600_000, 86_400_000]) {
    const cut = new Cut()
    let now = 1e12
    assert.equal(cut.isDue(now), false, 'none was stopped')
    for (let i = 0; i < 9; i++) {
      cut.isCut = true
      while (!cut.isDue(now)) now += 100
    }
    cut.isCut = true
    assert.equal(cut.isDue(now), false, 'one stopped again and again waits')
    now += jump
    let waited = 0
    while (!cut.isDue(now) && waited <= 9000) ((now += 100), (waited += 100))
    assert.ok(waited <= 8000, `set by ${jump / 3_600_000} h it waits longer than ${waited} ms`)
    assert.equal(cut.isDue(now + 100_000), false, 'once')
  }
})
