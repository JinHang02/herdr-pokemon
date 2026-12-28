// Sample desks for the five windows: saves put together from the game's own data, read as the windows read them.
import type { Act, Desk } from '../src/game/desk'
import { deskOf } from '../src/game/desk-read'
import { genderOf } from '../src/game/evolution'
import { stagesOf } from '../src/game/evolutions'
import { MAX_BAG } from '../src/game/items'
import * as saves from '../src/game/save'
import type { Member, Save } from '../src/game/save'
import { SPECIES } from '../src/game/species-data'
import * as regions from '../src/game/travel-regions'
import type { RegionId, TravelRegion } from '../src/game/travel-regions'
import type { Trouble } from '../src/herdr/game'
import { Away, noticeOf } from '../src/herdr/shared'
import { GENDER_RATES } from './game/fixtures/evolutions'

const { TRAVEL_REGIONS, speciesIn } = regions
const NAMES = Object.keys(SPECIES)
const DAY = 86_400_000
const START = Date.UTC(2026, 11, 1)
const NOW = { landscape: 'lake', phase: 'day' } as const

// ── Saves ──

export const boxed = (id: string, species: string, level: number, more: Partial<Member> = {}): Member => ({
  id,
  species,
  form: 'regular',
  isShiny: false,
  xp: saves.xpForLevel(level) + 3,
  evolutions: 0,
  isCaught: true,
  ...more,
})

export const inParty = (id: string, species: string, level: number, more: Partial<Member> = {}): Member => {
  const m = boxed(id, species, level, {
    gender: genderOf(GENDER_RATES[species], undefined, () => 0.6),
    togetherMs: level * 1_500_000,
    ...more,
  })
  // As the game keeps it once it has been in the party.
  return { next: stagesOf(species, m.form, m.gender), ...m }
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

export const deskFor = (save: Save): Desk => deskOf({ save, cash: 0, now: NOW, isFullMoon: false })
const DESKS = Object.fromEntries(Object.entries(SAVES).map(([name, save]) => [name, deskFor(save)])) as Record<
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
  resting: still(deskFor({ ...SAVES.kanto, isOff: true })),
  offline: {
    ...still(DESKS.kanto),
    trouble: { text: noticeOf(new Away('silent'), 'studio'), isAsking: false, isAway: true },
  },
  waiting: { ...still(DESKS.kanto), doing: { do: 'swap', out: 'p2', in: 'b93' } },
} satisfies Record<string, Scene>
