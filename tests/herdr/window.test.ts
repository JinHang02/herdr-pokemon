// What the four windows share: the list, links and back, one act at a time, undo, and what changes by itself.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import type { Act, Answer, Desk, EvoStep, Mon } from '../../src/game/desk'
import type { Trouble } from '../../src/herdr/game'
import { newsOf, rowsOf, steady, step, undoOff, Windows } from '../../src/herdr/window'
import type { Place, View } from '../../src/herdr/window'
import { deskOf, SAVES, SCENES } from '../desk-sample'
import type { NamesPlace } from './view-example'

registerHooks({
  resolve: (name, context, next) =>
    name.startsWith('gpui-')
      ? {
          url: 'data:text/javascript,export const div = 0, v_flex = 0, Input = 0',
          format: 'module',
          shortCircuit: true,
        }
      : next(name, context),
})
const { names } = await import('./view-example')

const plain = (key: 'dex' | 'mart' | 'region'): View<Place, any> => ({
  start: () => ({ at: '4', q: '' }),
  arrive: (s, goal) => ({ ...s, at: goal.at ?? s.at }),
  list: () => [{ keys: ['1', '4', '7'] }],
  nameOf: at => `${key} ${at}`,
  grid: () => ({ columns: 3, row: 100 }),
  draw: () => null as any,
})

let clock = 0
let desk: Desk
let trouble: Trouble | null
let asked: { act: Act; answer(a: Answer | null): void; fail(err: Error): void }[]
let toasts: string[]
let look: (number: number) => Promise<EvoStep[]>
let w: Windows
let top = { offset: 0, height: 400 }
let focus = ''
beforeEach(t => {
  clock = 1_000_000
  ;(t as TestContext).mock.method(Date, 'now', () => clock)
  desk = SCENES.kanto.desk!
  trouble = null
  asked = []
  toasts = []
  top = { offset: 0, height: 400 }
  focus = ''
  look = async () => []
  w = new Windows(
    { dex: plain('dex'), box: names, mart: plain('mart'), region: plain('region') },
    {
      desk: () => desk,
      trouble: () => trouble,
      act: act => new Promise((answer, fail) => void asked.push({ act, answer, fail })),
      lookUp: n => look(n),
      toast: text => void toasts.push(text),
      top: () => top,
      focus: () => focus,
    },
  )
})
const s = () => w.s as NamesPlace
const later = (ms: number) => ((clock += ms), w.tick())
// The desk as another computer, or the game, left it.
const change = (to: (d: Desk) => Partial<Desk>) => {
  desk = { ...desk, rev: desk.rev + 1, ...to(desk) }
  w.tick()
}
const answer = async (a: Partial<Answer> | null) => {
  asked.at(-1)!.answer(a && { text: 'Done.', isDone: true, ...a })
  await soon()
}
const swap: Act = { do: 'swap', out: 'p2', in: 'b93' }
const undo: Act = { do: 'swap', out: 'b93', in: 'p2' }
const swapped = (d: Desk) => {
  const [out, joins] = [d.party[2]!, d.box[93]!]
  return {
    party: [...d.party.slice(0, 2), { ...joins, place: 'party', at: 2 } as Mon],
    box: [...d.box.slice(0, 93), { ...out, place: 'box', at: 93 } as Mon],
  }
}

// ── The list ──

test('one that goes leaves its place empty, and a new one takes it: nobody else moves', () => {
  const of = (...keys: string[]) => [{ keys }]
  assert.deepEqual(steady(of('a', 'b', 'c'), of('a', 'c')), of('a', '', 'c'))
  assert.deepEqual(steady(of('a', 'b', 'c'), of('new', 'a', 'c')), of('a', 'new', 'c'))
  assert.deepEqual(steady(of('a', 'b'), of('new', 'a', 'b')), of('a', 'b', 'new'))
  assert.deepEqual(steady(of('a', 'b'), of('a')), of('a'))
})

test('arrows go by row and column, over empty places and titles', () => {
  const rows = rowsOf(
    [
      { title: 'Kanto', keys: ['a', 'b', 'c', 'd', '', 'f', 'g'] },
      { title: 'Johto', keys: ['h'] },
    ],
    3,
  )
  assert.equal(rows.length, 6)
  const go = (at: string, ...keys: string[]) => keys.reduce((at, key) => step(rows, at, key, 2)!, at)
  assert.equal(go('a', 'right', 'right', 'right'), 'd')
  assert.equal(go('b', 'down'), 'd', 'the empty place has a neighbour')
  assert.equal(go('d', 'right'), 'f')
  assert.equal(go('f', 'down'), 'g')
  assert.equal(go('g', 'down', 'down'), 'h')
  assert.equal(go('a', 'up', 'left'), 'a')
  assert.equal(go('a', 'pagedown'), 'g')
  assert.equal(go('a', 'end'), 'h')
  assert.equal(go('h', 'home'), 'a')
  assert.equal(go('gone', 'down'), 'a')
  assert.equal(step(rows, 'a', 'x', 2), null)
  assert.equal(step([], '', 'down', 2), null)
})

// ── Opening, links and back ──

test('a link and back, three deep: search, filter, choice, scroll and keyboard are as they were', () => {
  w.open({ to: 'box' })
  w.set({ q: 'e', isShiny: false } as Partial<Place>)
  w.choose('b93')
  top = { offset: 300, height: 400 }
  focus = 'species'
  const was = s()
  w.go({ to: 'dex', at: '133' })
  assert.equal(w.s.at, '133')
  w.go({ to: 'mart', at: 'fire-stone' })
  w.go({ to: 'box', species: 'pidgey' })
  assert.equal(s().q, '')
  assert.equal(s().species, 'pidgey')
  assert.ok(w.groups[0]!.keys.length < desk.box.length)
  assert.deepEqual([w.back(), w.tab], [true, 'mart'])
  assert.deepEqual([w.back(), w.tab, w.s.at], [true, 'dex', '133'])
  assert.deepEqual([w.back(), w.tab], [true, 'box'])
  assert.deepEqual(s(), was)
  assert.deepEqual(w.wants, { offset: 300, height: 400 })
  assert.equal(w.focus, 'species')
  assert.equal(w.back(), false)
})

test("a link's filter never stays: a click on the rail, its chip or closing bring the person's own back", () => {
  const inPidgeys = () => {
    w.open({ to: 'box' })
    w.set({ q: 'e' })
    w.go({ to: 'dex' })
    w.go({ to: 'box', species: 'pidgey' })
    assert.equal(s().species, 'pidgey')
  }
  inPidgeys()
  w.show('box')
  assert.deepEqual([s().q, s().species, w.steps.length], ['e', undefined, 0])
  inPidgeys()
  w.unlink()
  assert.deepEqual([s().q, s().species, w.steps.length], ['e', undefined, 2], 'the way back stays')
  inPidgeys()
  w.close()
  w.open({ to: 'box' })
  assert.deepEqual([s().q, s().species], ['e', undefined])
})

test('closed and opened again it is where it was, with nothing of the moment', async () => {
  w.open({ to: 'box' })
  w.choose('b7')
  w.set({ over: 'p1' } as Partial<Place>)
  w.act(swap)
  await answer({ undo })
  top = { offset: 500, height: 400 }
  w.close()
  top = { offset: 0, height: 0 }
  change(() => ({ money: 1 }))
  w.open({ to: 'box' })
  assert.deepEqual([s().at, s().over, w.undo, w.said, w.news], ['b7', undefined, null, null, null])
  assert.deepEqual(w.wants, { offset: 500, height: 400 })
})

test('from outside it opens on the one asked for', () => {
  w.open({ to: 'box', at: 'b50' })
  assert.deepEqual([w.tab, s().at, w.wants], ['box', 'b50', 'chosen'])
  w.open({ to: 'region' })
  assert.equal(w.tab, 'region')
})

test('one hidden by a search is not chosen any more; one that is no part of the list stays', () => {
  w.open({ to: 'box' })
  w.choose('b93')
  w.set({ q: 'mochi' })
  assert.equal(s().at, 'b93')
  w.set({ q: 'pid' })
  assert.equal(s().at, w.groups[0]!.keys[0])
  w.set({ q: 'nobody' })
  assert.equal(s().at, '')
  w.set({ q: '' })
  w.choose('p1')
  w.set({ q: 'pid' })
  assert.equal(s().at, 'p1')
})

test('Escape takes one layer at a time', async () => {
  w.open({ to: 'dex' })
  w.go({ to: 'box' })
  w.set({ q: 'e', isPicking: true, ask: 'release' } as Partial<Place>)
  w.openMenu({ x: 1, y: 1 })
  assert.ok(w.menu)
  assert.equal(w.escape('q'), true)
  assert.equal(w.menu, null)
  assert.ok(w.question())
  w.escape('q')
  assert.equal(w.question(), null)
  assert.equal(s().isPicking, true)
  w.escape('q')
  assert.equal(s().isPicking, false)
  assert.equal(s().q, 'e')
  w.escape('q')
  assert.equal(s().q, '')
  assert.equal(w.tab, 'box')
  w.escape('q')
  assert.equal(w.tab, 'dex')
  assert.equal(w.escape(null), false)
})

// ── Acts ──

test('one act at a time: a double press is one, whether the answer came in between or not', async () => {
  w.open({ to: 'box' })
  assert.equal(w.act(swap), true)
  assert.equal(w.act(swap), false)
  await answer({})
  clock += 200
  assert.equal(w.act(swap), false)
  clock += 400
  assert.equal(w.act(swap), true)
  assert.equal(asked.length, 2)
})

test('what is waited for is told only when it takes long, on the button and on the line', async () => {
  w.open({ to: 'box' })
  const button = () => w.deal({ label: 'Swap', act: swap })
  button().press()
  later(100)
  assert.deepEqual([button().label, button().isBusy, button().off, w.line().text], ['Swap', true, null, null])
  assert.equal(w.deal({ label: 'Take', act: { do: 'take', id: 'p0' } }).isBusy, true)
  assert.equal(w.deal({ label: 'Pokédex', go: { to: 'dex' } }).isBusy, false)
  later(300)
  assert.deepEqual([button().label, w.line().text], ['Saving…', 'Saving…'])
  assert.equal(w.deal({ label: 'Take', act: { do: 'take', id: 'p0' } }).label, 'Take')
  later(5000)
  assert.equal(w.line().text, 'Still waiting for an answer…')
  const { changes } = w
  later(60)
  assert.equal(w.changes, changes, 'and draws nothing while it waits')
  await answer({ text: 'Mochi joined.' })
  assert.deepEqual([button().label, button().isBusy, w.line().text], ['Swap', false, 'Mochi joined.'])
})

test('Undo stays through what changes by itself and through a refusal, and goes with the next change', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  change(swapped)
  await answer({ text: 'Mochi joined. Volt went to the box.', undo })
  assert.equal(w.news, null, 'what was asked for is no news')
  clock += 2000
  change(d => ({ party: d.party.map(m => (m.id === 'p0' ? { ...m, level: m.level + 1 } : m)) }))
  assert.match(w.news!.text, /grew to Lv/)
  assert.deepEqual([w.line().canUndo, w.line().text], [true, 'Mochi joined. Volt went to the box.'])
  w.act({ do: 'name', id: 'p0', name: 'Mochi' })
  await answer({ text: 'Another of your Pokémon is already called Mochi.', isDone: false })
  assert.deepEqual([w.line().canUndo, w.line().isBad], [true, true])
  clock += 1000
  w.takeBack()
  assert.deepEqual(asked.at(-1)!.act, undo)
  await answer({ text: 'Volt joined.', undo: swap })
  assert.deepEqual([w.line().canUndo, w.line().text], [false, 'Undone. Volt joined.'])
})

test('Undo that no longer fits asks nothing and says why', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  change(swapped)
  await answer({ undo })
  clock += 2000
  change(d => ({ party: d.party.slice(0, 2), box: [...d.box, { ...d.party[2]!, place: 'box', at: 94 }] }))
  assert.equal(w.line().canUndo, true)
  w.takeBack()
  assert.equal(asked.length, 1)
  assert.deepEqual([w.line().canUndo, w.line().text], [false, "Can't undo: Mochi has moved since."])
  assert.match(undoOff({ do: 'take', id: 'gone' }, desk)!, /no longer here/)
  assert.equal(undoOff({ do: 'take', id: 'p0' }, desk), null)
  assert.match(undoOff({ do: 'move', id: 'p0', to: 'box', was: 'box' }, desk)!, /has moved since/)
})

test('closed in the middle of an act: it goes on, and a toast tells', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  w.close()
  await answer({ text: 'Mochi joined.', undo })
  assert.deepEqual([toasts, w.undo], [['Mochi joined.'], null])
})

test('an act that fails, or that the game was too busy for, says so and frees the buttons', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  asked[0]!.fail(new Error('It may have been saved.'))
  await soon()
  assert.deepEqual([w.doing, w.line()], [null, { text: 'It may have been saved.', isBad: true, canUndo: false }])
  clock += 1000
  w.act(swap)
  await answer(null)
  assert.match(w.line().text!, /still being saved/)
})

test('a question names who it is about, waits out a double click, and acts once', async () => {
  w.open({ to: 'box' })
  w.choose('b93')
  w.set({ ask: 'release' })
  assert.equal(w.question()!.title, 'Release Mochi, Lv 14?')
  clock += 200
  w.yes()
  assert.equal(asked.length, 0)
  clock += 400
  w.yes()
  w.yes()
  assert.deepEqual(
    asked.map(a => a.act),
    [{ do: 'release', id: 'b93', as: 'eevee|regular' }],
  )
  assert.equal(w.question(), null)
})

test('offline, every act is off with its reason, and looking goes on', () => {
  w.open({ to: 'box' })
  trouble = SCENES.offline.trouble
  w.tick()
  assert.equal(w.deal({ label: 'Swap', act: swap }).off, trouble!.text)
  assert.equal(w.act(swap), false)
  assert.equal(w.deal({ label: 'Pokédex', go: { to: 'dex' } }).off, null)
  w.choose('b9')
  assert.equal(s().at, 'b9')
  trouble = null
  w.tick()
  assert.equal(w.act(swap), true)
})

test('before the save is there it waits; while the game starts again it shows what it knew', () => {
  const kanto = desk
  desk = null as any
  w.open({ to: 'box', at: 'b9' })
  assert.deepEqual([w.desk, w.tab, w.deal({ label: 'Swap', act: swap }).off !== null], [null, 'box', true])
  assert.equal(w.escape(null), false)
  desk = kanto
  w.tick()
  assert.ok(s().at)
  desk = null as any
  w.tick()
  assert.equal(w.desk, kanto)
  assert.match(w.off!, /starting/)
})

// ── What changes by itself ──

test('one released elsewhere is not chosen any more, its question closes, and nobody takes its place', () => {
  w.open({ to: 'box' })
  w.choose('b40')
  w.set({ ask: 'release' })
  const name = desk.box[40]!.name
  const { groups } = w
  change(d => ({ box: d.box.filter(m => m.id !== 'b40') }))
  assert.deepEqual([s().at, w.question(), w.line().text], ['', null, `${name} is no longer here.`])
  assert.equal(w.groups[0]!.keys[40], '')
  assert.equal(w.groups[0]!.keys[41], groups[0]!.keys[41])
})

test('swapped elsewhere, the choice stays on it and the list stands still', () => {
  w.open({ to: 'box' })
  w.choose('b93')
  change(swapped)
  assert.equal(s().at, 'b93')
  assert.equal(w.groups[0]!.keys[93], 'p2')
  assert.equal(w.news!.text, 'Mochi is in your party now. Volt is in your box now.')
  later(10_000)
  assert.equal(w.news, null)
})

test('what is news: caught, evolved, new in the Pokédex, a region complete', () => {
  const kanto = deskOf(SAVES.kanto)
  const no = () => false
  assert.equal(newsOf(kanto, deskOf(SAVES.kanto, 2), no), null)
  const with_ = (more: Partial<Desk>): Desk => ({ ...kanto, ...more })
  const unseen = kanto.dex('kanto').find(r => r.state === 'unseen')!
  const caught: Mon = { ...kanto.box[0]!, id: 'new', name: 'Mew', kind: 'Mew', number: unseen.number }
  const news = newsOf(kanto, with_({ box: [...kanto.box, caught] }), no)!
  assert.deepEqual(news, {
    text: 'Mew is in your box now.',
    joy: 'New in your Pokédex!',
    goal: { to: 'dex', at: `${unseen.number}` },
  })
  const [lead, ...rest] = kanto.party
  const evolved = with_({ party: [{ ...lead!, kind: 'Charizard', name: 'Charizard', level: 36 }, ...rest] })
  assert.equal(newsOf(kanto, evolved, no)!.text, 'Charmeleon evolved into Charizard.')
  assert.equal(
    newsOf(kanto, evolved, id => id === 'p0'),
    null,
  )
  const regions = kanto.regions.map((r, i) => (i ? r : { ...r, caught: r.total }))
  assert.equal(newsOf(kanto, with_({ regions }), no)!.joy, 'Kanto is complete!')
})

test('a family is looked up once, again when something changed, and stays in sight meanwhile', async () => {
  w.open({ to: 'dex' })
  const looks: number[] = []
  const steps = [{ number: 4 }] as EvoStep[]
  look = async n => (looks.push(n), steps)
  assert.equal(w.family(4), 'looking')
  assert.equal(w.family(4), 'looking')
  await soon()
  const { changes } = w
  assert.equal(w.family(4), steps)
  assert.deepEqual(looks, [4])
  look = async () => Promise.reject(new Error('offline'))
  change(() => ({}))
  assert.equal(w.family(4), steps)
  await soon()
  assert.equal(w.family(4), steps)
  assert.equal(w.changes, changes + 1, 'only the new desk itself')
  w.family(7)
  await soon()
  assert.equal(w.family(7), 'failed')
})

test('nothing changes while nothing happens, and closed it looks at nothing', () => {
  w.open({ to: 'box' })
  const { changes } = w
  for (let n = 0; n < 100; n++) later(100)
  assert.equal(w.changes, changes)
  w.close()
  Object.assign(w.around, { desk: () => assert.fail('closed') })
  w.tick()
})
