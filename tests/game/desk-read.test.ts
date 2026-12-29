import { expect, test } from 'claude-code/testing'

import type { Desk, EvoStep } from '../../src/game/desk'
import { deskOf, familyOf, growthOf } from '../../src/game/desk-read'
import type { Standing } from '../../src/game/desk-read'
import { FRIENDSHIP_MS } from '../../src/game/evolution'
import { evolvers } from '../../src/game/evolutions'
import { ITEMS } from '../../src/game/items'
import { DUSK_VISITORS } from '../../src/game/moon'
import { emptySave, formatMoney, loadSave, MAX_BOX, xpForLevel } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { REGIONS } from '../../src/game/region'
import type { Region } from '../../src/game/region'
import { keptJourney, TICKET_PRICE, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { deskFor, SAVES, saveOf } from '../desk-sample'
import { begin, cmd, KIT, member } from './world'

const NAMES = Object.keys(SPECIES)
const DAY: Standing['now'] = { landscape: 'lake', phase: 'day' }
const at = (save: Save, more: Partial<Standing> = {}): Standing => ({
  save,
  cash: 0,
  now: DAY,
  isFullMoon: false,
  ...more,
})
const withParty = (party: Member[], more: Parameters<typeof saveOf>[0] = {}) => saveOf({ party, ...more })
const names = (steps: EvoStep[]): unknown[] => steps.map(s => [s.name, s.ways.map(w => w.text), names(s.next)])
const numberOf = (species: string) => NAMES.indexOf(species) + 1

// ── The same as the game's own answers ──

for (const [name, save] of Object.entries(SAVES))
  test(`"${name}": counts, Bag, box and tickets are those of the game's own commands`, KIT, async ($, on) => {
    const env = await begin($, on, save)
    const [dex, bag, box] = [await cmd($, 'pokedex'), await cmd($, 'pokemon', 'bag'), await cmd($, 'pokemon', 'box')]
    const desk = deskFor(env.saveNow())
    const sum = (key: 'seen' | 'caught') => desk.regions.reduce((n, r) => n + r[key], 0)
    expect(dex).toContain(`Pokédex: ${sum('seen')} / 905 seen · ${sum('caught')} caught · `)
    for (const r of desk.regions) {
      const line = dex.split('\n').find(l => l.slice(2).startsWith(r.name)) ?? ''
      expect(line.startsWith('▶')).toBe(r.isHere)
      if (r.ticket !== 'owned') expect(line).toContain('Unavailable')
      else expect(line).toContain(`${r.seen}/${r.total} seen · ${r.caught} caught · `)
    }
    expect(bag).toContain(`Bag · ${formatMoney(desk.money)}`)
    for (const i of ITEMS) {
      const count = desk.bag.find(b => b.id === i.id)?.count
      expect(bag.includes(`${i.name} ×${count ?? ''}`), i.name).toBe(count !== undefined)
    }
    if (desk.box.length) expect(box).toContain(`Your PC Box (${desk.box.length} / 960)`)
    else expect(box).toBe('Your PC Box is empty.')
    for (const [i, m] of desk.box.slice(0, 30).entries()) {
      const line = box.split('\n').find(l => l.trim().startsWith(`#${i + 1} `)) ?? ''
      expect(line.includes(m.name) && line.includes(`Lv ${m.level} `), `${line} is ${m.name} Lv ${m.level}`).toBe(true)
      expect(line).toContain(`(${desk.detail(m.id)?.toNext})`)
    }
    // Last, as it buys: what the shelf says can't be bought is refused.
    for (const i of desk.shelf().filter(i => i.tab === 'Tickets' && !i.most))
      expect(await cmd($, 'pokemon', `buy ${i.ticket?.region} ticket`)).toMatch(/already own|first|more to go/)
    expect(env.saveNow().journey.tickets).toEqual(save.journey.tickets)
    const open = desk.shelf().find(i => i.tab === 'Tickets' && i.most)
    if (open) expect(await cmd($, 'pokemon', `buy ${open.ticket?.region} ticket`)).toContain('Bought the')
  })

test('a page names dusk for everyone who comes out at dusk', () => {
  const desk = deskOf(at(saveOf({ sighted: NAMES })))
  for (const name of DUSK_VISITORS) expect([name, ...desk.page(numberOf(name))!.times]).toContain('dusk')
  expect(desk.page(numberOf('rockruff'))!.times).toEqual(['dusk'])
})

// ── What isn't seen stays secret ──

test('every sentence and field is silent about what is not seen, whatever is asked', { timeoutMs: 30_000 }, () => {
  // Yours are of one species each that evolve by an item, into and beside ones not seen.
  const mine = ['clamperl', 'milcery', 'slowpoke', 'mantyke', 'eevee', 'pikachu', 'burmy', 'type-null']
  for (const party of [mine.slice(0, 3), mine.slice(3, 6), mine.slice(6), []]) {
    const save = withParty(party.map(s => member(s, { xp: xpForLevel(60) })))
    const desk = deskOf(at(save))
    const told = JSON.stringify([
      { ...desk, partner: null },
      [...desk.party, ...desk.box].map(m => desk.detail(m.id)),
      NAMES.map((_, i) => [desk.page(i + 1), familyOf(desk, i + 1), desk.search(String(i + 1))]),
      desk.dex(),
      desk.shelf(),
      NAMES.map(n => desk.search(n)),
    ]).toLowerCase()
    const unseen = NAMES.filter(n => !Object.hasOwn(save.dex, n))
    const words = unseen.flatMap(n => [n, n.replaceAll('-', ' ')])
    const found = new RegExp(`(?<![\\w-])(?:${words.join('|')})(?![\\w-])`, 'g')
    expect([...new Set([...told.matchAll(found)].map(m => m[0]))]).toEqual([])
    const page = desk.page(numberOf('mewtwo'))!
    const { places: _, times: __, ...rest } = page
    expect(rest).toEqual({
      ...{ number: 150, region: 'kanto', state: 'unseen', species: null, name: null, types: [], tier: null },
      ...{ firstSeen: null, seen: 0, caught: 0, shiny: 0, forms: [], isRare: false, yours: [] },
      ...{ form: 'regular', isWild: true },
    })
  }
})

test("the games' own words stand in for a name not seen yet, in item texts and ways", () => {
  const text = (desk: Desk, id: string) => desk.shelf().find(i => i.id === id)!.text
  const none = deskOf(at(emptySave()))
  expect(text(none, 'deep-sea-tooth')).toMatch(/^An item to be held by a certain Pokémon\. This fang/)
  expect(text(none, 'strawberry-sweet')).toContain('When a certain Pokémon holds this')
  expect(text(none, 'galarica-cuff')).toContain('Giving it to a certain Pokémon makes the Pokémon very happy.')
  expect(names(familyOf(none, 458))).toEqual([[null, [], [[null, ['with a certain Pokémon in the party'], []]]]])
  const all = deskOf(at(saveOf({ sighted: ['clamperl', 'milcery', 'slowpoke', 'remoraid', 'mantyke'] })))
  for (const i of ITEMS) if (i.isSold !== false) expect(text(all, i.id)).toBe(i.text)
  expect(names(familyOf(all, 458))).toEqual([['Mantyke', [], [[null, ['with Remoraid in the party'], []]]]])
})

// ── The same desk until something shown changes ──

test('the same save gives the same desk, and only what is shown moves rev', () => {
  const save = SAVES.sinnoh
  const desk = deskOf(at(save))
  expect(deskOf(at(save))).toBe(desk)
  // As a sync reads it: every object new, the time together further, what no window shows different.
  const [lead, ...rest] = structuredClone(save.party)
  const later: Save = {
    ...structuredClone(save),
    party: [{ ...lead!, togetherMs: lead!.togetherMs! + 60_000, isAnnounced: true }, ...rest],
    size: 'small',
    folded: ['xp:1'],
  }
  const was = desk.detail(lead!.id)!
  expect(deskOf(at(later))).toBe(desk)
  expect(desk.detail(lead!.id)!.together).not.toBe(was.together)

  const m = save.box![7]!
  const box = (more: Partial<Member>) => ({ ...save, box: save.box!.map(b => (b === m ? { ...b, ...more } : b)) })
  const changes: Partial<Standing>[] = [
    { cash: 10 },
    { now: { ...DAY, phase: 'night' } },
    { now: { ...DAY, landscape: 'hills' } },
    { isFullMoon: true },
    { save: { ...save, isOff: true } },
    { save: { ...save, evolution: 'auto' } },
    { save: { ...save, region: 'alola' } },
    { save: { ...save, bag: { ...save.bag, protector: 1 } } },
    { save: { ...save, journey: { ...save.journey, current: 'kanto' } } },
    { save: { ...save, dex: { ...save.dex, mew: { seen: 1, shiny: 0, first: 1 } } } },
    { save: { ...save, dex: { ...save.dex, pikachu: { ...save.dex.pikachu!, seen: 99 } } } },
    { save: { ...save, box: save.box!.slice(1) } },
    { save: { ...save, party: [...save.party].reverse() } },
    { save: box({ nickname: 'Dot' }) },
    { save: box({ xp: m.xp + 1 }) },
    { save: box({ heldItem: 'lucky-egg' }) },
    { save: box({ gender: 'female' }) },
    { save: box({ species: 'mew' }) },
    { save: box({ togetherMs: FRIENDSHIP_MS }) },
  ]
  for (const change of changes) {
    const before = deskOf(at(save))
    const after = deskOf(at(save, change))
    expect(after.rev, JSON.stringify(change).slice(0, 80)).toBeGreaterThan(before.rev)
  }
})

test('a desk that was let go keeps what it showed', () => {
  const desk = deskOf(at(SAVES.kanto))
  deskOf(at(SAVES.newPlayer))
  expect([desk.box.length, desk.regions[0]!.isHere, desk.detail('b93')?.name]).toEqual([94, true, 'Mochi'])
})

// ── Pokémon of every sort ──

test('one of a species this version does not know breaks nothing, and says what it can', () => {
  const save = withParty([member('futuremon', { id: 'f', heldItem: 'lucky-egg', nickname: 'Zed' })], {
    box: [member('futuremon', { id: 'g', form: 'alola' })],
  })
  const desk = deskOf(at(save))
  expect(desk.detail('f')).toMatchObject({
    ...{ name: 'Zed', kind: 'Futuremon', number: null, region: null, types: [], ready: 'unknown', evolves: '' },
    ...{ growth: null, held: { name: 'Lucky Egg' } },
  })
  expect(desk.box[0]?.kind).toBe('Futuremon (Alola)')
  expect(desk.search('zed')).toMatchObject({ rows: [], yours: [{ id: 'f' }] })
  expect(desk.regions.reduce((n, r) => n + r.seen, 0)).toBe(0)
  expect(desk.shelf().find(i => i.id === 'fire-stone')?.isPartial).toBe(true)
  expect(desk.detail('nobody')).toBe(null)
  expect([0, 906, 1.5, NaN].map(n => [desk.page(n), familyOf(desk, n)])).toEqual(Array(4).fill([null, []]))
})

test('a species named as something every object has breaks nothing', () => {
  const party = [member('constructor', { id: 'c', form: 'alola' }), member('pikachu', { form: 'constructor' })]
  const desk = deskOf(at(withParty(party)))
  expect(desk.party.map(m => m.types)).toEqual([[], ['electric']])
  expect(desk.detail('c')).toMatchObject({ number: null, growth: null })
})

test('with known species only, no item is unsure', () => {
  expect(
    deskFor(SAVES.sinnoh)
      .shelf()
      .filter(i => i.isPartial),
  ).toEqual([])
})

test('an id from an old save is found, in party and box', () => {
  const old = loadSave({ party: [{ species: 'eevee', form: 'regular' }], box: [{ species: 'mew', form: 'regular' }] })
  const desk = deskOf(at(old))
  expect([...desk.party, ...desk.box].map(m => [m.id, desk.detail(m.id)?.kind])).toEqual([
    ['0-eevee-regular', 'Eevee'],
    ['0-mew-regular', 'Mew'],
  ])
})

test('forms: types and names of their own, and as many looks as there are', () => {
  const save = withParty([member('vulpix', { form: 'alola' }), member('milcery'), member('spewpa')], {
    sighted: ['alcremie', 'vivillon', 'ninetales'],
  })
  const desk = deskOf(at(save))
  expect(desk.party[0]).toMatchObject({ kind: 'Vulpix (Alola)', types: ['ice'] })
  const most = NAMES.reduce((a, b) =>
    Object.keys(SPECIES[a]!.forms).length < Object.keys(SPECIES[b]!.forms).length ? b : a,
  )
  const all = deskOf(at(saveOf({ sighted: [most] }))).page(numberOf(most))!
  expect(all.forms.length).toBe(Object.keys(SPECIES[most]!.forms).length)
  expect(all.forms.length).toBeGreaterThan(60)
  // Looks are one evolution.
  const uses = (id: string) => desk.shelf().find(i => i.id === id)!.uses
  expect(uses('strawberry-sweet').map(u => u.into.name)).toEqual(['Alcremie'])
  expect(familyOf(desk, numberOf('vivillon'))[0]?.next[0]?.next.map(s => [s.name, s.form])).toEqual([
    ['Vivillon', 'regular'],
  ])
})

test('gender: absent until known, null for none; an unknown one can become what either can', () => {
  const party = [member('kirlia'), member('kirlia', { gender: 'female' }), member('voltorb', { gender: null })]
  const desk = deskOf(at(withParty(party, { sighted: ['gallade'] })))
  expect(desk.party.map(m => ('gender' in m ? m.gender : 'absent'))).toEqual(['absent', 'female', null])
  expect(desk.party.map(m => desk.detail(m.id)!.growth!.map(g => g.into.name))).toEqual([['Gallade'], [], []])
})

test('babies and Shedinja', () => {
  const desk = deskOf(at(withParty([member('pichu'), member('nincada', { xp: xpForLevel(30) }), member('shedinja')])))
  expect(names(familyOf(desk, 172))).toEqual([
    [
      'Pichu',
      [],
      [
        [
          null,
          ['with friendship'],
          [
            [null, ['with a Thunder Stone'], []],
            [null, ['with a Thunder Stone'], []],
          ],
        ],
      ],
    ],
  ])
  expect(names(familyOf(desk, 292))).toEqual([
    [
      'Nincada',
      [],
      [
        [null, ['at Lv 20'], []],
        ['Shedinja', ['comes along'], []],
      ],
    ],
  ])
  // It comes with Ninjask: no button makes it.
  expect(desk.detail(desk.party[1]!.id)!.growth).toEqual([{ into: { number: 291, form: 'regular', name: null } }])
  expect(desk.detail(desk.party[2]!.id)).toMatchObject({ evolves: "doesn't evolve", growth: [] })
})

test('a family has a tree for each form that evolves its own way, and none for another colour', () => {
  const desk = deskOf(at(saveOf({ sighted: NAMES })))
  const forms = (species: string) => familyOf(desk, numberOf(species)).map(s => s.form)
  expect(forms('perrserker')).toEqual(['regular', 'alola', 'galar'])
  // By the plain one's ways, but a family all the same.
  expect(forms('golem')).toEqual(['regular', 'alola'])
  expect([forms('florges'), forms('deerling'), forms('gourgeist'), forms('wormadam')]).toEqual(
    Array(4).fill(['regular']),
  )
  expect(forms('basculegion')).toEqual(['regular', 'white-striped'])
  expect(names(familyOf(desk, 133))[0]).toHaveLength(3)
  expect(familyOf(desk, 133)[0]!.next.map(s => [s.name, s.ways])).toEqual([
    ['Vaporeon', [{ text: 'with a Water Stone', item: 'water-stone' }]],
    ['Jolteon', [{ text: 'with a Thunder Stone', item: 'thunder-stone' }]],
    ['Flareon', [{ text: 'with a Fire Stone', item: 'fire-stone' }]],
    ['Espeon', [{ text: 'with friendship by day' }]],
    ['Umbreon', [{ text: 'with friendship at night' }]],
    ['Leafeon', [{ text: 'with a Leaf Stone', item: 'leaf-stone' }]],
    ['Glaceon', [{ text: 'with an Ice Stone', item: 'ice-stone' }]],
    ['Sylveon', [{ text: 'at Lv 30' }]],
  ])
  // No way leads from Phione to Manaphy.
  expect(names(familyOf(desk, 490))).toEqual([['Manaphy', [], []]])
})

// ── What a button would do ──

test('one stone is one button: the form the game would give, by the region chosen', () => {
  const party = [member('pikachu', { id: 'p' })]
  const save = withParty(party, { bag: { 'thunder-stone': 2 }, sighted: ['raichu'] })
  const growth = (more: Partial<Save>) => deskOf(at({ ...save, ...more })).detail('p')!.growth
  const item = { id: 'thunder-stone', name: 'Thunder Stone', color: '#f8d030', count: 2 }
  expect(growth({})).toEqual([{ into: { number: 26, form: 'regular', name: 'Raichu' }, item }])
  expect(growth({ region: 'alola' })).toEqual([{ into: { number: 26, form: 'alola', name: 'Raichu (Alola)' }, item }])
  expect(growth({ bag: {} })![0]!.item!.count).toBe(0)
  // And so for every species and form, wherever.
  for (const region of [undefined, 'alola', 'galar', 'hisui'] as const)
    for (const { species, form } of evolvers())
      for (const gender of ['female', 'male'] as const) {
        const m = member(species, { form, gender })
        const items = deskOf(at({ ...withParty([m]), ...(region ? { region } : {}) }))
          .detail(m.id)!
          .growth!.flatMap(g => (g.item ? [g.item.id] : []))
        expect(new Set(items).size, `${species} ${form} ${region}`).toBe(items.length)
      }
})

test('what stops an evolution is said beside its button', () => {
  const growth = (extra: Partial<Member>, more: Partial<Save> = {}, on: Partial<Standing> = {}) =>
    deskOf(at({ ...withParty([member('ursaring', { id: 'u', ...extra })]), ...more }, on))
      .detail('u')!
      .growth!.map(g => g.off)
  expect(growth({})).toEqual(['Only under a full moon.'])
  expect(growth({}, {}, { now: { ...DAY, phase: 'night' }, isFullMoon: true })).toEqual([undefined])
  expect(growth({}, { isOff: true })).toEqual(['Your Pokémon are resting.'])
  const lv16 = { species: 'charmander', xp: xpForLevel(16) }
  expect(growth(lv16)).toEqual([undefined])
  expect(growth({ ...lv16, heldItem: 'everstone' })).toEqual(["It holds an Everstone, so it won't evolve by itself."])
  const box = [member('charmander', { id: 'b', xp: xpForLevel(16) })]
  const boxed = deskOf(at(withParty([member('mew')], { box })))
  expect(boxed.box[0]!.ready).toBe('yes')
  expect(boxed.detail('b')!.growth!.map(g => g.off)).toEqual(['Only a Pokémon in your party can evolve.'])
  expect(boxed.detail('b')!.candy).toBe(undefined)
})

test('an Everstone stops what comes by itself, and no stone', () => {
  const of = (species: string, level = 1) =>
    deskOf(at(withParty([member(species, { id: 'e', heldItem: 'everstone', xp: xpForLevel(level) })]))).detail('e')!
  const offs = (species: string) => of(species, 50).growth!.map(g => [g.item?.id, g.off])
  expect(offs('pikachu')).toEqual([['thunder-stone', undefined]])
  expect(offs('eevee')[0]).toEqual([undefined, "It holds an Everstone, so it won't evolve by itself."])
  expect(
    offs('eevee')
      .slice(1)
      .map(([, off]) => off),
  ).toEqual(Array(5).fill(undefined))
  // A stone is told by `growth`.
  expect(['pikachu', 'eevee', 'raichu'].map(s => of(s).evolves)).toEqual([
    '',
    "won't evolve by itself while it holds the Everstone",
    "doesn't evolve",
  ])
})

test('a way open to one gender says so, in the chain, the Mart and the Box', () => {
  const desk = deskOf(at(saveOf({ sighted: NAMES })))
  const only = (species: string) =>
    familyOf(desk, numberOf(species))
      .flatMap(function all(s): EvoStep[] {
        return [s, ...s.next.flatMap(all)]
      })
      .flatMap(s => s.ways.flatMap(w => (w.only ? [`${s.name}: ${w.text} (${w.only})`] : [])))
  expect(only('combee')).toEqual(['Vespiquen: at Lv 21, female only (female)'])
  expect(only('salandit')).toEqual(['Salazzle: at Lv 33, female only (female)'])
  expect(only('snorunt')).toEqual(['Froslass: with a Dawn Stone, female only (female)'])
  expect(only('kirlia')).toEqual(['Gallade: with a Dawn Stone, male only (male)'])
  expect(only('burmy')).toEqual(['Wormadam: at Lv 20, female only (female)', 'Mothim: at Lv 20, male only (male)'])
  // Either becomes Meowstic, or Basculegion.
  expect([only('espurr'), only('basculin'), only('eevee')]).toEqual([[], [], []])

  const kirlia = (gender?: 'female' | 'male') => {
    const save = withParty([member('kirlia', { id: 'k', ...(gender ? { gender } : {}) })])
    const now = deskOf(at(save))
    const { fits, uses } = now.shelf().find(i => i.id === 'dawn-stone')!
    return [fits.map(f => f.into.only), uses.map(u => u.into.only), now.detail('k')!.growth!.map(g => g.into.only)]
  }
  expect(kirlia('female')).toEqual([[], ['male'], []])
  expect(kirlia('male')).toEqual([[undefined], ['male'], [undefined]])
  expect(kirlia()).toEqual([['male'], ['male'], ['male']])

  const evolves = (species: string, gender?: 'female' | 'male') =>
    deskOf(at(withParty([member(species, { id: 'g', ...(gender ? { gender } : {}) })]))).detail('g')!.evolves
  expect(evolves('combee', 'male')).toBe('evolves at Lv 21, female only')
  expect(evolves('combee', 'female')).toBe('evolves at Lv 21')
  expect(evolves('kirlia')).toBe('evolves at Lv 30 or with a Dawn Stone, male only')
  expect(evolves('kirlia', 'female')).toBe('evolves at Lv 30')
  expect([evolves('burmy'), evolves('espurr')]).toEqual(['evolves at Lv 20', 'evolves at Lv 25'])
})

// Whether a way, read as a player reads it, is open in a case.
type Case = Pick<Standing['now'], 'phase'> & { isFullMoon: boolean; region?: Region; m: Member; mate?: string }
function isOpen({ text, item }: EvoStep['ways'][number], { phase, isFullMoon, region, m, mate }: Case) {
  const said = (pattern: RegExp) => pattern.exec(text)?.[1]
  const needs: [unknown, () => boolean][] = [
    [said(/Lv (\d+)/), () => m.xp >= xpForLevel(Number(said(/Lv (\d+)/)))],
    [said(/, (\w+) only/), () => m.gender === said(/, (\w+) only/)],
    [said(/› region (\w+)/), () => (region ?? 'kanto') === said(/› region (\w+)/)],
    [text.includes('friendship'), () => m.togetherMs === FRIENDSHIP_MS],
    [text.startsWith('holding'), () => m.heldItem === item],
    [text.includes('Remoraid'), () => mate === 'remoraid'],
    [text.includes('Dark-type'), () => mate === 'umbreon'],
    [text.includes('by day'), () => phase === 'dawn' || phase === 'day'],
    [text.includes('at dusk'), () => phase === 'dusk'],
    [/(?<!not )at night/.test(text), () => phase === 'night'],
    [text.includes('not at night'), () => phase !== 'night'],
    [text.includes('full moon'), () => isFullMoon],
  ]
  return text !== 'comes along' && needs.every(([isAsked, isMet]) => !isAsked || isMet())
}

for (const region of [undefined, ...REGIONS])
  test(`with region ${region ?? 'kanto'} the pages promise what the game then does, and no more`, () => {
    const chosen = region ? { region } : {}
    const desk = deskOf(at({ ...saveOf({ sighted: NAMES }), ...chosen }))
    const wrong = new Set<string>()
    let count = 0
    const walk = (it: EvoStep) => {
      for (const { text, item } of it.next.flatMap(to => to.ways))
        for (const [short, gender] of [
          [0, 'female'],
          [0, 'male'],
          [1, 'female'],
        ] as const)
          for (const [phase, isFullMoon] of [['dawn'], ['day'], ['dusk'], ['night'], ['night', true]] as const) {
            const mate = text.includes('Remoraid') ? 'remoraid' : text.includes('Dark-type') ? 'umbreon' : undefined
            const m = member(NAMES[it.number - 1]!, {
              id: '1',
              form: it.form,
              gender,
              xp: xpForLevel(Number(/Lv (\d+)/.exec(text)?.[1] ?? 1)) - short,
              togetherMs: text.includes('friendship') ? FRIENDSHIP_MS - short : 0,
              ...(text.startsWith('holding') && !short ? { heldItem: item! } : {}),
            })
            const save = { ...withParty([m, ...(mate ? [member(mate)] : [])]), ...chosen }
            const now = { ...DAY, phase }
            const growth = growthOf(at(save, { now, isFullMoon: isFullMoon ?? false }), '1')!
            const does = growth.flatMap(({ into, off }) => (off ? [] : [`${into.number} ${into.form}`]))
            const a = { phase, isFullMoon: isFullMoon ?? false, m, ...chosen, ...(mate ? { mate } : {}) }
            for (const to of it.next) {
              count++
              if (to.ways.some(w => isOpen(w, a)) !== does.includes(`${to.number} ${to.form}`))
                wrong.add(`${it.name} › ${to.name}, ${phase}: ${to.ways.map(w => w.text)}`)
            }
          }
      it.next.forEach(walk)
    }
    for (const { species, form } of evolvers()) if (form === 'regular') familyOf(desk, numberOf(species)).forEach(walk)
    expect([...wrong]).toEqual([])
    expect(count).toBeGreaterThan(9000)
  })

test('where the forms chosen by `region` decide between two that come the same way, the way says so', () => {
  const told = (region?: Region) => {
    const desk = deskOf(at({ ...saveOf({ sighted: NAMES }), ...(region ? { region } : {}) }))
    const all = (it: EvoStep): string[] => [
      ...it.ways.flatMap(({ text }) =>
        / › region \w+$/.test(text) ? [`${it.name}${text.slice(text.lastIndexOf(' '))}`] : [],
      ),
      ...it.next.flatMap(all),
    ]
    return [...new Set(NAMES.flatMap((_, i) => familyOf(desk, i + 1).flatMap(all)))].sort()
  }
  expect(told()).toEqual([
    'Avalugg (Hisui) hisui',
    'Braviary (Hisui) hisui',
    'Decidueye (Hisui) hisui',
    'Exeggutor (Alola) alola',
    'Lilligant (Hisui) hisui',
    'Mr. Mime (Galar) galar',
    'Raichu (Alola) alola',
    'Samurott (Hisui) hisui',
    'Sliggoo (Hisui) hisui',
    'Typhlosion (Hisui) hisui',
    'Weezing (Galar) galar',
  ])
  expect(told('galar').filter(it => !it.endsWith('hisui'))).toEqual([
    'Exeggutor (Alola) alola',
    'Mr. Mime kanto',
    'Raichu (Alola) alola',
    'Weezing kanto',
  ])
  // Cubone's comes by night, whatever was chosen.
  const desk = deskOf(at(saveOf({ sighted: NAMES })))
  const [marowak, alolan] = familyOf(desk, numberOf('cubone'))[0]!.next
  expect([marowak!.ways[0]!.text, alolan!.ways[0]!.text]).toEqual(['at Lv 28, not at night', 'at Lv 28 at night'])
  // Nothing is told of one not seen.
  const unseen = familyOf(deskOf(at(saveOf({ sighted: ['pikachu'] }))), 25)
  expect(JSON.stringify(unseen)).not.toMatch(/alola /)
})

test('one in the box is ready as if it stood in the party', () => {
  const box = [
    member('pancham', { id: 'dark', xp: xpForLevel(32) }),
    member('mantyke', { id: 'fish' }),
    member('charmander', { id: 'stone', xp: xpForLevel(30), heldItem: 'everstone' }),
  ]
  const ready = (party: string[]) =>
    deskOf(
      at(
        withParty(
          party.map(s => member(s)),
          { box },
        ),
      ),
    ).box.map(m => m.ready)
  expect(ready(['mew'])).toEqual(['no', 'no', 'no'])
  expect(ready(['umbreon', 'remoraid'])).toEqual(['yes', 'yes', 'no'])
})

test('a Rare Candy says its level and what may follow; none past the top, without one, or while resting', () => {
  const candy = (level: number, more: Partial<Save> = {}) =>
    deskOf(
      at({
        ...withParty([member('charmander', { id: 'c', xp: xpForLevel(level) })], { bag: { 'rare-candy': 1 } }),
        ...more,
      }),
    ).detail('c')!.candy
  expect(candy(14)).toEqual({ level: 15, into: [] })
  expect(candy(15)).toEqual({ level: 16, into: [{ number: 5, form: 'regular', name: null }] })
  expect(candy(100)).toEqual({ level: 100, into: [], off: 'Already at the top level, 100.' })
  expect(candy(5, { bag: {} })?.off).toBe('You have no Rare Candy.')
  expect(candy(5, { isOff: true })?.off).toBe('Your Pokémon are resting.')
})

test('buttons are off with their reason, and resting stops none of them', () => {
  const off = (save: Save, id: string) => deskOf(at(save)).detail(id)!.off
  const [a, b, c] = ['a', 'b', 'c'].map(id => member('mew', { id })) as [Member, Member, Member]
  const one = 'Your party needs at least one.'
  expect(off(withParty([a]), 'a')).toEqual({
    swap: 'Your box is empty.',
    toParty: 'It is in your party.',
    toBox: one,
    lead: 'It leads now.',
    take: 'It holds nothing.',
    release: one,
  })
  const held = { ...b, heldItem: 'lucky-egg' }
  const full = withParty([a, held, c], {
    box: Array.from({ length: MAX_BOX }, (_, i) => member('mew', { id: `x${i}` })),
    bag: { 'lucky-egg': 999 },
  })
  const bagFull = "Your Bag can't hold another Lucky Egg (999 already)."
  expect(off(full, 'b')).toEqual({
    toParty: 'It is in your party.',
    toBox: 'Your box is full (960). Release one first, or swap.',
    take: bagFull,
    release: bagFull,
  })
  expect(off({ ...full, isOff: true }, 'b')).toEqual(off(full, 'b'))
  expect(off(full, 'x3')).toEqual({
    toParty: 'Your party is full. Swap instead.',
    toBox: 'It is in your box.',
    give: 'Only a Pokémon in your party can be given an item.',
    take: 'It holds nothing.',
  })
  // The free Everstone goes to no Bag, so a full one doesn't hold it back.
  expect(off(withParty([a, { ...b, heldItem: 'everstone' }]), 'b').take).toBe(undefined)
})

// ── Regions, tickets and the shelf ──

test('every region state', () => {
  const seenOf = (r: number, n: number) =>
    NAMES.slice(TRAVEL_REGIONS[r - 1]?.last ?? 0, TRAVEL_REGIONS[r]!.last).slice(0, n)
  const tickets = (save: Save) =>
    deskOf(at(save))
      .shelf()
      .flatMap(i => (i.ticket ? [i.off ?? 'on sale'] : []))
  const rich = TICKET_PRICE
  expect(tickets(saveOf({ sighted: seenOf(0, 90), money: rich })).slice(0, 3)).toEqual([
    'You own this ticket.',
    'See 1 more Pokémon in Kanto first.',
    'Johto comes first.',
  ])
  expect(tickets(saveOf({ sighted: seenOf(0, 91), money: rich }))[1]).toBe('on sale')
  expect(tickets(saveOf({ sighted: seenOf(0, 91), money: rich - 1 }))[1]).toBe('You need ₽1 more.')
  expect(new Set(tickets(SAVES.undecided))).toEqual(new Set(['Choose first: keep your save, or start fresh.']))
  // A gap from an old save: the one the game itself asks for first.
  expect(tickets(saveOf({ tickets: ['hoenn'] })).slice(1, 5)).toEqual([
    'Sinnoh comes first.',
    'You own this ticket.',
    'See 81 more Pokémon in Hoenn first.',
    'Sinnoh comes first.',
  ])
  expect(tickets(saveOf({ tickets: ['galar'] }))[1]).toBe('See more Pokémon first.')
  const all = deskFor(SAVES.allRegions)
  expect(all.next).toBe(null)
  expect(all.regions.map(r => r.needed)).toEqual([91, 60, 81, 65, 94, 44, 53, null])
  expect(all.regions.map(r => r.total)).toEqual([151, 100, 135, 107, 156, 72, 88, 96])
  expect(all.regions.at(-1)!.toSee).toBe(0)
  expect(all.regions.filter(r => r.isHere).map(r => r.id)).toEqual(['galar'])
  const fresh = deskFor(SAVES.newPlayer)
  expect(fresh.regions.map(r => r.ticket)).toEqual(['owned', ...Array(7).fill('unavailable')])
  expect(fresh.regions[0]!.starters.map(s => s.name)).toEqual([null, null, null])
  expect(fresh.partner?.choices.map(c => c.name)).toEqual(['Bulbasaur', 'Charmander', 'Squirtle'])
})

test('as many of an item as the purse and the Bag allow', () => {
  const most = (money: number, owned: number) => {
    const bag = owned ? { 'fire-stone': owned } : undefined
    const i = deskOf(at(saveOf({ money, ...(bag ? { bag } : {}) })))
      .shelf()
      .find(i => i.id === 'fire-stone')!
    return [i.owned, i.most, i.off]
  }
  expect(most(0, 0)).toEqual([0, 0, 'You need ₽3,000 more.'])
  expect(most(2999, 0)).toEqual([0, 0, 'You need ₽1 more.'])
  expect(most(3000, 0)).toEqual([0, 1, undefined])
  expect(most(9e6, 990)).toEqual([990, 9, undefined])
  expect(most(9e6, 999)).toEqual([999, 0, "Your Bag can't hold another Fire Stone (999 already)."])
})

test('an item tells which of yours it fits, and what it does for the species seen', () => {
  const save = withParty([member('eevee', { id: 'a' }), member('onix', { id: 'o' })], {
    box: [member('eevee', { id: 'b' }), member('mew')],
    sighted: ['vulpix', 'ninetales', 'vaporeon'],
  })
  const item = (id: string) =>
    deskOf(at(save))
      .shelf()
      .find(i => i.id === id)!
  const vaporeon = { number: 134, form: 'regular', name: 'Vaporeon' }
  expect(item('water-stone').fits).toEqual(['a', 'b'].map(id => ({ id, into: vaporeon })))
  expect(item('fire-stone').uses.map(u => [u.from.name, u.into.name])).toEqual([
    ['Vulpix', 'Ninetales'],
    ['Eevee', null],
  ])
  expect(item('metal-coat').fits).toEqual([{ id: 'o', into: { number: 208, form: 'regular', name: null } }])
  expect(item('rare-candy')).toMatchObject({ fits: [], uses: [] })
})

// ── The Pokédex ──

test('an entry with nothing counted is seen, as in the game', () => {
  const save = { ...emptySave(), dex: { mew: { seen: 0, shiny: 0, first: 0 } } }
  expect(deskOf(at(save)).page(151)).toMatchObject({ state: 'seen', name: 'Mew', firstSeen: null, isRare: true })
})

test('search folds accents, dots, spaces and hyphens, and tells what is not seen by whole name or number only', () => {
  const box = [member('eevee', { id: 'b', nickname: 'Mochi' })]
  const save = withParty([member('mew', { nickname: "D'Arc" })], {
    box,
    sighted: ['flabebe', 'mr-mime', 'ho-oh', 'nidoran-f'],
  })
  const desk = deskOf(at(save))
  const rows = (text: string) => desk.search(text).rows.map(r => r.name ?? r.number)
  expect(['flabebe', 'FLABÉBÉ', 'mr mime', 'Mr. Mime', 'hooh', 'ho-oh', 'nidoran♀'].map(t => rows(t)[0])).toEqual([
    ...['Flabébé', 'Flabébé', 'Mr. Mime', 'Mr. Mime', 'Ho-Oh', 'Ho-Oh', 'Nidoran♀'],
  ])
  expect(rows('mime')).toEqual(['Mr. Mime'])
  expect(rows('mewtwo')).toEqual([150])
  expect(rows('mewtw')).toEqual([])
  expect([rows('150'), rows('#150'), rows('0150'), rows('906')]).toEqual([[150], [150], [], []])
  // As the window writes a number.
  for (const text of ['No. 150', 'No.150', 'no 150', '# 150']) expect(rows(text), text).toEqual([150])
  expect(rows('No. 025')).toEqual([25])
  // The two have one name, and neither tells of any other.
  expect([rows('nidoran'), rows('nidora'), rows('gole')]).toEqual([['Nidoran♀', 32], ['Nidoran♀'], []])
  expect(rows('25')).toEqual([25, 'Ho-Oh', ...Array.from({ length: 9 }, (_, i) => 251 + i)])
  expect(desk.search('moch')).toMatchObject({ rows: [{ name: 'Eevee' }], yours: [{ id: 'b', place: 'box', at: 0 }] })
  expect(rows('darc')).toEqual(['Mew'])
  expect(['', ' ', '#', '?!'].map(t => desk.search(t))).toEqual(Array(4).fill({ rows: [], yours: [] }))
})

test('a search asked for again is not worked out again, and is never an old one', () => {
  const named = (nickname: string) => deskOf(at(withParty([member('mew', { nickname })])))
  const desk = named('Mochi')
  const found = desk.search('mochi')
  expect(desk.search(' Mochi')).toBe(found)
  expect([desk.search('zed').yours, desk.search('')]).toEqual([[], { rows: [], yours: [] }])
  expect(desk.search('mochi')).toEqual(found)
  const [before, after] = [found, named('Zed').search('mochi')].map(it => it.yours.length)
  expect([before, after]).toEqual([1, 0])
})

test('an undecided save keeps its region rows', () => {
  const desk = deskOf(at({ ...emptySave(), journey: { ...keptJourney(), isUndecided: true } }))
  expect([desk.isUndecided, desk.regions.length, desk.partner]).toEqual([true, 8, null])
})
