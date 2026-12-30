// The Mart for every species and every form of the game's data: who it offers an item to, and what it says that item
// evolves, is what the game's own change (changeOf) does, and nothing not seen is told.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Act, Desk } from '../../src/game/desk'
import { deskOf } from '../../src/game/desk-read'
import { changeOf } from '../../src/game/desk-do'
import { stagesOf } from '../../src/game/evolutions'
import { forSale } from '../../src/game/items'
import { REGIONS } from '../../src/game/region'
import type { Region } from '../../src/game/region'
import { displayName, level, speciesName } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import type { MartPlace } from '../../src/herdr/view-mart'
import { boxed, saveOf } from '../desk-sample'
import { drawn } from './stand-in'

const { mart, wareOf } = await import('../../src/herdr/view-mart')

const NAMES = Object.keys(SPECIES)
const formsOf = (species: string) => ['regular', ...Object.keys(SPECIES[species]!.forms)]
const KINDS = NAMES.flatMap(species => formsOf(species).map(form => ({ species, form })))
const ITEMS = forSale()
const BAG = Object.fromEntries(ITEMS.map(i => [i.id, 1]))
const ALL_SEEN = Object.fromEntries(NAMES.map(name => [name, { seen: 1, caught: 1, firstSeen: 1 }]))
// Each hour a way may wait for, the full moon too.
const HOURS = [
  { phase: 'day', isFullMoon: false },
  { phase: 'dusk', isFullMoon: false },
  { phase: 'night', isFullMoon: false },
  { phase: 'night', isFullMoon: true },
] as const

/** Each gender it has that decides something about its ways. */
const gendersOf = (species: string, form: string) => {
  const [female, male] = (['female', 'male'] as const).map(g => JSON.stringify(stagesOf(species, form, g)))
  return female === male ? [undefined] : (['female', 'male'] as const)
}
/** All any of its ways leads to, and every form of that: the game says which of these it does. */
const candidatesOf = (species: string, form: string) => [
  ...new Map(
    stagesOf(species, form).flatMap(s =>
      formsOf(s.species).map(f => [`${s.species}|${f}`, { number: NAMES.indexOf(s.species) + 1, form: f }] as const),
    ),
  ).values(),
]

function setUp(m: Member, { phase, isFullMoon }: (typeof HOURS)[number], dex: Save['dex'], region?: Region) {
  const save = saveOf({ money: 9_000_000, party: [m], box: [{ ...m, id: 'b' }], bag: BAG })
  save.dex = dex
  if (region) save.region = region
  const standing = (s: Save) => ({ save: s, cash: 0, now: { landscape: 'lake' as const, phase }, isFullMoon })
  const run = (act: Act, from = save) => changeOf(act as any, { standingOf: standing, now: 0 })(from, {})
  return { save, run, desk: () => deskOf(standing(save)) }
}
const on = (desk: Desk, id: string): MartPlace => mart.arrive(mart.start(desk), { to: 'mart', at: id }, desk)

test(`for each of the ${NAMES.length} species and its forms, ${KINDS.length} kinds, the Mart offers what the game does`, () => {
  const wrong: string[] = []
  let kinds = 0
  // That the loop looked at something: what it saw happen.
  const seen = { evolved: new Set<string>(), pairs: 0, told: 0 }
  for (const { species, form } of KINDS) {
    kinds++
    const isTimed = stagesOf(species, form).some(s => 'time' in s.way && s.way.time)
    // Where a way leads to a form of its own, the chosen region decides.
    const regions = stagesOf(species, form).some(s => s.form) ? [undefined, ...REGIONS] : [undefined]
    // By item, over every gender, hour and region: what it was seen to lead to, and what the shop says.
    const became = new Map<string, Set<string>>()
    const told = new Map<string, Set<string>>()
    // What is held to evolve: to whom of it the Mart offers it, and who evolves by it at any hour.
    const [offered, evolves] = [new Set<string>(), new Set<string>()]
    for (const region of regions)
      for (const gender of gendersOf(species, form)) {
        // Every other one shiny: its picture is asked for as that.
        const isShiny = kinds % 2 === 0
        const m = boxed('m', species, 50, { form, isShiny, ...(gender ? { gender } : {}) })
        const candidates = candidatesOf(species, form)
        for (const hour of isTimed ? HOURS : HOURS.slice(0, 1)) {
          const { run, save, desk: deskNow } = setUp(m, hour, ALL_SEEN, region)
          const desk = deskNow()
          const can = (from: Save, item?: string) =>
            candidates.flatMap(into => {
              const made = run(
                { do: 'evolve', id: 'm', into, ...(item ? { item } : {}), as: `${species}|${form}` },
                from,
              )
              const now = made.save.party[0]!
              return made.isError ? [] : [`${now.species}|${now.form}`]
            })
          const unaided = can(save)
          for (const item of ITEMS) {
            const what = `${species}/${form}/${gender ?? '-'} ${item.id} ${hour.phase}${hour.isFullMoon ? ' full moon' : ''}`
            const s = on(desk, item.id)
            const ware = wareOf(s, desk)!
            const tile = ware.works.choices.find(c => c.mon?.id === 'm')
            let after: string[] = []
            if (item.kind === 'evolve') {
              after = can(save, item.id)
              const isLive = Boolean(tile && 'set' in tile && !tile.off)
              if (isLive !== after.length > 0) wrong.push(`${what}: offered ${isLive}, the game does ${after}`)
              if (isLive) {
                const asked = mart.question!({ ...s, ask: 'use m' }, desk)!
                const made = run(asked.act)
                const now = made.save.party[0]!
                if (made.isError || !asked.text.startsWith(`It becomes ${displayName(now.species, now.form)}.`))
                  wrong.push(`${what}: asked "${asked.text}", got ${now.species}/${now.form}: ${made.text}`)
              }
            } else if (item.kind === 'hold') {
              const made = run({ do: 'give', id: 'm', item: item.id })
              after = can(made.save).filter(to => !unaided.includes(to))
              const act = tile && 'act' in tile ? tile.act : undefined
              const isGiven = act && run(act).save.party[0]!.heldItem === item.id
              if (item.tab === 'For evolving') {
                if (isGiven) offered.add(`${item.id} ${gender} ${region}`)
                if (after.length) evolves.add(`${item.id} ${gender} ${region}`)
              } else if (!isGiven) wrong.push(`${what}: can't be given`)
            } else if (item.kind === 'candy') {
              const act = tile && 'act' in tile ? tile.act : undefined
              const made = act && run(act)
              if (!made || made.isError || level(made.save.party[0]!.xp) !== 51) wrong.push(`${what}: ${made?.text}`)
            } else if (tile) wrong.push(`${what}: a ball has a tile`)
            for (const to of after) (became.get(item.id) ?? became.set(item.id, new Set()).get(item.id)!).add(to)
            // What the shop says of its kind, where the kind evolves a way of its own.
            for (const u of ware.item.uses)
              if (u.from.number === NAMES.indexOf(species) + 1 && u.from.form === form)
                (told.get(item.id) ?? told.set(item.id, new Set()).get(item.id)!).add(
                  `${NAMES[u.into.number - 1]}|${u.into.form}`,
                )
            // One in the box is offered what its like in the party is.
            const intos = (id: string) => JSON.stringify(ware.item.fits.flatMap(f => (f.id === id ? [f.into] : [])))
            if (intos('m') !== intos('b')) wrong.push(`${what}: in the box ${intos('b')}, in the party ${intos('m')}`)
            for (const f of ware.item.fits)
              if (f.id === 'm' && !candidates.some(c => c.number === f.into.number))
                wrong.push(`${what}: fits into ${f.into.number}, which it never becomes`)
          }
        }
      }
    if ([...offered].sort().join() !== [...evolves].sort().join())
      wrong.push(`${species}/${form}: to hold it is offered ${[...offered]}, and does something for ${[...evolves]}`)
    for (const [item, to] of became) {
      seen.evolved.add(item)
      seen.pairs += to.size
    }
    for (const to of told.values()) seen.told += to.size
    // `uses` has a line for a plain species and for a form with a way of its own. A look the game picks is 'regular'.
    const has = (all: Iterable<string>, it: string) =>
      [...all].some(t => t === it || (t.split('|')[0] === it.split('|')[0] && t.endsWith('|regular')))
    for (const [item, to] of told) {
      for (const it of became.get(item) ?? [])
        if (!has(to, it)) wrong.push(`${species}/${form} ${item}: becomes ${it}, the shop says ${[...to]}`)
      for (const t of to)
        if (![...(became.get(item) ?? [])].some(it => has([t], it)))
          wrong.push(`${species}/${form} ${item}: the shop says ${t}, it becomes ${[...(became.get(item) ?? [])]}`)
    }
    for (const [item, to] of became)
      if (form === 'regular' && !told.has(item)) wrong.push(`${species} ${item}: becomes ${[...to]}, not told`)
  }
  assert.equal(kinds, KINDS.length)
  assert.deepEqual(
    ITEMS.filter(i => (i.kind === 'evolve' || i.tab === 'For evolving') && !seen.evolved.has(i.id)).map(i => i.id),
    [],
  )
  assert.ok(seen.pairs > 100 && seen.told > 90, `${seen.pairs} ${seen.told}`)
  console.log(`${seen.pairs} ways seen to happen, ${seen.told} told`)
  assert.deepEqual(wrong.slice(0, 40), [], `${wrong.length} wrong`)
})

test(`each of the ${KINDS.length} kinds is drawn whole on an item's page, and nothing not seen is told of it`, () => {
  const wrong: string[] = []
  const NAMED = new Map(NAMES.map(n => [n, speciesName(n)]))
  for (const [n, { species, form }] of KINDS.entries()) {
    const isShiny = n % 2 === 0
    const m = boxed('m', species, 50, { form, isShiny, gender: n % 3 ? 'female' : 'male' })
    // Only itself seen: all it becomes is a secret.
    const { desk: deskNow } = setUp(m, HOURS[0], { [species]: ALL_SEEN[species]! })
    const desk = deskNow()
    const name = `${isShiny ? 'Shiny ' : ''}${displayName(species, form)}`
    // One that any can hold, and the one that evolves it, if there is one.
    const its = stagesOf(species, form, m.gender).flatMap(s => ('item' in s.way ? [s.way.item] : []))
    for (const id of new Set(['lucky-egg', ...its])) {
      const s = on(desk, id)
      const asked: [string, any][] = []
      const size: [number, number] = n % 2 ? [640, 480] : [1180, 780]
      const it = drawn(mart, desk, s, size, null, (of, wanted) => (asked.push([of, wanted]), null))
      const ware = wareOf(s, desk)!
      if (ware.works.choices.some(c => c.mon)) {
        if (!it.texts.includes(name)) wrong.push(`${species}/${form} ${id}: "${name}" isn't written`)
        const spoken = [...it.parts.values()].map(p => p.accessibility_label?.[0] ?? '')
        if (!spoken.some(t => t.includes(name))) wrong.push(`${species}/${form} ${id}: not spoken`)
        const own = asked.find(([of, w]) => of === species && w.form === form)
        if (!own || own[1].isShiny !== isShiny || own[1].gender !== m.gender)
          wrong.push(`${species}/${form} ${id}: its picture isn't its own`)
      }
      // Pictures of others are shapes alone, of the plain one.
      for (const [of, w] of asked)
        if (NAMES.includes(of) && of !== species && (!w.ink || w.form !== 'regular'))
          wrong.push(`${species}/${form} ${id}: shows ${of}`)
      const { item: _, about: __, ...rest } = ware
      const said = [
        ...it.texts,
        ...[...it.parts.values()].flatMap(p => [p.accessibility_label?.[0], p.tooltip?.[0]]),
        JSON.stringify(rest.uses),
        mart.question!({ ...s, ask: 'use m' }, desk)?.text,
      ].join(' | ')
      for (const [other, theirs] of NAMED)
        if (other !== species && said.includes(theirs) && new RegExp(`(?<![\\w-])${theirs}(?![\\w-])`).test(said))
          // The shelf's own goods and the shop's words are no leak.
          wrong.push(`${species}/${form} ${id}: tells ${theirs}`)
    }
  }
  assert.deepEqual(wrong.slice(0, 40), [], `${wrong.length} wrong`)
})

test('while a picture is on its way, a species seen has the sign of its type, and only one not seen a "?"', () => {
  const asks = (id: string, dex: Save['dex']) => {
    const desk = setUp(boxed('m', 'snorlax', 50), HOURS[0], dex).desk()
    // One "?" is the button that tells what an item is.
    return drawn(mart, desk, on(desk, id)).pictures.filter(p => p.endsWith('/ask.svg')).length - 1
  }
  for (const { id } of ITEMS.filter(i => i.kind === 'evolve')) assert.equal(asks(id, ALL_SEEN), 0, id)
  // Flareon alone.
  assert.equal(asks('fire-stone', { eevee: ALL_SEEN.eevee! }), 1)
})
