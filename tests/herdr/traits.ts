// Saves that have every kind of Pokémon and state the windows have to tell of.
import { FRIENDSHIP_MS } from '../../src/game/evolution'
import { MAX_BOX, xpForLevel } from '../../src/game/save'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { boxed, inParty, saveOf } from '../desk-sample'

const YEAR = 365 * 86_400_000
const TICKETS = TRAVEL_REGIONS.slice(1).map(r => r.id)
const BAG = { 'thunder-stone': 1, 'rare-candy': 3, 'lucky-egg': 1, 'razor-claw': 2, 'kings-rock': 1 }
const LONG = 'WWWWWWWWWWWW'
const eevee = (id: string, more = {}) => boxed(id, 'eevee', 22, { gender: 'male', ...more })

const box = [
  boxed('b0', 'magnemite', 1, { gender: null }),
  boxed('b1', 'eevee', 22, { nickname: 'A', isShiny: true, gender: 'female', heldItem: 'lucky-egg' }),
  eevee('b2'),
  eevee('b3'),
  eevee('b4', { isShiny: true }),
  boxed('b5', 'muk', 60, { form: 'alola' }),
  boxed('b6', 'charizard', 100, { form: 'mega-x', isShiny: true, heldItem: 'razor-claw' }),
  boxed('b7', 'futuremon', 50, { isShiny: true }),
  boxed('b8', 'alcremie', 50, { form: 'caramel-swirl-strawberry' }),
  boxed('b9', 'unown', 20, { form: 'b', isShiny: true, gender: null }),
  boxed('b10', 'haunter', 40, { nickname: 'Bob' }),
  boxed('b11', 'golbat', 30, { nickname: 'Bob', togetherMs: FRIENDSHIP_MS * 0.99 }),
  eevee('b12', { heldItem: 'everstone' }),
  boxed('b13', 'pikachu', 100, {
    form: 'gmax',
    nickname: LONG,
    isShiny: true,
    heldItem: 'soothe-bell',
    gender: 'male',
  }),
  boxed('b14', 'crabominable', 100, { isShiny: true, heldItem: 'strawberry-sweet', gender: 'female' }),
]

export const TRAITS = {
  // The lead has all there is at once; the second is the owner's Gastly, new; the third has been there for years.
  rare: saveOf({
    party: [
      inParty('p0', 'charmander', 40, { nickname: LONG, isShiny: true, heldItem: 'lucky-egg', gender: 'male' }),
      inParty('p1', 'gastly', 3, { isShiny: true, gender: 'female', togetherMs: 0 }),
      inParty('p2', 'pikachu', 100, { isShiny: true, gender: 'male', togetherMs: 3 * YEAR }),
    ],
    box,
    tickets: TICKETS,
    bag: BAG,
    money: 999_999_999_999,
  }),
  // Two ways now, at night, and by an item alone; one of them told not to.
  ways: saveOf({
    party: [
      inParty('p0', 'slowpoke', 40, { heldItem: 'kings-rock', gender: 'female' }),
      inParty('p1', 'rockruff', 40, { heldItem: 'everstone' }),
      inParty('p2', 'golbat', 30, { togetherMs: FRIENDSHIP_MS * 0.99 }),
    ],
    box,
    bag: { ...BAG, 'linking-cord': 1 },
    tickets: TICKETS,
    money: 40_000,
  }),
  // Those a glance can't tell apart but for one sign.
  twins: saveOf({
    party: [
      inParty('p0', 'eevee', 22, { isShiny: true, gender: 'male' }),
      inParty('p1', 'eevee', 22, { gender: 'male' }),
      inParty('p2', 'eevee', 22, { gender: 'female', heldItem: 'soothe-bell' }),
    ],
    box: box.slice(1, 5),
    bag: BAG,
    money: 40_000,
  }),
  // From a newer version of the game, at the first level, without a coin.
  stranger: saveOf({
    party: [
      inParty('p0', 'futuremon', 1, { xp: xpForLevel(2) - 1, isShiny: true }),
      inParty('p1', 'unown', 1, { form: 'b', gender: null }),
    ],
    box: [boxed('b0', 'haunter', 40, { gender: 'male' })],
    spent: 3000,
  }),
  alone: saveOf({
    party: [inParty('p0', 'muk', 99, { form: 'alola', isShiny: true, xp: xpForLevel(100) - 1 })],
    spent: 3000,
  }),
  full: saveOf({
    party: [
      inParty('p0', 'ditto', 100, { gender: null, isShiny: true }),
      inParty('p1', 'haunter', 40),
      inParty('p2', 'wurmple', 20),
    ],
    box: Array.from({ length: MAX_BOX }, (_, i) => ({ ...box[i % box.length]!, id: `b${i}` })),
    tickets: TICKETS,
    bag: BAG,
    money: 5000,
  }),
}
