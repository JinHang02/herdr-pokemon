// The drawings of the Mart and the map: each item, ticket and region of the game has its files, and Herdr is never asked
// for one that isn't there.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { LANDSCAPES } from '../../src/game/backdrop'
import { FREE_BALL, ITEMS } from '../../src/game/items'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { goodPath, goodsFiles, islandPath, scenePath } from '../../src/herdr/goods'
import { iconFiles } from '../../src/herdr/icons'
import { SCENES } from '../desk-sample'
import './stand-in'

const { mapOf } = await import('../../src/herdr/view-region')

const files = goodsFiles(iconFiles())
const has = (path: string | null) => path !== null && path.replace('mods/pokemon/goods/', '') in files

test('every item, ticket, island and landscape of the game has its files, and there are no others', () => {
  const ids = [FREE_BALL, ...ITEMS.map(i => i.id), ...TRAVEL_REGIONS.map(r => `ticket-${r.id}`)]
  assert.deepEqual(
    ids.filter(id => !has(goodPath(id)) || !has(goodPath(id, true))),
    [],
  )
  for (const { id } of TRAVEL_REGIONS)
    assert.ok([islandPath(id), islandPath(id, 'far'), islandPath(id, 'big')].every(has), id)
  assert.ok(LANDSCAPES.every(it => has(scenePath(it))))
  assert.equal(Object.keys(files).length, 2 * ids.length + 3 * TRAVEL_REGIONS.length + LANDSCAPES.length)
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

// Herdr mixes into the edge of a picture drawn larger than its file what lies beside it in its memory: a thin line.
test('no island is drawn larger than its file', () => {
  const widthOf = (path: string) => Number(/width="(\d+)"/.exec(files[path.split('/').at(-1)!]!)![1])
  const { desk } = SCENES.kanto
  let widest = 0
  for (let width = 180; width <= 1400; width += 20)
    for (let height = 240; height <= 1400; height += 20)
      widest = Math.max(widest, ...mapOf(desk!, width, height).map(spot => spot.island.width))
  for (const { id } of TRAVEL_REGIONS) {
    assert.ok(widthOf(islandPath(id)) >= widest && widthOf(islandPath(id, 'far')) >= widest, `${id}, ${widest}`)
    // The panel over the card is 212 high.
    assert.ok(widthOf(islandPath(id, 'big')) >= 212, id)
  }
})
// Where Herdr scales a picture it mixes the straight edge with the black of the clear pixel beside it: a thin grey line.
test('beside the straight edges of a ticket lies its own colour, too pale to be seen', () => {
  for (const { id } of TRAVEL_REGIONS)
    assert.match(files[`ticket-${id}.svg`]!, /fill="(#\w{6})" stroke="\1" stroke-opacity="\.02" stroke-width="2"/, id)
})
