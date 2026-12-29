// The level a Pokémon comes with, and those caught before there was one.
import { expect, test } from 'claude-code/testing'

import { comesFrom, evolvers, stagesOf } from '../../src/game/evolutions'
import { levelsOf, lifted, startLevel } from '../../src/game/levels'
import { balanceOf, emptySave, foldLedger, level, loadSave, xpForLevel } from '../../src/game/save'
import type { Ledger, Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { newJourney, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { begin, cmd, KIT, LIST, member, until } from './world'

const NAMES = Object.keys(SPECIES)
// Every species, and every form that evolves in its own way.
const KINDS = [
  ...NAMES.map(species => ({ species, form: 'regular' })),
  ...[...evolvers()].filter(l => l.form !== 'regular').map(({ species, form }) => ({ species, form })),
]
const byLevel = (species: string, form = 'regular') =>
  stagesOf(species, form).flatMap(({ way }) => (way.kind === 'level' ? [way.level] : []))
const ids = Array.from({ length: 300 }, (_, i) => `id${i}`)
const range = (species: string, form = 'regular') => {
  const all = ids.map(id => startLevel({ id, species, form }))
  return [Math.min(...all), Math.max(...all)]
}
const LIFTED = 'Pokémon now come at a level that fits their kind, so some of yours went up.'
const levelsIn = (s: Save) => [...s.party, ...(s.box ?? [])].map(m => level(m.xp))
const low = (species: string, extra: Partial<Member> = {}) => member(species, { xp: 0, isCaught: true, ...extra })

test('every species and form: never at a level at which it evolves, and never below the one it evolved at', () => {
  expect(KINDS.length).toBeGreaterThan(NAMES.length + 30)
  for (const { species, form } of KINDS) {
    const [from, to] = range(species, form)
    const isIn = from! >= 3 && to! <= 74 && to! < Math.min(...byLevel(species, form), 101)
    expect([species, form, isIn]).toEqual([species, form, true])
    // It holds two steps back as well: a Venusaur is no lower than an Ivysaur.
    for (let to = species, was = comesFrom(to); was; to = was, was = comesFrom(to)) {
      const asked = [...evolvers()]
        .filter(l => l.species === was)
        .flatMap(l => l.stages.flatMap(s => (s.species === to && s.way.kind === 'level' ? [s.way.level] : [])))
      if (asked.length) expect([species, was, from! >= Math.min(...asked)]).toEqual([species, was, true])
      expect([species, was, from! >= range(was)[0]!]).toEqual([species, was, true])
    }
  }
})

test('what friendship or a stone makes of one is not above its next evolution either', () => {
  // Azurill becomes Marill by friendship, at any level, and Marill Azumarill at 18.
  for (const { species, form } of KINDS)
    for (const s of stagesOf(species, form))
      if (s.way.kind !== 'level')
        expect([species, s.species, range(species, form)[1]! < Math.min(...byLevel(s.species, form), 101)]).toEqual([
          species,
          s.species,
          true,
        ])
})

test('levels as in the games, by name', () => {
  const wanted: Record<string, [number, number]> = {
    venusaur: [32, 42],
    charizard: [36, 46],
    blastoise: [36, 46],
    ivysaur: [16, 26],
    charmeleon: [16, 26],
    wartortle: [16, 26],
    bulbasaur: [6, 15],
    caterpie: [3, 6],
    butterfree: [10, 20],
    pidgeot: [36, 46],
    gyarados: [20, 30],
    dragonite: [55, 65],
    // By a stone, a trade or friendship: no level is asked, so one well on in the story.
    raichu: [30, 40],
    gengar: [40, 50],
    crobat: [40, 50],
    // Babies, and ones that never evolve.
    pichu: [10, 20],
    azurill: [6, 16],
    tauros: [20, 30],
    // Legendary and mythical.
    articuno: [50, 60],
    mewtwo: [50, 60],
    mew: [50, 60],
    // Below the level at which it evolves here.
    cosmog: [42, 42],
  }
  expect(Object.fromEntries(Object.keys(wanted).map(name => [name, range(name)]))).toEqual(wanted)
  // A regional form goes by its own evolution; a species of a later mod is not known to this one.
  expect([range('rattata'), range('rattata', 'alola')]).toEqual([
    [7, 17],
    [7, 17],
  ])
  expect(range('nobody')).toEqual([5, 5])
})

test('one level of a kind is not like the other, and each keeps its own', () => {
  const all = new Set(ids.map(id => startLevel({ id, species: 'pidgey', form: 'regular' })))
  expect(all.size).toBe(11)
  const one = { id: 'x', species: 'pidgey', form: 'regular' }
  expect(startLevel(one)).toBe(startLevel({ ...one }))
})

test("one caught of a starter's line in any region comes to its own level, and only a chosen partner to Lv 5", () => {
  let looked = 0
  for (const region of TRAVEL_REGIONS)
    for (const starter of region.starters) {
      // Another of the three was the partner.
      const partner = region.starters.find(s => s !== starter)!
      const journey = { ...newJourney(), starters: { [region.id]: { species: partner } } }
      const second = stagesOf(starter, 'regular')[0]!.species
      const line = [starter, second, stagesOf(second, 'regular')[0]!.species]
      for (const species of line) {
        const [party, box] = [[low(partner)], ids.slice(0, 40).map(id => low(species, { id }))]
        const [mine, ...rest] = levelsIn(lifted({ ...emptySave(), party, box, journey }))
        expect([partner, mine]).toEqual([partner, 5])
        const [from, to] = levelsOf(species, 'regular')
        expect([species, rest.every(n => n >= from && n <= to), new Set(rest).size > 1]).toEqual([species, true, true])
        looked++
      }
      expect(line.map(s => levelsOf(s, 'regular')[1] > 12)).toEqual([true, true, true])
      expect(levelsOf(line[1]!, 'regular')[0]).toBe(byLevel(starter)[0])
      expect(levelsOf(line[2]!, 'regular')[0]).toBe(byLevel(second)[0])
    }
  expect(looked).toBe(72)
})

test('one that was a partner and has grown up here is not lifted, nor is one that has earned more', () => {
  const journey = { ...newJourney(), starters: { kanto: { species: 'bulbasaur' } } }
  const party = [
    // Evolved here, twice: the partner still.
    low('venusaur', { evolutions: 2, xp: xpForLevel(32) }),
    low('bulbasaur', { xp: xpForLevel(9) }),
    // Caught as it is, and one of the partner's kind that came by name, by no ball.
    low('venusaur', { id: 'wild' }),
    member('bulbasaur', { id: 'named', xp: 0 }),
  ]
  expect(levelsIn(lifted({ ...emptySave(), party, journey }))).toEqual([
    32,
    9,
    startLevel({ id: 'wild', species: 'venusaur', form: 'regular' }),
    startLevel({ id: 'named', species: 'bulbasaur', form: 'regular' }),
  ])
})

test('whoever evolved here, by whatever way, is not lifted for it', () => {
  for (const { species, form } of KINDS)
    for (const { way, ...to } of stagesOf(species, form))
      for (const id of ids.slice(0, 20)) {
        const came = xpForLevel(startLevel({ id, species, form }))
        // By a level at that level, by all else on the first day.
        const xp = way.kind === 'level' ? xpForLevel(way.level) : came
        const s = { ...emptySave(), party: [low(to.species, { id, evolutions: 1, xp })] }
        expect([species, to.species, lifted(s) === s]).toEqual([species, to.species, true])
      }
})

test('nobody of any kind, evolved here or not, is ready to evolve by the lift', () => {
  for (const species of NAMES)
    for (const evolutions of [0, 1, 2]) {
      const party = ['a', 'b', 'c', 'd'].map(id => member(species, { id, xp: 0, evolutions }))
      for (const m of lifted({ ...emptySave(), party }).party)
        expect([species, evolutions, level(m.xp) < Math.min(...byLevel(species), 101)]).toEqual([
          species,
          evolutions,
          true,
        ])
    }
})

test('the lift: XP earned counts towards the level, nobody goes down, and a second time changes nothing', () => {
  const party = [low('charizard', { id: 'z' }), low('eevee', { id: 'e' }), low('pidgey', { id: 'p', xp: 40_000 })]
  const s = { ...emptySave(), party }
  const base = (at: number) => xpForLevel(startLevel(party[at]!))
  // 100 earned in a session still going on, another 900 in one of long ago.
  const extra = { e: 100, z: 900 }
  const once = lifted(s, extra)
  expect(once.party.map(m => m.xp)).toEqual([base(0) - 900, base(1) - 100, 40_000])
  expect(lifted(once, extra)).toBe(once)
  // More earned than its level asks, all of it in a session.
  expect(lifted(s, { z: 90_000 }).party[0]).toBe(party[0])
  // The money, the Pokédex and everything else are as they were.
  expect({ ...once, party: null }).toEqual({ ...s, party: null })
  expect(once.party.map(({ xp: _, ...m }) => m)).toEqual(party.map(({ xp: _, ...m }) => m))
  // Folded by a computer of any version, the same XP: none twice, none lost.
  const ledger: Ledger = { at: 1, xp: extra, money: 0 }
  expect(foldLedger(once, 'xp:old', ledger).party.map(m => m.xp)).toEqual([base(0), base(1), 40_000])
  // An id that is also the name of something every object has.
  expect(levelsIn(lifted({ ...emptySave(), party: [low('eevee', { id: 'constructor' })] }))[0]).toBeGreaterThan(9)
  const huge = { ...emptySave(), party: [low('eevee', { evolutions: 1e9 })] }
  expect(levelsIn(lifted(huge))[0]).toBeGreaterThan(9)
})

test('the lift: one with an Everstone keeps it, level 100 stays, and a species of a later mod is not lost', () => {
  const party = [
    low('charmander', { heldItem: 'everstone' }),
    low('pidgey', { xp: xpForLevel(100) }),
    low('nobody', { evolutions: 1 }),
  ]
  const after = lifted({ ...emptySave(), party }).party
  expect(after.map(m => [m.species, m.heldItem, level(m.xp) >= 5])).toEqual([
    ['charmander', 'everstone', true],
    ['pidgey', undefined, true],
    ['nobody', undefined, true],
  ])
  expect(after[1]).toBe(party[1])
  expect(level(after[2]!.xp)).toBe(5)
})

// 112 Pokémon, 103 of them at no XP, as after some weeks of play: wild ones of every kind, three partners.
function played(): Save {
  const kinds = NAMES.filter((_, i) => i % 8 === 0).slice(0, 109)
  const caught = kinds.map((species, i) => low(species, { id: `c${i}`, xp: i % 15 ? 0 : 30 * i }))
  const party = ['charmander', 'cyndaquil', 'eevee'].map((species, i) =>
    low(species, { id: `p${i}`, gender: 'male', xp: i === 2 ? 0 : 90 }),
  )
  return {
    ...emptySave(),
    party,
    box: caught,
    earned: 5000,
    journey: {
      ...newJourney(),
      tickets: ['johto'],
      starters: { kanto: { species: 'charmander' }, johto: { species: 'cyndaquil' } },
    },
  }
}
for (const evolution of ['auto', undefined] as const)
  test(
    `112 from before, evolving ${evolution ?? 'when told to'}: each at its level, told once, with no evolution and no ₽`,
    KIT,
    async ($, on) => {
      const before = { ...played(), ...(evolution ? { evolution } : {}) }
      const all = (s: Save) => [...s.party, ...(s.box ?? [])]
      expect([all(before).length, all(before).filter(m => !m.xp).length]).toEqual([112, 103])
      let writes = 0
      const w = await begin($, on, before, undefined, undefined, {
        isOnline: true,
        list: JSON.stringify([...LIST, ...NAMES.map(name => ({ name, forms: ['regular'] }))]),
        beforeSet: key => void (key === 'save' && writes++),
      })
      await until($, () => levelsIn(w.saveNow()).every(n => n >= 3))
      const after = all(w.saveNow())
      // Partners keep what they have, the rest are at the level of their own.
      for (const [i, m] of all(before).entries()) {
        const now = after[i]!
        expect([m.id, now.id, now.species, now.xp]).toEqual([
          m.id,
          m.id,
          m.species,
          Math.max(m.xp, xpForLevel(i < 2 ? 5 : startLevel(m))),
        ])
      }
      // One for all of them, and one for what each in the party becomes, as always.
      expect(writes).toBe(1 + 3)
      for (let i = 0; i < 40; i++) await w.clock.advance(15_000)
      expect(all(w.saveNow()).map(m => m.species)).toEqual(all(before).map(m => m.species))
      expect([w.toasts, balanceOf(w.saveNow(), 0), writes]).toEqual([[LIFTED], balanceOf(before, 0), 4])
      expect(w.saveNow().dex).toEqual(loadSave(before).dex)
    },
  )

test('what is earned after the lift comes on top, and only then does one evolve', KIT, async ($, on) => {
  // The highest a Charmander comes with is one below its evolution.
  const id = ids.find(id => startLevel({ id, species: 'charmander', form: 'regular' }) === 15)!
  const w = await begin($, on, {
    ...emptySave(),
    evolution: 'auto',
    party: [low('charmander', { id, gender: 'male' })],
  })
  await until($, () => w.saveNow().party[0]!.xp > 0)
  for (let i = 0; i < 8; i++) await w.clock.advance(15_000)
  expect([w.partyNow()[0]!.species, w.partyNow()[0]!.xp, w.toasts]).toEqual(['charmander', xpForLevel(15), [LIFTED]])
  await ($ as any).agent.earn({ xp: xpForLevel(16) - xpForLevel(15), isWork: false })
  await until($, () => w.saveNow().party[0]?.species === 'charmeleon')
  expect(level(w.partyNow()[0]!.xp)).toBe(16)
})

test('a wild one tells its level as it appears, and has it once caught', KIT, async ($, on) => {
  const w = await begin($, on, { ...emptySave(), party: [member('pikachu')] })
  expect(await cmd($, 'pokemon', 'add charizard')).toMatch(
    /^(✨ Shiny! )?Charizard \(Lv (3[6-9]|4[0-6])\) joined your party!$/,
  )
  const told = Number(/Lv (\d+)/.exec(await cmd($, 'pokemon', 'charizard mega x'))?.[1])
  expect([w.saveNow().party[0]?.form, level(w.saveNow().party[0]!.xp)]).toEqual(['mega-x', told])
})
