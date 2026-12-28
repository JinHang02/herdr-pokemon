                                                  
                                             
import { moonVisitor } from './moon.js'
import { regionOf } from './travel-regions.js'
                                                
                                      
import { SPECIES } from './species-data.js'

// `moon`: the moon's shape tonight (moon.ts), for the full moon's own visitor.
                     
                      
              
                               
                  
               
 

const RARE_SHARE = 0.01
const FORM_SHARE = 1 / 8
const UNSEEN = 2.5
const STAGE = { 1: 1, 2: 0.75, 3: 0.55 }         
const BABY = 0.4
// Same rule the table's generator uses, for forms a newer sprite list adds.
const NOT_WILD_FORM = [
  /^mega(-[xy])?$/,
  /(^|-)gmax$/,
  /^primal$/,
  /^eternamax$/,
  /^ultra$/,
  /^(galar-)?zen$/,
  /^(school|blade|complete|busted|gulping|gorging|hangry|noice|ash|crowned|unbound|sunshine|eternal)$/,
  /^totem/,
  /^(belle|libre|phd|pop-star|rock-star|cosplay)$/,
  /-cap$/,
  /^starter$/,
  /^(hisui-)?noble$/,
  /^(shadow|ice)-rider$/,
  // Event and gift forms: Spiky-eared Pichu, Dada Zarude, Fancy and Poké Ball Vivillon.
  /^(spiky-eared|dada|fancy|poke-ball)$/,
  // Item-triggered formes.
  /^(therian|origin)$/,
  // Sprites that are no form of their own: a second name for the same look, and Spinda's templates for its spots.
  /(^|-)gen7$/,
  /^(blank|filled)$/,
]

const PLACE                              = {
  meadow: ['normal', 'grass', 'bug', 'electric', 'fairy', 'flying'],
  hills: ['ground', 'normal', 'fighting', 'fire', 'rock', 'flying'],
  mountains: ['rock', 'ground', 'steel', 'ice', 'dragon', 'fighting', 'flying'],
  lake: ['water', 'ice', 'flying', 'bug'],
  forest: ['bug', 'grass', 'poison', 'fairy', 'normal', 'dark'],
}
const TIME                                        = {
  night: { ghost: 2, dark: 2, poison: 2, psychic: 2, fairy: 2 },
  dawn: { flying: 2, psychic: 2 },
  day: { fire: 2, grass: 2, bug: 2, normal: 2 },
  dusk: { flying: 2, psychic: 2, ghost: 1.5 },
}

export function isWildForm(species        , form        )          {
  if (form === 'regular') return true
  const known = SPECIES[species]?.forms[form]
  return known ? known.isWild : !NOT_WILD_FORM.some(r => r.test(form))
}

export function typesOf(species        , form        )           {
  // One this version doesn't know may be called `constructor`.
  const info = Object.hasOwn(SPECIES, species) ? SPECIES[species] : undefined
  return (form === 'regular' ? info?.types : info?.forms[form]?.types) ?? info?.types ?? []
}

// How likely this one is, before the rare/common split. 0 when it is never wild.
export function weightOf(species        , form        , where       , forms           )         {
  if (!isWildForm(species, form)) return 0
  const info = SPECIES[species]
  const others = (forms ?? Object.keys(info?.forms ?? {})).filter(f => f !== 'regular' && isWildForm(species, f))
  // A form the caller's list doesn't offer can't be drawn (and would divide by zero below).
  if (form !== 'regular' && !others.includes(form)) return 0
  const share = form === 'regular' ? (others.length ? 1 - FORM_SHARE : 1) : FORM_SHARE / others.length
  const types = typesOf(species, form)
  const place = types.some(t => PLACE[where.landscape].includes(t)) ? 4 : 1
  const time = Math.max(1, ...types.map(t => TIME[where.phase][t] ?? 1))
  const novelty = (where.dex[species]?.seen ?? 0) > 0 ? 1 : UNSEEN
  const tier = info?.tier ?? 'common'
  const base = !info
    ? 0.5
    : tier === 'common'
      ? Math.sqrt(info.rate / 255) * (info.isBaby ? BABY : STAGE[info.stage])
      : tier === 'mythical'
        ? 0.5
        : 1
  return base * share * place * time * novelty
}

const isRare = (species        ) => (SPECIES[species]?.tier ?? 'common') !== 'common'

                                                                   
let cached                                                        = null

function tables(list           , where       ) {
  const key = [list, where.landscape, where.phase, where.dex, where.region]
  if (cached && cached.key.every((k, i) => k === key[i])) return cached
  const build = (rare         )        => {
    const picks         = []
    const cumulative           = []
    let total = 0
    list.forEach(({ name, forms }, dex) => {
      if (isRare(name) !== rare || regionOf(name)?.id !== where.region) return
      for (const form of forms) {
        const w = weightOf(name, form, where, forms)
        if (w <= 0) continue
        total += w
        picks.push({ dex, species: name, form })
        cumulative.push(total)
      }
    })
    return { picks, total, cumulative }
  }
  cached = { key, rare: build(true), common: build(false) }
  return cached
}

function drawFrom(t       , rand              )                   {
  const x = rand() * t.total
  let lo = 0
  let hi = t.cumulative.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((t.cumulative[mid] ?? 0) <= x) lo = mid + 1
    else hi = mid
  }
  return t.picks[lo]
}

/** @returns a wild pick from `where.region`, or null when none is drawable. */
export function drawWild(list           , where       , rand = Math.random)              {
  const isHere = (name        )          => regionOf(name)?.id === where.region
  const special = moonVisitor(list, where.phase, where.moon ?? -1, rand, isHere)
  if (special) return special
  const { rare, common } = tables(list, where)
  const first = rand() < RARE_SHARE ? rare : common
  const pool = first.total > 0 ? first : first === rare ? common : rare
  return drawFrom(pool, rand) ?? null
}
