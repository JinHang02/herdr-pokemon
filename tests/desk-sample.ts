// Sample desks for the four windows: saves put together from the game's own data, read as the windows will read them.
import { LANDSCAPES, PHASES } from '../src/game/backdrop'
import type { Act, Desk, DexRow, EvoStep, Growth, Into, Mon, MonDetail, ShelfItem, Thing } from '../src/game/desk'
import { typesOf, weightOf } from '../src/game/encounter'
import { dueStages, evolvedForm, genderOf, nextStages, pokeapiForm, timeMatches } from '../src/game/evolution'
import type { ChainLink, Stage } from '../src/game/evolution'
import { forSale, itemById, itemName, ITEMS, MAX_BAG } from '../src/game/items'
import { slug } from '../src/game/lookup'
import * as saves from '../src/game/save'
import type { Member, Save } from '../src/game/save'
import { SPECIES } from '../src/game/species-data'
import * as regions from '../src/game/travel-regions'
import type { RegionId, TravelRegion } from '../src/game/travel-regions'
import type { Trouble } from '../src/herdr/game'
import { Away, noticeOf } from '../src/herdr/shared'
import { GENDER_RATES } from './game/fixtures/evolutions'
import { chainFor } from './game/paths'

const { TRAVEL_REGIONS, speciesIn, regionById, regionOf } = regions
const NAMES = Object.keys(SPECIES)
const DAY = 86_400_000
const START = Date.UTC(2026, 11, 1)
const NOW = { landscape: 'lake', phase: 'day' } as const

// ── Saves ──

// How a Pokémon evolves, as the game looks it up once it has been in the party.
const stagesOf = (m: Member): Stage[] => {
  const chain = chainFor(m.species)
  return chain ? nextStages(chain, m.species, pokeapiForm(m.species, m.form), m.gender, formsOf(m.species)) : []
}

const boxed = (id: string, species: string, level: number, more: Partial<Member> = {}): Member => ({
  id,
  species,
  form: 'regular',
  isShiny: false,
  xp: saves.xpForLevel(level) + 3,
  evolutions: 0,
  isCaught: true,
  ...more,
})

const inParty = (id: string, species: string, level: number, more: Partial<Member> = {}): Member => {
  const m = boxed(id, species, level, {
    gender: genderOf(GENDER_RATES[species], undefined, () => 0.6),
    togetherMs: level * 1_500_000,
    ...more,
  })
  return { next: stagesOf(m), ...m }
}

// A box of `count` from what `regions` hold: twins, shinies, held items, and one in three that has been in the party.
const boxOf = (count: number, from: string[]): Member[] =>
  Array.from({ length: count }, (_, i) =>
    (i % 3 ? boxed : inParty)(`b${i}`, from[(i * 7919) % from.length]!, 2 + ((i * 7) % 44), {
      ...(i % 29 === 5 ? { isShiny: true } : {}),
      ...(i % 17 === 4 ? { heldItem: i % 2 ? 'lucky-egg' : 'soothe-bell' } : {}),
    }),
  )

// `share` of each region's species, scattered over it.
const some = (r: TravelRegion, share: number) => {
  const all = speciesIn(r)
  return all.filter((_, i) => (i * 7919) % all.length < Math.round(all.length * share))
}

// `released`: caught once, and let go.
type Told = Partial<Save> & { money?: number; sighted?: string[]; released?: string[]; tickets?: RegionId[] }
export function saveOf({
  money = saves.STARTING_MONEY,
  sighted = [],
  released = [],
  tickets = [],
  ...rest
}: Told): Save {
  let save: Save = { ...saves.emptySave(), ...rest, earned: money - saves.STARTING_MONEY }
  const current = tickets.at(-1) ?? 'kanto'
  if (!rest.journey) save.journey = { ...save.journey, tickets, current }
  const mine = [...save.party, ...(save.box ?? [])]
  const meet = (species: string, isShiny = false) => {
    const at = START + (NAMES.indexOf(species) % 23) * DAY
    save = saves.recordSeen(save, species, isShiny, at)
    return at
  }
  for (const species of sighted) meet(species)
  for (const species of released) save = saves.recordCaught(save, species, meet(species))
  for (const m of mine) {
    const at = meet(m.species, m.isShiny)
    if (m.isCaught) save = saves.recordCaught(save, m.species, at)
  }
  return save
}

// ── Reading them, as the game's own builders will ──

const thing = (id: string): Thing => {
  const { name = id, color = '' } = itemById(id) ?? {}
  return { id, name, color }
}
const unique = <T>(list: T[]) => [...new Map(list.map(it => [JSON.stringify(it), it])).values()]
const formsOf = (species: string) => Object.keys(SPECIES[species]?.forms ?? {})
// The form an evolution ends in. More than three of one species are only looks (Vivillon's patterns), which the game picks.
const formAfter = (s: Stage, form: string, among: Stage[] = []) => {
  const formOf = (it: Stage) => evolvedForm(it, form, ['regular', ...formsOf(it.species)])
  const forms = new Set(among.filter(it => it.species === s.species).map(formOf))
  return forms.size > 3 ? 'regular' : formOf(s)
}
const numberOf = (species: string) => NAMES.indexOf(species) + 1

export function deskOf(save: Save, rev = 1): Desk {
  const { journey, dex, party, box = [] } = save
  const isSeen = (species: string) => Object.hasOwn(dex, species)
  const unseen = NAMES.filter(n => !isSeen(n)).map(saves.speciesName)
  const secret = new RegExp(`(?:\\ban? )?(?:Galarian )?(?<![\\w-])(?:${unseen.join('|')})(?![\\w-])`, 'g')
  // Some of the game's sentences name a species ("An item to be held by Clamperl").
  const hush = (text: string) => (unseen.length ? text.replace(secret, 'a certain Pokémon') : text)

  const intoOf = (species: string, form = 'regular'): Into => ({
    number: numberOf(species),
    form,
    name: isSeen(species) ? saves.displayName(species, form) : null,
  })
  const targetOf = (s: Stage, m: Member) => intoOf(s.species, formAfter(s, m.form, m.next))
  const due = (m: Member, level = saves.level(m.xp)) => {
    const others = party.some(p => p.id === m.id) ? party : [...party, m]
    return dueStages(m.next ?? [], {
      level,
      phase: NOW.phase,
      ...(m.heldItem ? { heldItem: m.heldItem } : {}),
      togetherMs: m.togetherMs ?? 0,
      party: others.map(p => p.species),
      partyTypes: others.flatMap(p => typesOf(p.species, p.form)),
    })
  }
  const mon =
    (place: Mon['place']) =>
    (m: Member, at: number): Mon => ({
      id: m.id,
      place,
      at,
      species: m.species,
      form: m.form,
      number: numberOf(m.species) || null,
      region: regionOf(m.species)?.id ?? null,
      name: saves.callOf(m),
      kind: saves.displayName(m.species, m.form),
      level: saves.level(m.xp),
      isShiny: m.isShiny,
      ...(m.gender === undefined ? {} : { gender: m.gender }),
      types: typesOf(m.species, m.form),
      ...(m.heldItem ? { held: thing(m.heldItem) } : {}),
      ready: !m.next ? 'unknown' : due(m).length ? 'yes' : 'no',
    })
  const mons = { party: party.map(mon('party')), box: box.map(mon('box')) }
  const members = [...party, ...box]
  const all = [...mons.party, ...mons.box]

  const row = (species: string): DexRow => {
    const seen = dex[species]
    const info = SPECIES[species]!
    return {
      number: numberOf(species),
      region: regionOf(species)!.id,
      state: !seen ? 'unseen' : seen.caught ? 'caught' : 'seen',
      species: seen ? species : null,
      name: seen ? saves.speciesName(species) : null,
      types: seen ? info.types : [],
      tier: seen ? info.tier : null,
      firstSeen: seen?.first || null,
    }
  }

  const growth = (m: Member, isInParty: boolean): Growth[] => {
    const stop = !isInParty
      ? 'Only a Pokémon in your party can evolve.'
      : m.heldItem === 'everstone'
        ? "It holds an Everstone, so it won't evolve."
        : undefined
    const byItem = (m.next ?? []).flatMap(s => {
      if (s.way.kind !== 'item') return []
      const isTime = timeMatches(s.way.time, NOW.phase)
      const off = stop ?? (s.way.time && !isTime ? `Only ${saves.TIME_TEXT[s.way.time]}.` : undefined)
      const item = { ...thing(s.way.item), count: save.bag?.[s.way.item] ?? 0 }
      return [{ into: targetOf(s, m), item, ...(off ? { off } : {}) }]
    })
    return [
      ...unique(due(m).map(s => targetOf(s, m))).map(into => ({ into, ...(stop ? { off: stop } : {}) })),
      ...byItem,
    ]
  }

  const detail = (id: string): MonDetail | null => {
    const at = all.findIndex(m => m.id === id)
    const [it, m] = [all[at], members[at]]
    if (!it || !m) return null
    const isInParty = it.place === 'party'
    const top = it.level >= saves.MAX_LEVEL
    const level = Math.min(saves.MAX_LEVEL, it.level + 1)
    const isLast = isInParty && party.length === 1
    const isBagFull = m.heldItem !== undefined && (save.bag?.[m.heldItem] ?? 0) >= MAX_BAG
    const needsOne = 'Your party needs at least one.'
    const candyOff = top
      ? `Already at the top level, ${saves.MAX_LEVEL}.`
      : save.bag?.['rare-candy']
        ? undefined
        : 'You have no Rare Candy.'
    const off: Record<keyof MonDetail['off'], string | false> = {
      swap: save.isOff
        ? 'Your Pokémon are resting.'
        : isInParty
          ? !box.length && 'Your box is empty.'
          : !party.length && 'Your party is empty.',
      toParty: isInParty
        ? 'It is in your party.'
        : party.length >= saves.MAX_PARTY && 'Your party is full. Swap instead.',
      toBox: !isInParty
        ? 'It is in your box.'
        : isLast
          ? needsOne
          : saves.isBoxFull(save) && `Your box is full (${saves.MAX_BOX}). Release one first, or swap.`,
      lead: isInParty && !it.at && 'It leads now.',
      give: !isInParty && 'Only a Pokémon in your party can be given an item.',
      take: !m.heldItem ? 'It holds nothing.' : isBagFull && saves.bagFull(itemName(m.heldItem)),
      release: isLast ? needsOne : isBagFull && saves.bagFull(itemName(m.heldItem!)),
    }
    return {
      ...it,
      xp: m.xp,
      toNext: saves.xpToNext(m.xp),
      together: saves.formatSpan(m.togetherMs ?? 0),
      friendship: saves.friendship(m.togetherMs ?? 0),
      isByBall: m.isCaught === true,
      ...(m.evolvedAt ? { evolvedAt: m.evolvedAt } : {}),
      evolves: hush(saves.evolvesText(m)),
      growth: m.next ? growth(m, isInParty) : null,
      ...(isInParty
        ? {
            candy: {
              level,
              into: top ? [] : unique(due(m, level).map(s => targetOf(s, m))),
              ...(candyOff ? { off: candyOff } : {}),
            },
          }
        : {}),
      off: Object.fromEntries(Object.entries(off).filter(([, why]) => why)),
    }
  }

  const money = saves.balanceOf(save, 0)
  const isPartial = members.some(m => !m.next)
  const shelf = (): ShelfItem[] => [
    ...forSale().map((i): ShelfItem => {
      const owned = save.bag?.[i.id] ?? 0
      const most = Math.min(MAX_BAG - owned, Math.floor(money / i.price))
      const works = members.flatMap(m =>
        (m.next ?? [])
          .filter(s => (s.way.kind === 'item' || s.way.kind === 'hold') && s.way.item === i.id)
          .map(s => ({ id: m.id, from: intoOf(m.species, m.form), into: targetOf(s, m) })),
      )
      return {
        ...thing(i.id),
        tab: i.tab,
        kind: i.kind,
        price: i.price,
        text: hush(i.text),
        owned,
        most,
        ...(most
          ? {}
          : { off: owned >= MAX_BAG ? saves.bagFull(i.name) : `You need ${saves.formatMoney(i.price - money)} more.` }),
        fits: unique(works.map(({ id, into }) => ({ id, into }))),
        uses: unique(works.map(({ from, into }) => ({ from, into }))),
        isPartial: i.kind !== 'candy' && isPartial,
      }
    }),
    ...TRAVEL_REGIONS.map((r): ShelfItem => {
      const state = regions.ticketState(journey, dex, r)
      const price = regions.TICKET_PRICE
      const off = journey.isUndecided
        ? 'Choose first: keep your save, or start fresh.'
        : state === 'owned'
          ? 'You own this ticket.'
          : state === 'unavailable'
            ? 'Not open yet.'
            : money < price && `You need ${saves.formatMoney(price - money)} more.`
      return {
        id: `ticket-${r.id}`,
        name: `${r.name} ferry ticket`,
        color: r.color,
        tab: 'Tickets',
        kind: 'ticket',
        price,
        text: `Sails you to ${r.name} and back, as often as you like.`,
        owned: state === 'owned' ? 1 : 0,
        most: off ? 0 : 1,
        ...(off ? { off } : {}),
        fits: [],
        uses: [],
        isPartial: false,
        ticket: { region: r.id, state },
      }
    }),
  ]

  const partnerOf = regions.dueStarter(journey)
  return {
    rev,
    ...mons,
    money,
    bag: ITEMS.flatMap(i => (save.bag?.[i.id] ? [{ ...thing(i.id), kind: i.kind, count: save.bag[i.id]! }] : [])),
    regions: TRAVEL_REGIONS.map((r, i) => {
      const species = speciesIn(r)
      const seen = regions.seenIn(dex, r)
      const needed = TRAVEL_REGIONS[i + 1] ? regions.requiredSeen(r) : null
      const types = Map.groupBy(
        species.flatMap(n => SPECIES[n]!.types),
        t => t,
      )
      return {
        id: r.id,
        name: r.name,
        color: r.color,
        first: numberOf(species[0]!),
        last: r.last,
        isHere: journey.current === r.id,
        ticket: regions.ticketState(journey, dex, r),
        seen,
        caught: species.filter(n => dex[n]?.caught).length,
        total: species.length,
        needed,
        toSee: Math.max(0, (needed ?? 0) - seen),
        types: [...types].sort((a, b) => b[1].length - a[1].length).flatMap(([t], n) => (n < 3 ? [t] : [])),
        starters: r.starters.map(row),
      }
    }),
    next: regions.nextOf(journey)?.id ?? null,
    partner: partnerOf
      ? {
          region: partnerOf,
          choices: regionById(partnerOf).starters.map(species => ({
            species,
            number: numberOf(species),
            name: saves.speciesName(species),
            types: SPECIES[species]!.types,
          })),
        }
      : null,
    now: NOW,
    isResting: save.isOff === true,
    isAuto: save.evolution === 'auto',
    isUndecided: journey.isUndecided === true,
    detail,
    dex: region => (region ? speciesIn(regionById(region)) : NAMES).map(row),
    page(number) {
      const species = NAMES[number - 1]
      if (!species) return null
      const entry = dex[species]
      const region = regionOf(species)!.id
      // Where the game's own odds are above their lowest.
      const best = <T>(list: T[], weight: (it: T) => number) => {
        const odds = list.map(weight)
        return list.filter((_, i) => odds[i]! > Math.min(...odds))
      }
      const odds = (where: object) => weightOf(species, 'regular', { ...NOW, dex: {}, region, ...where })
      return {
        ...row(species),
        seen: entry?.seen ?? 0,
        caught: entry?.caught ?? 0,
        shiny: entry?.shiny ?? 0,
        forms: entry ? formsOf(species).map(saves.titleCase) : [],
        places: best(LANDSCAPES, landscape => odds({ landscape })),
        times: best(PHASES, phase => odds({ phase })),
        isRare: SPECIES[species]!.tier !== 'common',
        yours: all.filter(m => m.species === species),
      }
    },
    search(text) {
      const want = slug(text.replace('#', ''))
      const yours = want ? all.filter(m => m.name !== m.kind && slug(m.name).includes(want)) : []
      const isIt = (n: string) =>
        /^\d+$/.test(want)
          ? String(numberOf(n)) === want || String(numberOf(n)).padStart(3, '0').startsWith(want)
          : n === want || (isSeen(n) && n.includes(want)) || yours.some(m => m.species === n)
      return { rows: want ? NAMES.filter(isIt).map(row) : [], yours }
    },
    shelf,
  }
}

/** The family of a species, as the game finds it once it is looked up: one tree, and one for each form that goes its own way. */
export function familyOf(save: Save, number: number): EvoStep[] {
  const rows = deskOf(save).dex()
  const isUnseen = (species: string) => !rows[numberOf(species) - 1]?.name
  const wayOf = ({ way, ...s }: Stage, m: Member) => ({
    text:
      way.kind === 'shed'
        ? 'comes along'
        : way.kind === 'party' && isUnseen(way.species)
          ? 'with a certain Pokémon in the party'
          : saves.evolvesText({ ...m, next: [{ ...s, way }] }).replace(/^evolves | \(.*/g, ''),
    ...('item' in way ? { item: way.item } : {}),
  })
  const step = (link: ChainLink, form: string, ways: EvoStep['ways']): EvoStep => {
    const m = boxed('', link.species.name, 1, { form })
    const known = rows[numberOf(m.species) - 1]!
    const stages = nextStages(link, m.species, pokeapiForm(m.species, form), undefined, formsOf(m.species))
    return {
      ...known,
      name: known.name && saves.displayName(m.species, form),
      form,
      ways,
      next: link.evolves_to.flatMap(to => {
        const into = stages.filter(s => s.species === to.species.name && SPECIES[s.species])
        const byForm = Map.groupBy(into, s => formAfter(s, form, into))
        return [...byForm].map(([after, by]) => step(to, after, unique(by.map(s => wayOf(s, m)))))
      }),
    }
  }
  const species = NAMES[number - 1]!
  const root = chainFor(species) ?? { species: { name: species }, evolves_to: [] }
  const asked = root.evolves_to.flatMap(c => c.evolution_details ?? []).map(d => d.required_pokemon_form?.name)
  const own = formsOf(root.species.name).filter(f => asked.includes(pokeapiForm(root.species.name, f)))
  const family = ['regular', ...own].map(form => step(root, form, []))
  // Manaphy's chain starts with Phione, which never becomes it.
  const isIn = (it: EvoStep): boolean => it.number === number || it.next.some(isIn)
  return family.some(isIn) ? family : [step({ species: { name: species }, evolves_to: [] }, 'regular', [])]
}

// ── The samples ──

const BAG = { 'thunder-stone': 1, 'rare-candy': 3, 'lucky-egg': 1 }
const [KANTO, JOHTO, HOENN, SINNOH, UNOVA, KALOS, ALOLA, GALAR] = TRAVEL_REGIONS as TravelRegion[]
const kanto = some(KANTO!, 0.38)
// A box holds only some of what was seen.
const part = (list: string[]) => list.filter((_, i) => i % 5 < 3)
const sinnoh = [some(KANTO!, 0.9), some(JOHTO!, 0.8), some(HOENN!, 0.7), some(SINNOH!, 0.65)].flat()
const everywhere = [
  ...speciesIn(KANTO!),
  ...speciesIn(JOHTO!),
  ...[HOENN!, SINNOH!, UNOVA!, KALOS!, ALOLA!, GALAR!].flatMap(r => some(r, 0.9)),
]
const charmander = inParty('p0', 'charmander', 5)
const kantoParty = [
  inParty('p0', 'charmeleon', 24, { heldItem: 'lucky-egg', evolutions: 1, evolvedAt: START + 9 * DAY }),
  inParty('p1', 'kakuna', 12),
  inParty('p2', 'pikachu', 19, { nickname: 'Volt' }),
]

export const SAVES = {
  newPlayer: saveOf({ journey: regions.newJourney() }),
  onePokemon: saveOf({ party: [charmander] }),
  roomInParty: saveOf({ party: kantoParty.slice(0, 2), box: boxOf(12, part(kanto)), sighted: kanto, bag: BAG }),
  // Mochi came by name: it is yours, but wasn't caught.
  kanto: saveOf({
    party: kantoParty,
    box: [...boxOf(93, part(kanto)), boxed('b93', 'eevee', 14, { nickname: 'Mochi', isCaught: undefined })],
    sighted: kanto,
    bag: BAG,
    money: 18_000,
  }),
  // The box is full, and the Unova ticket can be bought.
  sinnoh: saveOf({
    party: [
      inParty('p0', 'luxray', 41),
      inParty('p1', 'gardevoir', 38, { gender: 'female' }),
      inParty('p2', 'togekiss', 44, { nickname: 'Sky' }),
    ],
    box: boxOf(saves.MAX_BOX, part(sinnoh)),
    sighted: sinnoh,
    tickets: ['johto', 'hoenn', 'sinnoh'],
    bag: { ...BAG, 'dusk-stone': 2 },
    money: 212_400,
  }),
  allRegions: saveOf({
    party: [
      inParty('p0', 'corviknight', 62),
      inParty('p1', 'raichu', 57, { form: 'alola' }),
      inParty('p2', 'greninja', 100, { isShiny: true }),
    ],
    // One from a newer version of the game.
    box: [...boxOf(600, part(everywhere)), boxed('b600', 'futuremon', 50)],
    sighted: everywhere,
    released: [...speciesIn(KANTO!), ...speciesIn(JOHTO!)],
    tickets: TRAVEL_REGIONS.slice(1).map(r => r.id),
    bag: { ...BAG, 'fire-stone': MAX_BAG, 'linking-cord': 3 },
    money: 1_284_000,
  }),
  undecided: saveOf({ party: kantoParty, journey: { ...regions.keptJourney(), isUndecided: true } }),
}

const DESKS = Object.fromEntries(Object.entries(SAVES).map(([name, save]) => [name, deskOf(save)])) as Record<
  keyof typeof SAVES,
  Desk
>

// What a window has to go by: the desk, null until the save is there; what keeps the game waiting, if anything; and the
// change on its way, with every button off until its answer.
export type Scene = { desk: Desk | null; trouble: Trouble | null; doing: Act | null }
const still = (desk: Desk | null): Scene => ({ desk, trouble: null, doing: null })

export const SCENES = {
  ...(Object.fromEntries(Object.entries(DESKS).map(([name, desk]) => [name, still(desk)])) as Record<
    keyof typeof SAVES,
    Scene
  >),
  loading: still(null),
  resting: still(deskOf({ ...SAVES.kanto, isOff: true })),
  offline: {
    ...still(DESKS.kanto),
    trouble: { text: noticeOf(new Away('silent'), 'studio'), isAsking: false, isAway: true },
  },
  waiting: { ...still(DESKS.kanto), doing: { do: 'swap', out: 'p2', in: 'b93' } },
} satisfies Record<string, Scene>
