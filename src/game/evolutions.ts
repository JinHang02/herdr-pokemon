// What every species and form becomes, from the mod's own table (evolution-table.ts): no download. The table is read when
// first asked for, never at the start.
import type { Gender, Stage, Time, Way } from './evolution'
import { TABLE } from './evolution-table'
import { isHoldItem } from './evolution'

// `only`: the stages for one gender, by their place.
export type Line = { species: string; form: string; stages: Stage[]; only: Map<number, Gender> }

// "raichu:alola=thunder-stone", "lycanroc:dusk=25+dusk", "pangoro=32&dark", "gallade=dawn-stone/m"; "30?" is a level of
// this game's own, where the games ask for what it hasn't.
const STAGE = /^([^:=]+)(:[^=]*)?=([^?+&/]+)(\?)?(?:\+([^&/]+))?(?:&([^/]+))?(?:\/.)?$/

function wayOf(by: string, isFallback: boolean, time?: string, partyType?: string): Way {
  const at = time ? { time: time as Time } : {}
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

function readStage(text: string): Stage {
  const [, species = '', form, by = '', isFallback, time, type] = STAGE.exec(text) ?? []
  return {
    species,
    ...(form === undefined ? {} : { form: form === ':' ? species : species + form.replace(':', '-') }),
    way: wayOf(by, isFallback !== undefined, time, type),
  }
}

let table: { lines: Map<string, Line>; from: Map<string, string> } | undefined
function read() {
  if (table) return table
  const lines = new Map<string, Line>()
  const from = new Map<string, string>()
  for (const line of TABLE.trim().split('\n')) {
    const [name = '', ...texts] = line.split(' ')
    const [species = '', form = 'regular'] = name.split(':')
    const stages = texts.filter(Boolean).map(readStage)
    const only = new Map<number, Gender>()
    texts.forEach((t, i) => /\/.$/.test(t) && only.set(i, t.endsWith('f') ? 'female' : 'male'))
    lines.set(name, { species, form, stages, only })
    for (const s of stages) from.set(s.species, species)
  }
  return (table = { lines, from })
}

/** Every species that evolves, and every form that does so its own way. */
export const evolvers = (): Iterable<Line> => read().lines.values()

/** The species `species` comes from. */
export const comesFrom = (species: string): string | undefined => read().from.get(species)

/** As nextStages (evolution.ts) reads them from PokeAPI. */
export function stagesOf(species: string, form: string, gender?: Gender): Stage[] {
  const { lines } = read()
  const line = (form === 'regular' ? undefined : lines.get(`${species}:${form}`)) ?? lines.get(species)
  if (!line) return []
  const { stages, only } = line
  return gender === undefined || !only.size ? stages : stages.filter((_, i) => (only.get(i) ?? gender) === gender)
}
