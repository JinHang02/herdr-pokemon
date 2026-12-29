// The five windows when something else happens in the middle: the party goes away, the window closes, the game starts
// again, or the one it is about is gone.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import type { Act, Answer, Desk } from '../../src/game/desk'
import type { Trouble } from '../../src/herdr/game'
import { Windows } from '../../src/herdr/window'
import type { Place, View } from '../../src/herdr/window'
import { deskFor, SAVES } from '../desk-sample'

const mine = (desk: Desk) => [...desk.party, ...desk.box]
// All of yours, each to be let go of after a question.
const all: View<Place, any> = {
  start: desk => ({ at: mine(desk)[0]?.id ?? '', q: '' }),
  arrive: (s, goal) => ({ ...s, at: goal.at ?? s.at }),
  list: (_s, desk) => [{ keys: mine(desk).map(m => m.id) }],
  nameOf: (at, desk) => mine(desk).find(m => m.id === at)?.name ?? null,
  question(s, desk) {
    const m = mine(desk).find(m => m.id === s.at)
    if (!m) return null
    const act = { do: 'release', id: m.id, as: `${m.species}|${m.form}`, name: m.name, place: m.place } as const
    return { title: `Release ${m.name}?`, text: '', keep: 'Keep', yes: 'Release', act }
  },
  draw: () => null as any,
}

const AWAY: Trouble = { text: 'Waiting for studio.', isAsking: false, isAway: true }
const kanto = deskFor(SAVES.kanto)
const buy: Act = { do: 'buy', id: 'fire-stone', qty: 1 }
const swap: Act = { do: 'swap', out: 'p2', in: 'b93' }
const back: Act = { do: 'swap', out: 'b93', in: 'p2', isUndo: true }
const UNSURE = { text: 'It may have been saved, but no answer came.', isDone: false, isUnsure: true } as const

let clock = 0
let desk: Desk | null
let trouble: Trouble | null
let asked: { act: Act; answer(a: Answer | null): void }[]
let reads: { done(isMade: boolean): void; fail(err: Error): void }[]
// What Herdr keeps when the mod is loaded again.
let noted: string | null = null
let toasts: string[]
let w: Windows
beforeEach(t => {
  clock = 1_000_000
  ;(t as TestContext).mock.method(Date, 'now', () => clock)
  desk = kanto
  trouble = null
  asked = []
  reads = []
  toasts = []
  noted = null
  w = loaded()
  w.open({ to: 'box' })
})
// As the mod makes it when it is loaded.
const loaded = () =>
  new Windows(
    { dex: all, box: all, mart: all, region: all },
    {
      desk: () => desk,
      trouble: () => trouble,
      act: act => new Promise(answer => void asked.push({ act, answer })),
      settle: () => new Promise((done, fail) => void reads.push({ done, fail })),
      note: id => void (noted = id),
      noted: () => noted,
      family: () => [],
      toast: text => void toasts.push(text),
      top: () => ({ offset: 0, height: 400 }),
      focus: () => '',
      changed() {},
      sailed() {},
    },
  )
// A change may be taken in over several looks.
const later = (ms = 1000) => {
  for (let n = 0; n < 10; n++) ((clock += ms / 10), w.tick())
}
const answer = async (a: Answer) => {
  asked.at(-1)!.answer(a)
  await soon()
}
const off = () => w.deal({ label: 'Buy', act: buy }).off

test('the party goes away in the middle of a purchase: nothing is asked twice, and all is on again once it was read', async () => {
  w.act(buy)
  trouble = AWAY
  later()
  assert.deepEqual([off(), w.off], ['Changes are off for now.', AWAY.text])
  await answer(UNSURE)
  assert.deepEqual([w.line().text, off(), w.act(buy)], [UNSURE.text, 'Changes are off for now.', false])
  reads[0]!.fail(new Error('away'))
  await soon()
  // Back, but not read yet.
  trouble = null
  later()
  assert.deepEqual([off(), w.act(buy)], ['Checking your save…', false])
  later(6000)
  assert.ok(reads.length > 1)
  reads.at(-1)!.done(true)
  await soon()
  assert.equal(off(), undefined)
  assert.equal(asked.length, 1)
})

test('what waited for a change that comes to nothing is told of by its name, and never made later', async () => {
  const name: Act = { do: 'name', id: 'b40', name: 'Bolt' }
  const joined: Answer = { text: 'Mochi joined.', isDone: true }
  const LOST = 'The nickname Bolt was not saved.'
  const ways: [string, () => unknown, string][] = [
    ['nobody can tell', () => answer(UNSURE), `${UNSURE.text} ${LOST}`],
    ['no answer', () => later(50_000), `It may have been saved, but no answer came. ${LOST}`],
    ['the party goes away', () => ((trouble = AWAY), later(), answer(joined)), `Mochi joined. ${LOST}`],
    [
      'the party goes away, before it was saved',
      () => ((trouble = AWAY), answer({ text: 'Nothing was changed: no line (silent)', isDone: false })),
      `Nothing was changed: no line (silent). ${LOST}`,
    ],
  ]
  for (const isOpen of [true, false])
    for (const [how, end, says] of ways) {
      if (!isOpen && how === 'no answer') continue
      trouble = null
      toasts = []
      w = loaded()
      w.open({ to: 'box' })
      const { length } = asked
      w.act(swap)
      assert.ok(w.act(name))
      if (!isOpen) w.close()
      await end()
      if (isOpen) assert.deepEqual([how, w.line().text, w.line().isBad], [how, says, true])
      else assert.deepEqual([how, toasts.at(-1)], [how, LOST])
      // The answer, long after.
      if (how === 'no answer') await answer(joined)
      w.open({ to: 'box' })
      if (w.unsure) {
        trouble = AWAY
        later()
        trouble = null
        later(6000)
        reads.at(-1)!.done(true)
        await soon()
        assert.deepEqual([how, w.line().text], [how, `Your last change was saved. ${LOST}`])
      }
      assert.equal(asked.length, length + 1, how)
    }
})

test('an answer that comes after all, just as the party goes away, hides no notice', async () => {
  w.act(buy)
  later(50_000)
  trouble = AWAY
  await answer({ text: 'Bought a Fire Stone!', isDone: true })
  const { changes } = w
  w.tick()
  assert.ok(w.changes > changes)
})

test('the second of two quick presses, when the first comes to nothing, is told of too', async () => {
  w.act(buy)
  w.act(swap)
  w.act({ ...buy, qty: 2 })
  await answer(UNSURE)
  assert.equal(w.line().text, `${UNSURE.text} The next swap was not made. The next purchase was not made.`)
})

test('closed and opened again before the answer: it is told in the window, with its Undo, and asked once', async () => {
  w.act(swap)
  w.close()
  later()
  w.open({ to: 'box' })
  assert.equal(w.act(swap), false)
  await answer({ text: 'Mochi joined.', isDone: true, undo: back })
  assert.deepEqual([toasts, w.line().text, w.line().canUndo, asked.length], [[], 'Mochi joined.', true, 1])
})

test('closed, and no one knows whether it was made: a toast says so, and opened again it looks before any press', async () => {
  w.act(buy)
  w.close()
  await answer(UNSURE)
  assert.deepEqual(toasts, [UNSURE.text])
  reads[0]!.fail(new Error('away'))
  await soon()
  later(60_000)
  assert.equal(reads.length, 1, 'closed it asks for nothing')
  w.open({ to: 'mart' })
  assert.deepEqual([off(), w.act(buy)], ['Checking your save…', false])
  later(6000)
  reads.at(-1)!.done(true)
  await soon()
  assert.deepEqual([off(), w.act(buy)], [undefined, true])
})

test('the mod loaded again in the middle of a change: nothing can be pressed until the window says what became of it', async () => {
  for (const [isMade, says] of [
    [true, 'Your last change was saved.'],
    [false, 'Your last change was not saved: nothing was changed.'],
  ] as const) {
    w = loaded()
    w.open({ to: 'mart' })
    w.act(buy)
    assert.ok(noted)
    w = loaded()
    desk = null
    w.open({ to: 'mart' })
    const were = reads.length
    later(20_000)
    assert.equal(reads.length, were, 'the game has not started yet')
    desk = kanto
    later()
    assert.deepEqual([off(), w.act(buy), reads.length], ['Checking your save…', false, were + 1])
    reads.at(-1)!.done(isMade)
    await soon()
    assert.deepEqual([w.line().text, off(), noted], [says, undefined, null])
    // Nothing more to tell the next time.
    w = loaded()
    w.open({ to: 'mart' })
    assert.equal(off(), undefined)
  }
})

test('looked for only long after, the save may have forgotten it: then it is not said to be undone', async () => {
  for (const [ms, says] of [
    [60_000, /^Your last change was not saved/],
    [60 * 60_000, /^Nobody can tell/],
  ] as const) {
    w.act(buy)
    w.close()
    w = loaded()
    clock += ms
    w.open({ to: 'mart' })
    w.tick()
    reads.at(-1)!.done(false)
    await soon()
    assert.match(w.line().text!, says)
  }
})

test('closed before it is known whether it was made, a toast tells once it is', async () => {
  w.act(buy)
  w.close()
  await answer(UNSURE)
  reads[0]!.done(true)
  await soon()
  assert.deepEqual([toasts, noted], [[UNSURE.text, 'Your last change was saved.'], null])
})

test('Undo pressed again and again is asked once, and not at all while the party is away', async () => {
  w.act(swap)
  await answer({ text: 'Mochi joined.', isDone: true, undo: back })
  const [out, joined] = [kanto.party[2]!, kanto.box[93]!]
  desk = {
    ...kanto,
    party: [...kanto.party.slice(0, 2), { ...joined, place: 'party', at: 2 }],
    box: [...kanto.box.slice(0, 93), { ...out, place: 'box' }],
  }
  later()
  trouble = AWAY
  later()
  w.takeBack()
  assert.deepEqual([asked.length, w.line()], [1, { text: null, isBad: false, canUndo: false }], 'nothing it could do')
  trouble = null
  later()
  assert.deepEqual(w.line(), { text: 'Mochi joined.', isBad: false, canUndo: true }, 'there again')
  for (let n = 0; n < 3; n++) w.takeBack()
  assert.deepEqual(
    asked.map(a => a.act),
    [swap, back],
  )
  await answer({ text: 'Volt joined.', isDone: true })
  w.takeBack()
  assert.equal(asked.length, 2)
})

test('the party goes away, or the game starts again, under a question: the yes asks nothing, closes it and says why', () => {
  for (const [why, goes] of [
    ['Waiting for studio.', () => (trouble = AWAY)],
    ['The game is starting. Changes come back in a moment.', () => (desk = null)],
  ] as const) {
    w.choose('b93')
    w.set({ ask: 'release' })
    goes()
    later()
    w.yes()
    assert.deepEqual([asked.length, w.question(), w.line()], [0, null, { text: why, isBad: true, canUndo: false }])
    ;[desk, trouble] = [kanto, null]
    later()
  }
  w.set({ ask: 'release' })
  w.yes()
  assert.deepEqual([asked.length, w.question()], [1, null])
})

test('what leads to a question is off like the act itself, on a button and in a menu; the rest is not', () => {
  const ask = () => w.deal({ label: 'Release…', set: { ask: 'release' } })
  const early = ask()
  assert.equal(early.off, undefined)
  trouble = AWAY
  later()
  assert.equal(ask().off, 'Changes are off for now.')
  early.onPress(null as any)
  assert.equal(w.question(), null, 'pressed before it was drawn anew')
  assert.equal(w.deal({ label: 'Rename', set: { q: 'a' } }).off, undefined)
})

test('the way back to one that was let go of meanwhile leads to its window, with the first one chosen', () => {
  w.choose('b40')
  w.go({ to: 'dex', at: 'p1' })
  w.go({ to: 'mart' })
  desk = { ...kanto, box: kanto.box.filter(m => m.id !== 'b40') }
  later()
  assert.deepEqual([w.back(), w.tab, w.s.at], [true, 'dex', 'p1'])
  assert.deepEqual([w.back(), w.tab, w.s.at], [true, 'box', w.groups[0]!.keys[0]])
  assert.ok(!w.groups[0]!.keys.includes('b40'))
})

test('started over on another computer: the question goes, Undo says why not, and every window can still be opened', async () => {
  w.act(swap)
  await answer({ text: 'Mochi joined.', isDone: true, undo: back })
  w.choose('b7')
  w.set({ ask: 'release' })
  desk = deskFor(SAVES.newPlayer)
  later()
  assert.deepEqual([w.question(), w.s.at, w.groups[0]!.keys], [null, '', []])
  assert.match(w.news!.text, /no longer here\. And \d+ more\.$/)
  w.takeBack()
  assert.deepEqual([asked.length, w.line().text], [1, "Can't undo: that Pokémon is no longer here."])
  for (const tab of ['dex', 'mart', 'region', 'box'] as const) {
    w.show(tab)
    assert.deepEqual([w.tab, w.s.at], [tab, ''])
  }
})

const SWAPPED = deskFor({
  ...SAVES.kanto,
  party: [...SAVES.kanto.party.slice(0, 2), SAVES.kanto.box![93]!],
  box: [...SAVES.kanto.box!.slice(0, 93), SAVES.kanto.party[2]!],
})
const swappedHere = async () => {
  w.act(swap)
  desk = { ...SWAPPED, rev: kanto.rev + 1 }
  later()
  await answer({ text: 'Mochi joined.', isDone: true, undo: back })
  assert.equal(w.line().canUndo, true)
}

test('an Undo that the game refused, as another computer was there first, is not offered again', async () => {
  await swappedHere()
  w.takeBack()
  assert.equal(asked.length, 2)
  await answer({ text: "Can't undo: Mochi has moved since.", isDone: false })
  // The window sees now what the other computer did.
  desk = { ...kanto, rev: kanto.rev + 2 }
  later()
  assert.deepEqual([w.line().text, w.line().canUndo], ["Can't undo: Mochi has moved since.", false])
})

test('the Undo of an earlier swap is not offered beside the word that another one was let go of elsewhere', async () => {
  await swappedHere()
  const gone = SWAPPED.box[5]!
  w.choose(gone.id)
  desk = { ...SWAPPED, rev: kanto.rev + 2, box: SWAPPED.box.filter(m => m !== gone) }
  later()
  assert.deepEqual([w.line().text, w.line().canUndo], [`${gone.name} is no longer here.`, false])
  // By key it can be done all the while, and once the word is over it is back beside its own.
  later(10_000)
  assert.deepEqual(w.line(), { text: 'Mochi joined.', isBad: false, canUndo: true })
  w.takeBack()
  assert.deepEqual(asked.at(-1)!.act, back)
})

test('while a change is being saved, no Undo is offered that a press does nothing on', async () => {
  await swappedHere()
  w.act(buy)
  later(3000)
  assert.deepEqual([w.line().text, w.line().canUndo], ['Saving…', false])
})
