// The drawings of the Mart and the map: each item, ticket and region of the game has its files, and Herdr is never asked
// for one that isn't there.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ITEMS } from '../../src/game/items'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { goodPath, goodsFiles, islandPath } from '../../src/herdr/goods'
import { iconFiles } from '../../src/herdr/icons'
import { SCENES } from '../desk-sample'

const files = goodsFiles(iconFiles())
const has = (path: string | null) => path !== null && path.replace('mods/pokemon/goods/', '') in files

test('every item, ticket and island of the game has its files, and there are no others', () => {
  const ids = [...ITEMS.map(i => i.id), ...TRAVEL_REGIONS.map(r => `ticket-${r.id}`)]
  assert.deepEqual(
    ids.filter(id => !has(goodPath(id)) || !has(goodPath(id, true))),
    [],
  )
  for (const { id } of TRAVEL_REGIONS) assert.ok(has(islandPath(id)) && has(islandPath(id, true)), id)
  assert.equal(Object.keys(files).length, 2 * ids.length + 2 * TRAVEL_REGIONS.length)
  for (const { id } of SCENES.allRegions.desk!.shelf()) assert.ok(has(goodPath(id)), id)
})

test('an item of a newer version has none, rather than a missing file', () => {
  for (const id of ['future-stone', 'ticket-paldea', 'ticket-', '', 'toString']) assert.equal(goodPath(id), null, id)
})

test('each file is whole, with every colour put in', () => {
  for (const [name, svg] of Object.entries(files)) {
    assert.match(
      svg,
      /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="\d+" height="\d+" viewBox="[-\d ]+" fill="none">/,
      name,
    )
    assert.doesNotMatch(svg, /"[CSH]"|undefined|NaN|currentColor|#000"/, name)
    assert.equal(svg.match(/<svg/g)!.length, 1, name)
  }
  assert.deepEqual(goodsFiles(iconFiles()), files)
})
