// How a fight is seen, as catch.ts does it for a throw: each play of bout.ts, tick by tick. It decides nothing.
                                             
import { shapeOf, typeInk } from './moments.js'
import { easeIn, easeOut, puff, TICK_MS, ticks } from './scene.js'
                                                      

// `t`: ticks so far. `dir`, `ms`, `isLeap`: which way an attacker goes, for how long, and whether it jumps up instead, as
// they stand in each other. Settled as it begins.
                                                                                            
                                                                          

export const startPlay = (play      )          => ({ play, t: 0 })

const flat = (p        ) => p
const both = (p        ) => (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2)
                                                                 
// Where what goes these legs one after the other is after `ms`, from 0 on; it stays where the last one ends.
function along(ms        , legs       , from = 0) {
  for (const [takes, to, ease = flat] of legs) {
    if (ms < takes) return from + (to - from) * ease(Math.max(0, ms) / takes)
    ms -= takes
    from = to
  }
  return from
}
const clamp = (n        , least        , most        ) => Math.max(least, Math.min(most, n))

// Between a hit and the next, so that they read as two; and as long again where words tell of its effect.
const BREATH = 350
const LEAN = 120
const LEAP = 220
const HOLD = 240
const FLASH = 100
const BURST = 200
const HOME = 220
const SHOT_GAP = 70
const HOP        = [
  [90, 2, easeOut],
  [110, 0, easeIn],
]

/**
 * One tick of what plays, to be made after `step`. What is seen of it is in the status until the next `step`.
 * @param widths the party's, then the wild one's.
 * @param width of the whole strip.
 */
export function stepPlay(status        , was         , widths          , width        )       {
  const playing = { ...was, t: was.t + 1 }
  const { play } = playing
  const [before, ms] = [was.t * TICK_MS, playing.t * TICK_MS]
  const passes = (at        ) => before < at && at <= ms
  const { actors, wild } = status
  const over       = { playing: null, status, event: 'over' }
  const placeOf = (who     ) => (who === 'wild' ? wild : actors[who])
  const wideOf = (who     ) => widths[who === 'wild' ? widths.length - 1 : who] ?? 1
  const middle = (who     ) => placeOf(who) .x + wideOf(who) / 2
  const towards = (from     , to     ) => (middle(to) > middle(from) ? 1 : -1)
  // Whoever left the party or the strip meanwhile ends it.
  const isGone = (who     ) => !placeOf(who)
  const on = (stage       , isLanded = false, more                  = {})       => ({
    playing,
    status: { ...status, ...more, stage },
    ...(isLanded && { event: 'landed' }),
  })
  const party = (change                                                                                     ) =>
    status.fight && { fight: { ...status.fight, party: status.fight.party.map(change) } }

  switch (play.kind) {
    case 'hit': {
      const [from, to]             = play.by === 'party' ? [play.actor, 'wild'] : ['wild', play.actor]
      if (isGone(from) || isGone(to)) return over
      const still = play.actor
      const start = play.by === 'wild' ? BREATH : 0
      const now = ms - start
      if (now < 0) return on({ still, acts: {} })
      const dir = (playing.dir ??= towards(from, to))
      // Between their sides, below 0 where they stand in each other. It walks on: aimed at anew each tick.
      const gap =
        dir > 0 ? placeOf(to) .x - placeOf(from) .x - wideOf(from) : placeOf(from) .x - placeOf(to) .x - wideOf(to)
      const isLeap = (playing.isLeap ??= gap <= 3)
      const go = (playing.ms ??= isLeap ? LEAP : play.isFar ? clamp(gap * 5, 200, 420) : clamp(gap * 4, 110, 260))
      const isFar = play.isFar && !isLeap
      // On a tick, or it would be on its way back when first seen there.
      const impact = Math.ceil((LEAN + go) / TICK_MS) * TICK_MS
      const since = now - impact
      const isBig = play.times > 1
      const isStanding = play.by === 'party' && status.fight?.wild !== 0
      if (since >= HOLD + (isStanding && play.times !== 1 ? BREATH : 0)) return over
      // As far as it goes, and up when it leaps.
      const reach = dir * (isFar ? 2 : isLeap ? 1 : gap + 3)
      const lean      = [LEAN, -dir, easeOut]
      const out        = isFar
        ? [[90, reach, easeOut]]
        : isLeap
          ? [
              [120, 0],
              [100, reach, easeIn],
            ]
          : [[go, reach, easeIn]]
      const attacker      = {
        face: dir,
        x: since < 0 ? along(now, [lean, ...out]) : along(since, [[HOME, 0, easeOut]], reach),
        ...(isLeap && {
          up: along(now - LEAN, [
            [120, 4, easeOut],
            [100, 0, easeIn],
          ]),
        }),
      }
      const push        = [
        [80, dir * (isBig ? 3 : 2), easeOut],
        [160, 0, both],
      ]
      const target      = {
        face: dir > 0 ? -1 : 1,
        ...(since >= 0 && { x: along(since, push), isWhite: since < FLASH }),
      }
      const ink = typeInk(play.type)
      const shots = [0, 1, 2]
        .map(i => (now - LEAN - i * SHOT_GAP) / go)
        .filter(q => isFar && q >= 0 && q < 1)
        .map(q => ({ from, to, img: shapeOf(play.type ?? 'normal', ink), q }))
      return on(
        {
          still,
          isHeld: since >= 0 && since < HOLD,
          // Struck and back home, they are as they were.
          acts: since < HOLD ? { [from]: attacker, [to]: target } : {},
          shots,
          ...(since >= 0 && since < BURST && { burst: { on: to, img: shapeOf(isBig ? 'big' : 'small', ink) } }),
        },
        passes(start + impact),
      )
    }
    case 'faint': {
      const { actor } = play
      if (isGone(actor)) return over
      const facing = was.t || isGone('wild') ? actors[actor] .facing : towards(actor, 'wild')
      const turned = { actors: actors.map((a, i) => (i === actor ? { ...a, facing } : a)) }
      // It sways, and jumps up with the last of its strength.
      const jump = 590
      const lies = jump + 130
      if (ms >= lies + 310)
        return {
          ...over,
          status: {
            ...status,
            fx: [...status.fx, { kind: 'dizzy', x: 0, y: 0, owner: actor, age: 0, life: ticks(1500) }],
          },
        }
      const x = along(ms - 320, [
        [90, 1],
        [90, -1],
        [90, 0],
        [130, -facing, easeOut],
        [230, -facing],
        [80, 0, easeIn],
      ])
      const up = along(ms - jump, [
        [130, 3, easeOut],
        [150, 0, easeIn],
        [80, 1, easeOut],
        [80, 0, easeIn],
      ])
      const isLanded = passes(lies)
      const down = isLanded && party((it, i) => (i === actor ? { hp: 0, isDown: true } : it))
      return on({ still: actor, acts: { [actor]: { x, up } } }, isLanded, { ...turned, ...(down || {}) })
    }
    case 'wild-faint': {
      if (isGone('wild')) return over
      if (ms >= 1500) return { ...over, status: { ...status, wild: null } }
      const x = along(ms - 500, [
        [60, 1],
        [60, -1],
        [60, 1],
        [60, -1],
        [60, 0],
      ])
      const down = along(ms - 800, [[700, 1, easeIn]])
      const light = along(ms - 800, [[700, 0.45]], 1)
      return on({ still: null, isHeld: true, acts: { wild: { x, down, light } } })
    }
    case 'escape': {
      if (isGone('wild')) return over
      const { x } = wild 
      const wide = wideOf('wild')
      const runs = 1780
      // The nearer edge.
      const dir = x + wide / 2 < width / 2 ? -1 : 1
      const far = (dir > 0 ? width - x : x + wide) + 1
      const ends = runs + clamp(far * 13, 500, 1200)
      if (ms >= ends)
        return { ...over, status: { ...status, wild: null, fx: [...status.fx, ...puff(dir > 0 ? width - 3 : 1)] } }
      const look = isGone(play.actor) ? dir : towards('wild', play.actor)
      const act      =
        ms < 1620
          ? {
              face: ms >= 600 && ms < 1000 ? (look > 0 ? -1 : 1) : look,
              up: along(ms - 1400, [
                [110, 3, easeOut],
                [110, 0, easeIn],
              ]),
            }
          : {
              face: dir,
              x: along(ms - 1620, [
                [160, -dir, easeOut],
                [ends - runs, dir * far, easeIn],
              ]),
              up: ms >= runs && Math.floor((ms - runs) / 100) % 2 ? 2 : 0,
            }
      const isOff = passes(runs)
      const dust = isOff && { fx: [...status.fx, ...puff(middle('wild') - (dir * wide) / 3)] }
      return on({ still: 'all', isHeld: true, acts: { wild: act } }, isOff, dust || {})
    }
    case 'get-up': {
      const ups = play.actors.filter(i => !isGone(i))
      // Quiet first; then each stirs, is up, and calls the next with a small bow.
      const each = 730
      const starts = (n        ) => 800 + n * each
      const allUp = starts(ups.length - 1) + 390
      if (!ups.length || ms >= allUp + 850) return over
      const acts                = {}
      const n = Math.floor((ms - 800) / each)
      const actor = ups[Math.min(n, ups.length - 1)]
      const now = ms - starts(n)
      if (ms < allUp && actor !== undefined) {
        const next = ups[n + 1]
        const face = next === undefined ? undefined : towards(actor, next)
        const bow        = face
          ? [
              [230, 0],
              [110, face, easeOut],
              [110, 0],
            ]
          : []
        acts[actor] = {
          x: along(now, [[70, 1], [70, 0], [140, 0], ...bow]),
          up: along(now - 140, [
            [120, 3, easeOut],
            [130, 0, easeIn],
          ]),
          ...(face && now >= 390 && { face }),
        }
      } else if (ms >= allUp + 150) actors.forEach((_, i) => (acts[i] = { up: along(ms - allUp - 150, HOP) }))
      const isUp = n >= 0 && n < ups.length && passes(starts(n) + 260)
      return on(
        { still: 'all', acts },
        isUp,
        (isUp && party((it, i) => (i === actor ? { hp: 100, isDown: false } : it))) || {},
      )
    }
    case 'xp': {
      // All at once, then a level-up after the other.
      const [first, each] = [1150, 1750]
      const n = Math.floor((ms - first) / each)
      const up = play.levels[n]
      if (ms >= first && !up) return over
      if (!up)
        return on({
          still: 'all',
          acts: {},
          pops: play.xp.map(({ actor, xp }) => ({ actor, text: `+${xp} XP`, up: along(ms, [[900, 4, easeOut]]) })),
        })
      const { actor, level } = up
      const now = ms - first - n * each
      return on({
        still: 'all',
        acts: { [actor]: { up: along(now, HOP) } },
        pops: [{ actor, text: `Lv ${level}! Hits harder`, up: along(now, [[1500, 4, easeOut]]) }],
        ...(now < 250 && { burst: { on: actor, img: shapeOf('big', 0xffd75e) } }),
      })
    }
  }
}
