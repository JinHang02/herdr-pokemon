// A fight as it is seen: each play from its first tick to its last, over a party that walks as in the game.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Play } from '../../src/game/bout'
import { startPlay, stepPlay } from '../../src/game/duel'
import type { Playing } from '../../src/game/duel'
import {
  initialStatus,
  isCalm,
  layersOf,
  newScene,
  paintedBy,
  paintedNear,
  react,
  showing,
  step,
} from '../../src/game/scene'
import type { Layer, Status } from '../../src/game/scene'
import { CLEAR } from '../../src/game/sprite'
import { creature, dice, SIZES } from '../herdr/scenes'

const TOTAL = 140
const WIDTH = 126
const HELD = 240
const wild = creature(18, 19, 23)
const WILD = 1
const PARTY = 2

type Start = { xs?: number[]; wildX?: number; facing?: 1 | -1; hps?: number[]; hp?: number; size?: 0 | 1 }
function strip({ xs = [6, 40, 100], wildX = 70, facing = -1, hps = [], hp = 100, size = 0 }: Start = {}) {
  const { lefts, rows } = SIZES[size]!
  const widths = lefts.slice(0, xs.length).map(l => l.width)
  let status: Status = {
    ...initialStatus(),
    actors: xs.map(x => newScene(x)),
    wild: { x: wildX, facing, stride: 0, pause: 0, hasPaused: false, rustle: 0, stays: 1200 },
    fight: { party: xs.map((_, i) => ({ hp: hps[i] ?? 100, isDown: hps[i] === 0 })), wild: hp },
  }
  let playing: Playing | null = null
  const rand = dice(11)
  const it = {
    get status() {
      return status
    },
    set status(next) {
      status = next
    },
    /** A tick of the game; answers what the play says of it. */
    tick() {
      status = step({ ...status, idleTicks: 0 }, WIDTH, widths, wild.width, rand, TOTAL)
      if (!playing) return
      const next = stepPlay(status, playing, [...widths, wild.width], TOTAL)
      ;({ status, playing } = next)
      return next.event
    },
    /** From its start on: when it lands, when it is over, and each tick in between. */
    play(play: Play, each = (_ms: number) => {}) {
      playing = startPlay(play)
      const landed: number[] = []
      for (let ms = 50; ms < 20_000; ms += 50) {
        const event = it.tick()
        each(ms)
        if (event === 'landed') landed.push(ms)
        if (event === 'over') return { landed, over: ms }
      }
      return assert.fail('it never ends')
    },
    drop: () => void (playing = null),
    layers: () => {
      const look = { phase: 'day', ready: xs.map(() => true), ...(status.wild && { wild }) } as const
      const { layers, land } = layersOf(status, lefts.slice(0, xs.length), WIDTH, rows, look, TOTAL)
      return layers.slice(land)
    },
    of: (who: number) => it.layers().find(l => l.who === who)!,
  }
  return it
}
const leftOf = ({ glide, left }: Layer) => glide?.left ?? left
const topOf = ({ glide, top, img }: Layer) => (glide ? glide.floor + 1 - img.height : top)
const ours = (actor = 0, more: object = {}): Play => ({
  kind: 'hit',
  by: 'party',
  actor,
  type: 'fire',
  isFar: false,
  times: 1,
  ...more,
})
const its = (actor = 0, more: object = {}): Play => ({ ...ours(actor, more), by: 'wild' }) as Play

test('all lie: it looks at the last one, away and back, takes fright, runs, and after a quiet moment they get up', () => {
  const it = strip({ xs: [6, 30, 100], wildX: 60, hps: [0, 0, 5] })
  assert.deepEqual(it.play({ kind: 'faint', actor: 2 }), { landed: [750], over: 1050 })
  assert.deepEqual(it.status.fight!.party[2], { hp: 0, isDown: true })

  const faces: (string | undefined)[] = []
  const lefts: number[] = []
  const tops: number[] = []
  const fled = it.play({ kind: 'escape', actor: 2 }, ms => {
    const act = it.status.stage?.acts.wild
    if (act) faces[ms / 50 - 1] = act.face === 1 ? 'right' : 'left'
    const body = it.layers().find(l => l.who === WILD)
    if (body) (lefts.push(leftOf(body)), tops.push(topOf(body)))
  })
  const at = (ms: number) => faces[ms / 50 - 1]
  assert.deepEqual([50, 550, 600, 950, 1000, 1600, 1650, 2500].map(at), [
    ...['right', 'right', 'left', 'left', 'right', 'right'],
    // The nearer edge is on its left.
    ...['left', 'left'],
  ])
  const [still, hop] = [tops[0]!, Math.min(...tops.slice(28, 33))]
  assert.ok(still - hop > 2 && still - hop <= 3, `${still - hop} up in its fright`)
  assert.deepEqual(new Set(lefts.slice(0, 32)), new Set([lefts[0]]))
  // One back, then 79 pixels at 13 ms each.
  assert.ok(lefts[34]! > lefts[0]! + 0.8)
  assert.deepEqual(fled.landed, [1800])
  assert.ok(fled.over >= 2800 && fled.over <= 2850, `${fled.over}`)
  assert.ok(lefts.slice(36).every((x, i, all) => !i || x < all[i - 1]!))
  assert.equal(it.status.wild, null)
  assert.ok(it.status.fx.some(p => p.kind === 'dust'))

  const downs: string[] = []
  const up = it.play({ kind: 'get-up', actors: [0, 1, 2] }, () => {
    downs.push(it.status.fight!.party.map(p => (p.isDown ? '_' : 'I')).join(''))
  })
  assert.deepEqual([...new Set(downs)], ['___', 'I__', 'II_', 'III'])
  // 800 of quiet and 260 to jump up; then each calls the next.
  assert.deepEqual(up.landed, [1100, 1800, 2550])
  assert.equal(up.over, 3500)
  assert.ok(it.status.fight!.party.every(p => p.hp === 100))
  it.status = { ...it.status, fight: undefined }
  for (let i = 0; i < 40; i++) it.tick()
  assert.ok(isCalm({ ...it.status, actors: it.status.actors.map(a => ({ ...a, roam: { ...a.roam, kind: 'idle' } })) }))
})

test('it never stands still to fight: only what strikes holds it, for 240 ms', () => {
  // Even met in its stop, while it looks back over its shoulder: it goes on the way it was going.
  const it = strip({ xs: [6, 40, 100], wildX: 66 })
  it.status.wild!.pause = 30
  const facing = it.status.wild!.facing
  for (let round = 0; round < 40; round++) {
    const actor = round % 3
    let held = 0
    for (const play of [
      ours(actor, { isFar: round % 2 > 0, times: round % 4 }),
      its(actor, { isFar: round % 3 > 0 }),
    ]) {
      let x = it.status.wild!.x
      const { landed } = it.play(play, () => {
        if (it.status.wild!.x === x) held++
        x = it.status.wild!.x
      })
      assert.equal(landed.length, 1)
    }
    assert.ok(held <= (2 * HELD) / 50 + 2, `${held} ticks held in two hits`)
    // Between two rounds too.
    const { x } = it.status.wild!
    it.tick()
    assert.notEqual(it.status.wild!.x, x)
    if (!round) assert.equal(it.status.wild!.facing, -facing)
  }
})

test('it turns round at the edges as long as it stays, and leaves by the next one after', () => {
  const it = strip()
  let turns = 0
  let ticks = 0
  for (let facing = it.status.wild!.facing; it.status.wild; ticks++) {
    it.tick()
    const { wild } = it.status
    if (!wild) break
    if (ticks < 1200) assert.ok(wild.x > -1 && wild.x < TOTAL - 17, `${wild.x} at ${ticks}`)
    if (wild.facing !== facing) turns++
    facing = wild.facing
  }
  assert.ok(turns >= 1)
  assert.ok(ticks > 1200 && ticks < 1200 + 2 * (TOTAL / 0.18), `${ticks}`)
})

test('who strikes comes to where the other is by then, from any place, and goes home', () => {
  for (const size of [0, 1] as const)
    for (let wildX = -10; wildX < TOTAL - 8; wildX += 3)
      for (const play of [ours(1), its(1), ours(1, { isFar: true }), its(1, { isFar: true })]) {
        const it = strip({ wildX, size, facing: wildX % 2 ? 1 : -1 })
        for (let i = 0; i < 5; i++) it.tick()
        const [from, to] = play.kind === 'hit' && play.by === 'wild' ? [WILD, PARTY + 1] : [PARTY + 1, WILD]
        const home = it.status.actors[1]!.x
        let near = Infinity
        let leaps = false
        const { landed } = it.play(play, () => {
          const [a, b] = [it.of(from), it.of(to)]
          const apart = Math.max(leftOf(a), leftOf(b)) - Math.min(leftOf(a) + a.img.width, leftOf(b) + b.img.width)
          const by = it.status.stage?.acts[from === WILD ? 'wild' : 1]
          leaps ||= by?.up !== undefined
          if (it.status.stage?.burst) near = Math.min(near, apart)
          if (it.status.stage?.shots?.length) assert.ok((play as { isFar: boolean }).isFar)
        })
        assert.equal(landed.length, 1)
        if (!(play as { isFar: boolean }).isFar) assert.ok(near <= (leaps ? 3 : -2), `${near} apart from ${wildX}`)
        // Where it was all the time: it neither strolled off nor was left out there.
        assert.equal(it.status.actors[1]!.x, home)
        it.tick()
        assert.ok(Math.abs(leftOf(it.of(PARTY + 1)) - home) < 1)
      }
})

test('one that lies keeps its place and its face whatever happens, sees stars, then sleeps under a still sign', () => {
  const it = strip({ hps: [100, 5, 100] })
  it.play({ kind: 'faint', actor: 1 })
  const { x, facing } = it.status.actors[1]!
  // The layers over the ground that no one owns, over its head.
  const signs = () => it.layers().filter(l => l.who === 0 && l.img.height < 8 && l.img.width > 7)
  const stars = new Set<unknown>()
  for (let i = 0; i < 28; i++) (it.tick(), signs().forEach(l => stars.add(l.img)))
  assert.equal(stars.size, 2, 'two pictures in turn')
  for (let i = 0; i < 5; i++) it.tick()
  const asleep = signs().map(l => [l.img, l.left, l.top])
  assert.equal(asleep.length, 1)
  assert.ok(!stars.has(asleep[0]![0]))
  for (const what of [
    'turn-answer',
    'tool-error',
    'confused',
    'turn-start',
    'compact-start',
    'camp-start',
    'blocked',
  ] as const) {
    it.status = react(it.status, what)
    for (let i = 0; i < 60; i++) {
      it.tick()
      assert.deepEqual([it.status.actors[1]!.x, it.status.actors[1]!.facing], [x, facing], what)
      const { img } = it.of(PARTY + 1)
      assert.ok(img.width > img.height, `${what}: it stands`)
    }
  }
})

test('a click meets the one that lies, and the wild one in front of all in a fight', () => {
  const it = strip({ xs: [60, 62, 100], wildX: 61, hps: [100, 100, 0] })
  const { img, left, top } = it.of(WILD)
  img.pixels.forEach((c, i) => {
    if (c !== CLEAR) assert.equal(paintedBy(left + (i % img.width), top + Math.floor(i / img.width)), 'wild')
  })
  const lying = it.of(PARTY + 2)
  assert.deepEqual(paintedBy(lying.left + Math.floor(lying.img.width / 2), 25), { party: 2 })
})

test('a click up to 2 pixels beside one is on it: who is right there first, then the nearest, the wild one before yours', () => {
  const dot = (who: number, left: number) => ({
    img: { pixels: [1], width: 1, height: 1 },
    left,
    top: 10,
    clip: 20,
    who,
  })
  const show = (...layers: Layer[]) => showing({ layers, width: 60, height: 28 })
  show(dot(WILD, 10), dot(PARTY, 13), dot(PARTY + 1, 30))
  const at = (x: number, y = 10) => paintedNear(x, [y])
  assert.deepEqual(
    [13, 12, 14, 15, 16].map(x => at(x)),
    [{ party: 0 }, { party: 0 }, { party: 0 }, { party: 0 }, null],
  )
  assert.deepEqual(
    [10, 11, 8, 7].map(x => at(x)),
    ['wild', 'wild', 'wild', null],
  )
  assert.deepEqual([at(30, 8), at(32, 12), at(30, 13)], [{ party: 1 }, { party: 1 }, null])
  show(dot(PARTY, 9), dot(WILD, 11))
  assert.equal(at(10), 'wild')
})

test('a level-up comes after the XP, one after the other, over the one it is of', () => {
  const it = strip()
  const told: string[] = []
  const xp = [
    { actor: 0, xp: 5 },
    { actor: 2, xp: 7 },
  ]
  const levels = [
    { actor: 0, level: 17 },
    { actor: 2, level: 9 },
  ]
  const { over } = it.play({ kind: 'xp', xp, levels }, () => {
    const pops = it.status.stage?.pops?.map(p => `${p.actor} ${p.text}`).join()
    if (pops && pops !== told.at(-1)) told.push(pops)
  })
  assert.deepEqual(told, ['0 +5 XP,2 +7 XP', '0 Lv 17! Hits harder', '2 Lv 9! Hits harder'])
  assert.equal(over, 1150 + 2 * 1750)
  // Caught without a fight, too.
  it.status = { ...it.status, fight: undefined, wild: null }
  assert.equal(it.play({ kind: 'xp', xp, levels: [] }).over, 1150)
})

test('whoever is gone in the middle ends the play, and one that is let go of leaves nothing behind', () => {
  const plays: Play[] = [
    ours(2),
    its(2, { isFar: true }),
    { kind: 'faint', actor: 2 },
    { kind: 'wild-faint' },
    { kind: 'escape', actor: 2 },
    { kind: 'get-up', actors: [2] },
    { kind: 'get-up', actors: [] },
    { kind: 'xp', xp: [{ actor: 2, xp: 5 }], levels: [{ actor: 2, level: 6 }] },
  ]
  for (const play of plays)
    for (const gone of ['wild', 'actor', 'both', 'nobody'])
      for (let after = 0; after < 3000; after += 150) {
        const it = strip()
        it.play(play, ms => {
          it.layers()
          if (ms !== after + 50) return
          if (gone !== 'actor' && gone !== 'nobody') it.status = { ...it.status, wild: null }
          if (gone === 'actor' || gone === 'both') it.status = { ...it.status, actors: it.status.actors.slice(0, 2) }
        })
        it.layers()
        assert.equal(it.status.stage, undefined)
      }
  const it = strip()
  assert.throws(() =>
    it.play(ours(0), ms => {
      if (ms < 200) return
      it.drop()
      throw new Error('let go')
    }),
  )
  assert.ok(it.status.stage)
  it.tick()
  assert.equal(it.status.stage, undefined)
})

// Herdr moves what glides by its id: two of one id, and a Pokémon is moved to where a mote of light beside it is.
test('nothing else glides with the id of a Pokémon that plays, also while it is ready to evolve', () => {
  const s = strip()
  s.play({ kind: 'xp', xp: [{ actor: 1, xp: 5 }], levels: [{ actor: 1, level: 12 }] }, ms => {
    const ids = s.layers().flatMap(l => (l.glide?.isSmooth ? [l.glide.id] : []))
    assert.equal(new Set(ids).size, ids.length, `${ms} ms: ${ids}`)
  })
})
