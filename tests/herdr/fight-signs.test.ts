// What stands over the wild one's head and at the feet of yours, wherever they are, on every size and width.
import './stand-in'

import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { FightSigns } from '../../src/game/bout'
import { initialStatus, layersOf, newScene, step } from '../../src/game/scene'
import type { Status } from '../../src/game/scene'
import { creature, dice, SIZES } from './scenes'

const { EFFECTS, fitMoves, LOW, SIGN, SIGN_HEIGHT, SIGN_HOVER, tagsOf } = await import('../../src/herdr/fight-signs')
const { contrast } = await import('../../src/herdr/look')
const { P } = await import('../../src/herdr/strip')

const FEET = ['Charmander', 'Pikachu', 'Crabominable'].map(name => ({ name, level: 100, hp: 50, isDown: false }))
const signsOf = (count: number, down = -1): FightSigns => ({
  foe: { name: 'Fletchinder', level: 100, isShiny: true, hp: 46 },
  party: FEET.slice(0, count).map((it, i) => (i === down ? { ...it, hp: 0, isDown: true } : it)),
  moves: null,
  hint: null,
  words: null,
})

test('the name over its head is in sight from edge to edge, under no button, over its head where there is room, and glides as it does', () => {
  let count = 0
  for (const [s, { lefts, rows }] of SIZES.entries())
    // The tallest there are, and small ones.
    for (const wild of s ? [creature(14, 12, 3), creature(7, 6, 5)] : [creature(24, 22, 3), creature(9, 8, 5)])
      for (const room of [285, 352, 560, 1000, 1400])
        for (const partners of [1, 2, 3])
          for (const isLow of [false, true]) {
            const total = Math.ceil(room / P)
            const xs = [2, total / 3, total - 40].slice(0, partners)
            let status: Status = {
              ...initialStatus(),
              actors: xs.map(x => newScene(Math.max(0, Math.floor(x)))),
              wild: { x: 1, facing: 1, stride: 0, pause: 0, hasPaused: false, rustle: 0, stays: 9999 },
              fight: { party: signsOf(partners).party, wild: 46 },
            }
            const widths = lefts.slice(0, partners).map(l => l.width)
            const rand = dice(3)
            for (let t = 0; t < (total * 2) / 0.18; t++) {
              status = step(status, total - 14, widths, wild.width, rand, total)
              if (t % 9) continue
              const scene = layersOf(status, lefts.slice(0, partners), total - 14, rows, { phase: 'day', wild }, total)
              const tags = tagsOf(signsOf(partners, t % 4), scene, room, isLow).map(it => it.tag)
              const foe = tags.find(it => it.who === 'wild')!
              const body = scene.layers.find(l => l.who === 1)!
              const where = `${room} wide, ${rows} rows, at ${status.wild!.x}`
              assert.ok(foe.left >= 0 && foe.left + foe.w <= room, `out of sight: ${where}`)
              assert.ok(foe.top >= (isLow ? LOW + SIGN_HEIGHT : 32), `under a button: ${where}`)
              const top = body.glide ? body.glide.floor + 1 - body.img.height : body.top
              const free = top * P - foe.h
              if (foe.top > (isLow ? 66 : 34))
                // Steady, though the head goes a pixel up and down as it walks.
                assert.ok(free - foe.top >= 2 - P && free - foe.top <= 2 + P, `${where}: ${free}, ${foe.top}`)
              assert.equal(Boolean(foe.isSmooth), Boolean(body.glide?.isSmooth), where)
              const feet = tags.filter(it => typeof it.who === 'number').toSorted((a, b) => a.left - b.left)
              assert.equal(feet.length, partners)
              for (const [i, it] of feet.entries()) {
                assert.ok(it.top + it.h <= rows * 2 * P)
                assert.ok(it.left >= 0 && it.left + it.w <= room, `feet out of sight: ${where}`)
                if (i) assert.ok(it.left >= feet[i - 1]!.left + feet[i - 1]!.w, `feet on feet: ${where}`)
              }
              count++
            }
          }
  assert.ok(count > 1000)
})

test('two long moves fit from a few words down to signs alone, never wider than the room', () => {
  const rows = ['High Jump Kick', 'Thunder Shock'].map((name, i) => ({
    ...{ id: `${i}`, name, type: 'fire', note: 'not very effective' as const, isAsking: false },
  }))
  const forms = new Set<boolean>()
  for (let room = 220; room < 700; room += 10) {
    const { fit, w, names } = fitMoves(rows, room)
    assert.ok(w <= room)
    assert.ok(
      names.every(n => n > 20),
      `${names} in ${room}`,
    )
    forms.add(fit === fitMoves(rows, 1e4).fit)
  }
  assert.equal(forms.size, 2)
})

const spotsAt = (foe: number, pops: number[] = []) => ({
  width: 140,
  height: 28,
  layers: [],
  land: 0,
  spots: {
    party: [],
    foe: { x: foe, up: 12, width: 14, isSmooth: true },
    pops: pops.map(x => ({ x, up: 10, text: '+5 XP' })),
  },
})

test('its name is whole from the first pixel of it that is seen to the last, and gone with it', () => {
  const room = 140 * P
  for (let x = -20; x < 160; x += 0.5) {
    const foe = tagsOf(signsOf(0), spotsAt(x) as any, room, false).find(it => it.tag.who === 'wild')?.tag
    assert.equal(Boolean(foe), x > -7 && x < 147, `at ${x}`)
    if (foe) assert.ok(foe.left >= 2 && foe.left + foe.w <= room - 2, `cut at ${x}`)
  }
})

test('where one has left the party and the next is not there yet, there is no sign', () => {
  const fight = signsOf(2)
  fight.party[0]!.name = ''
  const scene = spotsAt(70)
  const at = { ...scene, spots: { ...scene.spots, party: [20, 60].map(x => ({ x, up: 0 })) } }
  for (const width of [140, 80]) {
    const tags = tagsOf(fight, { ...at, width } as any, width * P, false).map(it => it.tag.id)
    assert.deepEqual(
      tags.filter(id => id !== 'tag-wild'),
      ['tag-1'],
    )
  }
})

test('the XP of those who stand together are beside each other', () => {
  for (const xs of [
    [40, 44, 48],
    [44, 40, 44],
    [2, 3, 4],
    [138, 139, 137],
  ]) {
    const room = 140 * P
    const pops = tagsOf(signsOf(0), spotsAt(70, xs) as any, room, false).filter(it => it.tag.id.startsWith('pop'))
    const at = pops.map(it => it.tag).toSorted((a, b) => a.left - b.left)
    assert.equal(at.length, 3)
    assert.ok(at[0]!.left >= 2 && at[2]!.left + at[2]!.w <= room - 2, `${xs}: in sight`)
    for (const i of [1, 2]) assert.ok(at[i]!.left >= at[i - 1]!.left + at[i - 1]!.w, `${xs}: on each other`)
  }
})

test('what a move does is read on its button, pointed at too', () => {
  for (const [note, [, ink]] of Object.entries(EFFECTS))
    for (const on of [SIGN, SIGN_HOVER]) assert.ok(contrast(ink, on) >= 4.5, `${note} on ${on}: ${contrast(ink, on)}`)
})
