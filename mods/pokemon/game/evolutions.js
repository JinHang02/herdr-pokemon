// What every species and form becomes, from the mod's own table (evolution-table.ts): no download. The table is read when
// first asked for, never at the start.
                                                           
import { TABLE } from './evolution-table.js'
import { isHoldItem } from './evolution.js'

                                    
// `only`: the stages for one gender, by their place.
                                                                                              

// "raichu:alola=thunder-stone", "lycanroc:dusk=25+dusk", "pangoro=32&dark", "gallade=dawn-stone/m"; "30?" is a level of
// this game's own, where the games ask for what it hasn't.
const STAGE = /^([^:=]+)(:[^=]*)?=([^?+&/]+)(\?)?(?:\+([^&/]+))?(?:&([^/]+))?(?:\/.)?$/

function wayOf(by        , isFallback         , time         , partyType         )      {
  const at = time ? { time: time         } : {}
  if (/^\d/.test(by))
    return {
      kind: 'level',
      level: Number(by),
      ...at,
      ...(partyType ? { partyType } : {}),
      ...(isFallback ? { isFallback } : {}),
    }
  if (by === 'friendship') return { kind: 'friendship', ...at }
  if (by === 'shed') return { kind: 'shed' }
  if (by.startsWith('with-')) return { kind: 'party', species: by.slice(5) }
  return { kind: isHoldItem(by) ? 'hold' : 'item', item: by, ...at }
}

function readStage(text        )        {
  const [, species = '', form, by = '', isFallback, time, type] = STAGE.exec(text) ?? []
  return {
    species,
    ...(form === undefined ? {} : { form: form === ':' ? species : species + form.replace(':', '-') }),
    way: wayOf(by, isFallback !== undefined, time, type),
  }
}

let table                                                                     
function read() {
  if (table) return table
  const lines = new Map              ()
  const from = new Map                ()
  for (const line of TABLE.trim().split('\n')) {
    const [name = '', ...texts] = line.split(' ')
    const [species = '', form = 'regular'] = name.split(':')
    const stages = texts.filter(Boolean).map(readStage)
    const only = new Map              ()
    texts.forEach((t, i) => /\/.$/.test(t) && only.set(i, t.endsWith('f') ? 'female' : 'male'))
    lines.set(name, { species, form, stages, only })
    for (const s of stages) from.set(s.species, species)
  }
  return (table = { lines, from })
}

/** Every species that evolves, and every form that does so its own way. */
export const evolvers = ()                 => read().lines.values()

/** The species `species` comes from. */
export const comesFrom = (species        )                     => read().from.get(species)

const lineFor = (species        , form        ) =>
  (form === 'regular' ? undefined : read().lines.get(`${species}:${form}`)) ?? read().lines.get(species)

/** The one gender that takes `stage`; undefined where the other becomes that species the same way (Meowstic). */
export function onlyFor(species        , form        , stage       )                   {
  const line = lineFor(species, form)
  const only = line?.only.get(line.stages.indexOf(stage))
  const isIt = (s       ) => s.species === stage.species && JSON.stringify(s.way) === JSON.stringify(stage.way)
  return only && line?.stages.some((s, i) => line.only.get(i) !== only && isIt(s)) ? undefined : only
}

/** As nextStages (evolution.ts) reads them from PokeAPI. */
export function stagesOf(species        , form        , gender         )          {
  const line = lineFor(species, form)
  if (!line) return []
  const { stages, only } = line
  return gender === undefined || !only.size ? stages : stages.filter((_, i) => (only.get(i) ?? gender) === gender)
}

/** Whether it still becomes something without a stone: only that does an Everstone hold back. */
export const growsByItself = (m                                                    ) =>
  stagesOf(m.species, m.form, m.gender).some(({ way }) => way.kind !== 'item' && way.kind !== 'shed')
