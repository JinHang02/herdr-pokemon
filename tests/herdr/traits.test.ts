// Whatever a Pokémon is or has, every window tells it in words, by a sign that says its word when pointed at, or both.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Mon } from '../../src/game/desk'
import { titleCase } from '../../src/game/save'
import { deskFor } from '../desk-sample'
import { drawn, WINDOWS } from './stand-in'
import { TRAITS } from './traits'

const { box, joins, slotsOf, speechOf } = await import('../../src/herdr/view-box')
const { dex } = await import('../../src/herdr/view-dex')
const { mart, toShelf, wareOf } = await import('../../src/herdr/view-mart')
const { party } = await import('../../src/herdr/view-party')
const { evolveQuestion, undoOff } = await import('../../src/herdr/window')

const SIGN = /\/(shiny|male|female|item|ball|eye|lock)\.svg$/
/** Its signs that nothing explains, and every word it has, read or pointed at. */
function told(parts: unknown[]) {
  const words: string[] = []
  const bare: string[] = []
  const walk = (el: any, isTold: boolean) => {
    if (typeof el === 'string') return void words.push(el)
    const { of } = el
    if (of.tooltip) words.push(of.tooltip[0])
    const sign = SIGN.exec(of.svg ?? '')?.[1]
    if (sign && !isTold) bare.push(sign)
    const isNamed = of.kids.some((kid: any) => typeof kid === 'string') || Boolean(of.tooltip)
    of.kids.forEach((kid: any) => walk(kid, isTold || isNamed))
  }
  parts.forEach(part => walk(part, false))
  return { words, bare }
}
const traitsOf = (m: Mon) =>
  [m.isShiny && 'Shiny', m.gender && titleCase(m.gender), m.held && m.held.name].filter(Boolean) as string[]
const BOX = { q: '', sort: 'box', type: '', region: '', only: '' } as const

for (const [name, save] of Object.entries(TRAITS).filter(([name]) => name !== 'full'))
  test(`the save ${name}: no sign stands alone, and each one's traits are told on its page`, () => {
    const desk = deskFor(save)
    const mons = [...desk.party, ...desk.box]
    for (const size of WINDOWS)
      for (const m of mons) {
        const views = [
          ...(m.place === 'party' ? [[party, { ...BOX, at: m.id }] as const] : []),
          [box, { ...BOX, at: m.id }] as const,
          ...(m.number ? [[dex, { at: String(m.number), q: '', region: 'all', show: 'all' }] as const] : []),
        ]
        for (const [view, s] of views) {
          const { words, bare } = told(drawn(view, desk, s as any, size).whole)
          const where = `${name} ${m.id} ${view === party ? 'party' : view === box ? 'box' : 'dex'} ${size}`
          assert.deepEqual(bare, [], where)
          for (const trait of traitsOf(m))
            assert.ok(
              words.some(w => w.toLowerCase().includes(trait.toLowerCase())),
              `${where}: ${trait} in ${words}`,
            )
        }
      }
    // A list has the sentence of each, for a screen reader.
    for (const m of desk.box) assert.equal(box.speech!(m.id, desk), speechOf(m))
  })

test('one that never evolves, is held back or comes from a newer version says so, in the party and in the box', () => {
  const seen = new Set<string>()
  for (const save of [TRAITS.rare, TRAITS.ways, TRAITS.stranger]) {
    const desk = deskFor(save)
    for (const m of [...desk.party, ...desk.box]) {
      const { evolves, held } = desk.detail(m.id)!
      const says =
        m.number === null
          ? /from a newer version/i
          : evolves === "doesn't evolve"
            ? /^(Fully evolved|Doesn't evolve)$/
            : held?.id === 'everstone' && /^(Let it evolve|Evolving is off)$|It holds an Everstone, so it won't evolve/
      if (!says) continue
      for (const view of m.place === 'party' ? [party, box] : [box])
        for (const size of WINDOWS) {
          const { texts, parts } = drawn(view, desk, { ...BOX, at: m.id } as any, size)
          const words = [...texts, ...[...parts.values()].map(of => of.accessibility_label?.[0] ?? '')]
          assert.ok(
            words.some(text => says.test(text)),
            `${m.name} ${view === party} ${size}: ${says} in ${words}`,
          )
        }
      seen.add(`${m.place} ${says}`)
    }
  }
  assert.equal(seen.size, 6, [...seen].join())
})

test('of three alike in the party each choice says which one it is for, and that one of them is shiny', () => {
  const desk = deskFor(TRAITS.twins)
  const choices = (id: string) =>
    wareOf({ ...mart.start(desk), ...toShelf(desk.shelf().find(i => i.id === id)!.tab, desk), at: id }, desk)!
      .works.choices.slice(0, 3)
      .map(c => c.label)
  const three = (says: (name: string) => string) =>
    ['Shiny Eevee', 'Eevee, Lv\u00a022 (Party, no.\u00a02)', 'Eevee, Lv\u00a022 (Party, no.\u00a03)'].map(says)
  assert.deepEqual(
    choices('thunder-stone'),
    three(name => `Use on ${name}…`),
  )
  assert.deepEqual(
    choices('lucky-egg'),
    three(name => `Give to ${name}`),
  )
  assert.deepEqual(
    choices('water-stone'),
    three(name => `${name}, in your party`),
  )
  assert.deepEqual(choices('rare-candy'), ['Shiny Eevee, Lv\u00a022', ...three(name => name).slice(1)])
  const ask = { ...mart.start(desk), at: 'thunder-stone', tab: 'Stones' as const, ask: 'use p1' }
  assert.equal(mart.question(ask, desk)!.title, 'Evolve Eevee, Lv\u00a022 (Party, no.\u00a02)?')
  const s = { ...BOX, at: 'b2' }
  assert.deepEqual(
    slotsOf(s, desk).map(slot => slot.choice?.label),
    ['Shiny Eevee, Lv\u00a022', ...three(name => name).slice(1)].map(name => `Swap with ${name}`),
  )
  const [shiny, plain] = desk.party
  assert.match(
    joins(desk.box[1]!, shiny, desk, true),
    /^Eevee Lv 22 joins and leads\. Shiny Eevee Lv 22 goes to the box\.$/,
  )
  // In the list to compare them too.
  const places = drawn(box, desk, { ...s, alike: 'eevee' } as any).texts.filter(text => /^(Party|Box), no\./.test(text))
  for (const place of ['Party', 'Box'].flatMap(of => [1, 2, 3].map(i => `${of}, no.\u00a0${i}`)))
    assert.ok(places.includes(place), `${place} in ${places}`)
  const picking = drawn(box, desk, { ...BOX, at: shiny!.id, aim: shiny!.id } as any).texts
  assert.ok(picking.includes("Pick the one who takes Shiny Eevee's place"))
  assert.equal(evolveQuestion(shiny!, desk.detail(shiny!.id)!.growth![0]!).title, 'Evolve Shiny Eevee?')
  assert.equal(evolveQuestion(plain!, desk.detail(plain!.id)!.growth![0]!).title, 'Evolve Eevee?')
  assert.equal(
    undoOff({ do: 'move', id: shiny!.id, to: 'party', was: 'box' }, desk),
    "Can't undo: Shiny Eevee has moved since.",
  )
  const typed = drawn(dex, desk, { at: '133', q: 'A', region: 'all', show: 'all' } as any).texts
  assert.ok(typed.includes('Shiny A is in your PC Box'))
})

test('the question before a release tells which one goes, whoever of yours looks the same', () => {
  for (const [name, save] of Object.entries(TRAITS)) {
    const desk = deskFor(save)
    const asked = [...desk.party, ...desk.box].flatMap(m => {
      const title = box.question!({ ...BOX, at: m.id, ask: 'release' }, desk)?.title
      return title ? [title] : []
    })
    assert.equal(new Set(asked).size, asked.length, `${name}: ${asked.slice(0, 8)}`)
  }
})
