import { expect, test } from 'claude-code/testing'

import type { Desk, EvoStep } from '../src/game/desk'
import { familyOf } from '../src/game/desk-read'
import { MAX_BOX, speciesName } from '../src/game/save'
import { SPECIES } from '../src/game/species-data'
import { deskFor, SAVES, SCENES } from './desk-sample'

const NAMES = Object.keys(SPECIES)
// Everything a window can get at, but for the first partners on offer, which are named on purpose.
const told = (desk: Desk) =>
  JSON.stringify([
    { ...desk, partner: null },
    [...desk.party, ...desk.box].map(m => desk.detail(m.id)),
    NAMES.map((_, i) => desk.page(i + 1)),
    desk.shelf(),
  ])

for (const [name, save] of Object.entries(SAVES))
  test(`the sample desk "${name}" holds together`, { timeoutMs: 30_000 }, () => {
    const desk = deskFor(save)
    const mons = [...desk.party, ...desk.box]
    expect(new Set(mons.map(m => m.id)).size).toBe(mons.length)
    for (const r of desk.regions) {
      const rows = desk.dex(r.id)
      expect([rows[0]?.number, rows.at(-1)?.number, rows.length]).toEqual([r.first, r.last, r.total])
      expect(rows.filter(d => d.state !== 'unseen').length).toBe(r.seen)
      expect(rows.filter(d => d.state === 'caught').length).toBe(r.caught)
    }
    const yours = NAMES.flatMap((_, i) => desk.page(i + 1)?.yours ?? [])
    expect(yours.length).toBe(mons.filter(m => m.number).length)
    for (const i of desk.shelf()) expect(Boolean(i.off), i.id).toBe(i.most === 0)

    const unseen = NAMES.filter((_, i) => desk.page(i + 1)?.state === 'unseen')
    const secret = new RegExp(`(?<![\\w-])(?:${[...unseen, ...unseen.map(speciesName)].join('|')})(?![\\w-])`, 'g')
    const families = JSON.stringify(NAMES.map((_, i) => familyOf(desk, i + 1)))
    expect(unseen.length ? [...`${told(desk)}${families}`.matchAll(secret)].map(m => m[0]) : []).toEqual([])
  })

test('every species is in its own family', { timeoutMs: 30_000 }, () => {
  const isIn = (steps: EvoStep[], number: number): boolean =>
    steps.some(s => s.number === number || isIn(s.next, number))
  expect(NAMES.filter((_, i) => !isIn(familyOf(deskFor(SAVES.kanto), i + 1), i + 1))).toEqual([])
})

test('the samples show what they are for', () => {
  const { kanto, sinnoh, allRegions, newPlayer, onePokemon } = SCENES
  expect(newPlayer.desk?.partner?.region).toBe('kanto')
  expect(onePokemon.desk?.detail('p0')?.off.release).toBe('Your party needs at least one.')
  expect(sinnoh.desk?.box.length).toBe(MAX_BOX)
  expect(sinnoh.desk?.shelf().find(i => i.id === 'ticket-unova')?.most).toBe(1)
  expect(allRegions.desk?.regions.filter(r => r.caught === r.total).length).toBe(2)
  expect(allRegions.desk?.box.at(-1)?.number).toBe(null)
  expect(kanto.desk?.search('mochi').yours.map(m => m.id)).toEqual(['b93'])
  // Mew isn't seen: its whole name finds its number, a part of it nothing.
  expect(kanto.desk?.search('mew').rows.find(r => r.number === 151)?.name).toBe(null)
  expect(kanto.desk?.search('me').rows.some(r => r.number === 151)).toBe(false)
})
