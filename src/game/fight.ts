// The fight's rules, pure: which moves a Pokémon has, what a hit takes of 100 health, what comes back, and what they earn.
import type { Move, MoveRow } from './bout'
import { typesOf } from './encounter'
import { titleCase } from './items'
import { LEARNED, MOVES } from './moves-table'
import { earned } from './save'
import type { Member, Save } from './save'
import { SPECIES } from './species-data'

export type Fighter = Pick<Member, 'species' | 'form'> & { level: number }

export const FULL = 100
const HIT = 0.35
const OWN_TYPE = 1.5
// Of what comes back: at full strength one alone, at equal level, would faint far too often.
const BACK = 0.5

// Type against type, as in the games: twice, half and nothing. What isn't here is once.
const CHART: Record<string, [twice: string, half: string, nothing: string]> = {
  normal: ['', 'rock steel', 'ghost'],
  fighting: ['normal rock steel ice dark', 'flying poison bug psychic fairy', 'ghost'],
  flying: ['fighting bug grass', 'rock steel electric', ''],
  poison: ['grass fairy', 'poison ground rock ghost', 'steel'],
  ground: ['poison rock steel fire electric', 'bug grass', 'flying'],
  rock: ['flying bug fire ice', 'fighting ground steel', ''],
  bug: ['grass psychic dark', 'fighting flying poison ghost steel fire fairy', ''],
  ghost: ['ghost psychic', 'dark', 'normal'],
  steel: ['rock ice fairy', 'steel fire water electric', ''],
  fire: ['bug steel grass ice', 'rock fire water dragon', ''],
  water: ['ground rock fire', 'water grass dragon', ''],
  grass: ['ground rock water', 'flying poison bug steel fire grass dragon', ''],
  electric: ['flying water', 'grass electric dragon', 'ground'],
  psychic: ['fighting poison', 'steel psychic', 'dark'],
  ice: ['flying ground grass dragon', 'steel fire water ice', ''],
  dragon: ['dragon', 'steel', 'fairy'],
  dark: ['ghost psychic', 'fighting dark fairy', ''],
  fairy: ['fighting dragon dark', 'poison steel fire', ''],
}
function against(type: string, target: string): number {
  const [twice, half, nothing] = CHART[type]!.map(list => list.split(' ').includes(target))
  return twice ? 2 : half ? 0.5 : nothing ? 0 : 1
}

const NAMES: Record<string, string> = {
  'freeze-dry': 'Freeze-Dry',
  'multi-attack': 'Multi-Attack',
  'power-up-punch': 'Power-Up Punch',
  'x-scissor': 'X-Scissor',
}
const OF_FORM = new Set(['judgment', 'multi-attack'])
const STRUGGLE: Move = { id: 'struggle', name: 'Struggle', type: null, power: 50, isFar: false }
let table: Map<string, Move[]> | undefined
function read(): Map<string, Move[]> {
  const moves = new Map(
    MOVES.trim()
      .split('\n')
      .flatMap(line => {
        const [type = '', ...all] = line.split(' ')
        return all.map((text): [string, Move] => {
          const [id = '', power = ''] = text.split('=')
          const name = NAMES[id] ?? titleCase(id)
          return [id, { id, name, type, power: parseInt(power), isFar: power.endsWith('~') }]
        })
      }),
  )
  return new Map(
    LEARNED.trim()
      .split('\n')
      .map(line => {
        const [who = '', ...ids] = line.split(' ')
        const learned = ids.map(id => moves.get(id)!)
        return [who, learned.length === 1 ? [...learned, STRUGGLE] : learned.length ? learned : [STRUGGLE]]
      }),
  )
}
/** Its strong move, then its light one. */
export function movesOf({ species, form }: Pick<Fighter, 'species' | 'form'>): Move[] {
  table ??= read()
  // One of a newer version has no line.
  const moves = table.get(`${species}:${form}`) ?? table.get(species) ?? [STRUGGLE]
  // Arceus's Judgment and Silvally's Multi-Attack are of the type of its form; that of the type ??? keeps it plain.
  return moves.map(m => (OF_FORM.has(m.id) && Object.hasOwn(CHART, form) ? { ...m, type: form } : m))
}

// Weaker than any hit of a real move: a quarter of the weakest, which has 35, is more.
const LAST_RESORT: Move = { ...STRUGGLE, power: 8 }
/** Its moves against `at`: where neither does anything, Struggle stands in the light one's place. */
export function movesAgainst(by: Fighter, at: Fighter): Move[] {
  const moves = movesOf(by)
  return moves.some(move => hitOf(move, by, at).takes) ? moves : [moves[0]!, LAST_RESORT]
}

export type Hit = { move: Move; times: number; takes: number }
/** What `move` of `by` takes of `at`: no luck in it. */
export function hitOf(move: Move, by: Fighter, at: Fighter, isBack = false): Hit {
  const { type, power } = move
  const on = (target: string) => (move.id === 'freeze-dry' && target === 'water' ? 2 : against(type!, target))
  const times = type ? typesOf(at.species, at.form).reduce((n, target) => n * on(target), 1) : 1
  const own = type && typesOf(by.species, by.form).includes(type) ? OWN_TYPE : 1
  const levels = (2 * by.level) / (by.level + at.level)
  const takes = times && Math.max(1, Math.round(power * HIT * (isBack ? BACK : 1) * own * times * levels))
  return { move, times, takes }
}
/** What `wild` hits `at` back with: its strong move, or its light one where that does nothing, a weak Struggle at the last. */
export const hitBack = (wild: Fighter, at: Fighter): Hit =>
  movesAgainst(wild, at)
    .map(move => hitOf(move, wild, at, true))
    .find(hit => hit.takes)!

export const noteOf = (times: number): MoveRow['note'] =>
  times > 1 ? 'super effective' : times === 1 ? undefined : times ? 'not very effective' : 'no effect'

/** One nobody wants to defeat by a slip. */
export const isDear = (species: string, isShiny: boolean) =>
  isShiny || (Object.hasOwn(SPECIES, species) && SPECIES[species]!.tier !== 'common')

/** The capture rate of one with so much health left: a third of its own while it has all. */
export const rateAt = (rate: number, hp: number) => (rate * (3 * FULL - 2 * hp)) / (3 * FULL)

/** `s` with the XP of one defeated: to each its level. No ₽ with it, as the agents' work pays: so not by a ledger. */
export const rewarded = (s: Save, level: number): Save => ({
  ...s,
  party: s.party.map(m => ({ ...m, xp: m.xp + earned(m, level) })),
})
