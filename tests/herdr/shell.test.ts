// The window over the chat, on a stand-in for Herdr that keeps what elements were told: opening and closing, the list,
// what is typed, notices, a new size, a new start of the mod under it, and that it rests when nothing happens.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import type { Act, Answer, Desk, Mon } from '../../src/game/desk'
import { changeOf } from '../../src/game/desk-do'
import { ITEMS, MAX_BAG } from '../../src/game/items'
import { MAX_BOX } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import type { Name } from '../../src/herdr/window'
import type { Trouble } from '../../src/herdr/game'
import { boxed, deskFor, inParty, saveOf, SAVES, SCENES } from '../desk-sample'

const herdr = {
  background: '#101010',
  opened: [] as any[],
  closed: [] as string[],
  ran: [] as string[],
  rows: [] as any[],
  // Lists, fields and keyboards made and not released.
  held: 0,
  // Who has the keyboard: the agent's terminal, or what was given it last. It is told, as a line is.
  keys: 'terminal' as unknown,
  give(to: unknown) {
    const was = herdr.keys as any
    if (to === was) return
    herdr.keys = to
    was.blur?.({}, { notify() {} })
    ;(to as any).focus?.({}, { notify() {} })
  },
}
const shared: Record<string, unknown> = {}
Object.assign(globalThis, { herdrs: Object.assign(herdr, { shared }), offsets: { y: 0 } })
const KIT = `
  const el = of => new Proxy(of, { get: (_, k) => k === 'of' ? of : (...a) => {
    if (k === 'when') return a[0] ? a[1](el(of)) : el(of)
    if (k === 'child' || k === 'children' || k === 'content') of.kids.push(...a.flat(9))
    else if (/^on_(mouse_down|window_mouse_up|action)$/.test(k)) of[k + ':' + a[0]] = a[1]
    else of[k] = a
    return el(of)
  } })
  export const div = () => el({ kids: [] }), h_flex = div, v_flex = div, image = div, svg = div
  export class View {}
  export const Input = { new: div }, Button = { new: div }, Scrollbar = { vertical: div }, Popup = { new: (_id, trigger) => div().child(trigger) }
  export const v_virtual_list = (_id, count, sizes, key, rows) => { sizes.map((_, i) => key(i)); return div().children(rows({ start: 0, end: Math.min(count, 4) })) }
  const h = globalThis.herdrs
  const handle = () => ({ offset: () => globalThis.offsets, content_size: () => ({ height: 900 }), viewport_size: () => ({ height: 300 }), scroll_to_item: (...a) => void h.rows.push(a), release: () => void h.held-- })
  export const ScrollHandle = { new: () => (h.held++, handle()) }, VirtualListScrollHandle = ScrollHandle
  export const InputState = { new() {
    let text = ''; const on = {}
    h.held++
    return { heard: on, on: (e, fn) => (on[e] = fn), focus: () => h.give(on), release: () => void h.held--, value: () => text, set_value: t => void (text = t), set_selected_range() { text = '' }, selected_range: () => ({ start: 0, end: 0 }), replace(t) { text += t; on.change?.({}, { notify() {} }) } }
  } }
  export const settings = () => ({ zoom: 1 }), theme = () => ({ background: h.background }), window = () => ({ platform: 'macos', visible: true, active: true })
  export const focused = () => ({ pane: 'p1', terminal: 't1' }), run = (name, args) => void h.ran.push(name + ' ' + (args?.pane ?? ''))
  export const closeOverlay = id => void h.closed.push(id), openOverlay = spec => (h.opened.push(spec), 'o' + h.opened.length)
  const path = () => new Proxy({}, { get: () => path })
  export const PathBuilder = { stroke: path }
  export const fonts = () => [], notify = () => {}
  export const shared = key => h.shared[key], setShared = (key, value) => void (h.shared[key] = value)`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})
const { deskState, lendArt, openDesk, playDesk, Shell, windows } = await import('../../src/herdr/shell')
const { game } = await import('../../src/herdr/game')
const { Box } = await import('../../src/herdr/box')
const { closeScreen, openScreen, pressKey, Screen } = await import('../../src/herdr/screen')
const { longest } = await import('../../src/herdr/cells')
const { widthOf } = await import('../../src/herdr/look')
const { box: fullBox } = await import('../../src/herdr/view-box')
// The shell is tried on a window of a few plain parts: the PC Box has tests of its own.
windows.views.box = (await import('./plain-box')).plainBox

let clock = 1_000_000
let size = { width: 1280, height: 820 }
let desk: Desk
let trouble: Trouble | null
let toasts: string[]
let commands: string[]
let looks = 0
let answer: (a: Answer) => void
let shell: InstanceType<typeof Shell> | null = null
let notified = 0
let beat = () => {}
const afters: ((cx: any) => void)[] = []
const line: any = new Proxy({ of: { kids: [] } }, { get: (at, k) => (k === 'of' ? at.of : () => line) })
const stored = new Map<string, string>()
const localStorage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, text: string) => void stored.set(key, text),
}
Object.assign(globalThis, { window: { viewport_size: () => size, paint_path: () => line }, localStorage })

beforeEach(t => {
  const { mock } = t as TestContext
  shell?.close()
  shell = null
  clock += 100_000
  herdr.keys = 'terminal'
  size = { width: 1280, height: 820 }
  desk = SCENES.kanto.desk!
  trouble = null
  toasts = []
  commands = []
  Object.assign(globalThis, { offsets: { y: 0 } })
  Object.assign(windows, { states: {}, own: {}, tops: {}, steps: [], tab: 'dex', desk: null, doing: null })
  for (const list of [herdr.opened, herdr.closed, herdr.ran, herdr.rows, told]) list.length = 0
  stored.clear()
  mock.method(Date, 'now', () => clock)
  mock.method(game, 'desk', () => (looks++, desk))
  mock.method(game, 'trouble', () => trouble)
  mock.method(game, 'act', (_act: Act) => new Promise<Answer>(done => (answer = done)))
  mock.method(game, 'settle', async () => true)
  mock.method(game, 'opened', (isOpen: boolean) => void told.push(isOpen))
  mock.method(game, 'toast', (text: string) => void toasts.push(text))
  mock.method(game, 'command', async (_: string, args: string) => (commands.push(args), 'They are out again.'))
})
// Whether a window is open, as the game hears it.
const told: boolean[] = []
const cx = { notify: () => void notified++, stop_propagation() {} } as any
// A part that can have the keyboard, and whether it has.
const handleOf = (name: string) => {
  const me = { name }
  return { focus: () => herdr.give(me), is_focused: () => herdr.keys === me }
}
// Who has the keyboard: a line by what is typed in it.
const typedTo = () => {
  const line = [...(shell?.fields ?? [])].find(([, { input }]) => (input as any).heard === herdr.keys)
  return line?.[0] ?? (herdr.keys as any).name ?? herdr.keys
}
// What lies over the window, or by itself: an evolution, or a menu on the strip.
let film = () => {}
const mountFilm = () => {
  new Screen({ ...herdr.opened.at(-1).props, overlay: `o${herdr.opened.length}` }, {
    focus_handle: () => handleOf('film'),
    timer: { every: (_ms: number, fn: any) => (film = () => fn(cx)) },
  } as any)
}
const mountBox = () =>
  new Box('b', { bind_keys() {}, focus_handle: () => handleOf('b'), timer: { every() {}, after() {} } } as any)
// What Herdr does with the window last asked for.
const mount = (props = herdr.opened.at(-1).props) => {
  const made = new Shell({ ...props, overlay: `o${herdr.opened.length}` }, {
    ...cx,
    bind_keys() {},
    new: () => ({ set_props() {}, release() {} }),
    focus_handle: () => (herdr.held++, { ...handleOf('window'), release: () => void herdr.held-- }),
    timer: { every: (_ms: number, fn: any) => (beat = () => fn(cx)), after: (_ms: number, fn: any) => afters.push(fn) },
  } as any)
  made.render()
  return (shell = made)
}
const wait = (ms: number) => {
  for (; ms > 0; ms -= 50) {
    clock += 50
    const was = notified
    for (const fn of afters.splice(0)) fn(cx)
    film()
    beat()
    if (notified !== was) shell!.render()
  }
}
const open = (goal?: Parameters<typeof openDesk>[0]) => {
  openDesk(goal)
  mount()
  wait(700)
}
const play = (...how: [string, string, string?]) => (playDesk(...how), wait(600))
const has = (part: string) => deskState()!.parts.includes(part)

test('a sign opens its window and closes it when pressed again; the keys go back to the terminal', () => {
  open({ to: 'box' })
  assert.deepEqual([herdr.opened.length, herdr.opened[0].kind, deskState()!.tab], [1, 'window', 'box'])
  assert.equal(deskState()!.at, 'list')
  openDesk({ to: 'mart' })
  assert.deepEqual([herdr.opened.length, deskState()!.tab], [1, 'mart'], 'another sign goes there')
  wait(600)
  openDesk({ to: 'mart' })
  assert.deepEqual(herdr.closed, ['o1'])
  shell!.close()
  assert.deepEqual([deskState(), herdr.ran, told], [null, ['pane.focus p1'], [true, false]])
})

test('a menu left open goes with the page or the Pokémon it was for, when a command leads elsewhere', () => {
  open({ to: 'party' })
  const { ui } = shell!
  for (const goal of [{ to: 'dex' }, { to: 'dex', at: '25' }] as const) {
    ui.menu = { items: [{ label: 'Release…', onPress() {} }], x: 0, y: 0 }
    ui.open = 'more'
    openDesk(goal)
    wait(600)
    assert.deepEqual([windows.tab, ui.menu, ui.open], ['dex', null, ''])
  }
  ui.open = 'more'
  desk = deskFor({ ...SAVES.kanto })
  wait(600)
  assert.equal(ui.open, 'more', 'news of others leaves it')
  windows.choose('26')
  assert.equal(ui.open, '')
})

test('closed, it gives back every list, field and keyboard it had, once', () => {
  const before = herdr.held
  open({ to: 'box' })
  assert.ok(herdr.held > before + shell!.fields.size)
  shell!.close()
  shell!.close()
  assert.equal(herdr.held, before)
})

test('all about the chosen one is asked for before the drawing, which has no time for it', () => {
  // The plain box asks for nothing itself.
  const asked: string[] = []
  const { detail } = desk
  desk = { ...desk, detail: id => (asked.push(id), detail(id)) }
  open({ to: 'box' })
  assert.equal(asked[0], windows.s.at)
  const [first, second] = windows.groups.flatMap(g => g.keys)
  const other = windows.s.at === first ? second! : first!
  windows.choose(other)
  assert.equal(asked.at(-1), other)
})

test('stopped by Herdr while it was made, it is no window: the next press opens one', t => {
  const { mock } = (t as TestContext).mock.method(game, 'desk', () => {
    throw new Error('interrupted')
  })
  assert.throws(() => mount({ to: 'box' }), /interrupted/)
  mock.restore()
  openDesk({ to: 'box' })
  assert.deepEqual([herdr.opened.length, herdr.closed], [1, []])
  mount()
  wait(100)
  assert.equal(deskState()!.tab, 'box')
})

test('with the clock set back an hour, an open window leaves the keyboard where the person puts it', () => {
  open({ to: 'box' })
  clock -= 3_600_000
  let taken = 0
  shell!.ui.handle.focus = () => void taken++
  wait(500)
  assert.equal(taken, 0)
})

// The app or its text at another size: the window is asked for anew, and there a moment later.
const resize = () => {
  size = { width: size.width - 100, height: 820 }
  const { length } = herdr.opened
  wait(600)
  const at = herdr.opened.findLast(o => o.props.view === 'desk')
  assert.ok(herdr.opened.indexOf(at) >= length)
  shell!.close()
  mount(at.props)
}
// Herdr hands the keyboard to the terminal a moment after what lay over the window is gone.
const handLate = () => {
  wait(150)
  herdr.give('terminal')
  wait(1000)
}
const evolves = (t: TestContext) => {
  t.after(() => (closeScreen(), (film = () => {})))
  t.mock.method(game, 'hasDesk', () => true)
  let name = 'a'
  t.mock.method(game, 'view', () => ({
    kind: 'cells',
    element: 'scene',
    film: name,
    lines: [[['~', '', '']]],
    hits: [],
  }))
  return (next: string) => {
    name = next
    openScreen({ x: 0, bottom: 0 })
    mountFilm()
  }
}

test('with another app size or text size it comes anew, twice too, and takes the keyboard only if it had it', () => {
  for (const [part, who] of [
    ['list', 'terminal'],
    ['list', 'window'],
    ['search', 'terminal'],
    ['search', 'box q'],
  ] as const) {
    open({ to: 'box' })
    shell!.ui.go(part, cx)
    wait(1000)
    if (who === 'terminal') herdr.give('terminal')
    for (let n = 0; n < 2; n++) {
      resize()
      assert.equal(typedTo() === 'terminal', who === 'terminal', 'from the first moment')
      wait(1000)
      assert.deepEqual([typedTo(), shell!.ui.at], [who, part])
    }
    shell!.close()
    clock += 5000
  }
})

test('come anew beside someone typing to an agent, it has the keyboard from the first click on any part of it', () => {
  const at = (el: any, id: string): any =>
    el?.of?.id?.[0] === id ? el.of : el?.of?.kids?.map((kid: any) => at(kid, id)).find(Boolean)
  for (const [part, button, who] of [
    ['release', 'left', 'window'],
    ['search-box', 'left', 'box q'],
    ['list-box', 'left', 'window'],
    ['list-box', 'right', 'window'],
  ] as const) {
    open({ to: 'box' })
    herdr.give('terminal')
    resize()
    wait(1000)
    const it = at(shell!.render(), part)
    it[`on_mouse_down:${button}`]({ position: { x: 0, y: 0 }, local_position: { x: 40, y: 40 }, click_count: 1 }, cx)
    it.on_click?.[0]({ click_count: 1 }, cx)
    assert.equal(typedTo(), who, `${button} on ${part}`)
    wait(1000)
    assert.equal(typedTo(), who, `${button} on ${part}, later`)
    shell!.close()
    clock += 5000
  }
})

test('sent to another page from the palette it takes the keyboard for a moment, as Herdr hands it on late', () => {
  open({ to: 'box' })
  wait(1000)
  herdr.give('palette')
  openDesk({ to: 'mart' })
  handLate()
  assert.equal(typedTo(), 'window')
  herdr.give('terminal')
  wait(1000)
  assert.equal(typedTo(), 'terminal', 'then it is left where the person puts it')
})

test('the command box closed over a window gives the keyboard to the window, also to its search, and with none to the terminal', () => {
  for (const [part, who] of [
    ['list', 'window'],
    ['search', 'box q'],
  ] as const) {
    open({ to: 'box' })
    shell!.ui.go(part, cx)
    wait(1000)
    mountBox().close()
    handLate()
    assert.deepEqual([herdr.ran, typedTo(), deskState()!.at], [[], who, part])
    shell!.close()
    herdr.ran.length = 0
    clock += 5000
  }
  mountBox().close()
  assert.deepEqual(herdr.ran, ['pane.focus p1'])
})

test('after an evolution over it, or two, a window takes the keyboard again for a moment, as Herdr may hand it on late', t => {
  const play = evolves(t)
  for (const names of ['a', 'ab']) {
    open({ to: 'box' })
    wait(1000)
    for (const name of names) {
      play(name)
      assert.equal(typedTo(), 'film')
      wait(1000)
      assert.equal(typedTo(), 'film', 'the window leaves it there')
    }
    closeScreen()
    handLate()
    assert.equal(typedTo(), 'window')
    herdr.give('terminal')
    wait(1000)
    assert.equal(typedTo(), 'terminal', 'then it is left where the person puts it')
    shell!.close()
    clock += 5000
  }
})

test('an evolution closed by a click beside it gives the keyboard to the window', t => {
  t.mock.method(game, 'close', () => {})
  open({ to: 'box' })
  evolves(t)('a')
  wait(1000)
  const { props } = herdr.opened.at(-1)
  Screen.prototype.close.call({ props: { ...props, overlay: `o${herdr.opened.length}` } } as any)
  handLate()
  assert.equal(typedTo(), 'window')
})

test('an evolution over the window keeps the keyboard, though another one or the command box over it has just closed', t => {
  t.mock.method(game, 'close', () => {})
  const play = evolves(t)
  open({ to: 'box' })
  play('a')
  wait(1000)
  const { props } = herdr.opened.at(-1)
  Screen.prototype.close.call({ props: { ...props, overlay: `o${herdr.opened.length}` } } as any)
  wait(100)
  play('b')
  handLate()
  assert.equal(typedTo(), 'film')
  mountBox().close()
  handLate()
  assert.equal(typedTo(), 'film')
  closeScreen()
  handLate()
  assert.equal(typedTo(), 'window')
})

test('a window opened over a question that is there already has the keyboard', t => {
  let hasDesk = false
  t.after(() => (closeScreen(), (film = () => {})))
  t.mock.method(game, 'hasDesk', () => hasDesk)
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'dialog', lines: [[['~', '', '']]], hits: [] }))
  openScreen({ x: 0, bottom: 0 })
  mountFilm()
  hasDesk = true
  open({ to: 'box' })
  assert.equal(typedTo(), 'window')
})

test('a click elsewhere right after something over the window closed is where the keyboard stays', () => {
  for (const part of ['list', 'search']) {
    open({ to: 'box' })
    shell!.ui.go(part, cx)
    wait(1000)
    mountBox().close()
    wait(200)
    ;(shell!.render() as any).of.on_mouse_down_out[0]({}, cx)
    herdr.give('terminal')
    wait(1000)
    assert.equal(typedTo(), 'terminal', part)
    shell!.close()
    clock += 5000
  }
})

test('a menu on the strip gives the keyboard back to whom it had it from: an agent, or the window beside it', t => {
  t.after(() => (closeScreen(), (film = () => {})))
  t.mock.method(game, 'state', () => ({ menu: 'a' }))
  t.mock.method(game, 'hasDesk', () => true)
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'menu', lines: [[['~', '', '']]], hits: [] }))
  for (const who of ['terminal', 'window']) {
    open({ to: 'box' })
    wait(1000)
    if (who === 'terminal') herdr.give('terminal')
    herdr.ran.length = 0
    openScreen({ x: 0, bottom: 0 })
    mountFilm()
    wait(1000)
    assert.equal(typedTo(), 'film')
    closeScreen()
    assert.deepEqual(herdr.ran, who === 'terminal' ? ['pane.focus p1'] : [])
    handLate()
    assert.equal(typedTo(), who)
    shell!.close()
    clock += 5000
  }
})

test('with another size while an evolution plays over it, that keeps the keyboard, and the window has it afterwards', t => {
  const play = evolves(t)
  open({ to: 'box' })
  wait(1000)
  play('a')
  wait(1000)
  resize()
  wait(1000)
  assert.equal(typedTo(), 'film')
  closeScreen()
  handLate()
  assert.equal(typedTo(), 'window')
})

test('an evolution over a window, and the window after it, leave the keyboard to an agent being typed to', t => {
  const play = evolves(t)
  open({ to: 'box' })
  wait(1000)
  herdr.give('terminal')
  play('a')
  assert.equal(typedTo(), 'terminal')
  wait(1000)
  closeScreen()
  wait(1000)
  assert.equal(typedTo(), 'terminal')
})

test('the command box keeps the keyboard when an evolution under it ends, whichever of the two came first', t => {
  const play = evolves(t)
  for (const isFirst of [true, false]) {
    open({ to: 'box' })
    wait(1000)
    if (!isFirst) (play('a'), wait(1000))
    const box = mountBox()
    herdr.give((box.input as any).heard)
    if (isFirst) (play('a'), wait(1000))
    const was = herdr.keys
    closeScreen()
    wait(1000)
    assert.equal(herdr.keys, was)
    box.close()
    shell!.close()
    clock += 5000
  }
})

test('a menu on the strip comes anew at another text size with the keyboard only if it had it', t => {
  t.after(() => (closeScreen(), (film = () => {})))
  t.mock.method(game, 'state', () => ({ menu: 'a' }))
  t.mock.method(game, 'hasDesk', () => false)
  t.mock.method(game, 'view', () => ({ kind: 'cells', element: 'menu', lines: [[['~', '', '']]], hits: [] }))
  for (const isTheirs of [false, true]) {
    openScreen({ x: 0, bottom: 0 })
    mountFilm()
    assert.equal(typedTo(), 'film', 'asked for by the person')
    if (!isTheirs) herdr.give('terminal')
    for (let n = 0; n < 40; n++) ((clock += 50), film())
    size = { width: size.width - 100, height: 820 }
    openScreen({ x: 0, bottom: 0 })
    assert.equal(herdr.opened.at(-1).props.hasKeys, isTheirs)
    closeScreen()
    clock += 2000
  }
})

test('stopped by Herdr as it came anew, the window opened next has the keyboard', () => {
  open({ to: 'box' })
  herdr.give('terminal')
  size = { width: size.width - 200, height: 820 }
  wait(600)
  const stop = () => {
    throw new Error('interrupted')
  }
  assert.throws(
    () => new Shell({ ...herdr.opened.at(-1).props, overlay: 'x' }, { ...cx, bind_keys() {}, new: stop } as any),
  )
  shell!.close()
  clock += 5000
  open({ to: 'box' })
  assert.equal(typedTo(), 'window')
})

test('what is told while an evolution plays over the window stays for its time after it', t => {
  open({ to: 'dex' })
  t.after(closeScreen)
  t.mock.method(game, 'hasDesk', () => true)
  t.mock.method(game, 'view', () => ({
    kind: 'cells',
    element: 'scene',
    film: 'a',
    lines: [[['~', '', '']]],
    hits: [],
  }))
  openScreen({ x: 0, bottom: 0 })
  windows.say('It has changed since: look again.')
  wait(12_000)
  closeScreen()
  wait(9000)
  assert.equal(deskState()!.toast, 'It has changed since: look again.')
  wait(1500)
  assert.equal(deskState()!.toast, undefined)
})

test('one that Herdr dropped without a word is asked to close, and opened anew at the next press', () => {
  open({ to: 'box' })
  // However long its timer was silent, as in a Mac asleep, it may live.
  clock += 3_600_000
  openDesk({ to: 'box' })
  assert.deepEqual([herdr.opened.length, herdr.closed], [1, ['o1']])
  clock += 1000
  shell!.shelf.scroll.offset = () => {
    throw new Error('dropped')
  }
  openDesk({ to: 'box' })
  assert.deepEqual([herdr.opened.length, herdr.closed], [2, ['o1']])
  mount()
  wait(700)
  openDesk({ to: 'box' })
  shell!.close()
  assert.deepEqual([herdr.closed, deskState(), told.at(-1)], [['o1', 'o2'], null, false])
})

test('a double click on a sign opens the window once, and leaves it open', () => {
  openDesk({ to: 'box' })
  clock += 100
  openDesk({ to: 'box' })
  mount()
  clock += 100
  openDesk({ to: 'box' })
  assert.deepEqual([herdr.opened.length, herdr.closed], [1, []])
})

test('a double click on the sign of the window that is open closes it, and leaves it closed', () => {
  open({ to: 'box' })
  wait(1000)
  for (const isGone of [false, true]) {
    openDesk({ to: 'box' })
    clock += 100
    if (isGone) shell!.close()
    openDesk({ to: 'box' })
    assert.equal(herdr.opened.length, isGone ? 2 : 1)
    if (isGone) return
    shell!.close()
    clock += 1000
    open({ to: 'box' })
  }
})

test('opened, closed by its button or Escape and opened again, all at once: it is open', () => {
  for (const part of ['shut', 'escape']) {
    openDesk({ to: 'box' })
    mount()
    wait(100)
    if (part === 'shut') shell!.ui.stops.find(s => s.id === part)!.press!(cx)
    else shell!.ui.escape(cx)
    shell!.close()
    const { length } = herdr.opened
    clock += 100
    openDesk({ to: 'box' })
    assert.equal(herdr.opened.length, length + 1, part)
    mount()
    shell!.close()
    clock += 5000
  }
})

test('nothing is drawn or asked for while nothing happens, and closed it does not look at all', () => {
  open({ to: 'box' })
  wait(1000)
  const [was, renders] = [notified, shell!.renders]
  wait(5000)
  assert.deepEqual([notified, shell!.renders], [was, renders])
  shell!.close()
  const before = looks
  for (let n = 0; n < 20; n++) ((clock += 50), beat())
  assert.equal(looks, before)
})

const texts = (el: any): unknown[] => (el?.of?.kids ?? []).flatMap((k: any) => (typeof k === 'string' ? [k] : texts(k)))

test('your money is written beside the windows as the Mart writes it', () => {
  desk = { ...desk!, money: 18_000 }
  open({ to: 'mart' })
  const money = texts(shell!.render()).filter(text => /^₽ ?18,000$/.test(String(text)))
  assert.ok(money.length)
  assert.deepEqual([...new Set(money)], ['₽18,000'])
})

test('however rich you are, your money is read whole beside the windows, in a small one too', () => {
  for (const [money, says] of [
    [99_999, '₽99,999'],
    [212_400, '₽212k'],
    [999_999_999, '₽999M'],
  ] as const) {
    desk = { ...desk!, money }
    open({ to: 'party' })
    const told = texts(shell!.render()).filter(text => String(text).startsWith('₽'))
    assert.deepEqual(told, [says])
    // Twelve points high on a rail of 70, with 4 on each side.
    assert.ok(widthOf(says) * 12 <= 62, says)
  }
})

test('left open, the time together goes on being told: it is drawn anew each minute, though nothing else changed', () => {
  const { detail } = desk
  let together = 'none yet'
  desk = { ...desk, detail: id => ({ ...detail(id)!, together }) }
  open({ to: 'party' })
  assert.ok(texts(shell!.render()).includes('none yet'))
  const { renders } = shell!
  together = '1m'
  wait(65_000)
  assert.equal(shell!.renders, renders + 1)
  assert.ok(texts(shell!.render()).includes('1m'))
})

// Herdr stops a drawing after some 50 ms, wherever it is.
const stopped = (t: unknown, part: 'draw' | 'cell') =>
  (t as TestContext).mock.method(windows.view, part, () => {
    throw new Error('interrupted')
  })
const letter = (key: string) =>
  shell!.ui.press({ key, keystroke: key, key_char: key, is_held: false, modifiers: {} } as any, cx)

test('each call of Herdr for the rows is timed by itself', t => {
  open({ to: 'box' })
  wait(1000)
  const { cell } = windows.view
  ;(t as TestContext).mock.method(windows.view, 'cell', (...of: Parameters<NonNullable<typeof cell>>) => {
    clock += 1
    return cell!(...of)
  })
  shell!.render()
  const one = longest['the rows of the list']!
  assert.ok(one > 0)
  shell!.render()
  assert.equal(longest['the rows of the list'], one)
})

for (const part of ['draw', 'cell'] as const)
  test(`after a drawing that Herdr has stopped (${part}) the keys go on by the last whole one, and it is drawn once more`, t => {
    open({ to: 'box' })
    wait(1000)
    const { stops } = shell!.ui
    const it = stopped(t, part)
    assert.throws(() => shell!.render(), /interrupted/)
    it.mock.restore()
    const { renders } = shell!
    assert.ok(letter('p'))
    assert.equal(windows.s.q, 'p')
    wait(50)
    assert.equal(shell!.renders, renders + 1)
    wait(5000)
    assert.equal(shell!.renders, renders + 1, 'and no oftener')
    assert.equal(shell!.ui.stops.length, stops.length)
  })

test('where Herdr stops every drawing it is tried ever more seldom, and right once one is whole', t => {
  open({ to: 'box' })
  wait(1000)
  const it = stopped(t, 'draw')
  let tried = 0
  const go = (ms: number) => {
    for (; ms > 0; ms -= 50) {
      clock += 50
      const was = notified
      beat()
      if (notified === was) continue
      tried++
      try {
        shell!.render()
      } catch {}
    }
  }
  windows.choose('b5')
  go(60_000)
  assert.ok(tried > 5 && tried < 15, `${tried}`)
  it.mock.restore()
  go(8000)
  assert.ok(has('list'))
  tried = 0
  go(20_000)
  assert.equal(tried, 0)
})

test('a letter is a search, also when the one chosen is not in the list', () => {
  open({ to: 'box' })
  windows.choose(desk!.party[0]!.id)
  wait(100)
  play('key', 'p', 'p')
  assert.deepEqual([windows.s.q, windows.s.at], ['p', desk!.party[0]!.id])
})

for (const to of ['dex', 'box', 'mart', 'region'] as const)
  test(`with the one chosen out of the list (${to}) only the keys that move choose another, and no other is taken`, () => {
    open({ to })
    const keys = windows.groups.flatMap(g => g.keys)
    const [first, out] = [keys[0]!, keys.at(-1)!]
    assert.notEqual(first, out)
    const press = (key: string) => {
      windows.states[to] = { ...windows.s, q: '', at: out }
      windows.groups = windows.listed = [{ keys: keys.slice(0, 5) }]
      shell!.render()
      shell!.ui.go('list', cx)
      const isTaken = shell!.ui.press({ key, keystroke: key, is_held: false, modifiers: {} } as any, cx)
      return [windows.s.at, isTaken]
    }
    // The map shows every region always: none is ever out of it.
    if (to !== 'region')
      for (const key of ['up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown'])
        assert.notEqual(press(key)[0], out, key)
    for (const key of ['backspace', 'delete', 'insert', 'f1', 'f12', 'tab', 'capslock', 'menu', 'volumeup', 'a', '/'])
      assert.deepEqual(press(key), [out, false], key)
    for (const key of ['enter', 'space']) assert.equal(press(key)[0], out, key)
  })

test('typed before the other window is drawn, a letter changes nothing there', () => {
  open({ to: 'dex' })
  for (const c of 'char') play('key', c, c)
  const { input } = shell!.fields.get('dex q')!
  windows.show('box')
  input.replace('p')
  wait(100)
  assert.deepEqual([windows.tab, windows.s.q], ['box', ''])
  windows.show('dex')
  wait(100)
  assert.deepEqual([windows.s.q, shell!.fields.get('dex q')!.text], ['char', 'char'])
})

test('pressed before the other window is drawn, a shelf of the one before changes nothing there', () => {
  open({ to: 'mart' })
  play('press', 'tab-region,shelves-tickets')
  assert.equal(windows.tab, 'region')
  assert.ok(!('tab' in windows.s), 'no shelf')
  assert.ok(!windows.s.at.startsWith('ticket'))
})

test('drawn on one page and pressed when another is open, no button and no row changes that one', () => {
  const tabs = ['party', 'dex', 'box', 'mart', 'region'] as const
  let tried = 0
  for (const from of tabs)
    for (const to of tabs.filter(tab => tab !== from)) {
      open({ to: from })
      const deals = windows.choices().flatMap(c => ('set' in c && !c.off ? [windows.deal(c)] : []))
      const rows = shell!.ui.stops.find(s => s.id === 'list')
      const keys = windows.groups.flatMap(g => g.keys)
      windows.show(to)
      const was = JSON.stringify(windows.s)
      for (const deal of deals) (deal.onPress(cx), tried++)
      if (rows && keys.length > 1) (rows.onKey!('down', cx), rows.onKey!('end', cx), tried++)
      assert.equal(JSON.stringify(windows.s), was, `${from} on ${to}`)
      wait(600)
    }
  assert.ok(tried > 20, `${tried}`)
})

test('Herdr fails to open the window anew at another size: the one there goes on', () => {
  open({ to: 'box' })
  size = { width: 900, height: 700 }
  Object.assign(herdr.opened, {
    push() {
      throw new Error('no room')
    },
  })
  try {
    wait(300)
  } catch {}
  delete (herdr.opened as { push?: unknown }).push
  wait(600)
  assert.equal(herdr.opened.length, 2, 'tried again')
  mount()
  wait(100)
  play('key', 'p', 'p')
  assert.equal(windows.s.q, 'p')
})

test('what is typed is searched for; a link starts with none of it, and the way back brings it to the field again', () => {
  open({ to: 'box' })
  for (const c of 'pi') play('key', c, c)
  assert.equal((deskState()!.s as any).q, 'pi')
  const id = desk.box.find(m => m.name.toLowerCase().includes('pi'))!.id
  play('choose', id)
  play('press', 'see')
  assert.deepEqual([deskState()!.tab, has('back')], ['dex', true])
  play('press', 'goal')
  assert.equal(deskState()!.steps, 2)
  play('key', 'escape')
  play('press', 'back')
  assert.deepEqual([deskState()!.tab, shell!.fields.get('box q')!.text, windows.s.at], ['box', 'pi', id])
  play('key', 'escape')
  assert.deepEqual([windows.s.q, shell!.fields.get('box q')!.text, herdr.closed], ['', '', []])
  play('key', 'escape')
  assert.deepEqual(herdr.closed, ['o1'])
})

for (const [to, q] of [
  ['dex', 'ee'],
  ['box', 'ee'],
  ['mart', 'st'],
] as const)
  for (const way of ['the field', 'a key', 'both'])
    test(`Enter in the search (${to}, told by ${way}) goes to the first one found, and does nothing with it`, t => {
      open({ to })
      const enter = (t as TestContext).mock.method(windows.view, 'enter', () => {})
      const [ui, line] = [shell!.ui, shell!.fields.get(`${to} q`)!]
      const press = () => {
        // In the same moment as the last letter: nothing of it is drawn yet.
        if (way !== 'a key') (line.input as any).heard.submit({}, cx)
        if (way !== 'the field')
          ui.press({ key: 'enter', keystroke: 'enter', is_held: false, modifiers: {} } as any, cx)
        wait(600)
      }
      ui.go('search', cx)
      const { at } = windows.s
      press()
      assert.deepEqual([windows.s.at, ui.at], [at, 'list'], 'nothing is searched for')
      ui.go('search', cx)
      const last = windows.groups.flatMap(g => g.keys).at(-1)!
      windows.choose(last)
      wait(100)
      line.input.replace(q)
      press()
      const found = windows.groups.flatMap(g => g.keys)
      assert.ok(found.length > 1 && windows.s.q === q)
      assert.deepEqual([windows.s.at, ui.at, ui.isByKeys, enter.mock.callCount()], [found[0], 'list', true, 0])
      ui.go('search', cx)
      line.input.replace('zzz')
      press()
      assert.deepEqual([windows.groups.flatMap(g => g.keys), ui.at], [[], 'search'], 'nobody is found')
    })

test('Escape: a question first, then a name being typed, then the window; the close button is at once', () => {
  open({ to: 'box' })
  play('press', 'rename')
  assert.ok(has('name'))
  play('press', 'release')
  assert.match(deskState()!.question!, /^Release /)
  play('key', 'escape')
  assert.deepEqual([deskState()!.question, has('name')], [undefined, true])
  play('key', 'escape')
  assert.deepEqual([has('name'), herdr.closed], [false, []])
  play('press', 'see')
  play('press', 'shut')
  assert.deepEqual(herdr.closed, ['o1'])
})

test('the chosen one is in the middle on opening; the way back brings the list to where it stood', () => {
  open({ to: 'box', at: desk.box.at(-1)!.id })
  assert.equal(herdr.rows.at(-1)[1], 'center')
  assert.ok(herdr.rows.at(-1)[0] > 3)
  Object.assign(globalThis, { offsets: { y: 1000 } })
  play('press', 'see')
  Object.assign(globalThis, { offsets: { y: 0 } })
  herdr.rows.length = 0
  play('press', 'back')
  assert.equal(herdr.rows.length, 1)
  assert.equal(herdr.rows[0][1], undefined, 'by the least scrolling')
  assert.ok(herdr.rows[0][0] > 3)
})

test('a step of an evolution brings the list to it, a link from another window too; one in sight moves nothing', () => {
  // Of all that scrolls only the list puts a row in its middle.
  const goes = (id: string) => {
    // Another press within half a second would be taken for the same.
    wait(600)
    herdr.rows.length = 0
    play('press', id)
    return herdr.rows.filter(([, how]) => how === 'center').map(([row]) => row)
  }
  open({ to: 'dex', at: '133' })
  play('press', 'region')
  play('press', 'region-all')
  const [row, ...more] = goes('step-0-700-regular')
  // Under six titles, and after up to five rows that a region doesn't fill.
  assert.ok(row >= 175 + 6 && row <= 175 + 11 && !more.length, `${row} ${more}`)
  assert.equal(windows.s.at, '700')
  Object.assign(globalThis, { offsets: { y: 33 * 124 } })
  assert.deepEqual([goes('step-0-134-regular'), windows.s.at], [[], '134'])
  shell!.close()
  open({ to: 'box', at: desk.box.at(-1)!.id })
  assert.equal(goes('see').length, 1)
  assert.equal(deskState()!.tab, 'dex')
})

test('one released elsewhere leaves an empty place, over which the keys pass', () => {
  open({ to: 'box' })
  const [a, b, c] = desk.box.map(m => m.id)
  play('choose', a!)
  desk = { ...desk, rev: desk.rev + 1, box: desk.box.filter(m => m.id !== b) }
  wait(500)
  play('key', 'right')
  assert.equal(windows.s.at, c)
})

test('offline: said at the bottom with a way to try again, and the last ones can be scrolled out from under it', () => {
  open({ to: 'box' })
  const rows = () => shell!.lines.findIndex(l => 'items' in l && l.items.includes(desk.box.at(-1)!.id))
  const count = rows()
  trouble = { text: 'Waiting for macbook.', isAsking: false, isAway: true }
  wait(500)
  assert.equal(deskState()!.toast, 'Waiting for macbook.')
  assert.ok(has('again'))
  assert.equal(shell!.hands().off, 'Changes are off for now.', 'why is said once')
  assert.equal(rows(), count, 'nothing is pushed away')
  play('press', 'swap')
  assert.equal(deskState()!.isWaiting, false)
  trouble = null
  wait(500)
  assert.deepEqual([deskState()!.toast, has('again')], [undefined, false])
})

test('while the party is out of reach, the notice is told once on every page, and every button has the short one', () => {
  const told: string[] = []
  const read = (el: any): void => {
    if (typeof el === 'string') return void told.push(el)
    if (!el?.of) return
    told.push(...[el.of.accessibility_label?.[0], el.of.tooltip?.[0]].filter(words => typeof words === 'string'))
    el.of.kids.forEach(read)
  }
  for (const to of ['party', 'dex', 'box', 'mart', 'region'] as const)
    for (const m of to === 'party' || to === 'box' ? desk.party : [undefined]) {
      trouble = { text: 'Waiting for macbook.', isAsking: false, isAway: true }
      open({ to, ...(m ? { at: m.id } : {}) })
      told.length = 0
      read(shell!.render())
      // Its words, what a screen reader hears of them, and its own button.
      const whole = told.filter(words => words.includes('Waiting for macbook.') && !words.startsWith('Try again. '))
      assert.ok(
        whole.length > 0 && whole.every(words => words === 'Waiting for macbook.'),
        `${to}: ${whole.join(' | ')}`,
      )
    }
})

test('resting: it says so, and lets them out', async () => {
  desk = { ...desk, isResting: true }
  open({ to: 'box' })
  assert.match(deskState()!.toast!, /resting/)
  play('press', 'wake')
  await soon()
  assert.deepEqual([commands, deskState()!.line.text], [['on'], 'They are out again.'])
})

test('a double press acts once; closed before the answer, a toast tells it', async () => {
  open({ to: 'box' })
  playDesk('press', 'swap')
  playDesk('press', 'swap')
  wait(100)
  wait(400)
  assert.deepEqual([deskState()!.isWaiting, deskState()!.line.text], [true, 'Saving…'])
  assert.equal((game.act as any).mock.callCount(), 1)
  assert.equal((game.act as any).mock.calls[0].arguments[1], shared['pokemon.change'])
  shell!.close()
  answer({ text: 'Mochi joined.', isDone: true })
  await soon()
  assert.equal(shared['pokemon.change'], null)
  assert.deepEqual(toasts, ['Mochi joined.'])
})

test('where no line tells it, what happened is told for a while and leaves', async () => {
  open({ to: 'dex' })
  windows.say('Volt evolved into Raichu!')
  wait(600)
  assert.equal(deskState()!.toast, 'Volt evolved into Raichu!')
  // Of the same change, with where it is and the way there: that says more. Not more than a refusal of the next one.
  const [text, goal] = [
    'Volt evolved into Raichu. It is in Kanto, hidden by your filter.',
    { to: 'dex', at: '26' },
  ] as const
  windows.news = { text, goal, isOwn: true, at: clock }
  assert.equal(deskState()!.toast, text)
  windows.said!.isBad = true
  assert.equal(deskState()!.toast, 'Volt evolved into Raichu!')
  windows.news = null
  wait(10_000)
  assert.equal(deskState()!.toast, undefined)
})

test('beside what a drag will do no Undo stands, which would be of the change just made', async () => {
  open({ to: 'party' })
  const [first, second, third] = desk.party.map(m => m.id) as [string, string, string]
  windows.act({ do: 'switch', up: second, down: first })
  answer({ text: 'They changed places.', isDone: true, undo: { do: 'switch', up: first, down: second } })
  await soon()
  wait(600)
  assert.ok(has('undo'), `${windows.line().text}`)
  play('hold', `${third},${second}`)
  assert.ok(shell!.ui.drag?.isOn)
  assert.ok(!has('undo'))
})

test('Undo is on the line, and Cmd+Z does the same', async () => {
  open({ to: 'box' })
  const undo: Act = { do: 'swap', out: desk.box[0]!.id, in: desk.party[0]!.id }
  play('press', 'swap')
  answer({ text: 'Mochi joined.', isDone: true, undo })
  await soon()
  wait(600)
  assert.ok(has('undo'))
  // As the game left it: the two have changed places.
  const [out, joins] = [desk.party[0]!, desk.box[0]!]
  desk = {
    ...desk,
    rev: desk.rev + 1,
    party: [{ ...joins, place: 'party' }, ...desk.party.slice(1)],
    box: [{ ...out, place: 'box' }, ...desk.box.slice(1)],
  }
  wait(500)
  // Not while the line says what a swap would do: the key would take back what it says nothing of.
  windows.set({ aim: desk.party[1]!.id })
  wait(10_000)
  play('key', 'cmd-z')
  assert.deepEqual([has('undo'), (game.act as any).mock.callCount()], [false, 1])
  windows.set({ aim: undefined })
  wait(300)
  assert.ok(has('undo'))
  play('key', 'cmd-z')
  assert.deepEqual((game.act as any).mock.calls.at(-1).arguments[0], undo)
})

// The pointer goes to a part and presses it: whoever listens for presses beside itself hears of it first.
// `isStill`: the pointer lay there already. Of what isn't there, a press on nothing.
const click = (id: string, isStill = false) => {
  const [all, up] = [[] as any[], new Map<any, any>()]
  const read = (el: any, over?: any) => {
    if (!el?.of) return
    all.push(el.of)
    up.set(el.of, over)
    for (const kid of el.of.kids) read(kid, el.of)
  }
  read(shell!.render())
  const part = all.find(of => of.id?.[0] === id)
  const isIn = (of: any, it: any): boolean => Boolean(of) && (of === it || isIn(up.get(of), it))
  const bounds = { width: 9, height: 9 }
  for (const of of isStill ? [] : all)
    of.on_window_mouse_move?.[0]({ local_position: isIn(part, of) ? { x: 1, y: 1 } : { x: -1, y: 1 }, bounds }, cx)
  for (const of of all) if (of.on_mouse_down_out && !isIn(part, of)) of.on_mouse_down_out[0]({}, cx)
  part?.['on_mouse_down:left']({ position: { x: 0, y: 0 } }, cx)
  part?.on_click[0]({}, cx)
}
// What the game does with it, as slow as one likes: the window has the new save before the answer or after it.
const real = (save: Save) => {
  const it = {
    save,
    asked: [] as Act[],
    put: (next: Save) => (desk = deskFor((it.save = next))),
    async answer(isSaidFirst = false) {
      const act = (game.act as any).mock.calls.at(-1).arguments[0] as Act
      it.asked.push(act)
      const { save, text, isError, undo } = changeOf(act, {
        standingOf: (s: Save) => ({ save: s, cash: 0, now: { landscape: 'meadow', phase: 'day' }, isFullMoon: false }),
        now: clock,
      } as any)(it.save, {})
      assert.ok(!isError, text)
      if (!isSaidFirst) (it.put(save), wait(400))
      answer({ text, isDone: true, ...(undo ? { undo } : {}) })
      await soon()
      it.put(save)
      wait(600)
    },
  }
  // An earlier test may have left it in doubt.
  windows.unsure = null
  delete shared['pokemon.change']
  it.put(save)
  return it
}
const order = ({ party, box }: Save) => [party.map(m => m.id), box!.map(m => m.id)]

test('Undo takes back whatever it can while a nickname is typed; the name is not saved, and stays or is said to be lost', async t => {
  const { box } = windows.views
  windows.views.box = fullBox
  t.after(() => void (windows.views.box = box))
  const three = SAVES.kanto
  const two = { ...three, party: three.party.slice(0, 2) }
  const DONE: [Act, Save][] = [
    [{ do: 'swap', out: 'p1', in: 'b7' }, three],
    [{ do: 'move', id: 'b7', to: 'party' }, two],
    [{ do: 'move', id: 'p1', to: 'box' }, three],
    [{ do: 'move', id: 'p1', to: 'party', at: 0 }, three],
  ]
  let lost = 0
  for (const [act, save] of DONE)
    for (const page of ['box', 'party'] as const)
      for (const name of ['Bean', 'two words'])
        for (const how of ['mouse', 'keys'])
          for (const isSaidFirst of [true, false])
            for (const id of page === 'party' ? ['p0', 'p1', 'b7'] : ['p0', 'p1', 'b7', 'b8']) {
              shell?.close()
              clock += 100_000
              const it = real(save)
              open({ to: page })
              windows.act(act)
              await it.answer()
              if (page === 'party' && !it.save.party.some(m => m.id === id)) continue
              const what = [JSON.stringify(act), page, name, how, isSaidFirst, id].join(', ')
              windows.set({ at: id })
              windows.set({ name: '' })
              wait(600)
              shell!.fields.get(`${page} name`)!.input.replace(name)
              wait(600)
              if (how === 'mouse') click('undo')
              else {
                shell!.ui.go('cancel', cx)
                playDesk('key', 'cmd-z')
              }
              wait(100)
              await it.answer(isSaidFirst)
              assert.deepEqual(order(it.save), order(save), what)
              assert.deepEqual([it.asked.length, it.save.party.some(m => m.nickname === name)], [2, false], what)
              const isLost = page === 'party' && !it.save.party.some(m => m.id === id)
              assert.match(windows.line().text!, /^Undone\. /, what)
              if (isLost) {
                lost++
                const { name: who } = desk.box.find(m => m.id === id)!
                assert.equal(deskState()!.toast, `${who} is in your box now, so the nickname wasn't saved.`, what)
                continue
              }
              assert.deepEqual([windows.s.at, windows.s.name, deskState()!.at], [id, name, 'name'], what)
              // Everything else beside it saves it, as ever, also where Undo has been.
              click('cancel')
            }
  assert.equal(lost, 16)
})

test('Undo with a nickname typed: twice in a row, under a pointer that lay there, and too late', async t => {
  const { box } = windows.views
  windows.views.box = fullBox
  t.after(() => void (windows.views.box = box))
  const last = () => ((game.act as any).mock.calls.at(-1).arguments[0] as Act).do
  const typed = async (before = () => {}) => {
    shell?.close()
    clock += 100_000
    const it = real(SAVES.kanto)
    open({ to: 'box' })
    windows.act({ do: 'swap', out: 'p1', in: 'b7' })
    await it.answer()
    windows.set({ at: 'p0' })
    wait(600)
    before()
    windows.set({ name: '' })
    wait(600)
    shell!.fields.get('box name')!.input.replace('Bean')
    wait(600)
    return it
  }
  const check = async (what: string) => {
    assert.deepEqual([last(), windows.s.name], ['swap', 'Bean'], what)
    if (windows.doing) answer({ text: 'Nothing was changed.', isDone: false } as any)
    await soon()
    windows.set({ name: undefined })
  }
  let it = await typed()
  click('undo')
  it.put(SAVES.kanto)
  answer({ text: 'Undone.', isDone: true })
  await soon()
  wait(200)
  click('undo', true)
  await check('the second press of a double click, with Undo gone by then')

  await typed(() => {
    const act = t.mock.method(windows, 'act', () => {})
    click('undo')
    act.mock.restore()
  })
  click('undo', true)
  await check('the name was opened by keys, with the pointer on Undo since before')

  it = await typed()
  // Another computer has let one of them go, which the window hasn't taken in yet.
  desk = deskFor({ ...it.save, party: it.save.party.filter(m => m.id !== 'b7') })
  click('undo')
  wait(600)
  assert.equal(windows.line().text, "Can't undo: that Pokémon is no longer here.")
  playDesk('key', 'y', 'y')
  wait(600)
  assert.deepEqual([windows.s.name, windows.s.q ?? '', deskState()!.at], ['Beany', '', 'name'])
})

test('a press beside a nickname saves it, also on the place where Undo has just been', async t => {
  const { box } = windows.views
  windows.views.box = fullBox
  t.after(() => void (windows.views.box = box))
  const it = real(SAVES.kanto)
  open({ to: 'box' })
  windows.act({ do: 'swap', out: 'p1', in: 'b7' })
  await it.answer()
  windows.set({ at: 'p0' })
  windows.set({ name: '' })
  wait(600)
  shell!.fields.get('box name')!.input.replace('Bean')
  wait(600)
  click('undo')
  await it.answer()
  assert.equal(shell!.ui.isOverUndo, true, 'the pointer has not moved')
  click('p2')
  await it.answer()
  assert.deepEqual([it.asked.at(-1), windows.s.at], [{ do: 'name', id: 'p0', name: 'Bean' }, 'p2'])
})

test('the chosen one stays in sight when a row comes over it by itself, in the PC Box and the Pokédex, and when it goes again', async t => {
  const { box } = windows.views
  windows.views.box = fullBox
  t.after(() => void (windows.views.box = box))
  const vees = (n: number, from: string) => Array.from({ length: n }, (_, i) => boxed(`${from}${i}`, 'eevee', 9))
  const save = saveOf({ party: [...vees(1, 'p'), boxed('x', 'mew', 9)], box: vees(60, 'b') })
  // The box is listed under those of the party, which are a row each in the smallest window.
  const more = { ...save, party: [...save.party, ...vees(1, 'n')] }
  const it = real(save)
  size = { width: 480, height: 360 }
  open({ to: 'box' })
  windows.set({ q: 'eevee' })
  wait(600)
  const { ui, shelf } = shell!
  const row = () => shell!.lines.findIndex(l => 'items' in l && l.items.includes(windows.s.at))
  const over = (n: number) => shell!.lines.slice(0, n).reduce((sum, l) => sum + l.height, 0)
  windows.choose('b40')
  wait(600)
  // It is the last row in sight.
  Object.assign(globalThis, { offsets: { y: over(row() + 1) - shelf.height } })
  herdr.rows.length = 0
  const was = row()
  it.put(more as Save)
  wait(600)
  assert.equal(row(), was + 1)
  assert.deepEqual(herdr.rows, [[was + 1]])
  // Now the first.
  Object.assign(globalThis, { offsets: { y: over(row()) } })
  herdr.rows.length = 0
  it.put(save)
  wait(600)
  assert.deepEqual([row(), herdr.rows], [was, [[was]]])
  // The last again, cut by the lower edge; by itself it stays so.
  Object.assign(globalThis, { offsets: { y: over(row() + 1) - shelf.height - 10 } })
  herdr.rows.length = 0
  wait(600)
  shell!.render()
  assert.deepEqual(herdr.rows, [])
  it.put(more as Save)
  wait(600)
  assert.deepEqual(herdr.rows, [[was + 1]])
  it.put(save)
  wait(600)
  // One scrolled away by the person is left there.
  Object.assign(globalThis, { offsets: { y: 0 } })
  herdr.rows.length = 0
  it.put(more as Save)
  wait(600)
  assert.deepEqual(herdr.rows, [])
  // The key and the save in one moment: the row is that of the new list.
  it.put(save)
  wait(600)
  ui.go('list', cx)
  herdr.rows.length = 0
  ui.press({ key: 'down', keystroke: 'down', modifiers: {} } as any, cx)
  it.put(more as Save)
  windows.tick()
  while (windows.isTakingIn) windows.tick()
  shell!.render()
  assert.deepEqual(herdr.rows, [[row()]])
  // In the Pokédex one more seen in a region over it.
  shell!.close()
  const seen = (...all: string[]) => ({ ...save, dex: Object.fromEntries(all.map(n => [n, { seen: 1 }])) }) as Save
  const own = Object.keys(save.dex)
  it.put(seen(...own, 'pidgey', 'chikorita', 'cyndaquil', 'totodile', 'sentret', 'hoothoot'))
  open({ to: 'dex', at: '163' })
  windows.set({ region: 'all', show: 'seen' } as object)
  wait(600)
  assert.equal(windows.s.at, '163')
  const before = row()
  Object.assign(globalThis, { offsets: { y: over(before + 1) - shell!.shelf.height } })
  herdr.rows.length = 0
  const kanto = ['pidgey', 'rattata', 'spearow', 'ekans', 'sandshrew']
  it.put(seen(...own, ...kanto, 'chikorita', 'cyndaquil', 'totodile', 'sentret', 'hoothoot'))
  wait(600)
  assert.ok(row() > before)
  assert.deepEqual(herdr.rows, [[row()]])
})

test("the app's window made smaller: once it stands still, ours opens anew to fit, as it was", () => {
  open({ to: 'box' })
  play('press', 'see')
  size = { width: 640, height: 480 }
  wait(250)
  size = { width: 640, height: 470 }
  wait(250)
  assert.equal(herdr.opened.length, 1, 'still being dragged')
  Object.assign(globalThis, { offsets: { y: 1000 } })
  wait(300)
  assert.equal(herdr.opened.length, 2)
  assert.deepEqual([herdr.opened[1].key, herdr.opened[1].width], ['desk', 616])
  const old = shell!
  assert.notEqual(windows.focus, null, 'where the keys were is for the new one')
  Object.assign(globalThis, { offsets: { y: 0 } })
  herdr.rows.length = 0
  mount()
  assert.deepEqual([herdr.rows.length, herdr.rows[0][1]], [1, 'center'], 'the chosen one, as the rows are others now')
  old.close()
  wait(300)
  assert.deepEqual([deskState()!.tab, deskState()!.steps, herdr.ran, told], ['dex', 1, [], [true, true]])
})

test('the same, with the old one closed before the new one is there', () => {
  open({ to: 'box' })
  play('press', 'see')
  size = { width: 640, height: 480 }
  wait(600)
  shell!.close()
  mount()
  wait(300)
  assert.deepEqual([deskState()!.tab, deskState()!.steps, herdr.opened.length, herdr.ran], ['dex', 1, 2, []])
})

test('the mod loaded again under an open window: it goes on in the same one of the four, and says what became of a change', async () => {
  shared['pokemon.change'] = 'one'
  herdr.opened.push({ props: { view: 'desk', to: 'mart' } })
  mount()
  wait(300)
  assert.deepEqual([windows.isOpen, deskState()!.tab], [true, 'mart'])
  assert.deepEqual((game.settle as any).mock.calls[0].arguments, ['one'])
  await soon()
  assert.deepEqual([deskState()!.line.text, shared['pokemon.change']], ['Your last change was saved.', null])
  openDesk({ to: 'mart' })
  assert.deepEqual(herdr.closed, ['o1'])
})

test('loaded again right after the app was zoomed or made smaller, the open window is opened anew at the new size', () => {
  open({ to: 'mart' })
  const was = size
  size = { width: 700, height: 520 }
  // The new code knows nothing but what Herdr gives it.
  shell!.close()
  Object.assign(windows, { isOpen: false })
  mount()
  wait(600)
  size = was
  assert.equal(herdr.opened.length, 2, 'it lies past the edges')
  const { width, height } = herdr.opened[1]
  assert.deepEqual([width, height], [676, 496])
})

test('the same in the middle of a nickname, with the save read just as the window is opened anew: the keys stay in its field', () => {
  open({ to: 'party' })
  const [was, save] = [size, desk]
  windows.deal(windows.choices().find(c => c.label.includes('ickname'))!).onPress(cx)
  wait(600)
  for (const c of 'zip') play('key', c, c)
  size = { width: 700, height: 520 }
  desk = null as any
  shell!.close()
  Object.assign(windows, { isOpen: false, desk: null })
  mount()
  wait(100)
  desk = save
  wait(300)
  mount()
  wait(300)
  size = was
  assert.deepEqual([herdr.opened.length, windows.s.name, deskState()!.at], [2, 'zip', 'name'])
})

test('a change with no answer from the party of another computer is not said to be undone in this one', async t => {
  let party = 'studio'
  t.mock.method(game, 'party', () => party)
  t.mock.method(game, 'settle', async () => false)
  for (const [next, says] of [
    ['studio', /^Your last change was not saved: nothing was changed/],
    ['here', /^Nobody can tell any more/],
  ] as const) {
    party = 'studio'
    windows.around.note('one')
    party = next
    assert.equal(windows.around.noted(), 'one')
    herdr.opened.push({ props: { view: 'desk', to: 'mart' } })
    Object.assign(windows, { isOpen: false, unsure: null })
    windows.unsure = { id: `${clock.toString(36)}-x`, at: 0 }
    mount()
    wait(300)
    await soon()
    assert.match(deskState()!.line.text!, says)
    shell!.close()
  }
})

// What a new start of the mod leaves: Herdr's window with its props, and what was stored.
const reload = () => {
  Object.assign(windows, { states: {}, own: {}, tops: {}, steps: [], tab: 'dex', desk: null, isOpen: false })
  mount()
}

test('loaded again under what is half typed: the text, the one chosen and the keyboard are where they were', () => {
  open({ to: 'dex' })
  windows.go({ to: 'box' })
  windows.choose(desk.box[7]!.id)
  windows.set({ name: 'Sir Moch' } as any)
  wait(300)
  const { at } = windows.s
  const field = deskState()!.at
  reload()
  wait(300)
  assert.deepEqual([windows.tab, windows.s.at, (windows.s as any).name], ['box', at, 'Sir Moch'])
  assert.deepEqual([deskState()!.at, windows.own, windows.steps], [field, {}, []])
  windows.set({ q: 'e', name: undefined } as any)
  shell!.ui.go('search', cx)
  wait(300)
  const found = windows.groups[0]!.keys
  // The save comes after the window this time.
  const { desk: was } = windows
  desk = null as any
  reload()
  wait(300)
  assert.equal(deskState()!.s, null)
  desk = was!
  wait(300)
  assert.deepEqual([windows.s.q, windows.groups[0]!.keys, deskState()!.at], ['e', found, 'search'])
  play('key', 'v', 'v')
  assert.equal(windows.s.q, 'ev')
})

test('loaded again under the window, the mod leaves the keyboard to an agent being typed to', () => {
  for (const who of ['terminal', 'window']) {
    open({ to: 'box' })
    wait(1000)
    herdr.give(who === 'terminal' ? who : herdr.keys)
    wait(300)
    // As Herdr leaves it: with nobody, or with the terminal.
    herdr.give('terminal')
    reload()
    wait(1000)
    assert.equal(typedTo(), who)
    shell!.close()
    clock += 5000
  }
})

test('what an older version of the mod has stored never keeps the window from opening', () => {
  for (const text of [
    '{',
    'null',
    '{"to":"bag","at":"1","typed":{},"focus":""}',
    '{"to":"box"}',
    '{"to":"box","at":"gone","typed":{"q":"zzz"},"focus":"old"}',
    '{"to":"dex","at":"38","form":7,"typed":{},"focus":""}',
  ]) {
    herdr.opened.push({ props: { view: 'desk', to: 'mart' } })
    stored.set('desk', text)
    reload()
    wait(300)
    assert.ok(deskState()!.s, text)
    shell!.close()
  }
})

test('with another theme every window is drawn at once as if it had been so from the start', () => {
  const drawn = () => JSON.stringify(shell!.render(), (_, value) => (value?.of ? value.of : value))
  for (const to of ['dex', 'box', 'mart', 'region'] as const) {
    herdr.background = '#101010'
    open({ to })
    const dark = drawn()
    herdr.background = '#ffffff'
    const light = drawn()
    assert.notEqual(light, dark)
    shell!.close()
    open({ to })
    assert.equal(light, drawn(), to)
    herdr.background = '#101010'
    assert.equal(drawn(), dark, `${to}, and back`)
    shell!.close()
  }
})

test('without a save yet it says so, and has no part that fails', () => {
  desk = null as any
  open({ to: 'box' })
  assert.equal(deskState()!.s, null)
  for (const key of ['down', 'enter', 'v', 'escape']) play('key', key, key.length === 1 ? key : '')
  assert.deepEqual(herdr.closed, ['o1'])
})

test('the large pictures: made while the window is open, drawn once they come, given up when it closes', async () => {
  const calls: string[] = []
  const asked: object[] = []
  let came = 0
  lendArt({
    draw: place => (
      calls.push(`draw ${place ?? 'all'}`),
      (species, wanted) => (asked.push(wanted), `${species} ${wanted.size}`)
    ),
    loading: () => (calls.push('loading'), []),
    make: () => void calls.push('make'),
    changes: () => came,
    leave: () => void calls.push('leave'),
    close: async () => void calls.push('close'),
    clear: async () => {},
  })
  open({ to: 'box' })
  assert.ok(calls.indexOf('draw all') < calls.indexOf('loading'), 'what a drawing asks for, it loads too')
  assert.ok(calls.includes('loading'))
  assert.equal(shell!.hands().picture('eevee', { size: 80 }), 'eevee 80')
  const all = { size: 80, form: 'gmax', isShiny: true, gender: 'female' } as const
  for (const picture of [shell!.hands().picture, shell!.pictureInRow]) {
    picture('eevee', all)
    assert.deepEqual(asked.at(-1), all)
  }
  await null
  calls.length = 0
  const { pictureInRow } = shell!
  assert.deepEqual([pictureInRow('eevee', { size: 64 }), pictureInRow('mew', { size: 64 })], ['eevee 64', 'mew 64'])
  await null
  pictureInRow('mew', { size: 64 })
  assert.deepEqual(calls, ['draw list', 'draw list'], 'the rows of one drawing ask together')
  wait(1000)
  const { renders } = shell!
  wait(1000)
  assert.equal(shell!.renders, renders)
  came++
  wait(100)
  assert.equal(shell!.renders, renders + 1)
  // The window that takes over at another size gets none of the answers to the one before it.
  size = { width: 640, height: 480 }
  wait(600)
  const old = shell!
  calls.length = 0
  mount()
  assert.equal(calls[0], 'leave')
  old.close()
  assert.ok(!calls.includes('close'))
  shell!.close()
  assert.equal(calls.at(-1), 'close')
  calls.length = 0
  for (let n = 0; n < 20; n++) ((clock += 50), beat())
  assert.deepEqual(calls, [])
})

test('however full the box, a drawing of a page goes through it a few times only', t => {
  const { box: plain } = windows.views
  windows.views.box = fullBox
  t.after(() => (windows.views.box = plain))
  let reads = 0
  const counted = <T extends object>(m: T) =>
    new Proxy(m, { get: (at, key) => (reads++, (at as Record<string | symbol, unknown>)[key]) })
  let most = 0
  const { render } = Shell.prototype
  t.mock.method(Shell.prototype, 'render', function (this: InstanceType<typeof Shell>) {
    reads = 0
    const drawn = render.call(this)
    most = Math.max(most, reads / MAX_BOX)
    return drawn
  })
  const kinds = Object.keys(SPECIES)
  const boxes: Record<string, (i: number) => Member> = {
    'of one kind': i => boxed(`b${i}`, 'eevee', 1 + (i % 100), { gender: i % 2 ? 'male' : 'female' }),
    'of all kinds': i => boxed(`b${i}`, kinds[i % kinds.length]!, 1 + (i % 100)),
    'of twins': i => boxed(`b${i}`, 'eevee', 20, { nickname: 'Twin' }),
  }
  const pages: [Name, number, object[]][] = [
    ['party', 2, [{ at: 'p0' }, { at: 'p1', edit: 'item' }, { at: 'p2', ask: 'release' }]],
    [
      'dex',
      2,
      [
        { at: '133', region: 'all' },
        { at: '133', q: 'e' },
      ],
    ],
    [
      'box',
      4,
      [{ at: 'b5' }, { at: 'b1', sort: 'name' }, { at: 'b1', q: 'e', sort: 'level' }, { at: 'b1', ask: 'release' }],
    ],
    [
      'mart',
      8,
      [
        { tab: 'Stones', at: 'fire-stone' },
        { tab: 'For evolving', at: 'metal-coat' },
      ],
    ],
    ['region', 1, [{ at: 'johto' }]],
  ]
  const party = ['p0', 'p1', 'p2'].map(id => inParty(id, 'eevee', 20))
  const bag = Object.fromEntries(ITEMS.map(i => [i.id, MAX_BAG]))
  let money = 5000
  const wrong: string[] = []
  for (const [name, one] of Object.entries(boxes))
    for (const [to, times, states] of pages)
      for (const state of states) {
        const box = Array.from({ length: MAX_BOX }, (_, i) => counted(one(i)))
        // A new save each time: its first drawing counts too.
        const full = deskFor(saveOf({ party, box, bag, money: money++ }))
        let made: Mon[] | undefined
        desk = Object.defineProperty({ ...full }, 'box', { get: () => (made ??= full.box.map(counted)) })
        Object.assign(windows, { isOpen: false, desk: null })
        most = 0
        open({ to })
        windows.set(state)
        wait(100)
        if (most > times) wrong.push(`${to}, a box ${name}, ${JSON.stringify(state)}: ${most.toFixed(1)} times`)
      }
  assert.deepEqual(wrong, [])
})

// Keys as fast as they can come: with no drawing between them.
const keys = (...all: string[]) => {
  for (const it of all) {
    const key = it.replace('shift-', '')
    shell!.ui.press({ key, keystroke: it, is_held: false, modifiers: { shift: key !== it } } as any, cx)
  }
}
const asked = () => (game.act as any).mock.calls.map((call: any) => call.arguments[0])
// The window opened anew, as if nothing had been done before.
const afresh = (goal: Parameters<typeof openDesk>[0], of: Desk) => {
  shell?.close()
  shell = null
  for (const list of [afters, herdr.opened, herdr.rows]) list.length = 0
  shared['pokemon.change'] = null
  Object.assign(windows, {
    states: {},
    own: {},
    tops: {},
    steps: [],
    desk: null,
    doing: null,
    unsure: null,
    news: null,
  })
  // Every call is kept, and the clock is asked for very often.
  for (const made of [game.act, game.desk, game.trouble, game.opened, Date.now] as any[]) made.mock.resetCalls()
  clock += 5000
  desk = of
  open(goal)
}

test('Enter twice at once on the map leads to the button and does not press it: nobody sails, no old save is decided on', () => {
  for (const [name, scene] of Object.entries(SCENES))
    for (const { id } of scene.desk?.regions ?? []) {
      afresh({ to: 'region', at: id }, scene.desk!)
      keys('enter')
      wait(150)
      keys('enter')
      wait(100)
      assert.deepEqual([asked(), windows.tab, deskState()!.at], [[], 'region', 'main'], `${name}, ${id}`)
    }
  afresh({ to: 'region', at: 'kanto' }, SCENES.allRegions.desk!)
  keys('enter')
  wait(600)
  keys('enter')
  assert.deepEqual(asked(), [{ do: 'sail', to: 'kanto' }], 'an Enter of its own does')
})

test('the second of two Enters does nothing on the page that the first has opened, from any part of any page', t => {
  const plain = windows.views.box
  t.after(() => (windows.views.box = plain))
  windows.views.box = fullBox
  let count = 0
  for (const [name, scene] of Object.entries(SCENES))
    for (const to of ['party', 'dex', 'box', 'mart', 'region'] as const) {
      if (!scene.desk) continue
      afresh({ to }, scene.desk)
      for (const id of deskState()!.parts) {
        afresh({ to }, scene.desk)
        shell!.ui.isByKeys = true
        shell!.ui.go(id, cx)
        wait(100)
        keys('enter')
        wait(150)
        if (deskState()!.tab === to) continue
        const now = () => [asked(), deskState()!.tab, deskState()!.s, deskState()!.at]
        const was = structuredClone(now())
        keys('enter')
        wait(100)
        assert.deepEqual(now(), was, `${name}, ${id} of ${to}`)
        count++
      }
    }
  assert.ok(count > 100, `${count}`)
  // Opened by a line of the command box, or by a sign that has the keyboard.
  afresh({ to: 'party' }, SCENES.roomInParty.desk!)
  shell!.close()
  clock += 5000
  openDesk({ to: 'box' })
  mount()
  wait(150)
  keys('enter')
  assert.deepEqual(asked(), [])
  wait(600)
  keys('enter')
  assert.equal(asked()[0].do, 'move')
})

test('pressed twice at once, by keys or the pointer, what opens a menu leaves it open as the first press did', t => {
  inFullBox(t)
  const find = (el: any, has: (of: any) => boolean): any => {
    const of = el?.of ?? el
    return of && (has(of) ? of : [...(of.kids ?? []), ...(of.content ?? [])].map(kid => find(kid, has)).find(Boolean))
  }
  const press = (id: string, click_count: number) => {
    const root = shell!.render()
    // Beside an open menu the press is outside of it first.
    find(root, of => of.on_mouse_down_out && shell!.ui.open)?.on_mouse_down_out[0](
      { click_count, position: { x: 9, y: 9 } },
      cx,
    )
    const of = find(shell!.render(), of => of.id?.[0] === id && of.on_click)
    of['on_mouse_down:left']({ click_count, position: { x: 9, y: 9 } }, cx)
    of.on_click[0]({ click_count }, cx)
  }
  for (const [to, id] of [
    ['party', 'more'],
    ['box', 'more'],
    ['box', 'type'],
    ['box', 'sort'],
  ] as const)
    for (const how of ['enter', 'space', 'click']) {
      afresh({ to }, SCENES.kanto.desk!)
      if (to === 'box' && id === 'more') windows.choose('p1')
      wait(100)
      const { ui } = shell!
      ui.isByKeys = how !== 'click'
      ui.go(id, cx)
      const again = (n: number) => (how === 'click' ? press(id, n) : keys(how))
      again(1)
      wait(100)
      assert.equal(ui.open, id)
      again(2)
      wait(100)
      const stands = [ui.open, windows.s.name, wanted()]
      assert.deepEqual(stands, [id, undefined, []], `${how} on ${id} of ${to}`)
      if (how !== 'click') continue
      wait(600)
      again(1)
      assert.equal(ui.open, '', 'a click of its own shuts it')
    }
})

test('an arrow and Enter at once, before the next drawing, are for the one the arrow went to', t => {
  const plain = windows.views.box
  t.after(() => (windows.views.box = plain))
  windows.views.box = fullBox
  afresh({ to: 'box' }, SCENES.roomInParty.desk!)
  const [first, second] = windows.groups.flatMap(g => g.keys)
  assert.equal(windows.s.at, first)
  keys('right', 'enter')
  assert.deepEqual(asked(), [{ do: 'move', id: second, to: 'party' }])
})

// A click on a part, as Herdr tells of one. `nth`: how many in a row at that spot.
const tap = (id: string, nth = 1) => {
  const at = (el: any): any => (el?.of?.id?.[0] === id ? el.of : el?.of?.kids?.map(at).find(Boolean))
  const part = at(shell!.render())
  // A line to type in has no click of its own, and one that is off does nothing.
  if (!part?.on_click || !part.cursor_pointer) return false
  part['on_mouse_down:left']({ position: { x: 0, y: 0 }, click_count: nth }, cx)
  part.on_click[0]({ click_count: nth }, cx)
  return true
}
const wanted = () => structuredClone([...asked(), ...(windows.doing?.todo ?? [])])
const stands = () => [wanted(), windows.tab, windows.s, shell!.ui.at, windows.line().text]
const PAGES = ['party', 'dex', 'box', 'mart', 'region'] as const
// Every part of every page of every sample save.
const everyPart = (go: (again: () => void, id: string, name: string) => void) => {
  for (const [name, scene] of Object.entries(SCENES))
    for (const to of PAGES) {
      if (!scene.desk) continue
      const again = () => afresh({ to }, scene.desk!)
      again()
      for (const { id, press } of shell!.ui.stops) if (press && id !== 'list') go(again, id, `${name}, ${id} of ${to}`)
    }
}
const inFullBox = (t: TestContext) => {
  const plain = windows.views.box
  t.after(() => (windows.views.box = plain))
  windows.views.box = fullBox
}

test('two clicks at one spot do one thing at most, whatever lies there after the first', t => {
  inFullBox(t)
  let count = 0
  everyPart((again, id, name) => {
    again()
    if (!tap(id)) return
    wait(150)
    // Answered by now, so that nothing but the press itself is in the way of the same again.
    windows.doing = null
    const was = structuredClone(asked())
    for (const under of shell!.ui.stops.filter(s => s.press && !/^(list|shut|tab-.*)$/.test(s.id)).map(s => s.id)) {
      // The same part under it or another: neither asks for anything more.
      const now = asked().length
      if (!shell!.ui.stops.some(s => s.id === under)) continue
      const { pressedAt } = shell!.ui as any
      tap(under, 2)
      assert.equal(asked().length, now, `${name}, then ${under}`)
      ;(shell!.ui as any).pressedAt = pressedAt
      count++
    }
    assert.deepEqual(asked(), was, name)
  })
  assert.ok(count > 1000, `${count}`)
})

test('two different things pressed one right after the other are both done, as they are with time between', t => {
  inFullBox(t)
  const after = (again: () => void, ms: number, first: () => void, second: () => void) => {
    again()
    first()
    // Drawn again, as it is for a person.
    wait(150)
    clock += ms
    second()
    // Till it says that it is saving, too.
    wait(700)
    return structuredClone(stands())
  }
  let count = 0
  everyPart((again, id, name) => {
    again()
    tap(id)
    wait(150)
    if (windows.question()) return
    const parts = shell!.ui.stops.filter(s => s.press && !/^(list|shut)$/.test(s.id)).map(s => s.id)
    for (const next of parts.filter(
      p => p !== id && /^(main|undo|swap|candy|lead|tobox|tohold|gift|move|works|grow|nick|release)/.test(p),
    )) {
      const both = [0, 600].map(ms =>
        after(
          again,
          ms,
          () => tap(id),
          () => tap(next),
        ),
      )
      assert.deepEqual(both[0], both[1], `${name}, then ${next}`)
      count++
    }
  })
  assert.ok(count > 1000, `${count}`)
})

test('pressed fast, one thing after another, each is done', async t => {
  inFullBox(t)
  const fast = (...all: (() => void)[]) => {
    for (const one of all) {
      one()
      wait(100)
    }
  }
  const key = (name: string) => () => keys(name)
  // An arrow between two Enters makes the second one of its own.
  afresh({ to: 'box' }, SCENES.kanto.desk!)
  shell!.ui.isByKeys = true
  const second = windows.groups.flatMap(g => g.keys)[1]
  fast(key('right'), key('enter'), key('left'), key('enter'))
  assert.deepEqual(wanted(), [{ do: 'swap', out: 'p1', in: second }])

  // So do the letters of a name, told by the line itself or by the keys.
  for (const isTold of [true, false]) {
    afresh({ to: 'box' }, SCENES.kanto.desk!)
    shell!.ui.isByKeys = true
    shell!.ui.go('nick', cx)
    const { input } = shell!.fields.get('box name')! as any
    const enter = isTold ? () => input.heard.submit({}, cx) : key('enter')
    fast(key('enter'), () => (input.set_selected_range(), input.replace('Bob')), enter, enter)
    assert.deepEqual(wanted(), [{ do: 'name', id: windows.s.at, name: 'Bob' }])
    // Saved, and the field gone: a third Enter doesn't open it again.
    windows.doing = null
    windows.set({ name: undefined })
    fast(() => shell!.ui.go('nick', cx), key('enter'))
    assert.equal(windows.s.name, undefined)
  }

  // Undo as soon as it is there, by a click or by its keys, once.
  const undo = { do: 'swap', out: 'b93', in: 'p2' } as const
  for (const how of ['click', 'keys']) {
    afresh({ to: 'box' }, SCENES.kanto.desk!)
    tap('swap-p2')
    const { save } = changeOf(asked()[0], {
      standingOf: (s: Save) => ({ save: s, cash: 0, now: { landscape: 'meadow', phase: 'day' }, isFullMoon: false }),
      now: clock,
    } as any)(SAVES.kanto, {})
    desk = deskFor(save)
    answer({ text: 'Done.', isDone: true, undo })
    await soon()
    wait(50)
    if (how === 'click') (tap('undo'), tap('undo', 2))
    else
      for (let n = 0; n < 2; n++)
        shell!.ui.press({ key: 'z', keystroke: 'cmd-z', is_held: false, modifiers: { platform: true } } as any, cx)
    assert.deepEqual(wanted().slice(1), [undo], how)
  }

  // Another thing chosen and bought right after the first.
  afresh({ to: 'mart', tab: 'Stones', at: 'fire-stone' } as any, SCENES.kanto.desk!)
  fast(
    () => tap('main'),
    () => windows.choose('water-stone'),
    () => tap('main'),
    () => tap('main', 2),
  )
  assert.deepEqual(
    wanted().map(act => (act as any).id),
    ['fire-stone', 'water-stone'],
  )
})

test('a question is not answered in the moment it comes, whatever is pressed', t => {
  inFullBox(t)
  for (const answers of [() => tap('yes'), () => keys('tab', 'enter')]) {
    afresh({ to: 'box' }, SCENES.kanto.desk!)
    windows.set({ ask: 'release' })
    wait(100)
    assert.ok(windows.question())
    answers()
    wait(100)
    assert.deepEqual([wanted(), Boolean(windows.question())], [[], true])
    wait(600)
    tap('yes')
    assert.equal(wanted()[0]!.do, 'release')
  }
})

for (const stroke of ['enter', 'shift-enter'])
  test(`${stroke} in the search goes to the one found and no further, though the line and the key both tell of it`, t => {
    inFullBox(t)
    // It has room in the party, where Enter in the list puts the one found.
    const of = SCENES.roomInParty.desk!
    const only = of.box.find(m => [...of.party, ...of.box].filter(o => o.species === m.species).length === 1)!
    const both = [
      () => (shell!.fields.get('box q')! as any).input.heard.submit({ shift: stroke !== 'enter' }, cx),
      () => keys(stroke),
    ]
    for (const told of [both, both.toReversed()]) {
      afresh({ to: 'box' }, of)
      shell!.ui.go('search', cx)
      ;(shell!.fields.get('box q')! as any).input.replace(only.name)
      wait(100)
      for (const tell of told) tell()
      wait(100)
      assert.deepEqual([shell!.ui.at, windows.s.at, wanted()], ['list', only.id, []])
    }
  })

test('a question taken back at once is over: the next button pressed acts', t => {
  inFullBox(t)
  afresh({ to: 'box' }, SCENES.kanto.desk!)
  windows.set({ ask: 'release' })
  wait(100)
  keys('escape')
  wait(100)
  tap('swap-p2')
  assert.equal(wanted().length, 1)
})

test('of Enter pressed on and on in a screen of the strip, each that comes half a second after the last that acted acts', t => {
  const { mock } = t.mock.method(game, 'input', () => {})
  const acted = [0, 400, 400, 400, 400].map(ms => {
    clock += ms
    mock.resetCalls()
    // Held for a moment, it repeats itself.
    for (const is_held of [false, true])
      pressKey({ key: 'enter', keystroke: 'enter', is_held, modifiers: {} } as any, () => undefined)
    return mock.callCount()
  })
  assert.deepEqual(acted, [1, 0, 1, 0, 1])
})

// The keyboard on each part of each page, while another computer changes the party, the box or the Bag.
test('Enter does what the part under the keyboard was for, or nothing, whatever another computer did meanwhile', async t => {
  inFullBox(t)
  const [p0, p1] = [inParty('p0', 'eevee', 40), inParty('p1', 'pikachu', 41, { heldItem: 'soothe-bell' })]
  const p2 = inParty('p2', 'eevee', 42)
  const box = [boxed('b0', 'eevee', 9), boxed('b1', 'mew', 9), boxed('b2', 'eevee', 8)]
  const bag = Object.fromEntries(ITEMS.filter(i => i.kind !== 'ball').map(i => [i.id, 2]))
  const without = (n: number) => Object.fromEntries(Object.entries(bag).filter((_, i) => i % 2 === n))
  const full = { ...SAVES.kanto, party: [p0, p1, p2], box, bag }
  const pair: Save = { ...full, party: [p0, p1] }
  const by: Partial<Save>[] = [
    { party: [p2, p0, p1] },
    { party: [p1, p2], box: [p0, ...box] },
    { party: [p0, p1], box: [...box, p2] },
    { party: [p0, p1, box[0]!], box: box.slice(1) },
    { party: [p0], box: [p1, ...box] },
    { party: [box[1]!, p1, p2], box: [box[0]!, p0, box[2]!] },
    { box: box.slice(1) },
    { bag: without(0) },
    { bag: without(1) },
    { bag: {} },
    { party: [{ ...p0, heldItem: 'everstone' }, { ...p1, heldItem: 'lucky-egg' }, p2] },
  ]
  const at = (id: string, ...more: object[]) => more.map(it => ({ at: id, ...it }))
  const pages: [(typeof PAGES)[number], object[]][] = [
    ['party', [...at('p0', {}, { edit: 'item' }, { edit: 'evo' }), ...at('p1', {}, { edit: 'item' })]],
    ['box', [...at('b1', {}, { aim: 'p1' }), ...at('b0', { alike: 'eevee' }), ...at('p0', {}, { edit: 'evo' })]],
    ['box', at('p1', {}, { edit: 'item' })],
    ['dex', ['133', '25', '134', '151'].map(at => ({ at }))],
    ['mart', ['thunder-stone', 'water-stone', 'rare-candy', 'lucky-egg', 'linking-cord'].map(at => ({ at }))],
    ['region', [{ at: 'kanto' }, { at: 'johto' }]],
  ]
  const wrong = new Set<string>()
  let count = 0
  for (const [party, save] of Object.entries({ full, pair })) {
    const of = deskFor(save)
    const news = by.map(more => deskFor({ ...save, ...more }))
    for (const [to, states] of pages.filter(([to]) => save === full || to === 'box'))
      for (const more of states) {
        const enter = async (id: string, now: Desk) => {
          afresh({ to } as any, of)
          windows.set(more as any)
          wait(100)
          shell!.ui.isByKeys = true
          shell!.ui.go(id, cx)
          desk = now
          wait(300)
          await soon()
          wait(50)
          const [tab, was] = [windows.tab, windows.s.at]
          keys('enter')
          const { ask, edit, at } = windows.s as { ask?: string; edit?: string; at: string }
          const isHere = windows.tab === tab
          // Whom a filter leaves, or a way to all of the box begins with, is as it is by then.
          const isAny = (isHere && at === was) || /^(only|free)-|^see-box$/.test(id)
          return JSON.stringify([wanted(), ask, edit, isHere ? '' : windows.tab, isAny ? '' : at])
        }
        const NOTHING = [undefined, 'item', 'evo'].map(edit => JSON.stringify([[], undefined, edit, '', '']))
        afresh({ to } as any, of)
        windows.set(more as any)
        wait(100)
        for (const { id, press } of shell!.ui.stops) {
          if (!press || /^(list|shut|tab-.*)$/.test(id)) continue
          const meant = await enter(id, of)
          for (const [i, now] of news.entries()) {
            const did = await enter(id, now)
            count++
            // Off for the one that leads: it does the same once another does.
            if (!NOTHING.includes(did) && did !== meant && id !== 'lead')
              wrong.add(`${party} ${to} ${JSON.stringify(more)} ${id}, news ${i}: ${did}, not ${meant}`)
          }
        }
      }
  }
  assert.ok(count > 1500, `${count}`)
  assert.deepEqual([...wrong], [])
})

test('of one gone from the Party page it is said where it is, and that it is gone only when it is', t => {
  inFullBox(t)
  const save = SAVES.kanto
  const others = save.party.slice(1)
  for (const [box, says] of [
    [[...save.box!, save.party[0]!], 'Charmeleon is in your PC Box now'],
    [save.box!, 'Charmeleon is no longer here'],
  ] as const)
    for (const name of [undefined, 'Bean']) {
      afresh({ to: 'party', at: 'p0' } as any, SCENES.kanto.desk!)
      if (name) windows.set({ name, was: '' } as any)
      desk = deskFor({ ...save, party: others, box })
      wait(600)
      assert.equal(windows.line().text, `${says}${name ? ", so the nickname wasn't saved" : ''}.`)
    }
})

test('something has the keyboard on every page, also when the one shown has gone or a search finds nobody', async t => {
  inFullBox(t)
  const save = SAVES.kanto
  const [first, ...others] = save.party
  const gone = deskFor({ ...save, party: others, box: [first!, ...save.box!] })
  const after = async (goal: object, part: string, now: Desk, more: object = {}) => {
    afresh(goal as any, SCENES.kanto.desk!)
    shell!.ui.isByKeys = true
    shell!.ui.go(part, cx)
    desk = now
    windows.set(more)
    for (let n = 0; n < 4; n++) (await soon(), wait(300))
    const { at, stops } = shell!.ui
    return stops.some(s => s.id === at) ? at : `nowhere: ${at}`
  }
  for (const part of ['tobox', 'more', 'p0', 'item'])
    assert.equal(await after({ to: 'party', at: 'p0' }, part, gone), 'p1', part)
  for (const to of ['box', 'dex', 'mart'])
    assert.equal(await after({ to }, 'list', SCENES.kanto.desk!, { q: 'zzz' }), 'search', to)
  for (const [name, scene] of Object.entries(SCENES))
    for (const to of PAGES)
      if (scene.desk) assert.doesNotMatch(await after({ to }, 'side', scene.desk), /nowhere/, `${name}, ${to}`)
})

test('for the e2e tests, two presses with the pointer at one spot are a double click, whatever lies there', t => {
  inFullBox(t)
  const pressed = (how: string) => {
    afresh({ to: 'box' }, SCENES.kanto.desk!)
    playDesk('press', how)
    wait(100)
    return wanted().map(act => (act as any).out)
  }
  // By their place too.
  assert.deepEqual([pressed('swap-1,swap-2'), pressed('swap-p1,swap-p2@swap-p1')], [['p1', 'p2'], ['p1']])
  // A click on a card between them ends it.
  afresh({ to: 'mart', tab: 'Stones', at: 'fire-stone' } as any, SCENES.kanto.desk!)
  playDesk('press', 'main')
  playDesk('choose', 'water-stone')
  wait(50)
  playDesk('press', 'main,main')
  wait(50)
  assert.deepEqual(
    wanted().map(act => (act as any).id),
    ['fire-stone', 'water-stone'],
  )
})

const loop = async (ms: number) => {
  for (; ms > 0; ms -= 100) (await soon(), wait(100))
}
const holding = (item?: string): Desk => {
  const { heldItem: _, ...p0 } = SAVES.kanto.party[0]!
  return deskFor({
    ...SAVES.kanto,
    bag: { 'lucky-egg': 2, everstone: 1 },
    party: [{ ...p0, ...(item ? { heldItem: item } : {}) }, ...SAVES.kanto.party.slice(1)],
  })
}

for (const to of ['party', 'box'] as const)
  test(`${to}: after an item is given by keys, Enter on it takes it back at once`, async t => {
    inFullBox(t)
    afresh({ to, at: 'p0' } as any, holding())
    windows.set({ edit: 'item' } as any)
    await loop(700)
    shell!.ui.isByKeys = true
    shell!.ui.go('gift-lucky-egg', cx)
    keys('enter')
    await loop(200)
    assert.equal(asked().at(-1)?.do, 'give')
    assert.equal(shell!.ui.at, 'item')
    desk = holding('lucky-egg')
    answer({ text: 'Done.', isDone: true })
    await loop(1500)
    assert.equal(shell!.ui.at, 'item')
    keys('enter')
    assert.equal(asked().at(-1)?.do, 'take')
  })

test('an item another computer gave, long after your own Take, is not taken by the next Enter', async t => {
  inFullBox(t)
  afresh({ to: 'party', at: 'p0' } as any, holding('lucky-egg'))
  shell!.ui.isByKeys = true
  shell!.ui.go('item', cx)
  keys('enter')
  await loop(200)
  assert.equal(asked().at(-1)?.do, 'take')
  desk = holding()
  answer({ text: 'Done.', isDone: true })
  await loop(60_000)
  const n = asked().length
  desk = holding('everstone')
  await loop(1000)
  keys('enter')
  assert.equal(asked().length, n)
})

test('Evolve asked for and answered No, then boxed by another computer: the next Enter does not put it back in the party', async t => {
  inFullBox(t)
  const [p0, p1, p2] = [inParty('p0', 'eevee', 40), inParty('p1', 'pikachu', 41), inParty('p2', 'charmander', 42)]
  const save = { ...SAVES.kanto, party: [p0, p1, p2], bag: { 'thunder-stone': 2 } } as Save
  afresh({ to: 'box', at: 'p1' } as any, deskFor(save))
  shell!.ui.isByKeys = true
  shell!.ui.go(shell!.ui.stops.find(s => s.id.startsWith('grow-'))!.id, cx)
  keys('enter')
  await loop(700)
  assert.ok(windows.question())
  keys('escape')
  await loop(60_000)
  desk = deskFor({ ...save, party: [p0, p2], box: [...save.box!, p1] })
  await loop(1000)
  keys('enter')
  assert.deepEqual(asked(), [])
})

test('what was done on one page is not told on another, but what went wrong is', async () => {
  for (const isDone of [true, false]) {
    afresh({ to: 'party' }, SCENES.kanto.desk!)
    windows.act({ do: 'candy', id: 'p0', level: 30 })
    const text = isDone ? 'Eevee grew to Lv 30!' : "It couldn't be saved."
    answer({ text, isDone })
    await loop(200)
    const told = () => [deskState()!.line.text, deskState()!.toast].filter(Boolean)
    assert.deepEqual(told(), [text])
    windows.show('mart')
    await loop(200)
    assert.deepEqual(told(), isDone ? [] : [text])
  }
})

test('back at the terminal before the nickname is saved, the person keeps typing to the agent', async t => {
  inFullBox(t)
  for (const isBack of [true, false]) {
    afresh({ to: 'box' }, SCENES.kanto.desk!)
    windows.set({ name: 'Bob' } as any)
    wait(100)
    shell!.ui.isByKeys = true
    shell!.ui.go('name', cx)
    await loop(700)
    assert.equal(typedTo(), 'box name')
    keys('enter')
    await loop(200)
    assert.equal(asked().at(-1)?.do, 'name')
    if (isBack) herdr.give('terminal')
    const [was, { at }] = [desk, windows.s]
    const named = (m: any) => (m.id === at ? { ...m, name: 'Bob', nickname: 'Bob' } : m)
    desk = { ...was, box: was.box.map(named), detail: id => named(was.detail(id)) }
    answer({ text: 'Named.', isDone: true })
    await loop(1000)
    assert.ok(!has('name'), 'its line is gone')
    assert.equal(typedTo(), isBack ? 'terminal' : 'window')
  }
})

test('that the last change was not saved, or that nobody knows, is told on whatever page one goes to', async t => {
  for (const [isMade, isTold] of [
    [false, true],
    [null, true],
    [true, false],
  ] as const) {
    t.mock.method(game, 'settle', async () => isMade)
    afresh({ to: 'party' }, SCENES.kanto.desk!)
    windows.act({ do: 'candy', id: 'p0', level: 30 })
    answer({ text: 'It may have been saved.', isDone: false, isUnsure: true })
    await loop(200)
    const told = () => [deskState()!.line.text, deskState()!.toast].filter(Boolean).join()
    assert.match(told(), /last change was/)
    windows.show('mart')
    await loop(200)
    assert.equal(/last change was/.test(told()), isTold, `${isMade}`)
  }
})

test('a page asked for under an evolution by one who typed to an agent: the window has the keyboard after it', t => {
  const play = evolves(t)
  open({ to: 'box' })
  herdr.give('terminal')
  wait(1000)
  play('a')
  wait(2000)
  assert.equal(typedTo(), 'terminal')
  openDesk({ to: 'mart' })
  wait(2000)
  assert.equal(typedTo(), 'film')
  closeScreen()
  handLate()
  assert.equal(typedTo(), 'window')
})
