// The messages that name one, for every species and form there is; and Region's page with each first partner of all
// regions.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { displayName } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { deskFor, SAVES } from '../desk-sample'
import { drawn, WINDOWS } from './stand-in'

const { askText, gone } = await import('../../src/game/register')
const { panelOf, region } = await import('../../src/herdr/view-region')

test('every name fits the messages: one line, whole, no full stop twice', () => {
  const names = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
    ['regular', ...Object.keys(forms)].map(form => displayName(species, form)),
  )
  assert.equal(names.length, 905 + 424)
  const bad = names.flatMap(name => {
    const said = [
      askText({ name, level: 100, ball: 'a ball' }),
      askText({ name, level: 1, isShiny: true, ball: 'an Ultra Ball', lead: name, better: 'a Net Ball' }),
      askText({ name, level: 7, ball: 'a Poké Ball', lead: name, waits: 'Net Ball waits for Bug and Water types' }),
      gone({ name }),
    ]
    return said.filter(text => !text.includes(`wild ${name}`) || /\n|\.\.|\.!|undefined|  /.test(text))
  })
  assert.deepEqual(bad, [])
})

test('Region draws every region with each of its first partners, to choose and chosen', () => {
  let partners = 0
  for (const { id, starters } of TRAVEL_REGIONS) {
    const journey = { ...SAVES.kanto.journey, starters: { [id]: 'due' as const }, current: id }
    const desk = deskFor({ ...SAVES.kanto, journey })
    for (const species of starters) {
      partners++
      const name = displayName(species)
      const s = { ...region.start(desk), at: id, pick: species }
      assert.equal(panelOf(s, desk)!.main.label, `Choose ${name}…`)
      assert.equal(region.question!({ ...s, ask: 'partner' }, desk)!.title, `Choose ${name}?`)
      for (const size of WINDOWS) {
        const { texts, ids } = drawn(region, desk, s, size)
        assert.ok(texts.includes(name) && ids.includes(`partner-${species}`), `${name} in ${id}`)
      }
    }
  }
  assert.equal(partners, 24)
})
