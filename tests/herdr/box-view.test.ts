// The command box, the ball and the strip's render themselves, on a stand-in for Herdr that remembers what was asked of it.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'
import { runInThisContext } from 'node:vm'

const herdr = { ran: [] as string[], closed: [] as string[], told: [] as string[] }
Object.assign(globalThis, { herdrs: herdr })
// An element keeps the last arguments of each call on it.
const KIT = `
  const el = of => new Proxy(of, { get: (_, k) => (k === 'of' ? of : (...a) => ((of[k] = a), el(of))) })
  export const div = () => el({}), h_flex = div, v_flex = div, image = div, Button = { new: div }, Input = { new: div }, View = class {}
  export const ScrollHandle = { new: () => ({ offset: () => ({ y: 0 }), viewport_size: () => ({ height: 90 }), scroll_to_item() {}, release() {} }) }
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
  export const settings = () => ({ zoom: 1, font_family: 'Menlo' }), theme = () => ({ background: '#101010', foreground: '#eeeeee', muted: '#999999' })
  export const focused = () => ({ pane: 'p1', terminal: 't1' }), run = (name, args) => void h.ran.push([name, args?.id ?? args?.pane].filter(Boolean).join(' '))
  export const notify = ({ title }) => void h.told.push(title), closeOverlay = id => void h.closed.push(id)
  // What the strip's file asks for besides, unused here.
  export const checking = () => false, props = () => null, window = () => null, layout = () => ({}), openOverlay = () => 'o1'
  export const exec = async () => ({}), nextCommand = async () => '', setShared = () => {}`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name) ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true } : next(name, context),
})
const { Box, giveWay } = await import('../../src/herdr/box')
const { ballButton } = await import('../../src/herdr/button')
const { default: Pokemon } = await import('../../src/herdr/main')
const { game } = await import('../../src/herdr/game')

let clock = 0
let asked: string[] = []
let answer: (line: string) => Promise<string> | string
beforeEach(t => {
  asked = []
  for (const list of Object.values(herdr)) list.length = 0
  answer = line => `${line} done.`
  clock = 1_000_000
  const { mock } = t as unknown as import('node:test').TestContext
  mock.method(Date, 'now', () => clock)
  mock.method(game, 'suggest', async () => [])
  mock.method(game, 'toast', (text: string) => void herdr.told.push(text))
  mock.method(game, 'command', async (command: string, args: string) => (asked.push(`${command} ${args}`), answer(args)))
})
let tick = () => {}
const open = () => new Box('mod-pokemon', { bind_keys() {}, focus_handle() {}, timer: { every: (_: number, fn: any) => (tick = () => fn({ notify() {} })) } } as any)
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

test('closed, it gives the keys back to the terminal; to a screen its own line opened, it leaves them', async () => {
  const box = open()
  box.press('escape')
  assert.deepEqual(herdr.closed, ['mod-pokemon'])
  box.close()
  assert.deepEqual(herdr.ran, ['pane.focus p1'])
  herdr.ran.length = 0
  const other = open()
  await enter(other, 'mart')
  assert.equal(giveWay(), true)
  other.close()
  assert.deepEqual(herdr.ran, [])
})

test('shut right after it opened, it asks for the keys no more', () => {
  const box = open()
  tick()
  box.close()
  tick()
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
  for (const [text, told] of [['Bo it is.', ['Bo it is.']], ['Your party:\n  Pikachu', []]] as const) {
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

test('the ball hides and shows the strip; the keys go back to the terminal after a click, and stay after a key', () => {
  const press = (hidden: boolean, how: 'pointer' | 'key' | 'slip') => {
    herdr.ran.length = 0
    const { on_mouse_down, on_key_down, on_click } = (ballButton({ id: 'pokemon', hidden }) as any).of
    if (how !== 'key') on_mouse_down[1]()
    if (how !== 'pointer') on_key_down[0]()
    on_click[0]()
    return herdr.ran
  }
  assert.deepEqual(press(false, 'pointer'), ['layout.hide pokemon', 'pane.focus p1'])
  assert.deepEqual(press(true, 'key'), ['layout.show pokemon'])
  assert.deepEqual(press(false, 'slip'), ['layout.hide pokemon'], 'a press let go elsewhere is forgotten')
})

test('a render that Herdr stopped is told of at the next one, and one that threw is not called stopped', t => {
  const told: string[] = []
  t.mock.method(console, 'error', (text: string) => void told.push(text))
  const view = new Pokemon()
  const draws = (draw: () => unknown) => (Object.assign(view, { draw }), view.render(null as any))
  draws(() => null)
  assert.throws(() => draws(() => assert.fail('no such colour')), /no such colour/)
  draws(() => null)
  assert.ok(told.every(text => !text.includes('stopped')), told.join())
  told.length = 0
  // Node ends it as Herdr does: no `catch` and no `finally` runs.
  Object.assign(globalThis, { stopped: () => draws(() => { for (;;); }) })
  assert.throws(() => runInThisContext('stopped()', { timeout: 50 }), /timed out/)
  assert.deepEqual(told, [])
  draws(() => null)
  assert.equal(told.length, 1)
  assert.match(told[0]!, /Herdr stopped a render/)
  draws(() => null)
  assert.equal(told.length, 1, 'once')
})
