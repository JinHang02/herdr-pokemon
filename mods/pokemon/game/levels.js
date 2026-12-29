// The level a Pokémon comes with, by its place in the evolution table.
import { chooseStage } from './evolution.js'
                                        
import { comesFrom, evolvers, stagesOf } from './evolutions.js'
import { xpForLevel } from './save.js'
                                          
import { SPECIES } from './species-data.js'
                                               

/** Of a region's first partner. */
export const STARTER_LEVEL = 5
const SPAN = 10
// Where the way there asks for no level: one that never evolves, the second of a line, and the third.
const LOWEST = { 1: 20, 2: 30, 3: 40 }         
const LEGENDARY = 50

const levelIn = (stages         ) => Math.min(...stages.map(({ way }) => (way.kind === 'level' ? way.level : Infinity)))
/** The level of its next evolution by level, also of what friendship or a stone makes of it first: Azurill's is Marill's. */
const nextLevel = (species        , form        )         =>
  Math.min(...stagesOf(species, form).map(s => (s.way.kind === 'level' ? s.way.level : nextLevel(s.species, form))))

let reached                                 
/** The level at which `species` is evolved into; undefined where that takes a stone, friendship and the like. */
function reachedAt(species        )                     {
  if (!reached) {
    const ways = [...evolvers()].flatMap(line => line.stages).filter(s => s.way.kind === 'level')
    reached = new Map(ways.map(s => [s.species, levelIn(ways.filter(o => o.species === s.species))]))
  }
  return reached.get(species)
}

function lowest(species        , form = 'regular')         {
  const { stage, tier } = SPECIES[species] 
  const from = comesFrom(species)
  const isFirst = stage === 1 && stagesOf(species, form).length > 0
  const first = isFirst ? Math.ceil(Math.min(30, nextLevel(species, form)) / 3) : LOWEST[stage]
  return Math.max(reachedAt(species) ?? first, tier === 'common' ? 0 : LEGENDARY, from ? lowest(from) : 0)
}

// Worked out once a kind: a box of 960 asks for each at every look, and Herdr cuts long work off.
const ranges = new Map                          ()
/** The lowest and the highest level one comes with: never one at which it evolves. */
export function levelsOf(species        , form        )                   {
  if (!Object.hasOwn(SPECIES, species)) return [STARTER_LEVEL, STARTER_LEVEL]
  const key = `${species} ${form}`
  let range = ranges.get(key)
  if (!range) {
    const low = lowest(species, form)
    const high = Math.min(low + SPAN, nextLevel(species, form) - 1)
    ranges.set(key, (range = [Math.min(low, high), high]))
  }
  return range
}

/** Which of them this one comes with: always the same for the same id. */
export function startLevel({ id, species, form }                                         )         {
  const [low, high] = levelsOf(species, form)
  return chooseStage(id, [...Array(high - low + 1).keys()])  + low
}

/** The least XP one of the save has: what it came with. */
function leastXp(m        , { starters }         )         {
  // One evolved here goes by what it was before: a stone used early is no way to a higher level.
  let { species } = m
  for (let n = m.evolutions, from; n > 0 && (from = comesFrom(species)); n--) species = from
  // A first partner, or one of its kind from a ball: the save doesn't tell them apart.
  const isPartner = m.isCaught && Object.values(starters).some(s => s !== 'due' && s.species === species)
  return xpForLevel(isPartner ? STARTER_LEVEL : startLevel({ ...m, species }))
}

/**
 * Those caught before Pokémon came with a level, or by a computer with an older version, lifted to the one they would
 * have come with.
 * @param extra XP in the ledgers, which counts towards it: no one passes the level of an evolution by the lift.
 * @returns `save` itself when no one is below.
 */
export function lifted(save      , extra                         = {})       {
  let isLifted = false
  const lift = (m        )         => {
    const missing = leastXp(m, save.journey) - m.xp - (Object.hasOwn(extra, m.id) ? extra[m.id]  : 0)
    if (missing <= 0) return m
    isLifted = true
    return { ...m, xp: m.xp + missing }
  }
  const party = save.party.map(lift)
  const box = save.box?.map(lift)
  return isLifted ? { ...save, party, ...(box ? { box } : {}) } : save
}
