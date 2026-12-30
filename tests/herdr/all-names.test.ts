// Every message that names a Pokémon, for every species and form there is, plain, shiny and nicknamed, each made by the
// game's own code; and Region's page with each first partner of all regions.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { rename, swap, hold, take, changeOf } from '../../src/game/desk-do'
import { itemById } from '../../src/game/items'
import { nicknameError } from '../../src/game/nickname'
import { callOf, displayName, emptySave, moveMember, movedSince, nameOf, releaseMember } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import * as wording from '../../src/game/told'
import { deskFor, SAVES } from '../desk-sample'
import { member } from '../game/world'
import { drawn, WINDOWS } from './stand-in'

const { askText } = await import('../../src/game/register')
const { panelOf, region } = await import('../../src/herdr/view-region')
const { box } = await import('../../src/herdr/view-box')

const KINDS = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
  ['regular', ...Object.keys(forms)].map(form => ({ species, form, name: displayName(species, form) })),
)

/** Each maker of told.ts, given `n` wherever it takes a name. */
const MADE: { [key in Exclude<keyof typeof wording, 'stop'>]: (n: string) => string[] } = {
  newLead: n => [wording.newLead({ name: n, level: 5, isShiny: true, boxed: `${n} (Lv 7)` })],
  added: n => [wording.added(n, 5), wording.added(n, 5, true)],
  leads: n => [wording.leads(n, 5)],
  outToLead: n => [wording.outToLead(n, 5, `${n} (Lv 7)`), wording.outToLead(n, 5)],
  outOfBox: n => [wording.outOfBox(n)],
  toBox: n => [wording.toBox(n, 5)],
  stays: n => [wording.stays(n)],
  releaseAsked: n => [wording.releaseAsked(n, 'Lv 5, party', 'eevee')],
  giving: n => [wording.giving('Fire Stone', n, 'in a moment')],
  evolving: n => [wording.evolving(n, 'in a moment')],
  ready: n => [wording.ready(n, true, ' Click it, then EVOLVE.'), wording.ready(n, false, '')],
  alreadyEvolved: n => [wording.alreadyEvolved(n)],
  leftParty: n => [wording.leftParty(n), wording.leftParty(n, 'Fire Stone')],
  pickEvolution: n => [wording.pickEvolution(n, `${n} or ${n}`, 'eevee')],
  notInto: n => [wording.notInto(n, n, `${n} or ${n}`, true), wording.notInto(n, n, n)],
  itsWays: n => [wording.itsWays(n, `evolves with ${n} in the party`), wording.itsWays(n, `evolves into ${n}`)],
  noUse: n => [wording.noUse(n, 'a Fire Stone'), wording.noUse(n, 'an Ice Stone', 'at night')],
  neverEvolves: n => [wording.neverEvolves(n)],
  previewScreen: n => [wording.previewScreen(wording.intoWhat(n, n, 'classic'), '')],
  intoWhat: n => [wording.intoWhat(n, n, 'classic')],
  previewWaits: n => [wording.previewWaits(n, wording.intoWhat(n, n, 'classic'))],
  preview: n => [wording.preview(n, n)],
  evolved: n => [wording.evolved(n, n, ` ${n} joined your party!`)],
  isEvolving: n => [wording.isEvolving(n)],
  cantEvolveNow: n => [wording.cantEvolveNow(n, 'No answer.')],
  notKept: n => [wording.notKept(n)],
  caughtOne: n =>
    ['joined your party', 'went to the PC Box', 'was caught'].map(where =>
      wording.caughtOne({ name: n, level: 5, isShiny: true, where, ball: ' Last Net Ball used.' }),
    ),
  ranOffTo: n => [wording.ranOffTo(n, 'Kanto')],
  outOfTheBall: n => [wording.outOfTheBall(n, true, ''), wording.outOfTheBall(n, false, ` Click ${n} again.`)],
  rests: n => [wording.rests(n, n)],
  noEffect: n => [wording.noEffect(n)],
  usedMove: n => [wording.usedMove(n, 'Tackle')],
  easier: n => [wording.easier(n)],
  hitsBack: n => [wording.hitsBack(n, 'Tackle')],
  onlyResting: n => [wording.onlyResting(n)],
  gone: n => [wording.gone({ name: n })],
  xpEach: n => [wording.xpEach(n, 5)],
  noXp: n => [wording.noXp(n, 'a command called it.')],
  xpLater: n => [wording.xpLater(n)],
  xpCame: n => [wording.xpCame(n, 5)],
  levelled: n => [wording.levelled(n, 5)],
  tooLate: n => [wording.tooLate('Net Ball', n)],
  runsAway: n => [wording.runsAway(n)],
  gotAway: n => [wording.gotAway(n)],
  isOut: n => [wording.isOut(n)],
  chosenElsewhere: n => [wording.chosenElsewhere(n, 'Kanto')],
  notStarter: n => [wording.notStarter(n, 'Kanto', 'bulbasaur')],
  previewOwn: n => [wording.previewOwn(`${n}'s`, '', 'in a moment')],
  stillHere: n => [wording.stillHere(n)],
  wanders: n => [wording.wanders(n)],
  leftMenu: n => [wording.leftMenu(n)],
}

// What the game does to a save, and says of it: party and PC Box, names, items, evolution, release.
function acted(species: string, form: string, extra: object): string[] {
  const it = member(species, { id: 'it', form, ...extra })
  const other = member('pikachu', { id: 'other' })
  const bag = { 'fire-stone': 2, 'water-stone': 2 }
  const save = { ...emptySave(), party: [it, other], box: [member('eevee', { id: 'boxed' })], bag }
  const said: (string | null)[] = []
  const tell = (made: unknown) => said.push(typeof made === 'string' ? made : (made as { text: string }).text)
  const holding = hold(save, 'it', itemById('fire-stone')!)
  tell(holding)
  tell(hold(holding.save, 'it', itemById('fire-stone')!))
  tell(hold(holding.save, 'it', itemById('everstone')!))
  tell(take(holding.save, 'it'))
  tell(take(save, 'it'))
  tell(swap(save, 'it', 'boxed'))
  tell(swap({ ...save, party: [other], box: [it] }, 'other', 'it'))
  tell(changeOf({ do: 'move', id: 'it', to: 'box' }, { ledgers: {}, cash: 0 } as never)!(save))
  tell(
    changeOf({ do: 'move', id: 'it', to: 'party' }, { ledgers: {}, cash: 0 } as never)!({
      ...save,
      party: [other],
      box: [it],
    }),
  )
  said.push(movedSince(it))
  const there = moveMember(save, 'it', 'party', 0)
  if (typeof there === 'string') said.push(there)
  tell(rename(save, 'it', 'Bo'))
  tell(rename(save, 'it', 'Jr.'))
  said.push(nicknameError({ ...save, party: [it, { ...other, nickname: 'Jr.' }] }, it, 'Jr.', Object.keys(SPECIES)))
  tell(releaseMember(holding.save, { place: 'party', at: 0 }, 'x'))
  return said.filter(text => text !== null)
}

// Neither doubled nor broken. "Jr.!" is as it should be.
const wrong = (text: string) =>
  /\.\.(?!\.)|\(\(|\)\)|undefined|\bnull\b|NaN|\(regular\)|  |\b[a-z]+-[a-z]+-[a-z]+\b/.test(text)
// Not sentences of their own: a part of one, or a command to type at the end.
const isOpen = (text: string) => / style$|\/pokemon choose [a-z]+$/.test(text)

test('every message with a name in it, for every species and form', () => {
  assert.equal(KINDS.length, 905 + 424)
  const bad = new Set<string>()
  let count = 0
  for (const { species, form, name } of KINDS) {
    const shiny = member(species, { form, isShiny: true, gender: 'f' })
    for (const n of new Set([name, callOf(shiny), nameOf(shiny), 'Jr.'])) {
      const said = [
        ...Object.values(MADE).flatMap(make => make(n)),
        askText({ name: n, level: 100, ball: 'a ball' }),
        askText({ name: n, level: 1, isShiny: true, ball: 'an Ultra Ball', lead: n, better: 'Net Ball' }),
        askText({ name: n, level: 7, ball: 'a Poké Ball', lead: n, waits: 'Net Ball waits for Bug and Water types' }),
      ]
      count = said.length
      for (const text of said)
        if (!text.includes(n) || wrong(text) || !(/[.!?]$|<name>$/.test(text) || isOpen(text))) bad.add(text)
    }
    for (const extra of [{}, { isShiny: true, gender: 'm' }, { nickname: 'Jr.' }])
      for (const text of acted(species, form, extra)) if (wrong(text) || !/[.!?]$/.test(text)) bad.add(text)
  }
  assert.deepEqual([...bad].slice(0, 20), [])
  console.log(`${count} texts of told.ts and ${KINDS.length} kinds`)
})

test('the PC Box and the Pokédex find every species and form by the name it is shown by', () => {
  const bad: string[] = []
  for (let at = 0; at < KINDS.length; at += 900) {
    const part = KINDS.slice(at, at + 900)
    const boxed = part.map(({ species, form }, i) => member(species, { id: `b${i}`, form }))
    const desk = deskFor({ ...emptySave(), party: [member('ditto', { id: 'z' })], box: boxed })
    part.forEach(({ species, form, name }, i) => {
      const number = Object.keys(SPECIES).indexOf(species) + 1
      // As shown, and as the commands take it too.
      for (const q of [name, ` ${name.toUpperCase()} `, `${form === 'regular' ? '' : form} ${species}`]) {
        const found = box.list({ ...box.start(desk), q }, desk).flatMap(g => g.keys)
        if (!found.includes(`b${i}`) || !desk.search(q).rows.some(r => r.number === number)) bad.push(q)
      }
    })
  }
  assert.deepEqual(bad.slice(0, 20), [])
  // Letter by letter: what was found without the space is not kept for the name with it.
  const { search } = deskFor(emptySave())
  search('alolanraichu')
  assert.ok(search('alolan raichu').rows.some(r => r.number === 26))
})

test('Region draws every region with each of its first partners, to choose and chosen', () => {
  let partners = 0
  for (const { id, starters } of TRAVEL_REGIONS) {
    const journey = { ...SAVES.kanto.journey, starters: { [id]: 'due' as const }, current: id }
    const desk = deskFor({ ...SAVES.kanto, journey })
    for (const species of starters) {
      partners++
      const name = displayName(species)
      const s = { ...region.start(desk), at: id, pick: species }
      assert.equal(panelOf(s, desk)!.main.label, `Choose ${name}…`)
      assert.equal(region.question!({ ...s, ask: 'partner' }, desk)!.title, `Choose ${name}?`)
      for (const size of WINDOWS) {
        const { texts, ids } = drawn(region, desk, s, size)
        assert.ok(texts.includes(name) && ids.includes(`partner-${species}`), `${name} in ${id}`)
      }
    }
  }
  assert.equal(partners, 24)
})

test('no text a player reads says “starter”: it is a first partner', () => {
  const src = new URL('../../src/', import.meta.url)
  // Comments are passed over; the word alone, the name of a dialog, an argument and a form, is not a text.
  const strings = /\/\/.*|\/\*[\s\S]*?\*\/|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\\n]|\\.)*`)/g
  const said = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter(f => f.endsWith('.ts') && !/species-data|art-forms/.test(f))
    .flatMap(f => [...readFileSync(new URL(f, src), 'utf8').matchAll(strings)].map(m => m[1] ?? ''))
    // What a template puts in is code.
    .map(text => text.replace(/\$\{[^}]*\}/g, ''))
    .filter(text => /starter/i.test(text) && !/^'starter'$|\/starter\$\//.test(text))
  assert.deepEqual(said, [])
})
