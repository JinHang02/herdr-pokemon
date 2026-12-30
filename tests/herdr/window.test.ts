// What the five windows share: the list, links and back, one act at a time, undo, and what changes by itself.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import type { Act, Answer, Desk, EvoStep, Mon } from '../../src/game/desk'
import { TOO_NEW, UNSURE } from '../../src/game/save'
import type { Trouble } from '../../src/herdr/game'
import { Conflict } from '../../src/herdr/host'
import { Away } from '../../src/herdr/shared'
import { formAt, newsOf, rowTo, steady, undoOff, Windows } from '../../src/herdr/window'
import type { Place, View } from '../../src/herdr/window'
import { deskFor, SAVES, SCENES } from '../desk-sample'
import type { BoxPlace } from './plain-box'

const NAMES =
  'div,Shelf,artwork,bar,barOf,button,card,cardFace,chips,count,dropPlace,empty,field,foot,frame,h_flex,header,icon,image,isTight,itemSide,linesOf,list,markOf,message,nameFit,note,opener,paintOf,pictureOf,pressable,regionDot,row,section,select,side,top,typeIcon,v_flex,widthOf'.split(
    ',',
  )
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|\/kit$/.test(name)
      ? {
          url: `data:text/javascript,export const ${NAMES.map(n => `${n} = 0`).join()}`,
          format: 'module',
          shortCircuit: true,
        }
      : next(name, context),
})
const { box } = await import('../../src/herdr/view-box')
const { plainBox } = await import('./plain-box')
const { dex } = await import('../../src/herdr/view-dex')

const plain = (key: 'dex' | 'mart' | 'region'): View<Place, any> => ({
  start: () => ({ at: '4', q: '' }),
  arrive: (s, goal) => ({ ...s, at: goal.at ?? s.at }),
  list: () => [{ keys: ['1', '4', '7'] }],
  nameOf: at => `${key} ${at}`,
  draw: () => null as any,
})

let clock = 0
let desk: Desk
let trouble: Trouble | null
let asked: { act: Act; id: string; answer(a: Answer | null): void; fail(err: Error): void }[]
let toasts: string[]
let reads: { id: string; done(isMade: boolean): void; fail(err: Error): void }[]
let noted: string | null = null
let look: (number: number) => EvoStep[]
let redraws = 0
let sailed = 0
let crosses = true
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
  reads = []
  noted = null
  top = { offset: 0, height: 400 }
  focus = ''
  look = () => []
  redraws = sailed = 0
  crosses = true
  w = new Windows(
    { dex: plain('dex'), box: plainBox, mart: plain('mart'), region: plain('region') },
    {
      desk: () => desk,
      trouble: () => trouble,
      act: (act, id) => new Promise((answer, fail) => void asked.push({ act, id, answer, fail })),
      settle: id => new Promise((done, fail) => void reads.push({ id, done, fail })),
      note: id => void (noted = id),
      noted: () => noted,
      family: (_desk, n) => look(n),
      toast: text => void toasts.push(text),
      top: () => top,
      focus: () => focus,
      changed: () => void redraws++,
      sailed: () => (sailed++, crosses),
    },
  )
})
const s = () => w.s as BoxPlace
const later = (ms: number) => ((clock += ms), w.tick())
// The desk as another computer, or the game, left it.
// As often as a change needs to be taken in.
const takeIn = () => {
  do w.tick()
  while (w.isTakingIn)
}
const change = (to: (d: Desk) => Partial<Desk>) => {
  desk = { ...desk, rev: desk.rev + 1, ...to(desk) }
  takeIn()
}
const answer = async (a: Partial<Answer> | null) => {
  asked.at(-1)!.answer(a && { text: 'Done.', isDone: true, ...a })
  await soon()
}
const swap: Act = { do: 'swap', out: 'p2', in: 'b93' }
const undo: Act = { do: 'swap', out: 'b93', in: 'p2' }
const swapped = (d: Desk): Partial<Desk> => {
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

test('a list goes back to where it stood by the least scrolling: up to its first row, down to its last', () => {
  const rows = [36, 100, 100, 100, 100, 100, 100]
  const top = { offset: 236, height: 300 }
  assert.equal(rowTo(rows, top, 236), null)
  assert.equal(rowTo(rows, top, 500), 3, 'the row that begins at 236')
  assert.equal(rowTo(rows, top, 0), 5, 'the row that ends at 536')
  assert.equal(rowTo(rows, { offset: 0, height: 300 }, 90), 0)
})

// ── Opening, links and back ──

test('a link and back, three deep: search, filter, choice, scroll and keyboard are as they were', () => {
  w.open({ to: 'box' })
  w.set({ q: 'e' } as Partial<Place>)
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
  assert.deepEqual(w.wants, { top: { offset: 300, height: 400 }, isAsLeft: true })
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
  w.set({ isNaming: true, name: 'Vol' } as Partial<Place>)
  w.act(swap)
  await answer({ undo })
  top = { offset: 500, height: 400 }
  w.close()
  top = { offset: 0, height: 0 }
  change(() => ({ money: 1 }))
  w.open({ to: 'box' })
  assert.deepEqual([s().at, s().isNaming, w.undo, w.said, w.news], ['b7', undefined, null, null, null])
  assert.deepEqual(w.wants, { top: { offset: 500, height: 400 } })
})

test('from outside it opens on the one asked for', () => {
  w.open({ to: 'box', at: 'b50' })
  assert.deepEqual([w.tab, s().at, w.wants], ['box', 'b50', {}])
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
  w.set({ q: 'mochi' })
  assert.equal(s().at, 'b93', 'found again after nobody was')
  w.set({ q: '' })
  w.choose('p1')
  w.set({ q: 'pid' })
  assert.equal(s().at, 'p1')
})

test('Escape takes one layer at a time: what the view has open, the search, the way back', () => {
  w.open({ to: 'dex' })
  w.go({ to: 'box' })
  w.set({ q: 'e', isNaming: true } as Partial<Place>)
  const left = () => [w.tab, s().q, Boolean(s().isNaming)]
  assert.deepEqual([w.escape(), ...left()], [true, 'box', 'e', false])
  assert.deepEqual([w.escape(), ...left()], [true, 'box', '', false])
  assert.deepEqual([w.escape(), w.tab], [true, 'dex'])
  assert.equal(w.escape(), false)
})

// ── Acts ──

test('one act at a time: asked twice before the answer it is made once', async () => {
  w.open({ to: 'box' })
  assert.equal(w.act(swap), true)
  assert.equal(w.act(swap), false)
  await answer({})
  assert.equal(w.act(swap), true)
  assert.equal(asked.length, 2)
})

test('what else is asked while a change is being saved is made after it, each once', async () => {
  w.open({ to: 'box' })
  const lead: Act = { do: 'move', id: 'p1', to: 'party', at: 0 }
  w.act(swap)
  assert.deepEqual([w.act(lead), w.act(lead), w.act(undo), asked.length], [true, false, true, 1])
  await answer({ text: 'It was refused.', isDone: false })
  await answer({ text: 'Kakuna leads.' })
  await answer({ text: 'Volt joined.' })
  assert.deepEqual([asked.map(a => a.act), w.doing, w.line().text], [[swap, lead, undo], null, 'Volt joined.'])
  // Nobody knows what became of the first: what was built on it isn't tried.
  w.act(swap)
  w.act(lead)
  await answer({ text: 'It may have been saved.', isDone: false, isUnsure: true })
  assert.equal(asked.length, 4)
})

test('what is waited for is told only when it takes long, on the button and on the line', async () => {
  w.open({ to: 'box' })
  const button = () => w.deal({ label: 'Swap', act: swap })
  button().onPress(null as any)
  later(100)
  assert.deepEqual(
    [button().label, button().isWaiting, button().off, w.line().text],
    ['Swap', undefined, undefined, null],
  )
  later(300)
  assert.deepEqual([button().label, button().isWaiting, w.line().text], ['Saving…', true, 'Saving…'])
  assert.equal(w.deal({ label: 'Pokédex', go: { to: 'dex' } }).off, undefined)
  assert.equal(w.deal({ label: 'Take', act: { do: 'take', id: 'p0' } }).off, 'One moment')
  later(5000)
  assert.equal(w.line().text, 'Still waiting for an answer…')
  const { changes } = w
  later(60)
  assert.equal(w.changes, changes, 'and draws nothing while it waits')
  await answer({ text: 'Mochi joined.' })
  assert.deepEqual([button().label, button().off, w.line().text], ['Swap', undefined, 'Mochi joined.'])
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
  assert.deepEqual([w.line().canUndo, w.line().isBad], [false, true], 'beside its own words only')
  later(10_000)
  assert.deepEqual([w.line().canUndo, w.line().text], [true, 'Mochi joined. Volt went to the box.'])
  w.takeBack()
  assert.deepEqual(asked.at(-1)!.act, undo)
  await answer({ text: 'Volt joined.', undo: swap })
  assert.deepEqual([w.line().canUndo, w.line().text], [false, 'Undone. Volt joined.'])
})

test('a refusal told while an evolution plays over the window is still there after it', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  change(swapped)
  await answer({ text: 'Mochi joined.', undo })
  w.act({ do: 'name', id: 'p0', name: 'Mochi' })
  await answer({ text: 'It has changed since: look again. Nothing was done.', isDone: false })
  for (let ms = 0; ms < 12_000; ms += 1000) ((clock += 1000), w.tick(true))
  later(9000)
  assert.deepEqual([w.line().isBad, w.line().text], [true, 'It has changed since: look again. Nothing was done.'])
  later(1000)
  assert.equal(w.line().text, 'Mochi joined.')
})

test('Undo is gone once the game says that it can no longer be done, and stays where it can be tried again', async () => {
  w.open({ to: 'box' })
  for (const [text, stays] of [
    ["Can't undo: Volt has moved since.", false],
    ['Your party is full (3). Swap it with one of them.', false],
    ['Nothing was changed: the disk is full.', true],
  ] as const) {
    w.act(swap)
    await answer({ undo: { do: 'name', id: 'p0', name: 'Rex' } })
    clock += 2000
    w.takeBack()
    await answer({ text, isDone: false })
    assert.deepEqual([w.line().text, w.line().canUndo], [text, stays])
  }
})

test('the line with Undo goes once another computer has changed what it tells of', async () => {
  const [p0, p1, p2] = desk.party.map(m => m.id) as [string, string, string]
  const inOrder =
    (...ids: string[]) =>
    (d: Desk) => ({
      party: ids.map((id, at) => ({ ...d.party.find(m => m.id === id)!, at })),
    })
  const start = desk
  const cases: [Act, typeof swapped, Act, (d: Desk) => Partial<Desk>][] = [
    [swap, swapped, undo, () => ({ party: start.party, box: start.box })],
    [
      { do: 'move', id: p1, to: 'party', at: 0 },
      inOrder(p1, p0, p2),
      { do: 'move', id: p1, to: 'party', at: 1, was: 'party' },
      inOrder(p2, p1, p0),
    ],
    [
      { do: 'switch', up: p2, down: p0 },
      inOrder(p2, p1, p0),
      { do: 'switch', up: p0, down: p2, isUndo: true },
      inOrder(p0, p1, p2),
    ],
  ]
  for (const [act, made, back, others] of cases) {
    w.open({ to: 'box' })
    w.act(act)
    await answer({ text: 'Done.', undo: back })
    change(made)
    clock += 2000
    change(d => ({ party: d.party.map(m => ({ ...m, level: m.level + 1 })) }))
    assert.deepEqual([w.line().text, w.line().canUndo], ['Done.', true], act.do)
    change(others)
    assert.deepEqual([w.line().text, w.line().canUndo], [null, false], act.do)
    change(() => ({ party: start.party, box: start.box }))
  }
})

test('Undo that no longer fits asks nothing and says why', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  change(swapped)
  await answer({ undo })
  clock += 2000
  // Not taken in yet.
  desk = { ...desk, party: desk.party.slice(0, 2), box: [...desk.box, { ...desk.party[2]!, place: 'box', at: 94 }] }
  assert.equal(w.line().canUndo, true)
  w.takeBack()
  assert.equal(asked.length, 1)
  assert.deepEqual([w.line().canUndo, w.line().text], [false, "Can't undo: Mochi has moved since."])
  assert.match(undoOff({ do: 'take', id: 'gone' }, desk)!, /no longer here/)
  assert.equal(undoOff({ do: 'take', id: 'p0' }, desk), null)
  assert.match(undoOff({ do: 'move', id: 'p0', to: 'box', was: 'box' }, desk)!, /has moved since/)
})

test('Undo right after the answer, before the window has taken the change in', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  desk = { ...desk, rev: desk.rev + 1, ...swapped(desk) }
  await answer({ text: 'Mochi joined.', undo })
  w.takeBack()
  assert.deepEqual([asked.length, asked.at(-1)!.act], [2, undo])
})

test('what is said leaves the fixed line after a while, unless its Undo is there', async () => {
  w.open({ to: 'mart' })
  w.act({ do: 'use', id: 'p0', item: 'thunder-stone' } as unknown as Act)
  await answer({ text: 'Volt evolved into Raichu!' })
  later(9000)
  assert.equal(w.line().text, 'Volt evolved into Raichu!')
  later(1000)
  assert.equal(w.line().text, null)
  w.act(swap)
  await answer({ text: 'Mochi joined.', undo })
  later(20_000)
  assert.deepEqual(w.line(), { text: 'Mochi joined.', isBad: false, canUndo: true })
})

test('an act right after a release of your own: the one let go of is not missed, and the next one is chosen', async () => {
  w.open({ to: 'box', at: 'b5' })
  w.act({ do: 'release', id: 'b5' } as unknown as Act)
  await answer({ text: 'Bye.' })
  w.act({ do: 'name', id: 'p0', name: 'Bo' })
  change(d => ({ box: d.box.filter(m => m.id !== 'b5') }))
  assert.deepEqual([w.s.at, w.line().text], ['b6', 'Bye.'])
})

test('an answer that is cut off: after a while the window finds out by itself, and says it', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  later(44_000)
  assert.equal(w.line().text, 'Still waiting for an answer…')
  later(1000)
  later(0)
  assert.deepEqual([w.doing, reads.at(-1)!.id, w.off], [null, asked[0]!.id, 'Checking your save…'])
  reads.at(-1)!.done(true)
  await answer({ text: 'Too late.' })
  assert.deepEqual([w.off, w.line().text], [null, 'Your last change was saved.'])
})

test('a click on the rail before the save is there is where it opens', () => {
  const there = desk
  desk = null as unknown as Desk
  w.open({ to: 'box' })
  w.show('mart')
  desk = there
  later(250)
  assert.equal(w.tab, 'mart')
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

test('while the save can not be written the buttons say why and what to do, and work again once it is over', async () => {
  const off = () => w.deal({ label: 'Swap', act: swap }).off
  for (const [why, says] of [
    ['No space left on device.', /^Your save can't be written now: No space left on device\. Make room on the disk/],
    [TOO_NEW, /Update the mod\.$/],
  ] as const) {
    reads.length = 0
    w.open({ to: 'box' })
    w.act(swap)
    await answer({ text: 'It may have been saved.', isDone: false, isUnsure: true })
    reads[0]!.fail(new Error(why))
    await soon()
    assert.equal(off(), 'Checking your save…', 'once may be over by the next time')
    later(5000)
    reads[1]!.fail(new Error(why))
    await soon()
    assert.match(off()!, says)
    later(5000)
    const { changes } = w
    assert.match(off()!, says)
    reads[2]!.fail(new Error(why))
    await soon()
    assert.equal(w.changes, changes, 'nothing is drawn anew for the same words')
    later(5000)
    reads[3]!.done(false)
    await soon()
    assert.deepEqual([off(), w.line().text], [undefined, 'Your last change was not saved: nothing was changed.'])
  }
})

test('nobody can tell because the party is away, or something else was saved first: that is no full disk', async () => {
  const off = () => w.deal({ label: 'Swap', act: swap }).off
  w.open({ to: 'box' })
  w.act(swap)
  await answer({ text: 'It may have been saved.', isDone: false, isUnsure: true })
  trouble = { text: 'Waiting for studio.', isAsking: false, isAway: true }
  const fails = async (err: Error) => {
    later(5000)
    reads.at(-1)!.fail(err)
    await soon()
  }
  for (let n = 0; n < 3; n++) await fails(new Error('Waiting for studio.'))
  assert.deepEqual([off(), w.off], ['Changes are off for now.', 'Waiting for studio.'])
  trouble = null
  const { length } = reads
  later(50)
  assert.deepEqual([off(), reads.length], ['Checking your save…', length + 1], 'looked for as soon as it is back')
  for (const why of [
    new Away('silent'),
    new Away('silent', UNSURE),
    Object.assign(new Error(UNSURE), { name: 'Unsure' }),
    new Conflict('it could not be saved: something else was saved first. Look before you do it again'),
  ])
    for (let n = 0; n < 2; n++) {
      await fails(why)
      assert.equal(off(), 'Checking your save…')
    }
})

test('a change of which nobody knows whether it was made: nothing can be pressed until it is known, and said', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  await answer({ text: 'It may have been saved.', isDone: false, isUnsure: true })
  const off = () => w.deal({ label: 'Swap', act: swap }).off
  assert.deepEqual([off(), w.act(swap), w.line().text], ['Checking your save…', false, 'It may have been saved.'])
  assert.equal(w.deal({ label: 'Pokédex', go: { to: 'dex' } }).off, undefined)
  reads[0]!.fail(new Error('offline'))
  await soon()
  assert.equal(off(), 'Checking your save…')
  later(1000)
  assert.equal(reads.length, 1)
  later(5000)
  later(5000)
  assert.equal(reads.length, 3, 'one that never answers is asked again')
  assert.deepEqual([...reads.map(r => r.id), noted], Array(4).fill(asked[0]!.id))
  reads[1]!.done(true)
  await soon()
  assert.deepEqual([w.line().text, w.line().isBad, noted], ['Your last change was saved.', false, null])
  assert.deepEqual([off(), w.act(swap)], [undefined, true])
  // The same once more is another change.
  assert.notEqual(asked[1]!.id, asked[0]!.id)
  await answer({ isDone: false, isUnsure: true })
  reads.at(-1)!.done(false)
  await soon()
  assert.match(w.line().text!, /^Your last change was not saved: nothing was changed\.$/)
  assert.equal(off(), undefined)
})

test('a question names who it is about, and acts once', async () => {
  w.open({ to: 'box' })
  w.choose('b93')
  w.set({ ask: 'release' })
  assert.equal(w.question()!.title, 'Release Mochi, Lv 14?')
  w.yes()
  w.yes()
  assert.deepEqual(
    asked.map(a => a.act),
    [{ do: 'release', id: 'b93', as: 'eevee|regular', name: 'Mochi', place: 'box' }],
  )
  assert.equal(w.question(), null)
})

test('renamed elsewhere while a question is open: the yes is to what it says, and asked anew it says the new name', () => {
  w.open({ to: 'box' })
  w.choose('b93')
  w.set({ ask: 'release' })
  assert.equal(w.question()!.title, 'Release Mochi, Lv 14?')
  change(d => ({ box: d.box.map(m => (m.id === 'b93' ? { ...m, name: 'Bo' } : m)) }))
  assert.equal(w.question()!.title, 'Release Mochi, Lv 14?')
  w.yes()
  assert.equal((asked[0]!.act as { name: string }).name, 'Mochi')
  w.question()
  w.set({ ask: 'release' })
  assert.equal(w.question()!.title, 'Release Bo, Lv 14?')
})

test('an Undo is sent back as it came', async () => {
  w.open({ to: 'box' })
  const undo = { do: 'swap', out: desk.party[0]!.id, in: desk.box[0]!.id, isUndo: true } as Act
  w.act(swap)
  await answer({ undo })
  w.takeBack()
  assert.equal(asked.at(-1)!.act, undo)
})

test('offline, every act is off with its reason, and looking goes on', () => {
  w.open({ to: 'box' })
  trouble = SCENES.offline.trouble
  w.tick()
  assert.deepEqual([w.deal({ label: 'Swap', act: swap }).off, w.off], ['Changes are off for now.', trouble!.text])
  assert.equal(w.act(swap), false)
  assert.equal(w.deal({ label: 'Pokédex', go: { to: 'dex' } }).off, undefined)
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
  assert.deepEqual([w.desk, w.tab, w.deal({ label: 'Swap', act: swap }).off !== undefined], [null, 'box', true])
  assert.equal(w.escape(), false)
  desk = kanto
  w.tick()
  assert.equal(s().at, 'b9', 'the one asked for, once there is a save')
  desk = null as any
  w.tick()
  assert.equal(w.desk, kanto)
  assert.match(w.off!, /starting/)
})

// ── What changes by itself ──

test('a change is taken in over several looks, and one that comes meanwhile after it', () => {
  w.open({ to: 'box' })
  const was = w.desk
  const made: string[] = []
  const slow = (rev: number): Desk =>
    Object.defineProperties({ ...desk, rev }, { box: { get: () => (made.push(`box ${rev}`), was!.box) } })
  desk = slow(90)
  w.tick()
  assert.deepEqual([made, w.desk === was, w.isTakingIn], [['box 90'], true, true])
  desk = slow(91)
  for (let n = 0; n < 9 && w.desk!.rev !== 90; n++) w.tick()
  assert.equal(w.desk!.rev, 90)
  for (let n = 0; n < 9; n++) w.tick()
  assert.deepEqual([w.desk!.rev, w.isTakingIn], [91, false])
})

test('one released elsewhere is not chosen any more, its question closes, and nobody takes its place', () => {
  w.open({ to: 'box' })
  w.choose('b40')
  w.set({ ask: 'release' })
  const was = desk
  const { name } = was.box[40]!
  const { groups } = w
  change(d => ({ box: d.box.filter(m => m.id !== 'b40') }))
  assert.deepEqual([s().at, w.question(), w.line().text], ['', null, `${name} is no longer here.`])
  assert.equal(w.news, null, 'told once, in the fixed line')
  assert.equal(w.groups[0]!.keys[40], '')
  assert.equal(w.groups[0]!.keys[41], groups[0]!.keys[41])
  change(d => ({ box: d.box.filter(m => m.id !== 'b41') }))
  assert.equal(w.news!.text, `${was.box[41]!.name} is no longer here.`)
})

test('a name half typed is for the one it was begun for, however another one comes to be chosen', () => {
  const without = (id: string) => (d: Desk) => ({ box: d.box.filter(m => m.id !== id) })
  const ways: [string, () => void][] = [
    ['clicked', () => w.choose('b41')],
    ['dropped', () => w.set({ at: 'p2' })],
    ['found by a search', () => w.set({ q: was.box[93]!.name })],
    ['released elsewhere', () => change(without('b40'))],
    ['released elsewhere, then clicked', () => (change(without('b40')), w.choose('b41'))],
    ['the last one released elsewhere, then the lead', () => (change(() => ({ box: [] })), w.set({ at: 'p0' }))],
    [
      'released elsewhere, then the mod loaded again',
      () => {
        const rest = w.rest()!
        change(without('b40'))
        w.close()
        w.resume(rest)
        assert.equal(w.s.q, '')
      },
    ],
  ]
  const was = desk
  const kept = ways.filter(([, choose]) => {
    desk = was
    w = new Windows({ ...w.views, box: box as View<any, any> }, w.around)
    w.open({ to: 'box' })
    w.choose('b40')
    w.set({ name: 'Rex' } as Partial<Place>)
    choose()
    assert.notEqual(w.s.at, 'b40')
    return (w.s as { name?: string }).name !== undefined
  })
  assert.deepEqual(
    kept.map(([how]) => how),
    [],
  )
})

test('one sent to the box out of sight of a search is told of, with the way to it', async () => {
  desk = { ...desk, party: desk.party.map(m => ({ ...m, isShiny: m.id === 'p2' })) }
  w.open({ to: 'box' })
  const [leaver, q] = [desk.party[2]!, desk.box[93]!.name]
  w.set({ q })
  w.choose('b93')
  w.act(swap)
  change(swapped)
  await answer({ text: 'Mochi joined.', undo })
  assert.equal(w.line().text, 'Mochi joined.')
  assert.equal(w.news!.text, 'Shiny Volt is in the box, hidden by your filter.')
  w.go(w.news!.goal!)
  assert.deepEqual([s().at, s().q], [leaver.id, ''])
  w.back()
  assert.equal(s().q, q)
})

test('that one is hidden is told no longer once it was brought back, or the search is another', async () => {
  for (const after of [() => w.takeBack(), () => w.set({ q: '' })]) {
    desk = SCENES.kanto.desk!
    noted = null
    w = new Windows(w.views, w.around)
    w.open({ to: 'box' })
    w.set({ q: desk.box[93]!.name })
    w.choose('b93')
    w.act(swap)
    change(swapped)
    await answer({ text: 'Mochi joined.', undo })
    assert.match(w.news!.text, /hidden by your filter/)
    after()
    assert.equal(w.news, null)
  }
})

test('that one is hidden by a filter is told in its own window alone; other news goes along', async () => {
  w.open({ to: 'box' })
  w.set({ q: desk.box[93]!.name })
  w.choose('b93')
  w.act(swap)
  change(swapped)
  await answer({ text: 'Mochi joined.', undo })
  assert.match(w.news!.text, /hidden by your filter/)
  w.show('box')
  assert.match(w.news!.text, /hidden by your filter/)
  w.go({ to: 'mart' })
  assert.equal(w.news, null)
  change(d => ({ party: d.party.map(m => (m.id === 'p0' ? { ...m, level: m.level + 1 } : m)) }))
  const { text } = w.news!
  assert.match(text, /grew to Lv/)
  w.back()
  assert.equal(w.news!.text, text)
})

test('one sent to the box in sight needs no word of its own', async () => {
  w.open({ to: 'box' })
  w.act(swap)
  change(swapped)
  await answer({ text: 'Mochi joined.', undo })
  assert.equal(w.news, null)
})

test("after a release of one's own the next one is chosen", async () => {
  w.open({ to: 'box' })
  w.choose('b40')
  w.act({ do: 'release', id: 'b40', as: '', name: '', place: 'box' })
  change(d => ({ box: d.box.filter(m => m.id !== 'b40') }))
  assert.equal(s().at, 'b41')
  await answer({})
  w.choose('b93')
  w.act({ do: 'release', id: 'b93', as: '', name: '', place: 'box' })
  await answer({})
  change(d => ({ box: d.box.filter(m => m.id !== 'b93') }))
  assert.equal(s().at, 'b92', 'or the one before the last')
})

// Volt, a Pikachu, evolves from its page, by the yes to its question.
const onPage = (of: Partial<Place> & { region?: string } = {}) => {
  w = new Windows({ ...w.views, dex: dex as View<any, any> }, w.around)
  w.open({ to: 'dex', at: '25' })
  w.set(of)
  w.set({ ask: JSON.stringify(['p2', 26, 'regular', 'thunder-stone']) })
  // Drawn, the list is where it was to go.
  w.wants = null
  w.yes()
  assert.deepEqual([asked.at(-1)?.act.do, w.s.at], ['evolve', '25'])
}
const [bagged, ...kept] = [SAVES.kanto.party[2]!, ...SAVES.kanto.party.slice(0, 2)]
const evolved = () => ({ ...deskFor({ ...SAVES.kanto, party: [...kept, { ...bagged, species: 'raichu' }] }) })
const DONE = { text: 'Volt evolved into Raichu!' }

test('evolved from its page, the page is that of what it is now, whichever comes first, the answer or the change', async () => {
  onPage()
  await answer(DONE)
  assert.equal(w.s.at, '25')
  top = { offset: 700, height: 400 }
  change(evolved)
  assert.deepEqual([w.s.at, w.line().text, w.news], ['26', DONE.text, null])
  assert.deepEqual(w.wants, { top }, 'and the list goes to it, if it is out of sight')
  // It goes on once, not with what others do.
  change(() => deskFor(SAVES.kanto))
  assert.equal(w.s.at, '26')
  onPage()
  change(evolved)
  await answer(DONE)
  assert.deepEqual([w.s.at, w.news], ['26', null])
})

test('one chosen from a page, not in the list, is one that the list goes to', () => {
  w = new Windows({ ...w.views, dex: dex as View<any, any> }, w.around)
  w.open({ to: 'dex', at: '4' })
  w.wants = null
  w.choose('151')
  assert.equal(w.wants, null, 'under the pointer nothing moves')
  w.set({ q: '' })
  assert.equal(w.wants, null)
  top = { offset: 700, height: 400 }
  w.set({ at: '5' })
  assert.deepEqual([w.s.at, w.wants], ['5', { top }])
})

test('a card in the list shows the plain one, also that of the one whose page shows another form', () => {
  const ways: [string, () => void][] = [
    ['its own card', () => w.choose('38')],
    ['another card, then its own', () => (w.choose('37'), w.choose('38'))],
    ['another one found by a search, then its card', () => (w.set({ at: '37' }), w.choose('38'))],
  ]
  const forms = ways.map(([, choose]) => {
    w = new Windows({ ...w.views, dex: dex as View<any, any> }, w.around)
    w.open({ to: 'dex', ...formAt(38, 'alola') })
    assert.deepEqual([w.s.at, w.s.form], ['38', '38-alola'])
    choose()
    return [w.s.at, w.s.form]
  })
  assert.deepEqual(
    forms,
    ways.map(() => ['38', '']),
  )
})

test('the form that a page shows stays, by a click on the rail and when the mod is loaded again', () => {
  const ways: [string, () => void][] = [
    ['the rail', () => w.show('dex')],
    ['the rail, after a look at the box', () => (w.show('box'), w.show('dex'))],
    ['its filter taken off', () => w.unlink()],
    [
      'loaded again',
      () => {
        const rest = JSON.parse(JSON.stringify(w.rest()))
        w = new Windows(w.views, w.around)
        w.resume(rest)
      },
    ],
  ]
  const forms = ways.map(([how, go]) => {
    w = new Windows({ ...w.views, dex: dex as View<any, any> }, w.around)
    w.open({ to: 'dex', at: '37' })
    w.go({ to: 'dex', ...formAt(38, 'alola') })
    go()
    return [how, w.s.at, w.s.form]
  })
  assert.deepEqual(
    forms,
    ways.map(([how]) => [how, '38', '38-alola']),
  )
})

test('refused, or evolved elsewhere, or with another one chosen meanwhile, the page stays', async () => {
  onPage()
  await answer({ text: "Volt can't evolve like that now.", isDone: false })
  assert.equal(w.s.at, '25')
  later(5000)
  change(evolved)
  assert.equal(w.s.at, '25', 'by another computer')
  change(() => deskFor(SAVES.kanto))
  onPage()
  await answer(null)
  change(evolved)
  assert.equal(w.s.at, '25', 'not even asked')
  change(() => deskFor(SAVES.kanto))
  onPage()
  w.choose('7')
  await answer(DONE)
  change(evolved)
  assert.equal(w.s.at, '7')
})

test('its answer lost, the page goes on once the change comes, and never if it was not made', async () => {
  onPage()
  later(45_000)
  later(0)
  change(d => ({ money: d.money + 1 }))
  assert.equal(w.s.at, '25')
  reads.at(-1)!.done(true)
  await soon()
  later(3000)
  change(evolved)
  assert.deepEqual([w.s.at, w.line().text], ['26', 'Your last change was saved.'])
  change(() => deskFor(SAVES.kanto))
  onPage()
  await answer({ text: UNSURE, isDone: false, isUnsure: true })
  reads.at(-1)!.done(false)
  await soon()
  later(3000)
  change(evolved)
  assert.equal(w.s.at, '25')
})

test('evolved into one that the search, a filter or the region hides, it is told where that is, with the way to it', async () => {
  onPage({ q: 'pikachu' })
  change(evolved)
  await answer(DONE)
  assert.equal(w.s.at, '25')
  const text = 'Volt evolved into Raichu. It is in Kanto, hidden by your filter.'
  assert.deepEqual(
    [w.news!.text, w.news!.goal, w.news!.isOwn],
    [text, { to: 'dex', at: '26', form: '26-regular' }, true],
  )
  w.go(w.news!.goal!)
  assert.deepEqual([w.s.at, w.s.q], ['26', ''])
  w.back()
  assert.deepEqual([w.s.at, w.s.q], ['25', 'pikachu'])
})

test('whenever there are cards one of them is chosen, until another computer takes that very one away', async () => {
  let seed = 7
  const below = (n: number) => (seed = (seed * 48_271) % 2_147_483_647) % n
  const any = <T>(of: readonly T[]): T => of[below(of.length)]!
  const cards = () => w.view.list(w.s, desk).flatMap(g => g.keys)
  const drop = (id: string) => change(d => ({ box: d.box.filter(m => m.id !== id) }))
  const small = { ...SCENES.kanto.desk!, box: SCENES.kanto.desk!.box.slice(0, 6) }
  const around = (w as unknown as { around: ConstructorParameters<typeof Windows>[1] }).around
  const steps: Record<string, () => unknown> = {
    search: () => w.set({ q: any(['', 'e', 'pid', 'mochi', 'zzz', 'greninja', '25']) }),
    show: () => w.set({ show: any(['all', 'unseen', 'seen', 'caught']) } as Partial<Place>),
    choose: () => cards().length && w.choose(any(cards())),
    escape: () => w.escape(),
    tab: () => w.show(any(['dex', 'box'])),
    link: () =>
      w.go(
        any([
          { to: 'dex', at: '700' },
          { to: 'box', species: 'eevee' },
          { to: 'dex', isUnseen: true },
        ]),
      ),
    back: () => w.back(),
    unlink: () => w.unlink(),
    reopen: () => (w.close(), w.open({ to: any(['dex', 'box']) })),
    release: async () => {
      const m = desk.box.find(m => m.id === w.s.at)
      if (!m || !w.act({ do: 'release', id: m.id, as: '', name: m.name, place: 'box' })) return
      drop(m.id)
      await answer({})
    },
    taken: () => desk.box.length && drop(any([w.s.at, any(desk.box).id])),
    caught: () => change(d => ({ box: [...d.box, { ...any(SCENES.kanto.desk!.box), id: `new${d.rev}` }] })),
  }
  for (let walk = 0; walk < 400; walk++) {
    desk = small
    w = new Windows({ dex, box: plainBox, mart: plain('mart'), region: plain('region') }, around)
    w.open({ to: any(['dex', 'box']) })
    const way: string[] = []
    let isTaken = false
    for (let n = 0; n < 25; n++) {
      const [name, step] = any(Object.entries(steps))
      const before = [w.tab, w.s.at, cards().join()]
      clock += 3000
      way.push(name)
      await step()
      const [tab, at, was] = before
      if (name === 'taken' && at && !w.s.at) isTaken = true
      else if (w.s.at || ['tab', 'link', 'reopen'].includes(name) || tab !== w.tab || was !== cards().join())
        isTaken &&= name === 'taken' || name === 'caught'
      const { at: now } = w.s
      const all = way.join(', ')
      if (now) assert.notEqual(w.view.nameOf(now, desk), null, `${all}: ${now} is gone`)
      else assert.ok(isTaken || !cards().length, `${all}: nobody chosen of ${cards().length}`)
    }
  }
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

test('what was told of one leaves once the person does something with it: it may no longer be so', () => {
  w.open({ to: 'box' })
  change(swapped)
  w.act({ do: 'give', id: 'p0', item: 'everstone' })
  assert.match(w.news!.text, /^Mochi is in your party now/)
  w.doing = null
  w.act({ do: 'move', id: 'b93', to: 'box' })
  assert.equal(w.news, null)
})

test('what is news: caught, evolved, new in the Pokédex, a region complete', () => {
  const kanto = deskFor(SAVES.kanto)
  const no = () => false
  const dear: Desk = { ...kanto, page: () => assert.fail('a page is dear, for each Pokémon in a full box') }
  const anew = (all: Mon[]) => all.map(m => ({ ...m }))
  assert.equal(newsOf(dear, { ...kanto, party: anew(kanto.party), box: anew(kanto.box) }, no), null)
  const with_ = (more: Partial<Desk>): Desk => ({ ...kanto, ...more })
  const unseen = kanto.dex('kanto').find(r => r.state === 'unseen')!
  const caught: Mon = { ...kanto.box[0]!, id: 'new', name: 'Mew', kind: 'Mew', number: unseen.number }
  const news = newsOf(kanto, with_({ box: [...kanto.box, caught] }), no)!
  assert.deepEqual(news, {
    text: 'Mew is in your box now.',
    of: ['new'],
    joy: 'New in your Pokédex!',
    goal: { to: 'dex', at: `${unseen.number}`, form: `${unseen.number}-${caught.form}` },
  })
  const shiny = with_({ box: [...kanto.box, { ...caught, isShiny: true }] })
  assert.equal(newsOf(kanto, shiny, no)!.text, 'Shiny Mew is in your box now.')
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

test('news of joy stays its time, and what comes meanwhile is told after it', () => {
  w.open({ to: 'mart' })
  const unseen = desk.dex('kanto').find(r => r.state === 'unseen')!
  const caught: Mon = { ...desk.box[0]!, id: 'new', name: 'Mew', kind: 'Mew', number: unseen.number }
  change(d => ({ box: [...d.box, caught] }))
  const grow = () => change(d => ({ party: d.party.map(m => (m.id === 'p0' ? { ...m, level: m.level + 1 } : m)) }))
  clock += 1000
  grow()
  assert.deepEqual([w.news!.joy, w.news!.text], ['New in your Pokédex!', 'Mew is in your box now.'])
  later(9000)
  assert.match(w.news!.text, /grew to Lv/)
  grow()
  later(10_000)
  assert.equal(w.news, null)
})

test("a species' family is worked out once, and again when something changed", () => {
  w.open({ to: 'dex' })
  const looks: number[] = []
  look = n => (looks.push(n), [])
  w.family(4)
  w.family(4)
  change(() => ({}))
  w.family(4)
  assert.deepEqual(looks, [4, 4])
})

test('sailed, the window makes room for the crossing; refused, it stays and says why', async () => {
  const sail: Act = { do: 'sail', to: 'johto' }
  w.open({ to: 'region' })
  w.act(sail)
  await answer({ text: 'You need a ticket.', isDone: false })
  assert.deepEqual([sailed, w.line().text], [0, 'You need a ticket.'])
  w.act(sail)
  await answer({ text: 'Sailing to Johto…' })
  assert.equal(sailed, 1)
  crosses = false
  w.act(sail)
  await answer({ text: 'Sailed to Johto.' })
  assert.deepEqual([sailed, w.isOpen, w.line().text], [2, true, 'Sailed to Johto.'], 'at rest none plays')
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
