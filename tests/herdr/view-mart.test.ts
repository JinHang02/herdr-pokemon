// The Mart: what it says of every item in every sample save, that only what is shown can be bought, and never more than
// the purse and the Bag allow.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import { BALLS } from '../../src/game/catch'
import type { Moment } from '../../src/game/catch'
import type { Act, Answer, Desk } from '../../src/game/desk'
import { deskOf } from '../../src/game/desk-read'
import { FREE_BALL } from '../../src/game/items'
import { SPECIES } from '../../src/game/species-data'
import { speciesName } from '../../src/game/save'
import type { MartPlace } from '../../src/herdr/view-mart'
import { Windows } from '../../src/herdr/window'
import type { Place, View } from '../../src/herdr/window'
import { boxed, deskFor, inParty, SAVES, SCENES } from '../desk-sample'
import { boxOf } from './box-of'
import { drawn, WINDOWS } from './stand-in'

const { itemFace, wareColumns, widthOf } = await import('../../src/herdr/kit')
const { EARN, goodsOf, mart, rowOf, SHELVES, step, toShelf, wareOf, yen } = await import('../../src/herdr/view-mart')

const DESKS = Object.entries(SCENES).flatMap(([name, { desk }]) => (desk ? [[name, desk] as const] : []))
const on = (desk: Desk, id: string, more: Partial<MartPlace> = {}): MartPlace => ({
  ...mart.arrive(mart.start(desk), { to: 'mart', at: id }, desk),
  ...more,
})
const ware = (desk: Desk, id: string, more: Partial<MartPlace> = {}, off: string | null = null) =>
  wareOf(on(desk, id, more), desk, off)!
const kanto = SCENES.kanto.desk!
const sinnoh = SCENES.sinnoh.desk!
const all = SCENES.allRegions.desk!
const old = SCENES.undecided.desk!
const labels = (list: { label: string }[]) => list.map(c => c.label)
/** What a choice does, without whose picture it has. */
const bare = ({ mon: _, short: __, says: ___, ...c }: Record<string, any>) => c
const SEEN = Object.fromEntries(Object.keys(SPECIES).map(name => [name, { seen: 1, caught: 0, firstSeen: 1 }]))
/** The Kanto save with others in it, and every species seen. */
const having = (more: Partial<typeof SAVES.kanto>) => deskFor({ ...SAVES.kanto, dex: SEEN, ...more })

for (const [name, desk] of DESKS)
  test(`${name}: every item is on a shelf, says what it does, and can be bought as often as the purse and the Bag allow`, () => {
    const onShelves = SHELVES.flatMap(tab => mart.list({ ...mart.start(desk), tab }, desk)[0]!.keys)
    assert.deepEqual(onShelves.sort(), [FREE_BALL, ...desk.shelf().map(i => i.id)].sort())
    for (const i of desk.shelf()) {
      const it = ware(desk, i.id, { count: 5000 })
      const isForSale = !i.ticket || (i.ticket.state === 'buyable' && !desk.isUndecided)
      assert.equal('act' in it.main, isForSale, i.id)
      // Of a ball there is nobody of yours to speak of.
      if (!i.ticket) assert.equal(it.works.choices.length + it.works.notes.length > 0, i.kind !== 'ball', i.id)
      if (!isForSale) {
        assert.ok(it.state && it.why === undefined && it.count === 0 && 'go' in it.main, i.id)
        continue
      }
      assert.ok(it.why, i.id)
      assert.equal(it.main.off, i.off, i.id)
      assert.equal(it.count, Math.max(1, i.most), i.id)
      if (!i.off) {
        assert.ok(it.count * i.price <= desk.money && i.owned + it.count <= 999, i.id)
        assert.deepEqual(it.main, {
          label: `Buy for ₽${String(it.count * i.price).replace(/\B(?=(\d{3})+$)/g, ',')}`,
          act: { do: 'buy', id: i.id, qty: it.count },
        })
      }
    }
  })

test('the Bag is written as in the messages, on the shelf and on the page', () => {
  const full = deskFor({ ...SAVES.kanto, bag: { 'fire-stone': 999, 'lucky-egg': 1 } })
  for (const id of ['fire-stone', 'lucky-egg', 'water-stone']) {
    const { texts } = drawn(mart, full, on(full, id))
    const told = texts.filter(text => /\bbag\b/i.test(text))
    assert.ok(told.length >= 1, id)
    assert.deepEqual(
      told.filter(text => !/\bBag\b/.test(text)),
      [],
      id,
    )
  }
})

test('nothing tells the name of a species that was not seen', () => {
  for (const [name, desk] of DESKS) {
    const unseen = Object.keys(SPECIES).filter((_, i) => desk.page(i + 1)?.state === 'unseen')
    if (!unseen.length) continue
    const secret = new RegExp(`(?<![\\w-])(?:${unseen.map(speciesName).join('|')})(?![\\w-])`, 'g')
    const told = desk
      .shelf()
      .map(({ id }) => {
        const { item: _, ...rest } = ware(desk, id)
        return JSON.stringify([
          rest,
          rowOf(
            desk.shelf().find(i => i.id === id)!,
            desk,
          ),
        ])
      })
      .join()
    assert.deepEqual(
      [...told.matchAll(secret)].map(m => m[0]),
      [],
      name,
    )
  }
})

test('the number stops where the money does, both ways, and holds for its own item only', () => {
  // ₽18,000 buys six at ₽3,000.
  let s = on(kanto, 'fire-stone')
  const press = (by: 1 | -1) => (s = { ...s, ...step(wareOf(s, kanto)!, by) })
  press(-1)
  assert.equal(wareOf(s, kanto)!.count, 1)
  for (let i = 0; i < 9; i++) press(1)
  const it = wareOf(s, kanto)!
  assert.deepEqual([it.count, it.main.label, it.why], [6, 'Buy for ₽18,000', '₽0 left'])
  assert.equal(wareOf(mart.choose(s, 'water-stone'), kanto)!.count, 1)
  const richer = deskFor({ ...SAVES.kanto, bag: { ...SAVES.kanto.bag, 'fire-stone': 998 } })
  assert.equal(ware(richer, 'fire-stone', { count: 6, had: 998 }).count, 1)
})

test('why it is off, in the order that matters', () => {
  assert.equal(ware(all, 'fire-stone').why, "Your Bag can't hold another Fire Stone (999 already).")
  assert.equal(ware(old, 'metal-coat').why, 'You need ₽2,000 more.')
  const waiting = ware(all, 'fire-stone', {}, 'Waiting for studio.')
  assert.deepEqual([waiting.why, waiting.main.off, waiting.isBad], ['Waiting for studio.', 'Waiting for studio.', true])
  assert.deepEqual(ware(kanto, 'thunder-stone', {}, 'Waiting for studio.').works.notes, [], 'said once')
  // Exactly enough is enough.
  const exact = { ...old, money: 3000 }
  assert.deepEqual([ware(exact, 'fire-stone').isBad, ware(exact, 'fire-stone').why], [false, '₽0 left'])
})

test('what works on yours: a button for one owned, a link for the others, or that none can use it', () => {
  const thunder = ware(kanto, 'thunder-stone')
  assert.deepEqual(bare(thunder.works.choices[0]!), { label: 'Use on Volt…', set: { ask: 'use p2' } })
  const none = deskFor({ ...SAVES.kanto, bag: {} })
  assert.deepEqual(bare(ware(none, 'thunder-stone').works.choices[0]!), {
    label: 'Volt, in your party',
    go: { to: 'box', at: 'p2' },
  })
  const leaf = ware(kanto, 'leaf-stone')
  assert.ok(leaf.works.choices.every(c => 'go' in c && c.go.to === 'box' && 'species' in c.go))
  assert.deepEqual(leaf.works.notes, ['Put one in your party to use it.'])
  assert.deepEqual(ware(kanto, 'dusk-stone').works, {
    choices: [],
    notes: ['None of yours can use it now.'],
  })
  assert.match(ware(all, 'tart-apple').works.notes[0]!, /as far as this version knows\.$/)
  // One to hold is given right there, to whom one likes: not again to one that has it.
  const held = kanto.party.find(m => m.held?.id === 'lucky-egg')!
  const egg = ware(kanto, 'lucky-egg').works
  assert.deepEqual(
    egg.choices.map(bare),
    kanto.party.map(m => ({
      label: `Give to ${m.name}`,
      act: { do: 'give', id: m.id, item: 'lucky-egg' },
      ...(m === held ? { off: `${m.name} holds one already.` } : {}),
    })),
  )
  // Said by its button, and no more beside it.
  assert.deepEqual(egg.notes, [])
  assert.deepEqual(ware(none, 'lucky-egg').works, { choices: [], notes: ['Any Pokémon can hold it.'] })
  // A candy is used right there, and is told of before.
  const [first] = ware(kanto, 'rare-candy').works.choices
  assert.deepEqual(bare(first!), { label: 'Use on Charmeleon', act: { do: 'candy', id: 'p0', level: 25 } })
  assert.match(first!.says!, /^Becomes Lv 25.*This can't be undone\.$/)
  assert.deepEqual(labels(ware(kanto, 'rare-candy').works.choices), [
    'Use on Charmeleon',
    'Use on Kakuna',
    'Use on Volt',
  ])
  assert.deepEqual(ware(none, 'rare-candy').works.notes, ['Works on anyone in your party below Lv 100.'])
})

test('when an item works is said before it is paid for', () => {
  const party = [inParty('p0', 'ursaring', 40), inParty('p1', 'sneasel', 40)]
  const desk = having({ party, bag: {} })
  const peat = ware(desk, 'peat-block').works
  assert.deepEqual(peat.choices.map(bare), [{ label: 'Ursaring, in your party', go: { to: 'box', at: 'p0' } }])
  assert.deepEqual(peat.notes, ['Only under a full moon.'])
  // What holds up a use doesn't hold up a look.
  assert.deepEqual(ware(desk, 'peat-block', {}, 'Waiting for studio.').works.notes, ['Only under a full moon.'])
  const owned = ware(having({ party, bag: { 'peat-block': 1 } }), 'peat-block').works
  assert.deepEqual([owned.choices[0]!.off, owned.notes], ['Only under a full moon.', ['Only under a full moon.']])
  // One that is held says it of each that it evolves, also in the box.
  const hisui = boxed('b0', 'sneasel', 20, { form: 'hisui' })
  assert.deepEqual(ware(having({ party, box: [hisui], bag: {} }), 'razor-claw').works.notes, [
    'Sneasel evolves only at night.',
    'Sneasel (Hisui) evolves only by day.',
  ])
  // Every one there is, of all the species; a Sweet works at any time.
  const timed = desk.shelf().flatMap(i => labels(ware(desk, i.id).uses).filter(label => label.includes('only ')))
  assert.deepEqual(timed.filter(label => !/male only$/.test(label)).sort(), [
    'Gligar › Gliscor, only at night',
    'Happiny › Chansey, only by day',
    'Sneasel (Hisui) › Sneasler, only by day',
    'Sneasel › Weavile, only at night',
    'Ursaring › Ursaluna, only under a full moon',
  ])
})

test('what an item that is called one to hold does here is said first, at every size', () => {
  for (const i of kanto.shelf()) {
    const { does } = ware(kanto, i.id)
    const isEvolving = i.tab === 'For evolving'
    assert.equal(
      does,
      !isEvolving
        ? undefined
        : i.kind === 'hold'
          ? "Here it's held to evolve, then used up."
          : "Here it's used to evolve, not held.",
      i.id,
    )
    // Whatever the games' own words promise of holding it, it can be held or this says that it can't.
    if (/held/.test(i.text) && i.kind !== 'hold') assert.match(does!, /not held/, i.id)
    if (does)
      for (const size of WINDOWS) {
        const { texts } = drawn(mart, kanto, on(kanto, i.id), size)
        const before = texts.slice(0, texts.indexOf(does))
        const after = [
          i.text,
          'Works on',
          'Give it to',
          ...texts.filter(t => /Anyone in|None of yours|Buy for/.test(t)),
        ]
        assert.ok(texts.includes(does) && !after.some(t => before.includes(t)), `${i.id} ${size}`)
      }
  }
})

test('the time, and the gender, an evolution waits for stand under its pictures, at every size', () => {
  const desk = having({ party: [inParty('p0', 'sneasel', 40)], bag: {} })
  for (const size of WINDOWS) {
    const { texts } = drawn(mart, desk, on(desk, 'razor-claw'), size)
    assert.ok(texts.includes('only at night') && texts.includes('only by day'), `${size}: ${texts.join(' | ')}`)
    assert.ok(drawn(mart, all, on(all, 'dawn-stone'), size).texts.includes('male only'), `${size}`)
  }
})

test('the games\' own words are behind the "?", which opens and shuts them, and no other item opens with them', () => {
  for (const i of all.shelf().filter(i => !i.ticket)) {
    const s = on(all, i.id)
    const { about, does } = ware(all, i.id)
    const shut = drawn(mart, all, s)
    assert.ok(about && !shut.texts.includes(about), i.id)
    assert.deepEqual(shut.press('about'), { about: i.id }, i.id)
    const open = drawn(mart, all, { ...s, about: i.id } as MartPlace)
    assert.ok(open.texts.includes(about), i.id)
    assert.deepEqual(open.press('about'), { about: '' }, i.id)
    if (does) assert.ok(!/held by/.test(about) || i.kind === 'hold', i.id)
    assert.ok(
      !drawn(mart, all, { ...s, about: 'fire-stone' === i.id ? 'x' : 'fire-stone' } as MartPlace).texts.includes(about),
      i.id,
    )
  }
})

test('how to earn ₽ is told only when it is short', () => {
  // Tests pay only for a connected agent: the line stays true for one that isn't.
  assert.doesNotMatch(EARN, /tests/)
  const told = (desk: Desk, id: string) => drawn(mart, desk, on(desk, id)).lines
  assert.deepEqual([told(kanto, 'fire-stone'), told(kanto, 'ticket-kanto')], [[''], ['']])
  assert.deepEqual([told(old, 'metal-coat'), told(kanto, 'ticket-johto')], [[EARN], [EARN]])
})

test('an item is given to the one it works on, and a candy only to one that can grow', () => {
  const party = [inParty('p0', 'pidgey', 9), inParty('p1', 'sneasel', 100), inParty('p2', 'abra', 9)]
  const desk = having({ party, bag: { 'razor-claw': 1, 'lucky-egg': 1, 'rare-candy': 1 } })
  const gives = (id: string) => labels(ware(desk, id).works.choices)
  assert.deepEqual(gives('razor-claw'), ['Give to Sneasel'])
  assert.deepEqual(gives('lucky-egg'), ['Give to Pidgey', 'Give to Sneasel', 'Give to Abra'])
  assert.deepEqual(labels(ware(desk, 'rare-candy').works.choices), ['Use on Pidgey', 'Use on Abra'])
  const grown = having({ party: [party[1]!], bag: { 'rare-candy': 1 } })
  assert.deepEqual(ware(grown, 'rare-candy').works, {
    choices: [],
    notes: ['Works on anyone in your party below Lv 100.'],
  })
})

test('a link to some of a kind says of how many, as it opens them all', () => {
  const slowpoke = (id: string, form = 'regular') => boxed(id, 'slowpoke', 20, { form })
  const works = (box: ReturnType<typeof slowpoke>[], id: string) => labels(ware(having({ box }), id).works.choices)
  const all = [slowpoke('b0', 'galar'), slowpoke('b1'), slowpoke('b2', 'galar')]
  assert.deepEqual(works(all, 'galarica-cuff'), ['2 of 3 Slowpoke in your box'])
  assert.deepEqual(works([all[0]!, all[2]!], 'galarica-cuff'), ['2 Slowpoke (Galar) in your box'])
  assert.deepEqual(works(all.slice(0, 2), 'galarica-cuff'), ['Slowpoke (Galar), in your box'])
})

test('money is written out until it is too long for its place', () => {
  assert.deepEqual([999_999_999, 1_000_000_000, 1_000_000_000_002].map(yen), ['₽999,999,999', '₽1B', '₽1T'])
})

test('many of one kind in the box are one link, and what it evolves is told eight at most', () => {
  for (const [name, desk] of DESKS)
    for (const { id, fits, uses } of desk.shelf()) {
      const it = ware(desk, id)
      const boxed = desk.box.filter(m => fits.some(f => f.id === m.id))
      const links = it.works.choices.filter(c => 'go' in c && c.go.to === 'box' && c.go.species)
      assert.equal(links.length, new Set(boxed.map(m => m.species)).size, `${name} ${id}`)
      assert.equal(it.uses.length + it.more, uses.length)
      assert.ok(it.uses.length <= 8)
    }
  assert.ok(ware(all, 'linking-cord').more > 0)
})

test('using one asks first, by name, and no longer once it has changed', () => {
  const s = on(kanto, 'thunder-stone', { ask: 'use p2' })
  assert.deepEqual(mart.question!(s, kanto), {
    title: 'Evolve Volt?',
    text: "It becomes Raichu. It can't change back. This uses one Thunder Stone.",
    keep: 'Not now',
    yes: 'Evolve Volt',
    act: {
      do: 'evolve',
      id: 'p2',
      into: { number: 26, form: 'regular' },
      item: 'thunder-stone',
      as: 'pikachu|regular',
    },
  })
  const { raichu: _, ...dex } = SAVES.kanto.dex
  assert.match(mart.question!(s, deskFor({ ...SAVES.kanto, dex }))!.text, /^You haven't seen what it becomes yet\. /)
  assert.equal(mart.question!(s, deskFor({ ...SAVES.kanto, bag: {} })), null)
  assert.equal(mart.question!(s, deskFor({ ...SAVES.kanto, party: SAVES.kanto.party.slice(0, 2) })), null)
  assert.equal(mart.question!({ ...s, at: 'fire-stone' }, kanto), null)
  // Resting ones don't evolve, and the reason is there to read.
  const resting = ware(SCENES.resting.desk!, 'thunder-stone').works
  assert.deepEqual(
    [resting.choices[0]!.off, resting.notes],
    ['Your Pokémon are resting.', ['Your Pokémon are resting.']],
  )
  assert.equal(mart.question!(s, SCENES.resting.desk!), null)
})

test('a ticket in every state, with its way to the map', () => {
  const told = (desk: Desk, id: string) => {
    const it = ware(desk, `ticket-${id}`)
    return [it.name, it.state?.text ?? it.why, it.main.label]
  }
  assert.deepEqual(told(sinnoh, 'sinnoh'), ['Sinnoh', 'You own this ticket.', 'See Sinnoh on the map'])
  assert.deepEqual(told(sinnoh, 'unova'), ['Unova', '₽62,400 left', 'Buy for ₽150,000'])
  assert.deepEqual(ware(sinnoh, 'ticket-unova').map, {
    label: 'See Unova on the map',
    go: { to: 'region', at: 'unova' },
  })
  assert.deepEqual(told(sinnoh, 'kalos'), ['Kalos', 'Unova comes first.', 'See what opens Kalos'])
  assert.deepEqual(told(kanto, 'johto'), ['Johto', 'See 30 more Pokémon in Kanto first.', 'See what opens Johto'])
  assert.deepEqual(told({ ...sinnoh, isUndecided: true }, 'unova').slice(2), ['Choose now'])
  const row = (desk: Desk, id: string) =>
    rowOf(
      desk.shelf().find(i => i.id === `ticket-${id}`)!,
      desk,
    )
  assert.deepEqual([row(sinnoh, 'sinnoh').sign!.icon, row(sinnoh, 'unova').end], ['ok', '₽150,000'])
  assert.deepEqual(
    [row(sinnoh, 'kalos').speech, row(kanto, 'johto').speech],
    ['Kalos ticket, ₽150,000, Not yet', 'Johto ticket, ₽150,000, See 30 more first'],
  )
  assert.equal(row(sinnoh, 'kalos').sign!.icon, 'lock')
  // The shelf opens on the one that comes next.
  assert.equal(toShelf('Tickets', sinnoh).at, 'ticket-unova')
  assert.equal(toShelf('Tickets', all).at, 'ticket-kanto')
})

test('a search goes over all shelves, whatever the signs in a name, and an owned one keeps its shelf', () => {
  const find = (q: string) => mart.list(on(kanto, 'fire-stone', { q }), kanto)[0]!.keys
  assert.deepEqual(find('fire'), ['fire-stone'])
  assert.deepEqual(find(' KINGS rock '), ['kings-rock'])
  assert.deepEqual([find('up-grade'), find('upgrade')], [['up-grade'], ['up-grade']])
  assert.deepEqual([find('firestone'), find('kingsrock')], [['fire-stone'], ['kings-rock']])
  assert.deepEqual(find('johto ticket'), ['ticket-johto'])
  assert.equal(find('ticket').length, 8)
  assert.deepEqual([find('zzz'), find('?'), find('  ').length], [[], [], 10])
  assert.equal(mart.choose(on(kanto, 'fire-stone', { q: 'candy' }), 'rare-candy').tab, 'Other')
  assert.equal(mart.nameOf('future-stone', kanto), null)
})

// ── Balls ──

const NOON: Moment = { phase: 'day', wild: null }
const out = (name: string, types: string[], rate: number, broke = 0): Moment['wild'] => ({ name, types, rate, broke })
const squirtle = out('Squirtle', ['water'], 45)
const eevee = out('Eevee', ['normal'], 45)
const caterpie = out('Caterpie', ['bug'], 255)
/** The Kanto party with these balls and so much money, one in use, and at that moment. */
const withBalls = (bag: Record<string, number>, ball = FREE_BALL, moment = NOON, money = 41_600) =>
  deskOf({
    save: { ...SAVES.kanto, bag, earned: money - 3000 },
    cash: 0,
    now: { landscape: 'lake', phase: moment.phase },
    isFullMoon: false,
    ball,
    moment,
  })
const BALL_IDS = [FREE_BALL, 'great-ball', 'ultra-ball', 'net-ball', 'dusk-ball', 'timer-ball']
const FIVE = { 'great-ball': 5, 'ultra-ball': 3, 'net-ball': 1, 'dusk-ball': 2, 'timer-ball': 2 }
const rowIn = (desk: Desk, id: string) =>
  rowOf(
    goodsOf(desk).find(i => i.id === id)!,
    desk,
  )
const spoken = (desk: Desk) => BALL_IDS.map(id => rowIn(desk, id).speech)

test('the shelf of the balls: the free one first, then what each does or how many there are, and which is in use', () => {
  const none = withBalls({})
  assert.deepEqual(mart.list({ ...mart.start(none), tab: 'Balls' }, none), [{ keys: BALL_IDS }])
  assert.deepEqual(spoken(none), [
    'Poké Ball, Never runs out, in use, Free',
    'Great Ball, 1.5 times better, ₽300',
    'Ultra Ball, 2 times better, ₽600',
    'Net Ball, 3.5 times better on Bug and Water types, ₽1,000',
    'Dusk Ball, 3 times better from 5\u00a0pm to 5\u00a0am, ₽1,000',
    'Timer Ball, 2, 3, then 4 times, as it breaks free, ₽1,000',
  ])
  assert.deepEqual(spoken(withBalls(FIVE, 'great-ball')), [
    'Poké Ball, Never runs out, Free',
    'Great Ball, 5 in your Bag, in use, ₽300',
    'Ultra Ball, 3 in your Bag, ₽600',
    'Net Ball, 1 in your Bag, ₽1,000',
    'Dusk Ball, 2 in your Bag, ₽1,000',
    'Timer Ball, 2 in your Bag, ₽1,000',
  ])
  // Each of them in use, and never two; one that has run out isn't, however often it was chosen.
  for (const id of BALL_IDS) {
    const used = (bag: Record<string, number>) =>
      BALL_IDS.filter(b => rowIn(withBalls(bag, id), b).speech.includes(', in use'))
    assert.deepEqual([used(FIVE), used({})], [[id], [FREE_BALL]])
  }
  const counts = [1, 2, 99, 998, 999].map(n => rowIn(withBalls({ 'great-ball': n }), 'great-ball'))
  assert.deepEqual(
    counts.map(row => row.owned),
    [1, 2, 99, 998, 999],
  )
  assert.match(counts[4]!.speech, /999 in your Bag, full/)
  // No other shelf speaks of use.
  for (const [, desk] of DESKS)
    for (const i of desk.shelf()) if (i.kind !== 'ball') assert.ok(!rowOf(i, desk).speech.includes('in use'), i.id)
})

test('the words of a ball have the very factors it flies with, in the order they come', () => {
  const moments: Moment[] = [
    NOON,
    { phase: 'day', wild: squirtle },
    { phase: 'day', wild: caterpie },
    ...['dusk', 'night', 'dawn'].map(phase => ({ phase, wild: null }) as Moment),
    ...[1, 2, 3, 4, 9].map((broke): Moment => ({ phase: 'day', wild: { ...eevee!, broke } })),
  ]
  const numbers = (text: string) => (text.replace(/\d+ [ap]m/g, '').match(/[\d.]*\d/g) ?? []).map(Number)
  for (const { id, text } of goodsOf(withBalls({})).filter(i => i.kind === 'ball')) {
    const factors = [...new Set(moments.map(BALLS[id]!.times))].filter(n => n > 1)
    assert.deepEqual([numbers(text), numbers(BALLS[id]!.hint)], [factors, factors], id)
  }
})

test('every name on the shelves is whole on its card, in every window', () => {
  const words = (el: any): { text: string; size: number }[] =>
    el.of.kids.flatMap((k: any) =>
      typeof k === 'string'
        ? [{ text: k, size: el.of.text_size?.[0] ?? k.size }]
        : words({ of: { ...k.of, text_size: k.of.text_size ?? el.of.text_size } }),
    )
  for (const size of [...WINDOWS, [586, 367], [801, 500], [2000, 1200]] as [number, number][]) {
    const { ui } = drawn(mart, all, on(all, 'fire-stone'), size)
    const { list, pad, gap, isSmall } = ui.size
    const room = (list - 2 * pad + gap) / wareColumns(ui.size) - gap - (isSmall ? 6 : 8)
    for (const i of goodsOf(all)) {
      const row = rowOf(i, all)
      const lines = words(itemFace(ui, row)).filter(w => row.title.includes(w.text))
      assert.equal(
        lines
          .map(l => l.text)
          .join(' ')
          .replace('- ', '-'),
        row.title,
        `${i.id} ${size}`,
      )
      for (const { text, size: points } of lines)
        assert.ok(widthOf(text) * points <= room, `${i.id} ${size}: ${text} in ${room}`)
    }
  }
})

test('a ball is good now in its moment only, and dear to nobody who has one', () => {
  const good = (desk: Desk) => BALL_IDS.filter(id => rowIn(desk, id).speech.endsWith('Good now'))
  const at = (phase: Moment['phase'], wild: Moment['wild'] = null) => good(withBalls(FIVE, FREE_BALL, { phase, wild }))
  assert.deepEqual([at('day'), at('dawn')], [[], []])
  assert.deepEqual([at('dusk'), at('night')], [['dusk-ball'], ['dusk-ball']])
  assert.deepEqual([at('day', squirtle), at('day', eevee)], [['net-ball'], []])
  assert.deepEqual(at('night', { ...squirtle!, broke: 1 }), ['net-ball', 'dusk-ball', 'timer-ball'])
  const poor = (bag: Record<string, number>, money: number) =>
    BALL_IDS.map(id => {
      const row = rowIn(withBalls(bag, FREE_BALL, { phase: 'night', wild: null }, money), id)
      assert.equal(row.isPoor ?? false, row.speech.endsWith('Too expensive'), id)
      return /(Too expensive|Good now)$/.exec(row.speech)?.[1]
    })
  const dear = 'Too expensive'
  assert.deepEqual(poor({}, 0), [undefined, dear, dear, dear, dear, dear])
  assert.deepEqual(poor(FIVE, 0), [undefined, dear, dear, dear, 'Good now', dear])
  assert.deepEqual(poor({}, 999), [undefined, undefined, undefined, dear, dear, dear])
  assert.deepEqual(poor({}, 1000), [undefined, undefined, undefined, undefined, 'Good now', undefined])
})

test("a ball's page says how it does now, and has the button that takes it into use", () => {
  const page = (desk: Desk, id: string, size?: [number, number], more: Partial<MartPlace> = {}) => {
    const it = drawn(mart, desk, on(desk, id, more), size)
    const from = it.texts.lastIndexOf('Tickets')
    const after = it.texts.slice(from + 1)
    // The line at the foot has nothing to say at rest.
    return { ...it, page: after.slice(after.indexOf('Balls') + 1).filter(Boolean) }
  }
  const RULES = 'It flies only when it beats the free Poké Ball. One that misses comes back, one that hits is used up.'
  const money = ['₽40,600 left', '10', 'Max 41', '1', 'Buy for ₽1,000']
  const night: Moment = { phase: 'night', wild: null }
  const dusk = (bag: Record<string, number>, ball: string, moment: Moment) =>
    page(withBalls(bag, ball, moment), 'dusk-ball')
  const does = '3 times better from 5\u00a0pm to 5\u00a0am.'
  const top = (n: number, ...signs: string[]) => [...signs, 'Dusk Ball', `${n}`, 'In your Bag', does]
  const why = (it: ReturnType<typeof page>, sign: string) => it.parts.get(`tag-${sign}`)!.accessibility_label[0]
  assert.deepEqual(dusk({}, FREE_BALL, NOON).page, [...top(0, 'Not now'), ...money])
  assert.equal(why(dusk({}, FREE_BALL, NOON), 'Not now'), 'It waits for 5 pm.')
  assert.deepEqual(dusk({}, FREE_BALL, night).page, [...top(0, 'Good now'), ...money])
  assert.equal(why(dusk({}, FREE_BALL, night), 'Good now'), "Good now: it's night.")
  assert.deepEqual(dusk(FIVE, FREE_BALL, night).page, [...top(2, 'Good now'), 'Use this ball', ...money])
  assert.deepEqual(dusk(FIVE, 'dusk-ball', NOON).page, [...top(2, 'Not now'), ...money])
  assert.equal(why(dusk(FIVE, 'dusk-ball', NOON), 'Not now'), 'In use. It waits for 5 pm.')
  // When it flies, and what becomes of it, is behind the "?".
  assert.ok(page(withBalls(FIVE), 'dusk-ball', undefined, { about: 'dusk-ball' }).texts.includes(RULES))
  // Whoever is out.
  const says = (id: string, moment: Moment) => {
    const { parts } = page(withBalls(FIVE, FREE_BALL, moment), id)
    return ['Not now', 'Good now'].flatMap(sign => parts.get(`tag-${sign}`)?.accessibility_label ?? [])
  }
  const by = (wild: Moment['wild']): Moment => ({ phase: 'day', wild })
  assert.deepEqual(says('net-ball', NOON), ['It waits for Bug and Water types.'])
  assert.deepEqual(says('net-ball', by(eevee)), ['It waits for Bug and Water types.'])
  assert.deepEqual(says('net-ball', by(squirtle)), ['Good now: Squirtle is a Water type.'])
  assert.deepEqual(says('net-ball', by(caterpie)), ['Good now: Caterpie is a Bug type.'])
  assert.deepEqual(says('timer-ball', by(eevee)), ['It waits until the Pokémon breaks free once.'])
  assert.deepEqual(says('timer-ball', by({ ...eevee!, broke: 1 })), ['Good now: Eevee broke free once.'])
  assert.deepEqual(says('timer-ball', by({ ...eevee!, broke: 7 })), ['Good now: Eevee broke free 7 times.'])
  // These two wait for nothing.
  for (const id of ['great-ball', 'ultra-ball'])
    for (const wild of [null, eevee, caterpie]) assert.deepEqual(says(id, by(wild)), [])

  // The free one can't be bought, whatever there is to pay with.
  const free = (ball: string, size?: [number, number]) => page(withBalls(FIVE, ball), FREE_BALL, size)
  const always = ['Poké Ball', '∞', 'Always in your Bag', 'Free, and it never runs out.']
  assert.deepEqual(free(FREE_BALL).page, ['In use', ...always])
  assert.deepEqual(free('great-ball').page, [...always, 'Use this ball'])
  const behind = page(withBalls(FIVE), FREE_BALL, undefined, { about: FREE_BALL })
  assert.ok(behind.texts.includes('It also flies when the ball in use would do no better.'))
  for (const size of WINDOWS) {
    assert.ok(!free(FREE_BALL, size).ids.some(id => /^(main|use|count|most|ten)/.test(id)))
    // Enter in the list leads to the one button there is.
    assert.deepEqual(free('great-ball', size).press('main'), { act: { do: 'ball', id: FREE_BALL } })
    const great = () => page(withBalls(FIVE), 'great-ball', size)
    assert.deepEqual(great().press('use'), { act: { do: 'ball', id: 'great-ball' } })
    assert.deepEqual(great().press('main'), { act: { do: 'buy', id: 'great-ball', qty: 1 } })
  }
  // By a right click the same.
  const menu = (id: string, ball: string) => {
    const desk = withBalls({ 'great-ball': 5 }, ball)
    return mart.menu!(on(desk, id), desk).map(c => [c.label, c.off])
  }
  const [buy, buyUltra] = ['Buy for ₽300', 'Buy for ₽600'].map(label => [label, undefined])
  const [use, used] = [undefined, 'It is in use.'].map(off => ['Use this ball', off])
  assert.deepEqual(menu('great-ball', FREE_BALL), [buy, use])
  assert.deepEqual(menu('great-ball', 'great-ball'), [buy, used])
  assert.deepEqual(menu('ultra-ball', FREE_BALL), [buyUltra])
  assert.deepEqual([menu(FREE_BALL, 'great-ball'), menu(FREE_BALL, FREE_BALL)], [[use], [used]])
})

test('ten at once: beside the most, for whoever can buy more than ten', () => {
  const at = (money: number, bag: Record<string, number> = {}, more: Partial<MartPlace> = {}) => {
    const desk = withBalls(bag, FREE_BALL, NOON, money)
    return drawn(mart, desk, { ...on(desk, 'great-ball'), ...more })
  }
  const links = (it: ReturnType<typeof at>) => it.ids.filter(id => id === 'ten' || id === 'most')
  assert.deepEqual(links(at(299)), [])
  assert.deepEqual(links(at(300)), [])
  assert.deepEqual(links(at(3000)), ['most'], 'ten is the most')
  assert.deepEqual(links(at(3300)), ['ten', 'most'])
  assert.deepEqual(links(at(9_999_999, { 'great-ball': 989 })), ['most'], 'the Bag holds ten more')
  assert.deepEqual(links(at(9_999_999, { 'great-ball': 999 })), [])
  for (const count of [1, 4, 11]) assert.deepEqual(at(3300, {}, { count }).press('ten'), { count: 10, had: 0 })
  assert.equal(at(3300, {}, { count: 10 }).press('ten'), undefined, 'it is ten')
  // Of no other thing are so many bought.
  assert.ok(!drawn(mart, all, on(all, 'rare-candy')).ids.includes('ten'))
})

test('what a ball costs: too little, one ₽ short, just enough, and millions', () => {
  const buy = (money: number, count = 1, bag: Record<string, number> = {}) => {
    const { why, isBad, main, most } = ware(withBalls(bag, FREE_BALL, NOON, money), 'great-ball', { count })
    return [why, isBad, main.label, main.off, most]
  }
  const need = (more: number) => `You need ₽${more} more.`
  assert.deepEqual(buy(0), [need(300), true, 'Buy for ₽300', need(300), 1])
  assert.deepEqual(buy(299), [need(1), true, 'Buy for ₽300', need(1), 1])
  assert.deepEqual(buy(300), ['₽0 left', false, 'Buy for ₽300', undefined, 1])
  assert.deepEqual(buy(5_000_000, 5000), ['₽4,700,300 left', false, 'Buy for ₽299,700', undefined, 999])
  const full = "Your Bag can't hold another Great Ball (999 already)."
  assert.deepEqual(buy(5_000_000, 1, { 'great-ball': 999 }), [full, true, 'Buy for ₽300', full, 1])
})

test('the Mart opens on the balls, and a search finds the free one too', () => {
  for (const [name, desk] of DESKS) {
    const s = mart.start(desk)
    assert.deepEqual([s.tab, s.at, wareOf(s, desk)!.name], ['Balls', 'great-ball', 'Great Ball'], name)
    assert.deepEqual(toShelf('Balls', desk), { tab: 'Balls', q: '', at: 'great-ball', count: 1, had: 0 })
  }
  const find = (q: string) => mart.list(on(kanto, 'fire-stone', { q }), kanto)[0]!.keys
  assert.deepEqual(find('ball'), BALL_IDS)
  for (const q of ['poke', 'poké', 'Poke\u0301 ball', 'POKÉ BALL', 'pokeball'])
    assert.deepEqual(find(q), [FREE_BALL], q)
  assert.deepEqual(
    [find('net'), find('net ball'), find('dusk')],
    [['net-ball'], ['net-ball'], ['dusk-ball', 'dusk-stone']],
  )
  // Found and chosen, it stays so when the search goes.
  const found = mart.choose(on(kanto, 'fire-stone', { q: 'poke' }), FREE_BALL)
  assert.deepEqual([found.tab, wareOf({ ...found, q: '' }, kanto)!.name], ['Balls', 'Poké Ball'])
  assert.equal(mart.nameOf(FREE_BALL, kanto), 'Poké Ball')
})

test('while nothing can be changed, each page of a ball says so', () => {
  const desk = withBalls(FIVE, 'great-ball')
  for (const id of BALL_IDS) {
    const { texts } = drawn(mart, desk, on(desk, id), undefined, 'Changes are off for now.')
    assert.equal(texts.filter(t => t === 'Changes are off for now.').length, 1, id)
  }
})

// In the window, with the game's answers.
let clock = 0
let desk: Desk
let asked: { act: Act; answer(a: Answer): void }[]
let w: Windows
beforeEach(t => {
  clock = 1_000_000
  ;(t as TestContext).mock.method(Date, 'now', () => clock)
  desk = kanto
  asked = []
  const none = { start: () => ({ at: '', q: '' }), arrive: (s: Place) => s, list: () => [], nameOf: () => '' } as any
  w = new Windows(
    { dex: none, box: none, mart: mart as View<any, 'mart'>, region: none },
    {
      desk: () => desk,
      trouble: () => null,
      act: act => new Promise(answer => void asked.push({ act, answer })),
      family: () => [],
      toast() {},
      top: () => ({ offset: 0, height: 400 }),
      focus: () => '',
      changed() {},
      sailed() {},
      note() {},
      noted: () => null,
    },
  )
  w.open({ to: 'mart', at: 'fire-stone' })
})
const now = () => wareOf(w.s as MartPlace, desk, w.off)
const later = (ms = 600) => ((clock += ms), w.tick())

test('what a search hides can not be bought', () => {
  w.set({ q: 'zzz' })
  assert.deepEqual([w.s.at, now(), w.choices()], ['', null, []])
  w.set({ q: 'water' })
  w.choose('water-stone')
  assert.equal(now()!.name, 'Water Stone')
  // Also when the state says otherwise.
  assert.equal(wareOf({ ...(w.s as MartPlace), q: 'zzz' }, desk), null)
})

test('what happens to a ball while its page is open is seen on it: bought, used up, the hour, who is out', () => {
  const night: Moment = { phase: 'night', wild: null }
  const is = (next: Desk) => {
    desk = next
    // Taken in piece by piece.
    for (let n = 0; n < 6; n++) later()
    const { item, use, moment, count } = now()!
    return [item.owned, use?.off ?? use?.label, moment?.text, count]
  }
  desk = withBalls({}, 'dusk-ball')
  w.open({ to: 'mart', at: 'dusk-ball' })
  w.set(step(now()!, 3))
  assert.deepEqual(is(desk), [0, undefined, 'It waits for 5 pm.', 4])
  assert.deepEqual(is(withBalls({}, 'dusk-ball', night)), [0, undefined, "Good now: it's night.", 4])
  // Another computer buys two, and it was chosen here: the number to buy begins anew.
  assert.deepEqual(is(withBalls({ 'dusk-ball': 2 }, 'dusk-ball', night)), [
    2,
    'It is in use.',
    "Good now: it's night.",
    1,
  ])
  is(withBalls({}, 'dusk-ball', night))
  assert.match(rowIn(desk, FREE_BALL).speech, /, in use/)
})

test('taking a ball into use asks the game, and there is nothing to undo', async () => {
  desk = withBalls(FIVE, 'net-ball')
  w.open({ to: 'mart', at: 'great-ball' })
  w.deal(now()!.use!).onPress({} as any)
  assert.deepEqual(asked[0]!.act, { do: 'ball', id: 'great-ball' })
  asked[0]!.answer({ text: 'Great Ball is in use.', isDone: true })
  await soon()
  assert.deepEqual(w.line(), { text: 'Great Ball is in use.', isBad: false, canUndo: false })
})

test('after a purchase the number is 1 again, after a refusal it stays, and two presses pay once', async () => {
  w.set(step(now()!, 1))
  w.set(step(now()!, 1))
  assert.equal(now()!.count, 3)
  const { onPress } = w.deal(now()!.main)
  onPress({} as any)
  onPress({} as any)
  assert.equal(asked.length, 1)
  assert.deepEqual(asked[0]!.act, { do: 'buy', id: 'fire-stone', qty: 3 })
  asked[0]!.answer({ text: 'Not enough ₽.', isDone: false })
  await soon()
  assert.equal(now()!.count, 3)
  later()
  onPress({} as any)
  asked[1]!.answer({ text: 'Bought 3 × Fire Stone!', isDone: true })
  await soon()
  desk = deskFor({ ...SAVES.kanto, bag: { ...SAVES.kanto.bag, 'fire-stone': 3 }, spent: 9000 })
  later()
  assert.deepEqual([now()!.count, now()!.item.owned, now()!.why], [1, 3, '₽6,000 left'])
})

test('a way to evolve open to one gender says so, in what it evolves and of one in the box', () => {
  const ralts = { ...SAVES.kanto.box![0]!, id: 'k1', species: 'kirlia', gender: undefined, nickname: undefined }
  const seen = { seen: 1, caught: 1, firstSeen: 1 }
  const desk = deskFor({
    ...SAVES.kanto,
    box: [ralts],
    dex: { ...SAVES.kanto.dex, kirlia: seen, gallade: seen },
  } as typeof SAVES.kanto)
  const it = ware(desk, 'dawn-stone')
  assert.ok(labels(it.uses).includes('Kirlia › Gallade, male only'), labels(it.uses).join())
  assert.deepEqual(labels(it.works.choices), ['Kirlia, in your box, male only'])
})

test('every shelf and item is drawn in every save and size, with its button and why it is off in sight', () => {
  for (const [name, desk] of DESKS)
    for (const size of WINDOWS)
      for (const { id } of desk.shelf()) {
        const s = on(desk, id)
        const it = wareOf(s, desk)!
        const { texts, ids } = drawn(mart, desk, s, size)
        const what = `${name} ${id}`
        assert.ok(ids.includes('main') && texts.includes(it.main.label), what)
        if (it.why) assert.ok(texts.includes(it.why), what)
        if (it.state) assert.ok(texts.includes(it.state.text), what)
        assert.equal(ids.includes('count-more'), !it.item.ticket, what)
      }
})

test('pressed as drawn: the stepper, the shelves, the link that evolves, and what a search found nothing for', () => {
  const s = on(kanto, 'fire-stone')
  assert.deepEqual(drawn(mart, kanto, s).press('count-more'), { count: 2, had: 0 })
  assert.deepEqual(drawn(mart, kanto, s).press('most'), { count: 6, had: 0 })
  assert.deepEqual(drawn(mart, kanto, s).key('count-more', 'end'), { count: 6, had: 0 })
  // Of one there is no most.
  for (const [desk, id] of [
    [sinnoh, 'ticket-unova'],
    [old, 'fire-stone'],
    [all, 'fire-stone'],
  ] as const)
    assert.ok(!drawn(mart, desk, on(desk, id)).ids.includes('most'), id)
  assert.deepEqual(drawn(mart, kanto, s).press('main'), { act: { do: 'buy', id: 'fire-stone', qty: 1 } })
  assert.deepEqual(drawn(mart, kanto, s).press('shelves-tickets'), {
    tab: 'Tickets',
    q: '',
    at: 'ticket-johto',
    count: 1,
    had: 0,
  })
  const thunder = () => drawn(mart, kanto, on(kanto, 'thunder-stone'))
  assert.deepEqual((thunder().press('works-do-p2') as any).set, { ask: 'use p2' })
  // Its picture leads to it.
  assert.deepEqual((thunder().press('works-p2') as any).go, { to: 'box', at: 'p2' })
  const none = drawn(mart, kanto, { ...s, q: 'zzz', at: '' })
  assert.ok(none.texts.includes('The Mart has no “zzz”') && !none.ids.includes('main'))
  assert.equal((none.press('empty') as MartPlace).q, '')
})

test('the keyboard stays on the button of one Pokémon when another computer changes the order of the party', () => {
  for (const id of ['rare-candy', 'thunder-stone', 'lucky-egg']) {
    const team = ['pikachu', 'eevee', 'pikachu'].map((species, i) => inParty(`m${i}`, species, 5 + i))
    const inOrder = (party: typeof team) => having({ party, bag: { [id]: 3 } })
    const [was, now] = [inOrder(team), inOrder([...team].reverse())]
    const does = (desk: Desk) => {
      // Drawn anew for each: a second press right after another counts for nothing.
      const page = () => drawn(mart, desk, on(desk, id))
      const buttons = page().ids.filter(part => part.startsWith('works-do-'))
      return Object.fromEntries(buttons.map(part => [part, bare(page().press(part) as object)]))
    }
    assert.ok(Object.keys(does(was)).length > 0, id)
    assert.deepEqual(does(now), does(was), id)
  }
})

test("the games' own picture of an item is asked for its row and the large one, and drawn", () => {
  const asked: string[] = []
  const s = on(kanto, 'fire-stone')
  drawn(mart, kanto, s, undefined, null, id => (asked.push(id), null))
  assert.equal(asked.filter(id => id === 'fire-stone').length, 2)
  assert.throws(() => drawn(mart, kanto, s, undefined, null, () => 'theirs.png'), /no such picture: theirs.png/)
})

test('of an item that is used and not held it does not say that it is to be held', () => {
  for (const { id, kind, tab } of all.shelf().filter(it => it.tab === 'For evolving')) {
    const { texts } = drawn(mart, all, { ...on(all, id), about: id } as MartPlace)
    const isToldHeld = texts.some(text => /to be held by/.test(text))
    assert.ok(kind === 'hold' || !isToldHeld, `${tab}: ${id} says ${texts.join(' | ')}`)
  }
  const coat = drawn(mart, all, { ...on(all, 'metal-coat'), about: 'metal-coat' } as MartPlace)
  assert.ok(coat.texts.some(text => text.startsWith('A special metallic film')))
})

test('none is offered an item while the Bag has no room for the one it holds', () => {
  const [first, ...others] = SAVES.kanto.party
  const party = [{ ...first!, heldItem: 'lucky-egg' }, ...others.map(({ heldItem: _, ...m }) => m)]
  const offs = (eggs: number) =>
    ware(having({ party, bag: { 'soothe-bell': 1, 'lucky-egg': eggs } }), 'soothe-bell').works.choices.map(c => c.off)
  const full = `${first!.species[0]!.toUpperCase()}${first!.species.slice(1)} holds a Lucky Egg, and your Bag has 999 already.`
  assert.deepEqual(offs(999), [full, ...others.map(() => undefined)])
  assert.ok(offs(998).every(off => !off))
})

test('it says which of two of one name holds one already', () => {
  const party = [inParty('p0', 'eevee', 5, { heldItem: 'soothe-bell' }), inParty('p1', 'eevee', 5)]
  const [first] = ware(having({ party, bag: { 'soothe-bell': 1 } }), 'soothe-bell').works.choices
  assert.equal(first!.off, 'Eevee, Lv\u00a05 (Party, no.\u00a01) holds one already.')
})

test('whom to use an item on or give it to is read whole in every window, to the number that tells two alike apart', () => {
  const twins = [0, 1, 2].map(i => inParty(`t${i}`, 'sandshrew', 22, { form: 'alola', isShiny: i === 2 }))
  const desk = having({ party: twins, bag: { 'ice-stone': 1, 'lucky-egg': 1 } })
  const cut: string[] = []
  for (const size of [...WINDOWS, [586, 367], [650, 408], [777, 489], [891, 562]] as [number, number][])
    for (const id of ['ice-stone', 'lucky-egg']) {
      const page = drawn(mart, desk, on(desk, id), size)
      const room = page.ui.sideWidth - (page.ui.size.isSmall ? 28 : 44)
      const parts = [...page.parts].filter(([key]) => key.startsWith('works-do-'))
      assert.equal(parts.length, 3, `${id} at ${size}`)
      // The word alone under or beside the name; the whole of it is spoken.
      assert.ok(page.texts.includes(id === 'ice-stone' ? 'Evolve' : 'Give'), `${id} at ${size}`)
      for (const [key, part] of parts) {
        const { w } = boxOf({ of: part }, room)
        assert.match(part.accessibility_label[0], /^(Use on|Give to) .*(no\.\s\d\)|Shiny)/)
        if (w > room) cut.push(`${id} at ${size}: ${key} ${Math.round(w)} in ${room}`)
      }
      for (const name of ['(Party, no.\u00a01)', '(Party, no.\u00a02)', 'Shiny'])
        assert.ok(
          page.texts.some(text => text.includes(name)),
          `${id} at ${size}: ${name}`,
        )
    }
  assert.deepEqual(cut, [])
})
