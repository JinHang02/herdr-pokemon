// The PC Box window: what it lists, what it lets a person do and with which words, on every sample save.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import type { Act, Answer, Desk, Mon } from '../../src/game/desk'
import { deskOf, HELD_BACK } from '../../src/game/desk-read'
import { evolvers } from '../../src/game/evolutions'
import { isForSale, itemById, itemName, ITEMS } from '../../src/game/items'
import { speciesName, TIME_TEXT, titleCase, xpForLevel } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import type { Spot } from '../../src/herdr/ui'
import type { BoxPlace } from '../../src/herdr/view-box'
import type { Choice, Goal, Hands, Name, View } from '../../src/herdr/window'
import { deskFor, inParty, SAVES, SCENES } from '../desk-sample'

// A stand-in for Herdr: elements keep what they were told, a field its text.
const KIT = `
  const el = of => new Proxy(of, { get: (_, k) => k === 'of' ? of : (...a) => {
    if (k === 'when') return a[0] ? a[1](el(of)) : el(of)
    if (k === 'child' || k === 'children' || k === 'content') of.kids.push(...a.flat(9))
    else of[k === 'on_mouse_down' ? k + ':' + a[0] : k] = a
    return el(of)
  } })
  export const div = () => el({ kids: [] }), h_flex = div, v_flex = div, image = div, svg = div
  export class View {}
  export const Input = { new: div }, Scrollbar = { vertical: div }, Popup = { new: (_id, trigger) => div().child(trigger) }
  export const v_virtual_list = (_id, count, sizes, key, rows) => div().children(rows({ start: 0, end: Math.min(count, 6) }))
  const handle = () => ({ offset: () => ({ x: 0, y: 0 }), content_size: () => ({ height: 900 }), viewport_size: () => ({ height: 300 }), scroll_to_item(i) { this.to = i }, release() {} })
  export const ScrollHandle = { new: handle }, VirtualListScrollHandle = { new: handle }
  export const InputState = { new() {
    let text = ''; const on = {}
    return { heard: on, on: (e, fn) => (on[e] = fn), focus() {}, release() {}, value: () => text, set_value: t => void (text = t), set_selected_range() { text = '' }, replace(t) { text += t; on.change?.({}, { notify() {} }) } }
  } }
  export const settings = () => ({ zoom: 1 }), theme = () => ({ background: '#101010' }), window = () => ({ platform: 'macos', visible: true })`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})
const K = await import('../../src/herdr/kit')
const { Windows } = await import('../../src/herdr/window')
const { actionsOf, badName, box, dropOf, joins, namedBy, nothing, restOf, slotsOf } =
  await import('../../src/herdr/view-box')
const { waysOf } = await import('../../src/herdr/own-tiles')
const { party } = await import('../../src/herdr/view-party')

const DESKS = Object.entries(SCENES).flatMap(([name, { desk }]) => (desk ? [[name, desk] as const] : []))
const at = (desk: Desk, more: Partial<BoxPlace> = {}): BoxPlace => ({ ...box.start(desk), ...more })
const keys = (s: BoxPlace, desk: Desk) => box.list(s, desk).flatMap(g => g.keys)
const all = (desk: Desk) => [...desk.party, ...desk.box]
const labels = (list: Choice<BoxPlace>[]) => list.map(c => c.label)
const mon = (desk: Desk, id: string) => all(desk).find(m => m.id === id)!
const kanto = SCENES.kanto.desk!
const change = (save: Save, to: (s: Save) => Partial<Save>) => deskFor({ ...save, ...to(save) })
const withLead = (more: Partial<Member>, save = SAVES.kanto) =>
  change(save, s => ({ party: [{ ...s.party[0]!, ...more }, ...s.party.slice(1)] }))

// ── The list ──

for (const [name, desk] of DESKS)
  test(`"${name}": all of the box is listed, latest first, and somebody is chosen where there is anybody`, () => {
    const s = box.start(desk)
    assert.deepEqual(keys(s, desk), desk.box.map(m => m.id).reverse())
    assert.equal(s.at, (desk.box.at(-1) ?? desk.party[0])?.id ?? '')
    for (const m of all(desk)) assert.equal(box.nameOf(m.id, desk), m.name)
    assert.equal(box.nameOf('gone', desk), null)
  })

test('a search finds nicknames and kinds, whatever is typed between the letters, and the party apart', () => {
  assert.deepEqual(box.list(at(kanto, { q: 'mochi' }), kanto), [{ keys: ['b93'] }])
  assert.ok(keys(at(kanto, { q: ' EEVEE' }), kanto).includes('b93'), 'by its kind though it has a nickname')
  assert.deepEqual(box.list(at(kanto, { q: 'volt' }), kanto), [
    { title: 'In your party', keys: ['p2'] },
    { title: 'In your box', keys: [] },
  ])
  const mime = change(SAVES.kanto, s => ({ box: [{ ...s.box![0]!, id: 'm', species: 'mr-mime' }] }))
  for (const q of ['mr mime', 'mr. mime', 'mrmime', 'Mr-M', '122', '0122', '#122', 'No. 122', '12'])
    assert.deepEqual(keys(at(mime, { q }), mime), ['m'], q)
  for (const q of ['22', '1220']) assert.deepEqual(keys(at(mime, { q }), mime), [], q)
  const early = change(SAVES.kanto, s => ({ box: [{ ...s.box![0]!, id: 'b', species: 'bulbasaur' }] }))
  for (const q of ['1', '001', 'no 1']) assert.deepEqual(keys(at(early, { q }), early), ['b'], q)
  assert.deepEqual(keys(at(kanto, { q: '?!' }), kanto), [])
  assert.equal(keys(at(kanto, { q: '  ' }), kanto).length, 94)
})

test('while the one who takes a place is picked, the party is not in the list', () => {
  assert.deepEqual(keys(at(kanto, { q: 'volt', aim: 'p0' }), kanto), [])
})

test('the filters hold together, and each leaves only what it says', () => {
  const desk = SCENES.allRegions.desk!
  const of = (more: Partial<BoxPlace>) => keys(at(desk, more), desk).map(id => mon(desk, id))
  const every = (list: Mon[], is: (m: Mon) => boolean) => assert.ok(list.length > 0 && list.every(is))
  every(of({ only: 'shiny' }), m => m.isShiny)
  every(of({ only: 'item' }), m => m.held !== undefined)
  every(of({ type: 'water' }), m => m.types.includes('water'))
  every(of({ region: 'hoenn' }), m => m.region === 'hoenn')
  every(of({ region: 'kanto', type: 'fire' }), m => m.region === 'kanto' && m.types.includes('fire'))
  const { species } = desk.box[0]!
  every(of({ species }), m => m.species === species)
})

test('sorted by level, number and name, with the higher level first among equals and strangers last', () => {
  const desk = SCENES.allRegions.desk!
  const of = (sort: BoxPlace['sort']) => keys(at(desk, { sort }), desk).map(id => mon(desk, id))
  const inOrder = (list: Mon[], isBefore: (a: Mon, b: Mon) => boolean) =>
    list.slice(1).every((m, i) => isBefore(list[i]!, m))
  assert.ok(inOrder(of('level'), (a, b) => a.level >= b.level))
  assert.ok(
    inOrder(
      of('number').slice(0, -1),
      (a, b) => a.number! < b.number! || (a.number === b.number && a.level >= b.level),
    ),
  )
  assert.equal(of('number').at(-1)!.number, null)
  assert.ok(inOrder(of('name'), (a, b) => a.name.toLowerCase() <= b.name.toLowerCase()))
})

test('nothing found names what was asked, and nothing there says what will come', () => {
  assert.deepEqual(nothing(at(kanto, { q: 'eeve ', only: 'shiny', type: 'fire', region: 'kanto' }), kanto), {
    title: 'Nothing for “eeve”, Fire, Kanto and Shiny',
    isAll: false,
  })
  assert.equal(nothing(at(kanto, { species: 'mew' }), kanto).title, 'No Mew in your box')
  const { onePokemon, newPlayer } = SCENES
  assert.deepEqual(nothing(at(onePokemon.desk!), onePokemon.desk!), {
    title: 'Your box is empty',
    text: 'When your party has three, new catches come here.',
    isAll: true,
  })
  // Who has no partner yet: the first three caught go to the party all the same.
  assert.equal(nothing(at(newPlayer.desk!), newPlayer.desk!).text, 'When your party has three, new catches come here.')
})

test('a link brings its own filter over a clean one', () => {
  const s = at(kanto, { q: 'x', only: 'shiny', sort: 'level', aim: 'p1', name: 'a' })
  const eevees = box.arrive(s, { to: 'box', species: 'eevee' }, kanto)
  assert.deepEqual(
    [eevees.q, eevees.only, eevees.sort, eevees.aim, eevees.name],
    ['', '', 'level', undefined, undefined],
  )
  assert.equal(mon(kanto, eevees.at).species, 'eevee')
  assert.equal(box.arrive(s, { to: 'box', at: 'p2' }, kanto).at, 'p2')
  // Only in the party: that one, not nobody.
  const pikachu = change(SAVES.kanto, () => ({ box: [] }))
  assert.equal(box.arrive(at(pikachu), { to: 'box', species: 'pikachu' }, pikachu).at, 'p2')
  assert.equal(box.arrive(s, { to: 'box' }, kanto).at, s.at)
})

test('another one chosen, or left: nothing half done stays', () => {
  const s = at(kanto, { name: 'Bis', edit: 'item', aim: 'p1', over: 'b93>0', partner: 'mew', q: 'e' })
  assert.deepEqual(box.choose!(s, 'b3'), { ...box.start(kanto), at: 'b3', aim: 'p1', q: 'e' })
  assert.deepEqual(box.leave!(s), { ...box.start(kanto), q: 'e' })
})

test('Escape takes off one layer at a time', () => {
  const s = at(kanto, { name: 'Bis', aim: 'p1' })
  const one = box.escape!(s)!
  assert.deepEqual([one.name, one.aim], [undefined, 'p1'])
  const two = box.escape!(one)!
  assert.equal(two.aim, undefined)
  assert.equal(box.escape!(two), null)
  assert.equal(box.escape!(at(kanto, { edit: 'item' }))!.edit, undefined)
})

// ── The swap ──

test('a boxed one has a press for each of the party of three, by ids, and what it says beforehand', () => {
  const s = at(kanto, { at: 'b93' })
  const slots = slotsOf(s, kanto)
  assert.deepEqual(
    slots.map(slot => slot.choice),
    [0, 1, 2].map(i => ({
      label: `Swap with ${['Charmeleon, Lv\u00a024', 'Kakuna, Lv\u00a012', 'Volt, Lv\u00a019'][i]}`,
      act: { do: 'swap', out: `p${i}`, in: 'b93' },
    })),
  )
  const eevee = mon(kanto, 'b93')
  assert.equal(joins(eevee, kanto.party[1], kanto, true), 'Mochi Lv 14 joins. Kakuna Lv 12 goes to the box.')
  assert.equal(
    joins(eevee, kanto.party[0], kanto, false),
    'Mochi Lv 14 joins and leads. Charmeleon Lv 24 goes to the box with its Lucky Egg. Boxed ones earn no XP.',
  )
  const { roomInParty } = SCENES
  const two = slotsOf(at(roomInParty.desk!), roomInParty.desk!)
  assert.deepEqual(two[2]!.choice, { label: 'Move to party', act: { do: 'move', id: 'b11', to: 'party' } })
  assert.equal(two[2]!.mon, undefined)
  assert.match(joins(roomInParty.desk!.box[0]!, undefined, roomInParty.desk!, true), / joins\. Nobody leaves\.$/)
})

test('one that would evolve by itself as soon as it joins says so first', () => {
  const eager = (more: Partial<Save>) =>
    change(SAVES.kanto, s => ({ ...more, box: [{ ...s.box![0]!, id: 'm', species: 'charmander', xp: 1e6 }] }))
  const text = (desk: Desk) => joins(desk.box[0]!, desk.party[1], desk, true)
  assert.match(text(eager({ evolution: 'auto' })), /It may evolve as soon as it joins\.$/)
  assert.doesNotMatch(text(eager({})), /evolve/)
  assert.doesNotMatch(text(eager({ evolution: 'auto', isOff: true })), /evolve/)
})

test('party members alike in name and level are told apart by their place', () => {
  const twins = change(SAVES.kanto, s => ({ party: [s.party[0]!, s.party[1]!, { ...s.party[1]!, id: 'p2' }] }))
  assert.deepEqual(
    slotsOf(at(twins), twins).map(slot => slot.choice!.label),
    ['Charmeleon, Lv\u00a024', 'Kakuna, Lv\u00a012 (Party, no.\u00a02)', 'Kakuna, Lv\u00a012 (Party, no.\u00a03)'].map(
      name => `Swap with ${name}`,
    ),
  )
})

test('from the party: who takes its place is picked in the box, and only its Swap is the one meant', () => {
  const s = at(kanto, { at: 'p2' })
  const { swap } = actionsOf(s, kanto)
  assert.deepEqual(swap, { label: 'Swap with a boxed one', set: { aim: 'p2' } })
  const aimed = slotsOf(at(kanto, { at: 'b93', aim: 'p2' }), kanto)
  assert.deepEqual(
    aimed.map(slot => slot.isAimed),
    [false, false, true],
  )
  assert.ok(
    slotsOf(s, kanto).every(slot => !slot.choice),
    'a party member has none of its own',
  )
  assert.equal(actionsOf(at(SCENES.onePokemon.desk!), SCENES.onePokemon.desk!).swap!.off, 'Your box is empty.')
})

test('make lead and move to box, and why not', () => {
  const second = actionsOf(at(kanto, { at: 'p1' }), kanto)
  assert.deepEqual(second.lead, { label: 'Make lead', act: { do: 'move', id: 'p1', to: 'party', at: 0 } })
  assert.deepEqual(second.toBox, { label: 'Move to box', act: { do: 'move', id: 'p1', to: 'box' } })
  assert.deepEqual(actionsOf(at(kanto, { at: 'p0' }), kanto).lead, {
    label: 'Leads now',
    off: 'It leads now.',
    act: { do: 'move', id: 'p0', to: 'party', at: 0 },
  })
  const one = SCENES.onePokemon.desk!
  assert.equal(actionsOf(at(one), one).toBox!.off, 'Your party needs at least one.')
  assert.equal(actionsOf(at(one), one).release.off, 'Your party needs at least one.')
  const full = SCENES.sinnoh.desk!
  assert.match(actionsOf(at(full, { at: 'p1' }), full).toBox!.off!, /^Your box is full/)
  assert.ok(
    slotsOf(at(full), full).every(slot => slot.choice && !slot.choice.off),
    'a swap needs no room',
  )
})

test('the fixed line is there for what is about to be done, and says nothing at rest', () => {
  const of = (desk: Desk, more: Partial<BoxPlace> = {}, off: string | null = null) => restOf(at(desk, more), desk, off)
  for (const [name, desk] of DESKS)
    for (const m of [
      '',
      ...all(desk)
        .slice(0, 9)
        .map(m => m.id),
    ])
      assert.equal(of(desk, { at: m }), '', name)
  assert.match(of(kanto, { at: 'b93', aim: 'p1' }), /^Mochi Lv 14 joins\. Kakuna Lv 12 goes to the box/)
  // Why is told in its place.
  assert.equal(of(kanto, { at: 'b93', aim: 'p1' }, 'Changes are off for now.'), '')
})

// ── Evolving ──

test('one that is ready evolves after its question, by its name, and only as it was seen', () => {
  const desk = withLead({ species: 'charmander', heldItem: undefined as never, xp: 1e4 })
  const s = at(desk, { at: 'p0' })
  const [evolve] = actionsOf(s, desk).grow
  assert.deepEqual(evolve, { label: 'Evolve', set: { ask: 'evolve 5 regular' } })
  const q = box.question!({ ...s, ask: 'evolve 5 regular' }, desk)!
  assert.deepEqual(
    [q.title, q.text, q.keep, q.yes, q.isBad],
    ['Evolve Charmander?', "It becomes Charmeleon. It can't change back.", 'Not now', 'Evolve Charmander', undefined],
  )
  assert.deepEqual(q.act, {
    do: 'evolve',
    id: 'p0',
    into: { number: 5, form: 'regular' },
    as: 'charmander|regular',
  })
})

test('the question names the held item that is used up, and no other', () => {
  const asked = (species: string, heldItem: string) => {
    const desk = withLead({ species, heldItem, xp: 1e4 })
    const s = at(desk, { at: 'p0' })
    return box.question!({ ...s, ask: (actionsOf(s, desk).grow[0] as { set: Partial<BoxPlace> }).set.ask! }, desk)!.text
  }
  assert.match(asked('happiny', 'oval-stone'), / It can't change back\. This uses its Oval Stone\.$/)
  assert.match(asked('milcery', 'strawberry-sweet'), / It can't change back\. This uses its Strawberry Sweet\.$/)
  assert.match(asked('charmander', 'oval-stone'), / It can't change back\.$/)
})

test('a stone you own is used, one you lack is a link to the Mart, and one not seen is not named', () => {
  const s = at(kanto, { at: 'p2' })
  const { grow, lacks } = actionsOf(s, kanto)
  assert.deepEqual(labels(grow), ['Use Thunder Stone'])
  assert.deepEqual(lacks, [])
  const q = box.question!({ ...s, ask: (grow[0] as { set: Partial<BoxPlace> }).set.ask! }, kanto)!
  const isSeen = kanto.page(26)!.name !== null
  assert.equal(
    q.text,
    `${isSeen ? 'It becomes Raichu.' : "You haven't seen what it becomes yet."} It can't change back. This uses one Thunder Stone.`,
  )
  assert.equal((q.act as { item: string }).item, 'thunder-stone')
  const eevee = withLead({ species: 'eevee', nickname: 'Bee', heldItem: undefined as never, togetherMs: 0 })
  const bee = actionsOf(at(eevee, { at: 'p0' }), eevee)
  assert.deepEqual(labels(bee.grow), ['Use Thunder Stone'])
  assert.ok(labels(bee.lacks).includes('Water Stone') && labels(bee.lacks).includes('Fire Stone'))
  assert.deepEqual(
    bee.lacks.find(c => c.label === 'Fire Stone'),
    {
      label: 'Fire Stone',
      go: { to: 'mart', at: 'fire-stone' },
    },
  )
})

test('more than one way to go: each is named, an unseen one by its number', () => {
  const desk = withLead({ species: 'wurmple', heldItem: undefined as never, xp: 1e6 })
  const { grow } = actionsOf(at(desk, { at: 'p0' }), desk)
  assert.equal(grow.length, 2)
  for (const { label } of grow) assert.match(label, /^Evolve into (Silcoon|Cascoon|No\. \d+)$/)
  // The same number twice.
  const toxel = withLead({ species: 'toxel', heldItem: undefined as never, xp: 1e6 }, { ...SAVES.kanto, dex: {} })
  assert.deepEqual(labels(actionsOf(at(toxel, { at: 'p0' }), toxel).grow), [
    'Evolve into No. 849',
    'Evolve into No. 849, other form',
  ])
})

test('an evolution that is off stays, and says why: at night, Everstone, resting, in the box', () => {
  const night = withLead({ species: 'charmander', heldItem: 'everstone', xp: 1e4 })
  const held = actionsOf(at(night, { at: 'p0' }), night)
  assert.match(held.grow[0]!.off!, /Everstone/)
  const resting = SCENES.resting.desk!
  assert.equal(actionsOf(at(resting, { at: 'p2' }), resting).grow[0]!.off, 'Your Pokémon are resting.')
  const boxed = change(SAVES.kanto, s => ({ box: [{ ...s.box![0]!, id: 'm', species: 'pikachu', nickname: 'Pip' }] }))
  const inBox = actionsOf(at(boxed), boxed)
  assert.deepEqual([inBox.grow, inBox.lacks], [[], []])
  const [way] = waysOf(boxed.detail('m')!, inBox)
  assert.match(way!.offer.off!, /^Evolves with .*\. Your Thunder Stone works on it\. Put it in your party first\.$/)
})

test('one in the box whose level has come is said to be ready, not to evolve at a level it is past', () => {
  const boxed = (more: Partial<Member>) => {
    const desk = change(SAVES.kanto, s => ({ box: [{ ...s.box![0]!, id: 'm', species: 'gastly', ...more }] }))
    return waysOf(desk.detail('m')!, actionsOf(at(desk), desk)).map(way => way.offer.off)
  }
  assert.deepEqual(boxed({ xp: 25 ** 3 * 2 }), ['Ready to evolve. Put it in your party first.'])
  assert.deepEqual(boxed({ xp: 100 }), ['Evolves at Lv 25.'])
  assert.deepEqual(boxed({ xp: 25 ** 3 * 2, heldItem: 'everstone' }), [HELD_BACK])
})

test('every way that any species evolves by is told, in the party and in the box, with the item and without', () => {
  const dex = Object.fromEntries(
    Object.keys(SPECIES).map(species => [species, { seen: 1, caught: 1, shiny: 0, first: 1 }]),
  )
  const missing: string[] = []
  const words = new Set<string>()
  for (const { species, form, stages, only } of evolvers())
    for (const gender of only.size ? (['female', 'male', undefined] as const) : ([null, undefined] as const))
      for (const lv of [1, 60])
        for (const count of [0, 3])
          for (const place of ['party', 'box'] as const) {
            const bag = Object.fromEntries(ITEMS.map(i => [i.id, count]))
            const desk = change(SAVES.kanto, s => {
              const { gender: _, heldItem: __, nickname: ___, ...m } = s.party[0]!
              const it = {
                ...m,
                id: 'it',
                species,
                form,
                xp: xpForLevel(lv),
                togetherMs: 0,
                ...(gender === undefined ? {} : { gender }),
              }
              return { bag, dex, party: place === 'party' ? [it] : [s.party[0]!], box: place === 'box' ? [it] : [] }
            })
            // As it is spoken on the tile, or on each picture in it.
            const ways = waysOf(desk.detail('it')!, actionsOf(at(desk, { at: 'it' }), desk))
            const says = ways.map(({ label, offer: { off } }) => [label, off].filter(Boolean).join('. '))
            const told = says.join(' | ')
            for (const text of says) words.add(text)
            const isReady = ways.some(({ state, item }) => !item && (state === 'now' || state === 'join'))
            for (const [i, { way }] of stages.entries()) {
              if (gender && (only.get(i) ?? gender) !== gender) continue
              // A Shedinja comes along when the level is told.
              const needs =
                way.kind === 'level'
                  ? isReady && lv >= way.level && !way.partyType
                    ? []
                    : [`Lv ${way.level}`, ...(way.partyType ? [titleCase(way.partyType)] : [])]
                  : way.kind === 'item' || way.kind === 'hold'
                    ? [itemName(way.item)]
                    : way.kind === 'party'
                      ? [speciesName(way.species)]
                      : way.kind === 'friendship'
                        ? ['friendship']
                        : []
              // One way for each time there is goes on at any time.
              const isAlways = ['day', 'night', 'dusk'].every(t =>
                stages.some(s => 'time' in s.way && s.way.time === t),
              )
              const time =
                'time' in way && way.time && !isAlways && !(isReady && way.kind === 'level')
                  ? [TIME_TEXT[way.time]]
                  : []
              for (const need of [...needs, ...time])
                if (!told.includes(need))
                  missing.push(`${species} ${form} ${gender} Lv ${lv} ${place} ${count}: ${need} in "${told}"`)
            }
          }
  assert.deepEqual([missing.length, missing.slice(0, 5)], [0, []])
  // Nor is one thing told twice in a sentence.
  const twice = [...words].filter(
    text => /(holding a.+|friendship.+|Lv \d+ (?:by|at).+)\1/.test(text) || text.split('holding').length > 2,
  )
  assert.deepEqual(twice, [])
  assert.ok(words.size > 500, `${words.size}`)
})

test('a question that can no longer be asked is none', () => {
  assert.equal(box.question!(at(kanto, { at: 'p2', ask: 'evolve 5 regular' }), kanto), null)
  assert.equal(box.question!(at(kanto, { at: 'gone', ask: 'release' }), kanto), null)
  const one = SCENES.onePokemon.desk!
  assert.equal(box.question!(at(one, { ask: 'release' }), one), null)
  assert.equal(box.question!(at(kanto), kanto), null)
})

test('the Everstone stops one that could evolve and lets it go again', () => {
  const holds = (heldItem?: string) => {
    const desk = withLead({ heldItem: heldItem as string })
    return actionsOf(at(desk, { at: 'p0' }), desk)
  }
  assert.deepEqual(holds().still, { label: 'Stop it evolving', act: { do: 'give', id: 'p0', item: 'everstone' } })
  assert.deepEqual(holds('everstone').still, {
    label: 'Let it evolve',
    act: { do: 'take', id: 'p0', item: 'everstone' },
  })
  assert.equal(holds('everstone').item, undefined, 'taking it is that same press')
  const full = withLead({ heldItem: 'lucky-egg' }, { ...SAVES.kanto, bag: { 'lucky-egg': 999 } })
  const { still, item } = actionsOf(at(full, { at: 'p0' }), full)
  assert.deepEqual([still!.off, item!.off], Array(2).fill("Your Bag can't hold another Lucky Egg (999 already)."))
  const last = withLead({ species: 'charizard' })
  assert.equal(actionsOf(at(last, { at: 'p0' }), last).still, undefined)
  assert.equal(actionsOf(at(kanto), kanto).still, undefined)
  // It holds no stone back, and one that a stone made evolve gives it back.
  assert.equal(actionsOf(at(kanto, { at: 'p2' }), kanto).still, undefined)
  const done = withLead({ species: 'vaporeon', heldItem: 'everstone' })
  assert.deepEqual(actionsOf(at(done, { at: 'p0' }), done).item, {
    label: 'Take Everstone',
    act: { do: 'take', id: 'p0', item: 'everstone' },
  })
})

// ── Looking after one ──

test('a Rare Candy says the level it brings and what comes of it', () => {
  const { candy } = actionsOf(at(kanto, { at: 'p1' }), kanto)
  assert.deepEqual(candy!.choice, { label: 'Use Rare Candy', act: { do: 'candy', id: 'p1', level: 13 } })
  assert.match(candy!.text, /^Becomes Lv 13( and can then evolve into .+)?\. You have 3\. This can't be undone\.$/)
  // The XP of the last level before it evolves.
  const xpAt = (level: number) =>
    Array.from({ length: 900 }, (_, i) => i * 10).find(xp => withLead({ xp }).party[0]!.level === level)!
  const text = (more: Partial<Save>, level = 15) => {
    const desk = change(SAVES.kanto, s => ({
      ...more,
      party: [{ ...s.party[0]!, species: 'charmander', heldItem: undefined as never, xp: xpAt(level) }],
    }))
    return actionsOf(at(desk, { at: 'p0' }), desk).candy!.text
  }
  assert.match(text({}), /^Becomes Lv 16 and can then evolve into Charmeleon\./)
  assert.match(text({ evolution: 'auto' }), /^Becomes Lv 16 and evolves into Charmeleon\./)
  assert.match(text({}, 16), /^Becomes Lv 17\. You have/, 'it can evolve without')
  // A screen reader says it too, and has nothing to say for "???".
  assert.match(text({ dex: {} }), / evolve into one you haven't seen\. /)
  const top = SCENES.allRegions.desk!
  const most = actionsOf(at(top, { at: 'p2' }), top).candy!
  assert.deepEqual([most.choice.off, most.text], ['Already at the top level, 100.', 'Already at the top level, 100.'])
  const none = SCENES.onePokemon.desk!
  assert.equal(actionsOf(at(none), none).candy!.text, 'You have no Rare Candy.')
  assert.equal(actionsOf(at(kanto), kanto).candy, undefined, 'for the party only')
})

test('that a Rare Candy is gone for good is said while it is pointed at or has the keys, and gives way to what came of it', async () => {
  const told = /^Becomes Lv 13.* You have 3\. This can't be undone\.$/
  const it = open(kanto, { at: 'p1' })
  assert.equal(it.line, '')
  it.w.set({ over: 'candy p1' } as Partial<BoxPlace>)
  it.draw()
  assert.match(it.line, told)
  it.w.set({ over: undefined } as Partial<BoxPlace>)
  it.ui.isByKeys = true
  it.ui.go('candy', cx)
  it.draw()
  assert.match(it.line, told)
  it.press('candy')
  it.press('candy')
  assert.deepEqual(it.asked, [{ do: 'candy', id: 'p1', level: 13 }])
  await it.answer(kanto)
  assert.equal(it.line, 'Done.')
})

test('items: taken from both, given in the party, only those that are held', () => {
  const lead = actionsOf(at(kanto, { at: 'p0' }), kanto)
  assert.deepEqual(lead.item, { label: 'Take Lucky Egg', act: { do: 'take', id: 'p0', item: 'lucky-egg' } })
  const pikachu = actionsOf(at(kanto, { at: 'p2', edit: 'item' }), kanto)
  assert.deepEqual(pikachu.item, { label: 'Give item', set: { edit: 'item', name: undefined, alike: undefined } })
  assert.deepEqual(pikachu.gifts, [{ label: 'Lucky Egg, 1 in Bag', act: { do: 'give', id: 'p2', item: 'lucky-egg' } }])
  const boxed = kanto.box.find(m => m.held)!
  assert.match(actionsOf(at(kanto, { at: boxed.id }), kanto).item!.label, /^Take /)
  assert.equal(actionsOf(at(kanto, { at: 'b93' }), kanto).item, undefined)
  const crammed = change(SAVES.kanto, () => ({ bag: { 'lucky-egg': 999 } }))
  const full = actionsOf(at(crammed, { at: 'p0' }), crammed)
  assert.match(full.item!.off!, /can't hold another Lucky Egg/)
  assert.equal(full.release.off, full.item!.off, 'for releasing too')
})

test('a nickname: what is typed is saved, cleared, or refused with its reason', () => {
  const of = (name: string, id = 'p1') => namedBy(at(kanto, { at: id, name }), kanto)
  assert.deepEqual(of(' Bean '), { act: { do: 'name', id: 'p1', name: 'Bean' } })
  assert.equal(of('Biscuit12345').off, undefined)
  assert.match(of('Biscuit123456').off!, /at most 12/)
  assert.match(of('two words').off!, /one word/)
  assert.match(of('123').off!, /needs a letter/)
  for (const typed of ['😀', 'Bólt', 'مرحبا', '\u202eBolt', 'Bo\u200blt', 'Bo\tlt', 'Bo\nlt', '   ', '🇸🇬🇸🇬🇸🇬🇸🇬'])
    for (const id of ['p1', 'p2']) assert.match(of(typed, id).off!, /one word: letters and digits \(A-Z, 0-9\)/, typed)
  assert.deepEqual(of('Ｂｏｌｔ２').act, { do: 'name', id: 'p1', name: 'Bolt2' })
  assert.match(of('mochi').off!, /already called/)
  assert.match(of('Pidgey').off!, /species/)
  assert.match(of('release').off!, /command/)
  assert.deepEqual(of('', 'p2'), { act: { do: 'name', id: 'p2', name: '' } })
  // As it was: nothing to save.
  assert.deepEqual([of(''), of('Volt', 'p2')], [{}, {}])
  assert.deepEqual(namedBy(at(kanto), kanto), {})
  assert.equal(badName('Volt', kanto.party[2]!, kanto), null)
  assert.deepEqual(actionsOf(at(kanto, { at: 'p2' }), kanto).name, {
    label: 'Change nickname',
    set: { name: 'Volt', was: 'Volt', sent: undefined, edit: undefined, alike: undefined },
  })
  assert.equal(actionsOf(at(kanto, { at: 'p1' }), kanto).name.label, 'Give nickname')
})

test('release asks by name, tells what is lost, and names what goes back', () => {
  const ask = (desk: Desk, id: string) => box.question!(at(desk, { at: id, ask: 'release' }), desk)!
  const q = ask(kanto, 'p0')
  assert.deepEqual(
    [q.title, q.keep, q.yes, q.isBad],
    ['Release Charmeleon, Lv\u00a024?', 'Keep', 'Release Charmeleon', true],
  )
  assert.match(q.text, /It goes back to the wild\. This can't be undone\. Its Lucky Egg goes back to your Bag\.$/)
  assert.deepEqual(q.act, { do: 'release', id: 'p0', as: 'charmeleon|regular', name: 'Charmeleon', place: 'party' })
  const eevees = kanto.box.filter(m => m.species === 'eevee').length
  assert.equal(/It is your only Eevee/.test(ask(kanto, 'b93').text), eevees === 1)
  const shiny = kanto.box.find(m => m.isShiny)!
  assert.match(ask(kanto, shiny.id).text, /^It is shiny\. /)
})

test('one from a newer version can be moved, and is not said to be known', () => {
  const desk = SCENES.allRegions.desk!
  const a = actionsOf(at(desk, { at: 'b600' }), desk)
  assert.deepEqual([a.dex, a.grow, a.lacks, a.still], [undefined, [], [], undefined])
  assert.ok(slotsOf(at(desk, { at: 'b600' }), desk)[0]!.choice)
})

// ── The menu ──

for (const [name, desk] of DESKS)
  test(`"${name}": the menu of each has the buttons that work, in the same words, and no two alike`, () => {
    for (const { id } of [...desk.party, ...desk.box.slice(0, 40), ...desk.box.slice(-3)]) {
      const s = at(desk, { at: id })
      const menu = box.menu!(s, desk)
      assert.ok(menu.length)
      assert.ok(menu.every(c => !c.off))
      assert.equal(new Set(labels(menu)).size, menu.length, labels(menu).join())
      for (const c of menu)
        if ('set' in c && c.set.ask)
          assert.ok(box.question!({ ...s, ...c.set }, desk), `${id}: ${c.label} asks nothing`)
    }
    assert.deepEqual(box.menu!(at(desk, { at: '' }), desk), [])
  })

// ── Drawn ──

let clock = 1_000_000
const cx = {
  notify() {},
  timer: { after: (_ms: number, then: (cx: any) => void) => then(cx) },
  stop_propagation() {},
} as any
// The shell in short: the state is held by the real Windows, the parts are the real kit's.
function open(desk: Desk, more: Partial<BoxPlace> = {}, size = [960, 640], tab: 'box' | 'party' = 'box') {
  const view: View<BoxPlace, any> = tab === 'box' ? box : party
  const asked: Act[] = []
  const toasts: string[] = []
  let answer: (a: Answer | null) => void = () => {}
  const other: View<any, any> = { ...box, draw: () => null as any }
  const w = new Windows({ dex: other, box, party, mart: other, region: other } as any, {
    desk: () => desk,
    trouble: () => null,
    act: act => (asked.push(act), new Promise(done => (answer = done))),
    settle: async () => true,
    note() {},
    noted: () => null,
    family: () => [],
    toast: text => void toasts.push(text),
    top: () => ({ offset: 0, height: 400 }),
    focus: () => '',
    changed() {},
    sailed() {},
  })
  const ui = new K.Ui(
    {
      bind_keys() {},
      timer: cx.timer,
      new: () => ({ set_props() {}, release() {} }),
      focus_handle: () => ({ focus() {}, is_focused: () => true, release() {} }),
    } as any,
    size[0]!,
    size[1]!,
  )
  const shelf = new K.Shelf()
  const fields = Object.fromEntries(['q', 'name'].map(key => [key, new K.Field('', text => w.set({ [key]: text }))]))
  w.open({ to: tab })
  w.set(more)
  const texts: string[] = []
  const pictures: string[] = []
  const rows = new Map<string, (e: unknown, cx: unknown) => void>()
  const says = new Map<string, string>()
  const it = {
    pictures,
    /** What a screen reader says of each part. */
    says,
    w,
    ui,
    asked,
    toasts,
    fields,
    texts,
    line: '',
    isPlan: false,
    /** The pictures are not made yet. */
    isMaking: false,
    /** Every element last drawn. */
    tree: [] as any[],
    preview: undefined as string | undefined,
    get s() {
      return w.s as BoxPlace
    },
    async answer(to: Desk, a: Partial<Answer> = {}) {
      desk = to
      answer({ text: 'Done.', isDone: true, ...a })
      await soon()
      it.see(to)
      await soon()
      it.draw()
    },
    see(to: Desk) {
      desk = to
      clock += 600
      // A change is taken in piece by piece.
      do w.tick()
      while (w.isTakingIn)
      it.draw()
    },
    draw() {
      const hands: Hands<BoxPlace> = {
        desk: w.desk!,
        s: it.s,
        ui,
        off: w.offShort,
        set: next => w.set(next),
        act: act => w.act(act),
        go: goal => w.go(goal),
        deal: choice => w.deal(choice),
        isLinked: Boolean(w.own[tab]),
        unlink: () => w.unlink(),
        family: () => [],
        picture: (species, { size, form, isShiny, gender }) => (
          pictures.push([species, form, isShiny, gender, size].join()),
          it.isMaking ? '' : `${species}.svg`
        ),
        back: undefined,
        field: key => fields[key]!,
        line: (rest, preview, isPlan) => {
          Object.assign(it, {
            isPlan: isPlan === true,
            line: w.doing?.told || (preview ?? w.line(isPlan).text ?? rest),
            preview,
          })
          return K.message(ui, { text: it.line })
        },
        list: how =>
          K.list(ui, {
            ...how,
            id: 'list',
            shelf,
            groups: w.groups.map(({ title, keys }) => ({ ...(title ? { title } : {}), items: keys })),
            keyOf: key => key,
            speechOf: key => box.speech!(key, hands.desk),
            face: (key, look) => box.cell!(key, hands, look),
            chosen: it.s.at,
            onChoose: key => w.choose(key),
            onOpen: () => box.enter!(hands),
          }),
      }
      for (const [key, line] of Object.entries(fields))
        if (line.text !== ((it.s as any)[key] ?? '')) line.set((it.s as any)[key] ?? '')
      ui.begin(tab)
      const parts = view.draw(hands)
      texts.length = 0
      rows.clear()
      it.tree = []
      const read = (el: any) => {
        if (el?.of) it.tree.push(el.of)
        if (el?.of?.id && el.of.accessibility_label) says.set(el.of.id[0], el.of.accessibility_label[0])
        if (/^more-\d/.test(el?.of?.id?.[0])) rows.set(el.of.accessibility_label[0], el.of.on_click[0])
        if (typeof el === 'string') texts.push(el)
        else for (const kid of el?.of?.kids ?? el?.kids ?? []) read(kid)
      }
      read(
        K.frame(ui, {
          ...parts,
          money: '',
          onGo() {},
          onShut() {},
          onEscape: () => w.escape(),
          drag: view.drag!(hands),
        }),
      )
      return hands
    },
    /** By a word of the ⋯ menu. */
    more(word: RegExp) {
      if (ui.open !== 'more') it.press('more')
      const row = [...rows].find(([label]) => word.test(label))
      assert.ok(row, `${word} in ${[...rows.keys()]}`)
      clock += 600
      row[1]({}, cx)
      it.draw()
    },
    has: (id: string) => ui.stops.some(stop => stop.id === id),
    press(id: string) {
      clock += 600
      const stop = ui.stops.find(stop => stop.id === id)
      assert.ok(stop?.press, `${id} can be pressed`)
      stop.press(cx)
      it.draw()
    },
    key(key: string, char = '') {
      clock += 600
      const modifiers = { shift: false, control: false, alt: false, platform: false, function: false }
      ui.press({ key, keystroke: key, key_char: char, is_held: false, modifiers } as any, cx)
      it.draw()
    },
    drop(from: Spot, to: Spot) {
      clock += 600
      const dragging = view.drag!(it.draw())
      assert.ok(dragging.picture(from))
      if (!dragging.canDrop(from, to)) return false
      dragging.onDrop(from, to, cx)
      it.draw()
      return true
    },
  }
  it.draw()
  return it
}
const swapped = (d: Desk, out: string, into: string): Desk => {
  const [a, b] = [mon(d, out), mon(d, into)]
  const party = d.party.map(m => (m === a ? { ...b, place: a.place, at: a.at } : m))
  return deskWith(
    d,
    party,
    d.box.map(m => (m === b ? { ...a, place: b.place, at: b.at } : m)),
  )
}
const deskWith = (d: Desk, party: Mon[], boxed: Mon[]): Desk => ({
  ...d,
  rev: d.rev + 1,
  party,
  box: boxed,
  detail: id => {
    const m = [...party, ...boxed].find(m => m.id === id)
    return m ? { ...d.detail(id)!, ...m, off: {} } : null
  },
})
beforeEach(t => void (t as TestContext).mock.method(Date, 'now', () => clock))

for (const [name, desk] of DESKS)
  for (const size of [
    [960, 640],
    [640, 480],
  ])
    test(`"${name}" at ${size[0]}: everyone can be drawn, each part once, and what is off is said`, () => {
      const ids = [...desk.party, ...desk.box.slice(0, 5), ...desk.box.slice(-2)].map(m => m.id)
      for (const at of ids.length ? ids : [''])
        for (const more of [{}, { name: 'a b' }, { edit: 'item' }, { aim: desk.party[0]?.id }] as Partial<BoxPlace>[]) {
          const it = open(desk, { at, ...more }, size)
          const parts = it.ui.stops.map(s => s.id)
          assert.equal(new Set(parts).size, parts.length, parts.join())
          assert.ok(it.has('search') && it.has('sort'))
        }
    })

test('choose, Swap: two presses, the words before it, one act, and the newcomer stays chosen', async () => {
  const it = open(kanto)
  it.w.choose('b7')
  it.draw()
  assert.equal(it.preview, undefined)
  it.w.set({ over: '1 b7' } as Partial<BoxPlace>)
  it.draw()
  assert.match(it.line, new RegExp(`^${mon(kanto, 'b7').name} Lv \\d+ joins\\. Kakuna Lv 12 goes to the box`))
  it.press('swap-p1')
  it.press('swap-p1')
  assert.deepEqual(it.asked, [{ do: 'swap', out: 'p1', in: 'b7' }])
  await it.answer(swapped(kanto, 'p1', 'b7'))
  assert.deepEqual(
    [it.s.at, it.preview, it.line, it.has('swap-p1'), it.has('aim')],
    ['b7', undefined, 'Done.', false, true],
  )
  it.w.choose('b8')
  it.draw()
  assert.equal(it.preview, undefined, 'what was pointed at before is not any more')
  it.w.set({ over: '0 b8' } as Partial<BoxPlace>)
  it.draw()
  assert.doesNotMatch(it.line, /earn no XP/, 'said once')
})

test('by keys alone: search, down, Enter, a card, Enter; the keyboard stays with the newcomer', async () => {
  const it = open(kanto)
  it.ui.go('list', cx)
  it.key('m', 'm')
  it.fields.q!.input.replace('ochi')
  it.draw()
  assert.deepEqual([it.s.q, it.s.at, it.ui.at], ['mochi', 'b93', 'search'])
  it.key('down')
  assert.equal(it.ui.at, 'list')
  it.key('enter')
  assert.deepEqual([it.ui.at, it.asked.length], ['swap-p2', 0], 'the last place, never the lead')
  assert.match(it.line, /^Mochi Lv 14 joins\. Volt/)
  it.key('escape')
  assert.deepEqual([it.ui.at, it.s.q], ['list', 'mochi'], 'one layer back')
  it.key('enter')
  it.key('enter')
  assert.deepEqual(it.asked, [{ do: 'swap', out: 'p2', in: 'b93' }])
  await it.answer(swapped(kanto, 'p2', 'b93'))
  assert.deepEqual([it.s.at, it.ui.at], ['b93', 'b93'])
  it.key('escape')
  assert.equal(it.s.q, '', 'the swap is over: no Escape is spent on it')
})

test('the Swap buttons are not greyed for one who has left the party, as after Undo while picking', () => {
  const looks = (aim?: string) => {
    const find = (el: any): any =>
      el?.of?.id?.[0] === 'swap-p0' ? el.of : (el?.of ?? el)?.kids?.map(find).find(Boolean)
    const { bg, text_color } = find(box.draw(open(kanto, { at: 'b93', ...(aim ? { aim } : {}) }).draw()).side)
    return { bg, text_color }
  }
  assert.notDeepEqual(looks('p0'), looks('p1'))
  assert.deepEqual(looks('b93'), looks())
})

test('Enter joins at once where nobody has to leave', () => {
  const it = open(SCENES.roomInParty.desk!)
  it.ui.go('list', cx)
  it.key('enter')
  assert.deepEqual(it.asked, [{ do: 'move', id: 'b11', to: 'party' }])
})

test("from the party's side: its place is kept, one is picked, and Enter or its Swap finishes it", async () => {
  for (const how of ['enter', 'press']) {
    const it = open(kanto, { at: 'p0' })
    it.press('aim')
    assert.deepEqual([it.s.aim, it.ui.at], ['p0', 'list'])
    assert.ok(it.texts.includes("Pick the one who takes Charmeleon's place"))
    it.w.choose('b93')
    it.draw()
    assert.match(it.line, /^Mochi Lv 14 joins and leads\./, 'said before any press')
    if (how === 'enter') it.key('enter')
    else it.press('swap-p0')
    assert.deepEqual(it.asked, [{ do: 'swap', out: 'p0', in: 'b93' }])
    assert.equal(it.s.aim, undefined)
    if (how === 'enter') {
      await it.answer(swapped(kanto, 'p0', 'b93'))
      // The one who joined has left the list, and the keyboard must not stay there unseen.
      assert.deepEqual([it.s.at, it.ui.at], ['b93', 'b93'])
    }
  }
  const it = open(kanto, { at: 'p0' })
  it.press('aim')
  it.press('noaim')
  assert.equal(it.s.aim, undefined)
  it.press('aim')
  it.press('p1')
  assert.deepEqual(
    [it.s.aim, it.s.at],
    [undefined, 'p1'],
    'another of the party is looked at: nobody is meant any more',
  )
})

test('dragged both ways, into an empty place and to the box; anywhere else nothing', () => {
  const [list, party] = ['list', 'party'].map(zone => (key: string) => ({ zone, key }))
  const of = (from: Spot, to: Spot, desk = kanto) => {
    const it = open(desk)
    return [it.drop(from, to), it.asked[0], it.s.at]
  }
  const swap = { do: 'swap', out: 'p1', in: 'b7' }
  assert.deepEqual(of(list!('b7'), party!('p1')), [true, swap, 'b7'])
  assert.deepEqual(of(party!('p1'), list!('b7')), [true, swap, 'b7'])
  assert.deepEqual(of(party!('p1'), list!('')), [true, { do: 'move', id: 'p1', to: 'box' }, 'p1'])
  assert.deepEqual(of(list!('b7'), list!('b8'))[0], false)
  // Of the three, whichever is held: the one behind is to stand before the other.
  assert.deepEqual(of(party!('p1'), party!('p2')), [true, { do: 'switch', up: 'p2', down: 'p1' }, 'p1'])
  assert.deepEqual(of(party!('p2'), party!('p0')), [true, { do: 'switch', up: 'p2', down: 'p0' }, 'p2'])
  assert.deepEqual(of(party!('p1'), party!('p1'))[0], false)
  const room = SCENES.roomInParty.desk!
  assert.deepEqual(of(list!('b7'), party!('empty 2'), room), [true, { do: 'move', id: 'b7', to: 'party' }, 'b7'])
  const one = SCENES.onePokemon.desk!
  assert.equal(of(party!('p0'), list!(''), one)[0], false, 'the last one stays')
  assert.equal(dropOf('p0', list!(''), kanto, true)!.text, 'Charmeleon Lv 24 goes to the box. Kakuna leads then.')
  assert.equal(dropOf('gone', party!('p0'), kanto, true), null)
  const says = (from: string, to: string) => dropOf(from, party!(to), kanto, true)!.text
  assert.equal(says('p1', 'p2'), 'Kakuna Lv 12 and Volt Lv 19 change places.')
  assert.equal(says('p2', 'p0'), 'Volt Lv 19 and Charmeleon Lv 24 change places. Volt leads then.')
  assert.equal(says('p0', 'p1'), 'Charmeleon Lv 24 and Kakuna Lv 12 change places. Kakuna leads then.')
})

// ── Dragged on the Party page ──

/** The pointer: down on a card, over each of `over` (null: beside them all), and up. Herdr draws in between. */
const drags = (it: ReturnType<typeof open>, from: string, over: (string | null)[], isLetGo = true) => {
  clock += 600
  const all = () => it.draw() && it.tree
  const e = (x: number) => ({
    position: { x, y: 0 },
    pressed_button: 'left',
    local_position: { x: x < 0 ? -1 : 5, y: 5 },
    bounds: { width: 10, height: 10 },
  })
  all()
    .find(of => of.id?.[0] === from)
    ['on_mouse_down:left'][1](e(1), cx)
  for (const on of over) {
    for (const of of all()) of.on_window_mouse_move?.[0]({ ...e(of.id?.[0] === on ? 90 : -90) }, cx)
    it.draw()
  }
  if (isLetGo) it.ui.drop(cx)
  it.draw()
}
const onParty = (desk: Desk, more: Partial<BoxPlace> = {}) => open(desk, more, [960, 640], 'party')
const ordered = (d: Desk, ...ids: string[]) =>
  deskWith(
    d,
    ids.map((id, i) => ({ ...mon(d, id), at: i })),
    d.box,
  )

test('on the Party page one dragged onto another changes places with it, told before and after, and Undo takes it back', async () => {
  const it = onParty(kanto, { at: 'p1' })
  drags(it, 'p2', [null, 'p0'], false)
  assert.equal(it.line, 'Volt Lv 19 and Charmeleon Lv 24 change places. Volt leads then.')
  assert.deepEqual(
    ['p0', 'p1', 'p2'].map(id => it.ui.dragOf('party', id)),
    ['over', 'target', 'lifted'],
  )
  assert.equal(it.isPlan, true, 'no Undo of the change before beside it')
  it.ui.drop(cx)
  assert.equal((it.draw(), it.isPlan), false)
  assert.deepEqual([it.asked, it.s.at], [[{ do: 'switch', up: 'p2', down: 'p0' }], 'p2'])
  const undo: Act = { do: 'switch', up: 'p0', down: 'p2', isUndo: true }
  await it.answer(ordered(kanto, 'p2', 'p1', 'p0'), { undo })
  assert.equal(it.w.line().canUndo, true)
  it.w.takeBack()
  assert.deepEqual(it.asked.at(-1), undo)
})

test('one whose picture is still being made can be dragged too, and the Party asks for it before a drag', () => {
  const it = onParty(kanto)
  it.isMaking = true
  drags(it, 'p2', ['p0'])
  assert.deepEqual(it.asked, [{ do: 'switch', up: 'p2', down: 'p0' }])
  it.pictures.length = 0
  it.draw()
  for (const m of kanto.party)
    assert.ok(it.pictures.some(asked => asked.startsWith(`${m.species},`) && asked.endsWith(`,${it.ui.size.picture}`)))
})

test('let go on itself, beside the cards, on a free place or with nobody else there, a drag does nothing', () => {
  for (const [desk, from, over] of [
    [kanto, 'p0', ['p0']],
    [kanto, 'p0', [null]],
    [kanto, 'p0', ['p1', null]],
    [kanto, 'p0', ['p1', 'p0']],
    [SCENES.roomInParty.desk!, 'p0', ['free-2']],
    [SCENES.onePokemon.desk!, 'p0', ['p0', null]],
  ] as [Desk, string, (string | null)[]][]) {
    const it = onParty(desk)
    drags(it, from, over)
    assert.deepEqual([it.asked, it.ui.drag], [[], null], `${from} over ${over}`)
  }
  // Only the button's click chooses.
  const it = onParty(kanto)
  drags(it, 'p1', [])
  assert.deepEqual(it.asked, [])
})

test('the party changed on another computer in the middle of a drag: only what still stands is done', () => {
  const [mine, other] = [kanto.box[7]!.id, kanto.box[8]!.id]
  for (const [now, wanted] of [
    // Changed already: a second time would take it back. Seen before the button is up, it is another change.
    [ordered(kanto, 'p1', 'p0', 'p2'), [{ do: 'switch', up: 'p0', down: 'p1' }]],
    [ordered(kanto, 'p2', 'p0', 'p1'), [{ do: 'switch', up: 'p1', down: 'p0' }]],
    [swapped(kanto, 'p0', mine), []],
    [swapped(kanto, 'p1', other), []],
  ] as [Desk, Act[]][]) {
    const it = onParty(kanto)
    drags(it, 'p0', ['p1'], false)
    it.see(now)
    it.ui.drop(cx)
    assert.deepEqual(it.asked, wanted)
  }
})

test('one dragged from the box, and put in the party by another computer meanwhile, changes places with nobody', () => {
  const it = open(kanto)
  it.ui.grab({ zone: 'list', key: 'b7' }, { x: 0, y: 0 })
  it.ui.moveDrag({ position: { x: 90, y: 90 }, pressed_button: 'left' } as any, { x: 300, y: 300 }, cx)
  it.ui.hover('party', 'p1', cx)
  assert.ok(it.ui.drag?.isOn)
  it.see(swapped(kanto, 'p0', 'b7'))
  it.ui.drop(cx)
  assert.deepEqual(it.asked, [])
})

test('a drag while a change is slow is made after it, and one that is refused leaves everyone in place', async () => {
  const it = onParty(kanto)
  it.w.act({ do: 'take', id: 'p0' })
  drags(it, 'p0', ['p1'])
  assert.equal(it.asked.length, 1)
  await it.answer(kanto)
  assert.deepEqual(it.asked.slice(1), [{ do: 'switch', up: 'p1', down: 'p0' }])
  const text = 'Nothing was changed: No space left on device'
  await it.answer(kanto, { text, isDone: false })
  assert.deepEqual([it.line, it.w.line().canUndo, it.w.desk!.party.map(m => m.id).join()], [text, false, 'p0,p1,p2'])
})

test('a nickname being typed is saved by the press that begins a drag, and is for the one it was typed for', async () => {
  for (const [name, saved] of [
    ['Bean', [{ do: 'name', id: 'p1', name: 'Bean' }]],
    ['two words', []],
  ] as [string, Act[]][]) {
    const it = onParty(kanto, { at: 'p1', name: '', was: '' })
    it.fields.name!.input.replace(name)
    it.draw()
    // Herdr tells what was pressed beside, too.
    it.tree.find(of => of.id?.[0] === 'naming').on_mouse_down_out[0]({}, cx)
    drags(it, 'p2', ['p0'])
    const change = { do: 'switch', up: 'p2', down: 'p0' }
    if (saved.length) await it.answer(kanto)
    assert.deepEqual(it.asked, [...saved, change])
    assert.deepEqual([it.s.at, it.s.name], ['p2', undefined])
  }
})

type Opened = ReturnType<typeof open>
const enter = (it: Opened) => ((it.fields.name!.input as any).heard.submit({}, cx), it.draw())
const away = (it: Opened) => {
  // Its element is the one told of presses outside it.
  let out: any
  const read = (el: any) => {
    const of = el?.of ?? el
    out ??= of?.on_mouse_down_out?.[0] && of.id?.[0] === 'naming' ? of.on_mouse_down_out[0] : undefined
    for (const kid of of?.kids ?? []) read(kid)
  }
  const hands = it.draw()
  it.ui.begin('box')
  read(box.draw(hands).side)
  clock += 600
  out?.({}, cx)
  it.draw()
}
const typed = (text: string, before = (_: Opened) => {}) => {
  const it = open(kanto, { at: 'p1' })
  before(it)
  it.more(/nickname$/)
  assert.deepEqual([it.s.name, it.ui.at], ['', 'name'])
  it.fields.name!.input.replace(text)
  it.draw()
  // Nobody types as fast as that.
  clock += 600
  return it
}
const named = (name: string) =>
  deskWith(
    kanto,
    kanto.party.map(m => (m.id === 'p1' ? { ...m, name } : m)),
    kanto.box,
  )
test('a nickname: typed, saved by Enter, by its button or by clicking away, and closed once it is saved', async () => {
  const act = { do: 'name', id: 'p1', name: 'Bean' }
  for (const save of [enter, (it: Opened) => it.press('save'), away]) {
    const it = typed('Bean')
    save(it)
    assert.deepEqual([it.asked, it.s.name], [[act], 'Bean'])
    await it.answer(named('Bean'))
    assert.deepEqual([it.s.name, it.ui.at, it.has('name'), it.line], [undefined, 'more', false, 'Done.'])
    // Nothing of it is left: neither for Escape nor for an undo.
    assert.equal(box.escape!(it.s), null)
    it.see(kanto)
    assert.equal(it.has('name'), false)
    it.more(/nickname$/)
    assert.deepEqual([it.s.name, it.has('name')], ['', true])
  }
  let it = typed('two words')
  away(it)
  assert.deepEqual([it.asked, it.s.name], [[], 'two words'])
  assert.ok(it.texts.some(text => /one word/.test(text)))
  it.key('escape')
  assert.deepEqual([it.s.name, it.ui.at, it.asked], [undefined, 'more', []])
  it = typed('')
  away(it)
  assert.deepEqual([it.asked, it.s.name], [[], undefined], 'as it was: nothing is saved')
})

for (const id of ['p1', 'b7'])
  test(`from the menu of ${id}, a nickname can be typed at once, in sight, over the old one, and not into the search`, () => {
    const it = open(kanto, { at: id }, [640, 480])
    const pick = (label: RegExp) => {
      clock += 600
      it.w.deal(it.w.choices().find(c => label.test(c.label))!).onPress(cx)
      it.draw()
    }
    pick(/nickname$/)
    assert.equal(it.ui.at, 'name')
    assert.equal((it.ui.sideScroll as any).to, id === 'p1' ? 2 : 1)
    it.key('b', 'b')
    assert.deepEqual([it.s.q, it.ui.at], ['', 'name'])
    it.key('escape')
    assert.deepEqual([it.s.name, it.ui.at], [undefined, id === 'p1' ? 'more' : 'nick'])
    if (id !== 'p1') return
    for (const at of ['gift-lucky-egg', 'tohold', 'noitem']) {
      ;(it.ui.sideScroll as any).to = 0
      pick(/^Give item$/)
      assert.deepEqual([it.ui.at, (it.ui.sideScroll as any).to], ['gift-lucky-egg', 2])
      it.ui.go(at, cx)
      it.key('escape')
      assert.deepEqual([it.s.edit, it.ui.at], [undefined, 'item'], at)
    }
  })

test('what the Mart is opened at for one that is to hold something can be held', () => {
  const it = open(kanto, { at: 'p1' })
  it.press('item')
  const went: Goal[] = []
  it.w.go = goal => void went.push(goal)
  it.press('tohold')
  const [{ to, at: id } = {}] = went as { to?: string; at?: string }[]
  const item = itemById(id!)
  assert.deepEqual([to, item?.kind, isForSale(item)], ['mart', 'hold', true], id)
})

test('arrows go between the three Swap buttons, which are one stop of the Tab key: never the lead first', () => {
  const it = open(kanto, { at: 'b7' })
  for (let n = 0; !it.ui.at.startsWith('swap-'); n++) (assert.ok(n < 40), it.key('tab'), it.ui.step(1, cx), it.draw())
  assert.equal(it.ui.at, 'swap-p2')
  it.key('left')
  assert.equal(it.ui.at, 'swap-p1')
  assert.match(it.preview!, /Kakuna Lv 12 goes to the box/)
  it.key('left')
  it.key('left')
  assert.equal(it.ui.at, 'swap-p0')
  it.key('right')
  it.ui.step(1, cx)
  assert.doesNotMatch(it.ui.at, /^swap-/)
})

test('nothing of the party that leads to a change is on while the party is away', () => {
  const it = open(kanto, { at: 'p1' })
  it.w.trouble = { text: 'Waiting for the party.' } as any
  it.draw()
  for (const id of ['aim', 'lead', 'tobox', 'item', 'candy', 'grow-15-regular']) {
    assert.match(it.says.get(id)!, /\. Changes are off for now\.$/, id)
    it.press(id)
  }
  for (const word of [/nickname/, /^Release/, /evolving/]) it.more(word)
  assert.deepEqual(
    [it.s.aim, it.s.edit, it.s.name, it.s.ask, it.asked],
    [undefined, undefined, undefined, undefined, []],
  )
})

test('a nickname waits for the change before it, and is still there when the game refuses it', async () => {
  const it = typed('Bean', it => it.w.act({ do: 'take', id: 'p0' }))
  enter(it)
  assert.deepEqual([it.asked.length, it.s.name], [1, 'Bean'])
  await it.answer(kanto)
  assert.deepEqual([it.asked[1], it.s.name], [{ do: 'name', id: 'p1', name: 'Bean' }, 'Bean'])
  await it.answer(kanto, { text: 'Not saved: the disk is full.', isDone: false })
  assert.deepEqual([it.s.name, it.has('name'), it.line], ['Bean', true, 'Not saved: the disk is full.'])
  enter(it)
  assert.deepEqual([it.asked.length, it.s.name], [3, 'Bean'])
  await it.answer(kanto, { text: 'Not saved: the disk is full.', isDone: false })
  // It holds nobody.
  it.w.choose('b7')
  it.draw()
  assert.deepEqual([it.asked.length, it.s.name], [3, undefined])
})

// Whatever leads away from a name being typed.
const WAYS: Record<string, (it: Opened) => unknown> = {
  'a card of the list': it => (away(it), it.w.choose('b7')),
  'a card of the party': it => (away(it), it.press('p2')),
  'a card by the keys': it => it.w.choose('b7'),
  'the rail': it => it.w.show('mart'),
  'a link': it => it.w.go({ to: 'dex', at: '1' }),
  'the way back': it => it.w.back(),
  'the filter of a link taken off': it => it.w.unlink(),
  'a word of the strip': it => it.w.open({ to: 'box', at: 'b7' }),
  closing: it => it.w.close(),
}
for (const [way, go] of Object.entries(WAYS))
  test(`a nickname still being typed is saved, once, by ${way}, and one that is no good is told`, async () => {
    const act = { do: 'name', id: 'p1', name: 'Bean' }
    const linked = (it: Opened) => {
      it.w.go({ to: 'box', species: 'kakuna', at: 'p1' })
      it.draw()
    }
    let it = typed('Bean', linked)
    go(it)
    assert.deepEqual(it.asked, [act])
    assert.equal((it.w.states.box as BoxPlace).name, undefined)
    it = typed('two words', linked)
    go(it)
    assert.deepEqual(it.asked, [])
    const told = it.w.isOpen ? it.w.line().text : it.toasts.at(-1)
    assert.match(told!, /^The nickname wasn't saved\. A nickname is one word/)
    it = typed('Bean', linked)
    enter(it)
    go(it)
    assert.deepEqual(it.asked, [act], 'already on its way')
    it = typed('Bean', linked)
    it.w.trouble = { text: 'Waiting for the party.' } as any
    go(it)
    assert.deepEqual(it.asked, [])
    assert.match((it.w.isOpen ? it.w.line().text : it.toasts.at(-1))!, /^The nickname wasn't saved\. Waiting for/)
    it = typed('Bean', linked)
    it.key('escape')
    go(it)
    assert.deepEqual(it.asked, [], 'taken back')
    assert.ok(it.toasts.length === 0 && !it.w.line().text)
  })

// Such as by another computer, or by a change of one's own that was late.
test('a field for a nickname that nobody typed in changes nothing, though the name came or changed meanwhile', async () => {
  for (const [way, go] of Object.entries({ ...WAYS, 'the Enter key': enter })) {
    const it = typed('')
    it.see(named('Bean'))
    go(it)
    assert.deepEqual(it.asked, [], way)
  }
  // Typed back to what it was while the other is being saved: that is typed.
  const it = typed('Bean')
  enter(it)
  it.fields.name!.input.set_selected_range({ start: 0, end: 4 })
  it.fields.name!.input.replace('')
  it.draw()
  it.see(named('Bean'))
  it.w.show('mart')
  await it.answer(named('Bean'))
  assert.deepEqual(it.asked.at(-1), { do: 'name', id: 'p1', name: '' })
})

test('a nickname that could not be saved as a link was followed is there again on the way back', () => {
  for (const [name, isAway] of [
    ['two words', false],
    ['Bean', true],
  ] as const) {
    const it = typed(name)
    if (isAway) it.w.trouble = { text: 'Waiting for the party.' } as any
    it.w.go({ to: 'dex', at: '1' })
    assert.deepEqual(it.asked, [])
    it.w.back()
    it.draw()
    assert.deepEqual([it.s.at, it.s.name, it.has('name')], ['p1', name, true])
  }
  const it = typed('Bean')
  it.w.go({ to: 'dex', at: '1' })
  it.w.back()
  assert.deepEqual([it.asked, it.s.name], [[{ do: 'name', id: 'p1', name: 'Bean' }], undefined])
})

test('a search that hides the one whose name is typed saves it too; one that shows it leaves the name open', () => {
  const it = open(kanto, { at: 'b7' })
  it.press('nick')
  it.fields.name!.input.replace('Bean')
  it.draw()
  it.w.set({ q: mon(kanto, 'b7').name } as Partial<BoxPlace>)
  assert.deepEqual([it.asked, it.s.name], [[], 'Bean'])
  it.w.set({ q: 'mochi' } as Partial<BoxPlace>)
  assert.deepEqual([it.asked, it.s.name, it.s.at], [[{ do: 'name', id: 'b7', name: 'Bean' }], undefined, 'b93'])
})

test('what is pressed or dropped while a name is typed is done too, right after the name is saved', async () => {
  const name = { do: 'name', id: 'p1', name: 'Bean' }
  let it = typed('Bean')
  away(it)
  it.press('lead')
  assert.deepEqual(it.asked, [name])
  await it.answer(named('Bean'))
  assert.deepEqual(it.asked.slice(1), [{ do: 'move', id: 'p1', to: 'party', at: 0 }])
  it = typed('Bean')
  away(it)
  assert.ok(it.drop({ zone: 'list', key: 'b7' }, { zone: 'party', key: 'p2' }))
  assert.deepEqual([it.asked, it.s.at], [[name], 'b7'])
  await it.answer(named('Bean'))
  assert.deepEqual(it.asked.slice(1), [{ do: 'swap', out: 'p2', in: 'b7' }])
})

test('the hint under the nickname tells the whole rule, also of the signs that may be in it', () => {
  const it = open(kanto, { at: 'b7' })
  it.press('nick')
  it.draw()
  assert.ok(it.has('name'))
  assert.ok(it.texts.includes(`One word: up to 12 of A-Z, 0-9, . and '. Empty means ${mon(kanto, 'b7').kind}.`))
})

test('released elsewhere while its name is typed, the name goes with it, and that is said', () => {
  const it = open(kanto, { at: 'b7' })
  it.press('nick')
  it.fields.name!.input.replace('Bean')
  it.draw()
  const { name } = mon(kanto, 'b7')
  it.see(
    deskWith(
      kanto,
      kanto.party,
      kanto.box.filter(m => m.id !== 'b7'),
    ),
  )
  assert.deepEqual([it.asked, it.s.name, it.has('name')], [[], undefined, false])
  assert.equal(it.w.line().text, `${name} is no longer here, so the nickname wasn't saved.`)
})

test('a name is checked once, however often it is drawn, and again for another one or another save', () => {
  let looks = 0
  const desk = () =>
    Object.defineProperty({ ...kanto }, 'box', { get: () => (looks++, kanto.box), enumerable: true }) as Desk
  const one = desk()
  const m = kanto.party[1]!
  const taken = 'Another of your Pokémon is already called Volt.'
  for (const [name, of, d, why, most] of [
    ['Bean', m, one, null, 1],
    ['Bean', m, one, null, 1],
    ['Volt', m, one, taken, 2],
    ['Volt', kanto.party[2]!, one, null, 3],
    ['Volt', kanto.party[2]!, desk(), null, 4],
  ] as const)
    assert.deepEqual([badName(name, of, d), looks], [why, most])
})

test('Enter twice at once opens the field for a nickname once, and once closes it', async () => {
  const it = open(kanto, { at: 'b7' })
  it.ui.go('nick', cx)
  it.key('enter')
  clock += 150
  enter(it)
  assert.deepEqual([it.s.name, it.ui.at], ['', 'name'])
  it.fields.name!.input.replace('Bean')
  it.draw()
  clock += 600
  const at = clock
  enter(it)
  const { box: all, ...rest } = SAVES.kanto
  await it.answer(deskFor({ ...rest, box: all!.map(m => (m.id === 'b7' ? { ...m, nickname: 'Bean' } : m)) }))
  assert.deepEqual([it.s.name, it.ui.at], [undefined, 'nick'])
  // The key itself waits for 600.
  clock = at + 150 - 600
  it.key('enter')
  assert.deepEqual([it.s.name, it.asked.length], [undefined, 1])
})

test('Enter right after the last letter saves that letter too', () => {
  const it = typed('Bea')
  it.fields.name!.input.replace('n')
  enter(it)
  assert.deepEqual(it.asked, [{ do: 'name', id: 'p1', name: 'Bean' }])
})

test('asked for while another change is being saved, a swap by Enter or by a drag is made after it', async () => {
  for (const isSeen of [false, true])
    for (const go of [
      (it: Opened) => box.enter!(it.draw()),
      (it: Opened) => it.drop({ zone: 'list', key: 'b7' }, { zone: 'party', key: 'p2' }),
    ]) {
      const it = open(kanto, { at: 'b7', aim: 'p2' })
      it.w.act({ do: 'take', id: 'p0' })
      if (isSeen) it.see(kanto)
      go(it)
      assert.deepEqual([it.s.aim, it.s.at, it.asked.length], [undefined, 'b7', 1])
      await it.answer(kanto)
      assert.deepEqual(it.asked.slice(1), [{ do: 'swap', out: 'p2', in: 'b7' }])
    }
})

test('an open question about an evolution stays while that can be done, and is taken back, with a word, once it cannot', () => {
  const at = (save: Save, phase: 'day' | 'night') =>
    deskOf({ save, cash: 0, now: { landscape: 'lake', phase }, isFullMoon: false })
  const lead = (more: Partial<Member>, save = SAVES.kanto): Save => ({
    ...save,
    party: [{ ...save.party[0]!, heldItem: undefined as never, ...more }, ...save.party.slice(1)],
  })
  const friend = lead({ species: 'eevee', nickname: 'Bee', togetherMs: 1e9 })
  const stone = lead({ species: 'pikachu', nickname: 'Pip' })
  const young = lead({ species: 'charmander', nickname: 'Cha', xp: 1e4 })
  const cases: [string, Save, Save, 'day' | 'night', boolean][] = [
    ['night fell', friend, friend, 'night', false],
    ['the stone is used up', stone, { ...stone, bag: { ...stone.bag, 'thunder-stone': 0 } }, 'day', false],
    ['it holds an Everstone', young, lead({ ...young.party[0]!, heldItem: 'everstone' }), 'day', false],
    ['it went to the box', young, { ...young, party: young.party.slice(1), box: [young.party[0]!] }, 'day', false],
    ['it grew', young, lead({ ...young.party[0]!, xp: 12_000 }), 'day', true],
    ['nothing', friend, friend, 'day', true],
  ]
  for (const [name, before, after, phase, stays] of cases) {
    const it = open(at(before, 'day'), { at: 'p0' })
    if (it.has('ways')) it.press('ways')
    it.press(it.ui.stops.find(stop => /^grow-(5|26|196)-/.test(stop.id))!.id)
    const asked = it.w.question()!
    assert.ok(asked, name)
    it.see(at(after, phase))
    assert.deepEqual(it.w.question(), stays ? asked : null, name)
    assert.equal(it.line, stays ? '' : 'It has changed since: look again.', name)
    it.w.yes()
    assert.deepEqual(it.asked, stays ? [asked.act] : [], name)
  }
})

test('an item is given from what is in the bag, and the keyboard is back at its button', () => {
  const it = open(kanto, { at: 'p2' })
  it.press('item')
  it.press('gift-lucky-egg')
  assert.deepEqual([it.asked, it.s.edit, it.ui.at], [[{ do: 'give', id: 'p2', item: 'lucky-egg' }], undefined, 'item'])
})

test('what is open for one that has no more use for it closes: Escape goes on, and the keyboard is where it was', async () => {
  const whole = (species: string, isIn = true) => {
    const it = inParty('it', species, 30)
    return change(SAVES.kanto, ({ party: [lead] }) =>
      isIn ? { party: [lead!, it], box: [] } : { party: [lead!], box: [it] },
    )
  }
  for (const [tile, after] of [
    ['ways', whole('espeon')],
    ['item', whole('eevee', false)],
  ] as const) {
    const it = open(whole('eevee'), { at: 'it' })
    it.press(tile)
    assert.ok(it.s.edit, tile)
    it.see(after)
    await Promise.resolve()
    it.draw()
    assert.deepEqual([it.s.edit, box.escape!(it.s)], [undefined, null], tile)
    assert.doesNotMatch(it.ui.at, /^(grow|gift)-/, tile)
  }
})

test('one of many of a kind is compared with the highest dozen, itself among them', () => {
  const many = change(SAVES.kanto, s => ({
    box: Array.from({ length: 30 }, (_, i) => ({ ...s.box![0]!, id: `z${i}`, species: 'zubat', xp: i * 400 })),
  }))
  const it = open(many, { at: 'z0' })
  assert.ok(it.has('candy') === false && it.has('nick') && !it.has('twin-z0'), 'only when asked for')
  it.press('alike')
  assert.equal(it.ui.at, 'twin-z0')
  const twins = it.ui.stops.filter(s => /^twin-/.test(s.id)).map(s => s.id)
  assert.deepEqual([twins.length, twins.at(-1), it.has('twins')], [12, 'twin-z0', true])
  it.press('twin-z29')
  assert.deepEqual([it.s.at, it.has('twin-z29')], ['z29', true], 'the next one is looked at beside them')
  it.key('escape')
  assert.deepEqual([it.has('twin-z29'), it.has('nick'), it.ui.at], [false, true, 'alike'])
  it.press('alike')
  it.w.choose('p1')
  it.draw()
  assert.ok(!it.has('noalike') && it.has('candy'), 'nor with one of another kind')
})

test('a nickname, or what there is to give, asked for from the menu while those of a kind are compared opens in their place', () => {
  const many = change(SAVES.kanto, s => ({
    party: [{ ...s.box![0]!, id: 'p0', species: 'zubat', heldItem: undefined }],
    box: [{ ...s.box![0]!, id: 'z0', species: 'zubat' }],
  }))
  for (const [word, part] of [
    [/nickname$/, 'name'],
    [/^Give item$/, 'noitem'],
  ] as const) {
    const it = open(many, { at: 'p0' })
    it.press('alike')
    assert.ok(it.has('noalike'))
    clock += 600
    it.w.deal(it.w.choices().find(c => word.test(c.label))!).onPress(cx)
    it.draw()
    assert.ok(it.has(part) && !it.has('noalike'), `${word}: ${it.ui.stops.map(s => s.id)}`)
    it.key('escape')
    assert.ok(!it.has(part) && !it.has('noalike'))
  }
})

test('the comparison closes by its own cross, and by one Escape, and what was open before it is there again', () => {
  const it = open(
    change(SAVES.kanto, s => ({ party: [s.party![0]!, { ...s.party![0]!, id: 'p1' }] })),
    { at: 'p1' },
  )
  it.press('alike')
  it.press('noalike')
  assert.deepEqual([it.has('noalike'), it.ui.at], [false, 'alike'])
  for (const more of [{ edit: 'item' }, { name: 'two words' }] as const) {
    it.w.set(more)
    it.draw()
    it.press('alike')
    assert.ok(it.has('noalike'))
    it.key('escape')
    assert.deepEqual([it.has('noalike'), it.ui.at], [false, 'edit' in more ? 'gift-lucky-egg' : 'name'])
    it.key('escape')
    assert.equal(box.escape!(it.s), null)
  }
})

test('where each of a kind is, is said where they are compared', () => {
  const twins = change(SAVES.kanto, s => ({ party: [s.party[0]!, s.party[1]!, { ...s.party[1]!, id: 'p2' }] }))
  const it = open(twins, { at: 'p2' })
  it.press('alike')
  for (const n of [2, 3]) assert.equal(it.texts.filter(text => text === `Party, no.\u00a0${n}`).length, 1)
})

test('while one is looked for to swap with, what was done to another is told all the same', async () => {
  const it = open(kanto, { at: 'b7', aim: 'p2' })
  const tells = (key: string) =>
    assert.match(it.line, new RegExp(`^${mon(kanto, key).name} Lv \\d+ joins\\. Volt Lv 19 goes to the box`))
  tells('b7')
  it.more(/^Release/)
  it.w.yes()
  const now = { ...kanto, rev: kanto.rev + 1, box: kanto.box.filter(m => m.id !== 'b7') }
  await it.answer(now, { text: 'Bye bye!', undo: { do: 'lead', id: 'p1' } })
  assert.deepEqual([it.s.aim, it.line], ['p2', 'Bye bye!'])
  // Once that is no news, the swap's words again, and no Undo beside them: it would take back the change before.
  it.w.choose('b9')
  clock += 10_000
  it.see(now)
  tells('b9')
  assert.equal(it.w.line(true).canUndo, false)
  // It is back with its own words once nobody is looked for, and after the swap it is the swap's.
  it.w.escape()
  it.draw()
  assert.deepEqual([it.s.aim, it.line, it.w.line().canUndo], [undefined, 'Bye bye!', true])
  it.w.set({ aim: 'p2' })
  it.draw()
  tells('b9')
  it.press('swap-p2')
  const undo: Act = { do: 'swap', out: 'b9', in: 'p2' }
  await it.answer(swapped(now, 'p2', 'b9'), { text: 'It joined!', undo })
  assert.deepEqual([it.s.aim, it.line, it.w.line().canUndo, it.w.undo?.act], [undefined, 'It joined!', true, undo])
})

test('whose place somebody was to take has left the party on another computer: nobody is picked for it, and Undo is back', async () => {
  for (const [name, desk] of DESKS)
    for (const { id } of desk.box.length > 2 ? desk.party : []) {
      const [chosen, joiner] = [desk.box[0]!.id, desk.box[1]!.id]
      const without = desk.party.filter(m => m.id !== id)
      const ways: Record<string, Desk> = {
        swapped: swapped(desk, id, joiner),
        released: deskWith(desk, without, desk.box),
        'the box emptied': deskWith(desk, desk.party, []),
      }
      for (const [way, now] of Object.entries(ways)) {
        const it = open(desk, { at: chosen })
        it.w.act({ do: 'move', id: 'x', to: 'box' })
        await it.answer(desk, { text: 'It went.', undo: { do: 'move', id: chosen, to: 'party' } })
        it.w.set({ aim: id } as Partial<BoxPlace>)
        it.see(now)
        await soon()
        clock += 10_000
        it.see(now)
        const what = `${name}, ${id}: ${way}`
        assert.equal(it.s.aim, undefined, what)
        assert.ok(!it.has('noaim'), what)
        // Undo goes with the one it would bring back.
        const isLeft = now.box.length > 0
        assert.deepEqual([it.line, it.w.line(it.isPlan).canUndo], isLeft ? ['It went.', true] : ['', false], what)
      }
    }
})

test('a choice of a menu that another computer has made impossible says so, and asks nothing later', async () => {
  let count = 0
  for (const [name, desk] of DESKS)
    for (const tab of ['box', 'party'] as const)
      for (const m of desk.party) {
        const it = open(desk, { at: m.id }, [960, 640], tab)
        // As a right click made it, before the change.
        const asking = it.w.choices().filter(c => 'set' in c && c.set.ask)
        // Alone in the party, and with nothing left to evolve by.
        const alone = deskWith(desk, [{ ...m, at: 0 }], desk.box)
        const now: Desk = {
          ...alone,
          detail: id => {
            const all = alone.detail(id)
            return all && { ...all, growth: [], off: { release: 'Your party needs at least one.' } }
          },
        }
        it.see(now)
        clock += 20_000
        it.see(now)
        for (const c of asking) {
          const what = `${name}, ${tab}, ${m.id}: ${c.label}`
          it.w.deal(c).onPress(cx)
          it.draw()
          assert.deepEqual([it.w.question(), it.s.ask], [null, undefined], what)
          assert.deepEqual(
            it.w.line(),
            { text: 'It has changed since: look again.', isBad: true, canUndo: false },
            what,
          )
          it.see({ ...desk, rev: now.rev + 1 })
          assert.equal(it.w.question(), null, `${what}: nor once it is as it was`)
          it.see(now)
          count++
        }
      }
  assert.ok(count > 20, `${count}`)
})

test('the first partner is picked, then chosen by its name', () => {
  const it = open(SCENES.newPlayer.desk!)
  it.press('partner')
  assert.deepEqual(it.asked, [])
  it.press('partner-squirtle')
  assert.ok(it.texts.includes('Choose Squirtle…'))
  it.press('partner')
  assert.deepEqual([it.asked, it.w.question()?.title], [[], 'Choose Squirtle?'])
  it.w.set({ ask: undefined })
  it.draw()
  assert.ok(it.texts.includes('Choose Squirtle…'), 'after No it is still picked')
  it.press('partner')
  it.w.yes()
  assert.deepEqual(it.asked, [{ do: 'partner', region: 'kanto', species: 'squirtle' }])
})

test('while there is no list the search has the keyboard, and gives it to one that comes, unless the person typed', () => {
  for (const isTyped of [false, true]) {
    const it = open(kanto, { q: 'zzz' })
    assert.deepEqual([it.has('list'), it.ui.at], [false, 'search'])
    if (isTyped) it.ui.heard('typed')
    it.w.set({ q: '' })
    it.draw()
    assert.deepEqual([it.has('list'), it.ui.at], [true, isTyped ? 'search' : 'list'])
  }
})

test('found nothing: one press shows all again', () => {
  const it = open(kanto, { q: 'zzz', only: 'shiny' })
  it.press('empty')
  assert.deepEqual([it.s.q, it.s.only, keys(it.s, kanto).length], ['', '', 94])
})

test('who is given away is picked from some: a search that found only the party goes', () => {
  const it = open(kanto, { q: 'volt', at: 'p2' })
  assert.equal(keys({ ...it.s, aim: 'p2' }, kanto).length, 0)
  it.press('aim')
  assert.deepEqual([it.s.aim, it.s.q, keys(it.s, kanto).length], ['p2', '', 94])
  const some = open(kanto, { q: 'mochi', at: 'p2' })
  some.press('aim')
  assert.deepEqual([some.s.aim, some.s.q], ['p2', 'mochi'], 'one that finds some stays')
})

test('each picture is of its own form, shiny or not, and drags along', () => {
  const m = kanto.box.find(m => m.isShiny)!
  const it = open(kanto, { at: m.id })
  assert.ok(it.pictures.includes([m.species, m.form, true, m.gender, 208].join()))
  const drag = box.drag!(it.draw())
  assert.equal(drag.picture({ zone: 'list', key: m.id }), `${m.species}.svg`)
})

test('a female one is drawn as female: in the list, in the party, large, and while dragged', () => {
  const [her, him] = [mon(kanto, 'b7'), mon(kanto, 'p1')]
  const as = (m: Mon) => ({ ...m, species: 'pyroar', gender: 'female' as const })
  const it = open(deskWith(kanto, [as(him)], [as(her)]), { at: 'b7' })
  it.pictures.length = 0
  box.drag!(it.draw()).picture({ zone: 'list', key: 'b7' })
  assert.ok(it.pictures.length >= 4)
  for (const asked of it.pictures) assert.match(asked, /^pyroar,.*,female,\d+$/)
})

test('release: renamed or moved by another computer while it is asked, it is refused by what was shown, and says why', async () => {
  const was = mon(kanto, 'b7')
  for (const change of [{ name: 'Rex' }, { place: 'party' as const }, { species: 'jynx' }]) {
    const it = open(kanto, { at: 'b7' })
    it.more(/^Release/)
    assert.ok(it.w.question())
    const now = deskWith(
      kanto,
      kanto.party,
      kanto.box.map(m => (m === was ? { ...m, ...change } : m)),
    )
    it.see(now)
    assert.equal(it.w.question()!.title, `Release ${was.name}, Lv\u00a0${was.level}?`)
    it.w.yes()
    assert.deepEqual(it.asked, [
      { do: 'release', id: 'b7', as: `${was.species}|${was.form}`, name: was.name, place: 'box' },
    ])
    const text = `${was.name} has changed since. Look again.`
    await it.answer(now, { text, isDone: false })
    assert.deepEqual([it.w.question(), it.line, it.s.at], [null, text, 'b7'])
  }
})

test('the first partner is shown once it has joined, and can be used at once', async () => {
  const it = open(SCENES.newPlayer.desk!)
  it.press('partner-squirtle')
  it.press('partner')
  it.w.yes()
  const now = SCENES.onePokemon.desk!
  await it.answer(now)
  assert.ok(!it.texts.includes('Pick a Pokémon'))
  it.more(/nickname$/)
  assert.equal(it.s.at, now.party[0]!.id)
})
