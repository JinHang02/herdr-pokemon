// `/pokedex <name>`: one species' entry. Its number, types and rarity, what the Pokédex has of it, how it evolves
// (from and into), its forms, and which of yours are that species; fitted to the terminal like the other replies.
import { MAX_FORM_PICKS } from './desk-read.js'
import { evolvedForm } from './evolution.js'
                                      
import { comesFrom, onlyFor, stagesOf } from './evolutions.js'
                                        
import { itemName } from './items.js'
import { readName, slug, spell } from './lookup.js'
                                             
import { RARITIES, rarityOf } from './rarity.js'
import {
  displayName,
  formName,
  nameOf,
  REPLY_INDENT,
  speciesName,
  TIME_TEXT,
  titleCase,
  untimed,
  widthOf,
  wrapSegments,
} from './save.js'
                                          
import { SPECIES } from './species-data.js'

// The most of your Pokémon of one species the entry names; the rest are counted.
const MAX_YOURS = 6

// What `/pokedex <query>` names among `list`: the species and form, or the answer instead (a guess to confirm, or no
// such Pokémon). Null when the query names none (`shiny` alone): the whole Pokédex then.
export function readDexQuery(list           , query        )                       {
  const named = readName(list, query)
  if ('error' in named) return named.error
  if ('guess' in named)
    return `Did you mean ${displayName(named.guess.species, named.guess.form)}? Run /pokedex ${spell(named.guess)}`
  return named.pick
}

// A way to evolve, short enough to sit in brackets after a name: "Water Stone", "Lv 21, female only".
function wayShort(way     , only       )         {
  const when = `${'time' in way && way.time ? `, ${TIME_TEXT[way.time]}` : ''}${only ? `, ${only} only` : ''}`
  if (way.kind === 'level')
    return `Lv ${way.level}${way.partyType ? `, a ${titleCase(way.partyType)}-type in the party` : ''}${when}`
  if (way.kind === 'item') return `${itemName(way.item)}${when}`
  if (way.kind === 'hold') return `holding ${itemName(way.item)}${when}`
  if (way.kind === 'friendship') return `friendship${when}`
  if (way.kind === 'party') return `${speciesName(way.species)} in the party${when}`
  return 'comes along'
}

const formsOf = (species        ) => ['regular', ...Object.keys(SPECIES[species]?.forms ?? {})]

// What one of this species and form becomes, each with its ways together ("Lv 25, by day or Lv 25, at night").
function stepsOf(species        , form        )                                                   {
  const stages = Map.groupBy(stagesOf(species, form), s => s.species)
  return [...stages].flatMap(([into, its]) => {
    const forms = Map.groupBy(its, s => evolvedForm(s, form, formsOf(into)))
    // So many are only looks, which the game picks (Vivillon's patterns).
    const all = forms.size > MAX_FORM_PICKS ? new Map([['regular', its]]) : forms
    // A way without a time, beside one with a time into the same species, is shut at that time.
    const time = its.flatMap(({ way }) => ('time' in way && way.time) || [])[0]
    return [...all].map(([to, by]) => {
      const ways = untimed(by).map(({ way }, i) => {
        const not = time && !('time' in by[i] .way && by[i] .way.time) ? `, not ${TIME_TEXT[time]}` : ''
        return wayShort(way, onlyFor(species, form, by[i] )) + not
      })
      return { species: into, form: to, how: [...new Set(ways)].join(' or ') }
    })
  })
}

// What the pick evolves from and how: "Rattata (Alola) (Lv 20, at night)". The parent's form that leads to the pick's
// own, else to the plain one (nothing evolves into a Mega).
function evolvesFrom({ species, form }      )           {
  const parent = comesFrom(species)
  if (!parent) return []
  const steps = formsOf(parent).flatMap(from =>
    stepsOf(parent, from).flatMap(s => (s.species === species ? [{ ...s, from }] : [])),
  )
  const found = steps.find(s => s.form === form) ?? steps.find(s => s.form === 'regular')
  return found ? [`${displayName(parent, found.from)} (${found.how})`] : []
}

// Columns an item needs beside its label; a terminal narrower than that has them under it instead.
const BESIDE = 24

// `label` then `items` joined by " · ", wrapped under the first item to fit `room` columns (no limit when unknown).
function labelled(label        , items          , room        )           {
  const head = `${label}: `
  const line = head + items.join(' · ')
  if (widthOf(line) <= room) return [line]
  const width = room - head.length
  if (width < BESIDE) return [`${label}:`, ...wrapSegments(items, Math.max(room - 2, 20)).map(l => `  ${l}`)]
  return wrapSegments(items, width).map((text, i) => (i ? ' '.repeat(head.length) : head) + text)
}

// Where one of yours is, as a list line says it: the lead, the party, or its place in the PC box.
const placeOf = (save      , m        ) =>
  save.party[0] === m ? 'lead' : save.party.includes(m) ? 'party' : `PC Box #${(save.box ?? []).indexOf(m) + 1}`

                        
            
                                                                                              
                 
                                                                                                            
            
                                
 

// The entry for a terminal `columns` wide. The first line starts `#133`, no space: `# ` would be a Markdown heading.
export function formatDexEntry({ pick, list, save, levelOf }          , columns = Infinity)         {
  const room = columns > 0 ? columns - REPLY_INDENT : Infinity
  const info = SPECIES[pick.species]
  const types = (pick.form === 'regular' ? undefined : info?.forms[pick.form]?.types) ?? info?.types ?? []
  const rarity = rarityOf(pick.species)
  const seen = save.dex[pick.species]
  const counts = seen && `(${seen.seen} seen, ${seen.caught ?? 0} caught, ${seen.shiny} shiny)`
  const status = !seen ? 'not seen yet' : (seen.caught ?? 0) > 0 ? `caught ✓ ${counts}` : `not caught yet ${counts}`
  const head = [
    `#${pick.dex + 1} ${displayName(pick.species, pick.form)}`,
    ...(types.length ? [types.map(titleCase).join('/')] : []),
    ...(rarity ? [RARITIES[rarity].name.toLowerCase()] : []),
    status,
  ]
  const lines = room < Infinity ? wrapSegments(head, Math.max(room, 20)) : [head.join(' · ')]
  const from = evolvesFrom(pick)
  if (from.length) lines.push(...labelled('Evolves from', from, room))
  const into = stepsOf(pick.species, pick.form).map(s => `${displayName(s.species, s.form)} (${s.how})`)
  lines.push(...labelled('Evolves into', into.length ? into : ['none'], room))
  const forms = (list[pick.dex]?.forms ?? []).filter(f => f !== 'regular').map(formName)
  lines.push(...labelled('Forms', forms.length ? forms : ['none'], room))
  const yours = [...save.party, ...(save.box ?? [])].filter(m => m.species === pick.species)
  const more = yours.length - MAX_YOURS
  const named = yours.slice(0, MAX_YOURS).map(m => `${nameOf(m)} Lv ${levelOf(m)} (${placeOf(save, m)})`)
  lines.push(
    ...labelled('You have', named.length ? [...named, ...(more > 0 ? [`… and ${more} more`] : [])] : ['none'], room),
  )
  return lines.join('\n')
}

// A typeahead row, as commands.ts's own.
                                                                

const SPECIES_NAMES = Object.keys(SPECIES)

// The typeahead's rows while `/pokedex <name>` is typed: every species starting with the words so far (two letters
// at least: one would list a hundred), each with its number, types and what your Pokédex has of it. `wordsBefore`:
// a name's first words already typed (`tapu`), so a row writes only the rest of it.
export function dexRows(wordsBefore          , token        , dex              = {})        {
  const want = slug([...wordsBefore, token].join(' '))
  if (want.length < 2) return []
  return SPECIES_NAMES.flatMap((name, at) => {
    if (!name.startsWith(want) || name.split('-').length <= wordsBefore.length) return []
    const seen = dex[name]
    const status = !seen ? 'not seen yet' : (seen.caught ?? 0) > 0 ? 'caught ✓' : 'seen'
    const types = (SPECIES[name]?.types ?? []).map(titleCase).join('/')
    return [
      {
        text: name.split('-').slice(wordsBefore.length).join(' '),
        ...(wordsBefore.length ? { label: name } : {}),
        description: `#${at + 1} ${speciesName(name)} · ${types} · ${status}`,
      },
    ]
  })
}
