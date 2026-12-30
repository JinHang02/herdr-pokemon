import { drawMoving, glintsAt, LIGHT, stillOf } from './backdrop.js'
import { SCREEN_MS } from './evolution-screen.js'
                                                         
                                   
import {
  BIG_BOULDER,
  BOULDER,
  BOX,
  CONFUSED,
  FLAMES,
  LETTER,
  LOGS,
  MOUND,
  PIDGEY,
  shapeOf,
  SQUINT,
  STASH_BALL,
} from './moments.js'
import * as sprite from './sprite.js'
import { CLEAR, mix, tint } from './sprite.js'
                                      
import { drawOvercast, fallingAt, FOG_ROLL, fogAt, fogDrift, fogTop, layDown, SHADES } from './weather.js'
                                        

export const TICK_MS = 50
// While nothing plays, one tick in this many is drawn: of a sleeping party, and of one that strolls or stands about.
export const CALM_EVERY = 6
export const STROLL_EVERY = 4
// Pixels kept clear above the sprites for hops, stretches and floating Zs.
export const HEADROOM = 5
export const MAX_CLONES = 3

export const ticks = (ms        ) => Math.max(1, Math.round(ms / TICK_MS))
export const SLEEP_TICKS = ticks(5 * 60_000)

// Columns per tick, and how much the speed may change per tick.
const WALK = 0.25
const RUN = 0.6
const WILD = 0.18
// A fleeing wild Pokémon dashes at three times its pace.
const FLEE = WILD * 3
const ACCEL = 0.03

const SPARK = [0xffffff, 0xfff27a, 0xffd84a]
// Ready-to-evolve motes: gold as they rise, paler higher up, a white twinkle near the top.
const MOTE = [0xffdf5e, 0xfff1a8, 0xfffbe8]
const MOTES = 6
// A ready Pokémon can wait for days, and each move is a redraw. A multiple of both rates, so they move evenly at each.
const MOTE_STEP = CALM_EVERY * 2
const MOTE_LIFE = ticks(3600)
const DUST = [0xb5ab99, 0x968d7e, 0x6f685e]
// A pat's heart, 5 by 4, and how far it floats up in its life.
const HEART = [0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0]
const HEART_RED = 0xff5a7a
const HEART_RISE = 6
const HEART_LIFE = ticks(1200)
const ZZZ = [0xffffff, 0xdde4ff, 0xb8c2e0, 0x8c96b4]
const CONFETTI = [0xff5a5a, 0xffd23f, 0x3fd1ff, 0x7dff6a, 0xd57bff, 0xffffff]
// 4 by 4: in three columns it reads as an I.
const Z_GLYPH = [1, 1, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 1, 1]
// A speech bubble with a red "!", 5 by 6: 1 is the bubble, 2 the mark.
const ALERT_GLYPH = [0, 1, 1, 1, 0, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 0, 1, 1, 1, 0]
const ALERT_MARK = 0xe0352b
const BUBBLE = 0xf4f4f4
const BUBBLE_DOT = 0x2a2a2a
// A thought bubble without its corners, with none of its three dots up to all of them.
const BUBBLES = [0, 1, 2, 3].map(dots => ({
  pixels: Array.from({ length: 45 }, (_, i) =>
    [0, 8, 36, 44].includes(i) ? CLEAR : [20, 22, 24].slice(0, dots).includes(i) ? BUBBLE_DOT : BUBBLE,
  ),
  width: 9,
  height: 5,
}))
const BOLT = [
  [0, 0],
  [1, 1],
  [0, 2],
]

// Hop: crouch, a parabola in the air, a squashed landing; the reply animation is two, spinning mid-air.
const CROUCH = ticks(150)
const AIR = ticks(500)
const LAND = ticks(150)
const HOP = CROUCH + AIR + LAND
const SPIN_AT = HOP + CROUCH + Math.floor(AIR / 2)
// Faint, the way a Pokémon battle shows it: a shudder, sinking out of sight, then back up.
const SHAKE = ticks(400)
const SINK = ticks(700)
const GONE = ticks(600)
const RISE = ticks(500)
const BOUNCE = ticks(300)
const FAINT = SHAKE + SINK + GONE + RISE + BOUNCE
const SQUASH_IN = ticks(400)
const SPRING = ticks(900)
const EMERGE = ticks(300)
const RUSTLE = ticks(2000)
const ALERT = ticks(2500)
// The startled hop on spotting a wild Pokémon.
const STARTLE = ticks(400)
// The hop of a wild Pokémon breaking out of a Poké Ball.
const WILD_HOP = ticks(400)
// Evolution on its own screen over the whole band: everyone holds still under it.
export const EVOLVE_SCREEN = ticks(SCREEN_MS)
// A Pidgey flies a push across the band; boxes are carried after an install; a merge conflict confuses the party, a
// spin first; a boulder pushed through a long run is dusted off at its end.
const FLIGHT = ticks(3000)
const BOXES = ticks(4000)
const CONFUSE = ticks(2000)
const CONFUSE_SPIN = ticks(150)
const SPINS = 4
const DUST_OFF = ticks(600)
const HEAVE = ticks(400)
// A stash buried in front of the lead: dug in, sunk, then a heap of dirt left a moment.
const STASH = ticks(3500)
const STASH_DIG = 0.4
const STASH_SINK = 0.65
// A rebase's shimmer sweeps the band right to left, twice.
const WARP = ticks(1600)
const WARP_TINT = 0xd8c8ff
// Twinkles around the lead after a lint or type check passes.
const SPARKLE = ticks(1500)
const TWINKLE = ticks(600)
// The lead turns away, shrinks and trembles at an `rm -rf`.
const CRINGE = ticks(2000)
// The campfire of a long turn, and how far apart the party sits around it.
const FIRE_W = LOGS.width
const FLICKER = ticks(150)
const SEAT_GAP = 2

// `pace` scales a stroll's walking speed; `to`: as far as it may go, kept free by the others.
                    
                                                  
              
             
               
             
 

                                                                                                   

                    
                                                                               
           
                
        

                        
                                                                           
           
                                                                                                      
                                                        
           
                
             
              
             
             
                
 

// `rustle`: ticks left of the grass shaking at its edge before it steps out. `isHeld`: stopped where it stands (a
// Poké Ball is on its way, or it's inside one); `isFleeing`: dashing for the nearest edge; `hop`: ticks left of
// the hop as it breaks free.
                    
           
                
                
               
                    
                
               
                  
              
                                                                        
                
 

/** One of the party by its place, or the wild one. */
                                 
// How one shows in a fight, over what it does anyway: moved by so many pixels, `down` the share of its height that has
// sunk into the grass.
                                                                                                              
/**
 * What a fight shows this tick (duel.ts). `still`: who doesn't stroll, `isHeld` the wild one. `q`: how far a shot has
 * come, 0 to 1. `pops`: words that rise from one of the party.
 */
                     
                              
                  
                                 
                                                          
                                  
                                                      
 

// `glide`: where it really is, finer than its pixel; `id` tells it from the others. `isSmooth`: to be moved there from
// where it was, at every picture the screen can show, which is dear: for what lasts a few seconds.
                                                                                   
                                                                                

                      
                                          
                 
            
                    
                       
                  
                   
                
                                            
                  
                                                                                          
                 
                
                   
                                                                  
               
           
                                                                                       
                 
                
                                                                                                                   
                                         
                                                                                               
                
               
                  
                                                                                                 
                                  
                                                                                 
                     
               
                                                                                                          
               
 

                       
              
                
                 
              
                
           
                   
                 
          
           
              
                   
                 
           
            
             
          
                
              
             
           

export const newScene = (x = 0)        => ({
  x,
  v: 0,
  facing: -1,
  roam: { kind: 'idle', left: ticks(1000), age: 0 },
  t: 0,
  stride: 0,
})

export const initialStatus = ()         => ({
  actors: [newScene()],
  mood: null,
  isWorking: false,
  isCompacting: false,
  compactT: 0,
  idleTicks: 0,
  agents: 0,
  clones: [],
  trail: [],
  fx: [],
  wild: null,
  alert: 0,
  t: 0,
})

const moodLength = (mood                   ) =>
  mood.kind === 'hop' || mood.kind === 'cheer'
    ? HOP * 2
    : mood.kind === 'faint'
      ? FAINT
      : mood.kind === 'evolve'
        ? EVOLVE_SCREEN
        : mood.kind === 'confused'
          ? CONFUSE
          : mood.kind === 'cringe'
            ? CRINGE
            : SPRING

// Nobody dozes off with a wild Pokémon around.
export const isAsleep = (s        ) =>
  s.idleTicks >= SLEEP_TICKS && !s.mood && !s.isWorking && !s.isCompacting && !s.wild

// What a session event does to the Pokémon; every event wakes them. An evolution is never cut short.
export function react(s        , what           )         {
  const awake = { ...s, idleTicks: 0 }
  const mood = (next                   )       => (s.mood?.kind === 'evolve' ? s.mood : next)
  switch (what) {
    case 'activity':
      return awake
    case 'turn-start':
      return { ...awake, isWorking: true, isBlocked: false }
    case 'turn-answer':
      return { ...awake, isWorking: false, isBlocked: false, mood: mood({ kind: 'hop', t: 0 }) }
    case 'turn-end':
      return { ...awake, isWorking: false, isBlocked: false }
    case 'blocked':
      return { ...awake, isWorking: false, isBlocked: true }
    case 'sleep':
      return { ...s, idleTicks: SLEEP_TICKS }
    case 'tool-error':
      return { ...awake, mood: mood({ kind: 'faint', t: 0 }) }
    case 'cheer':
      return { ...awake, mood: mood({ kind: 'cheer', t: 0 }) }
    case 'compact-start':
      return { ...awake, isCompacting: true, compactT: 0 }
    case 'compact-end':
      return { ...awake, isCompacting: false, mood: mood({ kind: 'spring', t: 0 }) }
    case 'push':
      return { ...awake, flight: FLIGHT }
    case 'boxes':
      return { ...awake, boxes: BOXES }
    case 'confused':
      return { ...awake, mood: mood({ kind: 'confused', t: 0 }) }
    case 'boulder-start':
      return s.strength && s.strength.dust === undefined ? awake : { ...awake, strength: { t: 0 } }
    case 'boulder-end':
      return s.strength && s.strength.dust === undefined
        ? { ...awake, strength: { ...s.strength, dust: DUST_OFF } }
        : awake
    case 'stash':
      return { ...awake, stash: STASH }
    case 'rebase':
      return { ...awake, warp: WARP }
    case 'sparkle':
      return { ...awake, sparkle: SPARKLE }
    case 'eyes':
      return { ...awake, mood: mood({ kind: 'cringe', t: 0 }) }
    case 'camp-start':
      return s.camp ? awake : { ...awake, camp: { t: 0 } }
    case 'camp-end': {
      const { camp: _, ...rest } = awake
      const x = s.camp?.x
      if (x === undefined) return rest
      // The fire goes out in a puff of smoke.
      const smoke = [1, 3, 5].map((i, k) => ({
        kind: 'dust'         ,
        x: x + i,
        y: -2 - (k % 2),
        age: 0,
        life: ticks(700),
      }))
      return { ...rest, fx: [...rest.fx, ...smoke] }
    }
  }
}

export const evolve = (s        , actor        )         => ({
  ...s,
  idleTicks: 0,
  mood: { kind: 'evolve', t: 0, actor },
})

/** That one hops once. */
export const skip = (s        , actor        )         => ({
  ...s,
  actors: s.actors.map((a, i) => (i === actor ? { ...a, roam: { kind: 'skip', left: ticks(400), age: 0 } } : a)),
})

// A pat: that one hops once, a heart floating up from its head.
export const pet = (s        , actor        )         => ({
  ...skip(s, actor),
  fx: [...s.fx, { kind: 'heart', x: 0, y: 0, owner: actor, age: 0, life: HEART_LIFE }],
})

const isStill = (s        , actor        ) =>
  Boolean(s.fight?.party[actor]?.isDown) || s.stage?.still === 'all' || s.stage?.still === actor

// Held (an agent waits), each stands still facing the viewer, ending any hop it was in.
const hold = (scene       )        => ({
  ...scene,
  v: 0,
  facing: -1,
  t: scene.t + 1,
  roam:
    scene.roam.kind === 'skip' && scene.roam.left > 1
      ? { ...scene.roam, left: scene.roam.left - 1, age: scene.roam.age + 1 }
      : { kind: 'idle', left: ticks(1000), age: 0 },
})

// A wild Pokémon waits just out of sight at a random edge, rustling the grass, before it steps out.
export const startWild = (s        , width        , wildWidth        , rand = Math.random)         => {
  const facing = rand() < 0.5 ? 1 : -1
  const x = facing === 1 ? -wildWidth : width
  return { ...s, wild: { x, facing, stride: 0, pause: 0, hasPaused: false, rustle: RUSTLE } }
}

// The visitor in a strip that may have changed, and its picture with it: still in the grass it waits just outside the
// edge there is now, and out already it stands inside, as the party does, if it would count as gone. `width` is its
// room: the whole band, the button's corner included.
export function keepWildIn(s        , width        , wildWidth        )         {
  if (!s.wild) return s
  const { x, rustle, facing } = s.wild
  if (rustle > 0) return { ...s, wild: { ...s.wild, x: facing === 1 ? -wildWidth : width } }
  const isGone = x < -wildWidth - 1 || x > width + 1
  return isGone ? { ...s, wild: { ...s.wild, x: x < 0 ? 0 : Math.max(0, width - wildWidth) } } : s
}

// Stops a wild Pokémon where it stands, or lets it walk on.
export function holdWild(s        , isHeld         )         {
  if (!s.wild) return s
  const { isHeld: _, ...rest } = s.wild
  return { ...s, wild: isHeld ? { ...rest, isHeld: true } : rest }
}

export const hopWild = (s        )         => (s.wild ? { ...s, wild: { ...s.wild, hop: WILD_HOP } } : s)

// It turns for the nearest edge of its room (`width`, the whole band) and dashes off.
export function fleeWild(s        , width        , wildWidth        )         {
  if (!s.wild) return s
  const { isHeld: _, ...rest } = s.wild
  const facing = rest.x + wildWidth / 2 < width / 2 ? -1 : 1
  return { ...s, wild: { ...rest, facing, pause: 0, rustle: 0, isFleeing: true } }
}

const between = (lo        , hi        , rand              ) => lo + Math.floor(rand() * (hi - lo + 1))
const flip = (f        )         => (f === 1 ? -1 : 1)

// A stroll of a few steps at its own pace.
const stroll = (rand              )       => ({
  kind: 'walk',
  left: between(ticks(600), ticks(2500), rand),
  age: 0,
  pace: 0.7 + rand() * 0.5,
})

// What to do after a stroll: stop for a bit, look around, skip, or stroll on. Anything else ends in a stroll.
// While Claude works they stay busy: only brief pauses between strolls.
function nextRoam(roam      , rand              , isRunning = false)       {
  if (roam.kind !== 'walk') return stroll(rand)
  const r = rand()
  if (isRunning) return r < 0.35 ? { kind: 'idle', left: between(ticks(200), ticks(700), rand), age: 0 } : stroll(rand)
  if (r < 0.4) return { kind: 'idle', left: between(ticks(700), ticks(3000), rand), age: 0 }
  if (r < 0.55) return { kind: 'look', left: ticks(1800), age: 0 }
  if (r < 0.65) return { kind: 'skip', left: ticks(400), age: 0 }
  return stroll(rand)
}

// A change of heart mid-stroll: about once every 7 seconds of walking.
const PIVOT_ODDS = 1 / ticks(7000)
// Closer to a wall than this, a new stroll heads away from it.
const WALL_ROOM = 8

// It strolls off from where it is, not on to where it was going before.
const UP_NEXT       = { kind: 'idle', left: 1, age: 0 }

// Columns kept free between two of the party, and what each has to walk in before they are let closer than that.
const APART = 2
const PACING = 3

/** Whether all of them can stand and walk in `width` without coming near each other. */
export const hasRoom = (widths          , width        ) =>
  widths.reduce((sum, w) => sum + w + APART + PACING, 0) <= width

// In a strip too narrow for all, they come closer by the same share, so that a part of each shows.
function shareOf(wide          , width        ) {
  const most = Math.max(...wide)
  const rest = wide.reduce((n, w) => n + w, -most)
  const free = Math.max(0, width + APART - most)
  return rest ? Math.min(1, (free - Math.min(free / 2, PACING * wide.length)) / rest) : 1
}

// How far left and right member `i` may go without coming near the others, or near where they walk to. Each keeps its
// place in the row.
export function roomOf(i        , actors         , widths          , width        )                   {
  const wide = actors.map((_, j) => (widths[j] ?? 1) + APART)
  const share = shareOf(wide, width)
  const own = wide[i] 
  const middle = actors[i] .x + own / 2
  let [lo, hi] = [0, Math.max(0, width - own + APART)]
  actors.forEach(({ x, v, facing, roam }, j) => {
    if (j === i) return
    // Not on a stroll it may still be braking.
    const to = roam.to ?? x + (facing * v * v) / (2 * ACCEL)
    const at = x + wide[j]  / 2
    const apart = (share * (own + wide[j] )) / 2
    if (at < middle || (at === middle && j < i)) lo = Math.max(lo, Math.max(x, to) + wide[j]  / 2 + apart - own / 2)
    else hi = Math.min(hi, Math.min(x, to) + wide[j]  / 2 - apart - own / 2)
  })
  return [lo, hi]
}

/**
 * All inside a strip that has changed, or whose Pokémon have, and off each other at once, in the same order. If anyone
 * has to move for it, nobody goes on to where it was walking before.
 */
export function setApart(actors         , widths          , width        )          {
  const wide = actors.map((_, i) => (widths[i] ?? 1) + APART)
  const share = shareOf(wide, width)
  const middles = actors.map(({ x }, i) => x + wide[i]  / 2)
  const row = actors.map((_, i) => i).sort((a, b) => middles[a]  - middles[b] )
  const apart = (a        , b        ) => (share * (wide[a]  + wide[b] )) / 2
  // Off the one on its left, then back from the right edge.
  row.forEach((i, n) => {
    if (n) middles[i] = Math.max(middles[i] , middles[row[n - 1] ]  + apart(row[n - 1] , i))
  })
  row.reduceRight((next, i, n) => {
    const most = n < row.length - 1 ? middles[next]  - apart(i, next) : Infinity
    middles[i] = Math.min(middles[i] , most, width + APART - wide[i]  / 2)
    return i
  }, 0)
  const places = middles.map((middle, i) => Math.max(0, middle - wide[i]  / 2))
  return places.every((x, i) => Math.abs(x - actors[i] .x) < 0.01)
    ? actors
    : actors.map((a, i) => ({ ...a, x: places[i] , v: 0, roam: UP_NEXT }))
}

// Somewhere for a newcomer, member `i`, clear of those there already (`actors` has holes for who has no place yet), or
// as far from them as can be.
export function newPlace(i        , actors         , widths          , width        , rand = Math.random)        {
  const own = widths[i] ?? 1
  const gap = (x        ) =>
    Math.min(APART, ...actors.flatMap((a, j) => (a.x < x ? x - a.x - (widths[j] ?? 1) : a.x - x - own)))
  const spots = Array.from({ length: Math.max(1, width - own + 1) }, (_, x) => x)
  const most = Math.max(...spots.map(gap))
  const best = spots.filter(x => gap(x) === most)
  return newScene(best[Math.floor(rand() * best.length)])
}

// One tick of roaming: ease toward walking (or running) speed, brake in time to stop at an edge, pause
// and turn there, stand, look about or skip in place in between. `free`: from where to where it may stroll, asked for
// only as one begins.
export function advance(
  s       ,
  width        ,
  spriteWidth        ,
  rand = Math.random,
  isRunning = false,
  free = ()                   => [0, Math.max(0, width - spriteWidth)],
)        {
  const max = Math.max(0, width - spriteWidth)
  let { x, v, facing, roam } = s
  roam = { ...roam, left: roam.left - 1, age: roam.age + 1 }
  // A long rest is cut short when Claude starts working.
  if (isRunning && roam.kind !== 'turn' && roam.kind !== 'walk' && roam.left > ticks(700))
    roam = { ...roam, left: ticks(700) }
  // Whoever turns stops first.
  if (roam.left <= 0 && (roam.kind !== 'turn' || v === 0)) {
    if (roam.kind === 'turn') {
      // A turn always ends in a stroll the new way.
      facing = flip(facing)
      roam = stroll(rand)
    } else {
      roam = nextRoam(roam, rand, isRunning)
      // A new stroll picks its direction at random, but never straight into a wall or another of the party.
      if (roam.kind === 'walk') {
        const [lo, hi] = free()
        const [ahead, behind] = facing === 1 ? [hi - x, x - lo] : [x - lo, hi - x]
        if (ahead < WALL_ROOM ? behind > ahead : rand() < 0.5 && behind >= 1)
          roam = { kind: 'turn', left: ticks(isRunning ? 120 : 250), age: 0 }
      }
    }
  } else if (roam.kind === 'walk' && rand() < PIVOT_ODDS)
    roam = { kind: 'turn', left: ticks(isRunning ? 150 : 350), age: 0 }
  const accel = ACCEL * (isRunning ? 2 : 1)
  const pace = (isRunning ? RUN : WALK) * (roam.pace ?? 1)
  if (roam.kind === 'walk' && roam.to === undefined) {
    const [lo, hi] = free()
    // As far as it can come in its time, and stop.
    const far = pace * roam.left + pace ** 2 / (2 * accel) + 1
    const to = facing === 1 ? Math.min(hi, x + far) : Math.max(lo, x - far)
    // Hemmed in, it stands for a while instead of pacing on the spot.
    if ((to - x) * facing < 1)
      roam = { kind: 'idle', left: between(ticks(isRunning ? 200 : 700), ticks(isRunning ? 700 : 3000), rand), age: 0 }
    else roam = { ...roam, to }
  }
  if (roam.kind === 'look' && (roam.age === ticks(600) || roam.age === ticks(1300))) facing = flip(facing)
  const room = facing === 1 ? Math.min(max, roam.to ?? max) - x : x - (roam.to ?? 0)
  // Capped at the speed it can still stop from before the edge.
  const cruise = Math.min(pace, Math.sqrt(2 * accel * Math.max(0, room - 0.5)))
  const target = roam.kind === 'walk' ? cruise : 0
  v += Math.max(-accel, Math.min(accel, target - v))
  const step = Math.min(v, Math.max(0, room)) * facing
  x += step
  if (roam.kind === 'walk' && room - Math.abs(step) < 0.5 && v <= accel * 2) {
    roam = { kind: 'turn', left: ticks(isRunning ? 100 : 300), age: 0 }
    v = 0
  }
  return { x: Math.min(Math.max(0, x), max), v, facing, roam, t: s.t + 1, stride: s.stride + Math.abs(step) }
}

// A wild Pokémon strolls across the `width` of its room, stops once mid-way to look about, and leaves the other side.
// In a fight it stops for nothing but a hit, and turns round at the edges while it stays.
function moveWild(w      , width        , wildWidth        , isFight         , stage        )              {
  if (w.rustle > 0) return { ...w, rustle: w.rustle - 1 }
  if (w.hop) w = { ...w, hop: w.hop - 1 }
  if (w.stays) w = { ...w, stays: w.stays - 1 }
  if (w.isHeld || stage?.isHeld) return w
  if (w.isFleeing) {
    const x = w.x + FLEE * w.facing
    return x < -wildWidth - 1 || x > width + 1 ? null : { ...w, x, stride: w.stride + FLEE }
  }
  // Looks back over its shoulder mid-pause, then on its way again.
  const turns = w.pause === ticks(1600) || w.pause === ticks(800)
  if (w.pause > 0 && !isFight) return { ...w, pause: w.pause - 1, facing: turns ? flip(w.facing) : w.facing }
  // Met in the middle of that look back, it goes on the way it was going.
  if (w.pause > 0)
    w = { ...w, pause: 0, facing: w.pause < ticks(1600) && w.pause >= ticks(800) ? flip(w.facing) : w.facing }
  const middle = (width - wildWidth) / 2
  const crosses = w.facing === 1 ? w.x < middle && w.x + WILD >= middle : w.x > middle && w.x - WILD <= middle
  if (crosses && !w.hasPaused && !isFight) return { ...w, pause: ticks(2400), hasPaused: true }
  const x = w.x + WILD * w.facing
  if (w.stays || stage) {
    if (x <= 0) return { ...w, x, facing: 1, stride: w.stride + WILD }
    if (x >= width - wildWidth) return { ...w, x, facing: -1, stride: w.stride + WILD }
  }
  if (x < -wildWidth - 1 || x > width + 1) return null
  return { ...w, x, stride: w.stride + WILD }
}

// The party's places after it changes from `was` to `keys`: a Pokémon found by key when the party is reordered or
// trimmed, or by slot when a new one takes the place of one that left (a new lead); only newcomers get `place`.
export function carryActors(
  was          ,
  keys          ,
  actors         ,
  place                                       ,
)          {
  // Those who stay first: a newcomer looks where they are.
  const out          = []
  keys.forEach((key, i) => {
    const same = was.indexOf(key)
    const at = same >= 0 ? same : was.length === keys.length && !keys.includes(was[i] ?? '') ? i : -1
    if (actors[at]) out[i] = actors[at]
  })
  keys.forEach((_, i) => (out[i] ??= place(i, out)))
  return out
}

// Where party member `i` sits around a campfire whose left column is `fire`: the lead on its left, the next on its
// right, the third behind the lead.
function seat(fire        , i        , widths          , width        )         {
  const w = widths[i] ?? 1
  const nearer = widths.reduce((sum, w, j) => (j < i && j % 2 === i % 2 ? sum + w + 1 : sum), 0)
  const x = i % 2 === 0 ? fire - SEAT_GAP - w - nearer : fire + FIRE_W + SEAT_GAP + nearer
  return Math.min(Math.max(0, x), Math.max(0, width - w))
}

// One tick toward a seat by the fire, running; once there it sits facing the flames.
function toSeat(scene       , target        , w        , fireMiddle        )        {
  const dx = target - scene.x
  if (Math.abs(dx) <= RUN) {
    const facing = fireMiddle > target + w / 2 ? 1 : -1
    return { ...scene, x: target, v: 0, facing, t: scene.t + 1 }
  }
  const dir = dx > 0 ? 1 : -1
  return { ...scene, x: scene.x + RUN * dir, v: RUN, facing: dir, t: scene.t + 1, stride: scene.stride + RUN }
}

/** Dust kicked up on the ground at `x`. */
export const puff = (x        )             =>
  [0, 1, 2].map(i => ({ kind: 'dust', x: x + i - 1, y: -1 - (i % 2), age: 0, life: ticks(450) }))

// One tick: a mood plays on (everyone holds still for it), idle ones doze off, free ones roam (running
// while Claude works); clones, the wild visitor and particles come and go. `widths` per actor. The party keeps to
// `width` columns; the visitor roams `room` (the whole band, the button's corner included).
export function step(
  s        ,
  width        ,
  widths          ,
  wildWidth = 0,
  rand = Math.random,
  room = width,
)         {
  const t = s.t + 1
  let mood = s.mood && { ...s.mood, t: s.mood.t + 1 }
  if (mood && mood.t >= moodLength(mood)) mood = null
  const isBusy = s.isWorking || s.isBlocked || s.isCompacting || s.agents > 0
  const idleTicks = isBusy ? 0 : s.idleTicks + 1
  const asleep = isAsleep({ ...s, idleTicks, mood })
  const wild = s.wild && moveWild(s.wild, room, wildWidth, Boolean(s.fight), s.stage)
  const stepsOut = s.wild?.rustle === 1 && wild?.rustle === 0
  // The "!" goes with the visitor: gone early (the band shrank under it), so is the "!".
  const alert = stepsOut ? ALERT : wild ? Math.max(0, s.alert - 1) : 0
  const isHalted = Boolean(mood) || s.isCompacting || asleep || alert > 0
  const camp = s.camp && { t: s.camp.t + 1, x: s.camp.x ?? Math.max(0, Math.round(width / 2) - Math.ceil(FIRE_W / 2)) }
  // The lead stays at its boulder or its digging, the rest roam on (or gather at the campfire).
  let actors = s.actors.slice()
  // One after the other: each sees where those before it have just set off to.
  for (const [i, scene] of s.actors.entries())
    actors[i] = s.isBlocked
      ? hold(scene)
      : isHalted || (i === 0 && (s.strength || s.stash !== undefined))
        ? { ...scene, v: 0, t: scene.t + 1 }
        : camp
          ? toSeat({ ...scene, roam: UP_NEXT }, seat(camp.x, i, widths, width), widths[i] ?? 1, camp.x + FIRE_W / 2)
          : advance(scene, width, widths[i] ?? 1, rand, s.isWorking, () => roomOf(i, actors, widths, width))
  // Everyone turns to look at the newcomer.
  if (alert > 0 && wild)
    actors = actors.map((a, i) => ({
      ...a,
      facing: wild.x + wildWidth / 2 < a.x + (widths[i] ?? 0) / 2 ? -1 : 1,
    }))
  // A hop of one alone (`actor`, as for joy in the rain) spins that one alone.
  if ((mood?.kind === 'hop' || mood?.kind === 'cheer') && mood.t === SPIN_AT)
    actors = actors.map((a, i) => (mood.actor === undefined || mood.actor === i ? { ...a, facing: flip(a.facing) } : a))
  if (mood?.kind === 'confused' && mood.t % CONFUSE_SPIN === 0 && mood.t <= CONFUSE_SPIN * SPINS)
    actors = actors.map(a => ({ ...a, facing: flip(a.facing) }))
  // At an `rm -rf` the lead turns away, and back once it's over.
  if (mood?.kind === 'cringe' && (mood.t === ticks(150) || mood.t === CRINGE - ticks(300)))
    actors = actors.map((a, i) => (i === 0 ? { ...a, facing: flip(a.facing) } : a))
  // A boulder needs room ahead of the lead: against a wall, it pushes the other way.
  const first = actors[0]
  if (first && s.strength?.t === 0 && s.strength.dust === undefined) {
    const ahead = first.facing === 1 ? width - first.x - (widths[0] ?? 1) : first.x
    if (ahead < BIG_BOULDER.width + 1) actors = [{ ...first, facing: flip(first.facing) }, ...actors.slice(1)]
  }
  // A stash is buried ahead of the lead: against a wall, it digs the other way.
  if (first && s.stash === STASH) {
    const ahead = first.facing === 1 ? width - first.x - (widths[0] ?? 1) : first.x
    if (ahead < STASH_BALL.width + 2) actors = [{ ...first, facing: flip(first.facing) }, ...actors.slice(1)]
  }
  // Whatever the others do, one that lies or is in a fight's play keeps its place and its face.
  if (s.fight || s.stage)
    actors = actors.map((a, i) => (isStill(s, i) ? { ...hold(s.actors[i] ), facing: s.actors[i] .facing } : a))

  const lead = actors[0] ?? newScene()
  const leadWidth = widths[0] ?? 1
  const center = Math.round(lead.x + leadWidth / 2)
  const trail = s.trail[0] === center ? s.trail : [center, ...s.trail].slice(0, 200)
  // Particles with a velocity drift and fall.
  let fx             = s.fx
    .map(p => {
      const moved = { ...p, age: p.age + 1, x: p.x + (p.vx ?? 0), y: p.y + (p.vy ?? 0) }
      return p.vy === undefined ? moved : { ...moved, vy: p.vy + 0.06 }
    })
    .filter(p => p.age < p.life)
  let clones = s.clones
  const want = Math.min(s.agents, MAX_CLONES)
  if (clones.length < want) clones = [...clones, t]
  if (clones.length > want) {
    clones = clones.slice(0, want)
    // The puff rises where the vanishing clone walked: the first one dropped, as `layersOf` places it.
    const mini = Math.max(1, Math.round(leadWidth / 2))
    const back = Math.round((leadWidth + mini) / 2) + 1 + (mini + 2) * want
    const x = trail[back] ?? center - lead.facing * back
    fx = [...fx, ...puff(x)]
  }
  actors.forEach((a, i) => {
    const col = Math.round(a.x)
    const w = widths[i] ?? 1
    if (s.isWorking && !mood && !s.isCompacting) {
      if (rand() < 0.35 / actors.length)
        fx = [
          ...fx,
          { kind: 'spark', x: col - 2 + Math.floor(rand() * (w + 4)), y: Math.floor(rand() * 100), age: 0, life: 3 },
        ]
    }
    if (asleep && (t + i * ticks(400)) % ticks(1200) === 0)
      fx = [...fx, { kind: 'z', x: a.facing === 1 ? col + w - 2 : col - 1, y: i, age: 0, life: ticks(2400) }]
    if (mood?.kind === 'cheer' && mood.t === CROUCH + 1)
      for (let k = 0; k < 14; k++)
        fx = [
          ...fx,
          {
            kind: 'confetti',
            x: col - 2 + rand() * (w + 4),
            y: -1 - rand() * 2,
            owner: i,
            vx: (rand() - 0.5) * 0.5,
            vy: -0.3 - rand() * 0.4,
            color: CONFETTI[k % CONFETTI.length],
            age: 0,
            life: ticks(1500),
          },
        ]
  })
  // One that fled leaves a puff of dust at the edge it ran out of.
  if (s.wild?.isFleeing && !wild) {
    const edge = s.wild.facing === 1 ? room - 3 : 1
    fx = [...fx, ...puff(edge)]
  }
  // Dusting off: puffs all along the lead's feet.
  if (s.strength?.dust === DUST_OFF) {
    const left = Math.round(lead.x)
    const xs = [-1, Math.round(leadWidth / 3), Math.round((2 * leadWidth) / 3), leadWidth - 1]
    fx = [
      ...fx,
      ...xs.map((i, k) => ({ kind: 'dust'         , x: left + i, y: -1 - (k % 2), age: 0, life: ticks(600) })),
    ]
  }
  // Digging: dirt kicked up behind the lead.
  if (s.stash !== undefined && 1 - s.stash / STASH < STASH_DIG && t % 4 === 0) {
    const left = Math.round(lead.x)
    const x = lead.facing === 1 ? left - 1 : left + leadWidth
    fx = [...fx, { kind: 'dust'         , x, y: -1 - (t % 8 ? 0 : 1), age: 0, life: ticks(400) }]
  }
  // A passed lint: twinkles come and go around the lead.
  if (s.sparkle !== undefined && s.sparkle > TWINKLE / 2 && t % 3 === 0) {
    const left = Math.round(lead.x)
    fx = [
      ...fx,
      {
        kind: 'twinkle'         ,
        x: left - 2 + Math.floor(rand() * (leadWidth + 4)),
        y: Math.floor(rand() * 100),
        age: 0,
        life: TWINKLE,
      },
    ]
  }
  const compactT = s.isCompacting ? s.compactT + 1 : 0
  const out         = { ...s, actors, mood, idleTicks, clones, trail, fx, compactT, wild, alert, t }
  if (camp) out.camp = camp
  delete out.stage
  if (out.stash !== undefined && --out.stash <= 0) delete out.stash
  if (out.warp !== undefined && --out.warp <= 0) delete out.warp
  if (out.sparkle !== undefined && --out.sparkle <= 0) delete out.sparkle
  // A moment over leaves no key behind: the status is as calm as before it.
  if (out.flight !== undefined && --out.flight <= 0) delete out.flight
  if (out.boxes !== undefined && --out.boxes <= 0) delete out.boxes
  const { strength } = s
  if (strength?.dust === undefined) {
    if (strength) out.strength = { t: strength.t + 1 }
  } else if (strength.dust > 1) out.strength = { t: strength.t, dust: strength.dust - 1 }
  else delete out.strength
  return out
}

// Nothing plays and no one works, they stroll, stand or sleep: the band may draw at a lower rate.
export const isCalm = (s        ) =>
  !s.isWorking &&
  !s.agents &&
  !s.mood &&
  !s.isCompacting &&
  !s.wild &&
  !s.alert &&
  s.flight === undefined &&
  s.boxes === undefined &&
  !s.strength &&
  s.stash === undefined &&
  s.warp === undefined &&
  s.sparkle === undefined &&
  !s.camp &&
  !s.fight &&
  !s.stage &&
  // A skip that sleep cut short stays frozen mid-air, as still as the rest.
  s.actors.every(a => a.roam.kind !== 'skip' || isAsleep(s)) &&
  s.fx.every(p => p.kind === 'z')

// The same picture for the same pose, not only an equal one: whoever draws it can keep what it made of it.
function kept(make                                     ) {
  const made = new WeakMap                             ()
  return (img        , by = 0)         => {
    const known = made.get(img) ?? new Map                ()
    made.set(img, known)
    const out = known.get(by) ?? make(img, by)
    known.set(by, out)
    return out
  }
}
const mirror = kept(sprite.mirror)
const shrink = kept(sprite.shrink)

const heightAt = (img        , f        ) => Math.max(1, Math.min(img.height + HEADROOM, Math.round(img.height * f)))
const scaleY = (img        , f        ) => tall(img, heightAt(img, f))
const tall = kept((img, height) => {
  if (height === img.height) return img
  const pixels           = []
  for (let y = 0; y < height; y++) {
    const src = Math.min(img.height - 1, Math.floor((y * img.height) / height))
    pixels.push(...img.pixels.slice(src * img.width, (src + 1) * img.width))
  }
  return { pixels, width: img.width, height }
})

// One that lies on its back: its own picture turned a quarter and flattened to three fifths. It looks left, so its head
// is on the right. A wide one never lies higher than it stood.
const lying = kept(({ pixels, width, height }) => {
  const rows = Math.max(1, Math.min(height, Math.round(width * 0.6)))
  const column = (y        ) => Math.min(width - 1, Math.floor(((y + 0.5) * width) / rows))
  return {
    width: height,
    height: rows,
    pixels: Array.from(
      { length: rows * height },
      (_, i) => pixels[(height - 1 - (i % height)) * width + column(Math.floor(i / height))] ,
    ),
  }
})

const dim = kept((img, k) =>
  k >= 1 ? img : { ...img, pixels: img.pixels.map(c => (c === CLEAR ? c : tint(c, [k, k, k]))) },
)

export const silhouette = kept(img => ({ ...img, pixels: img.pixels.map(c => (c === CLEAR ? c : 0xffffff)) }))

export const easeOut = (p        ) => 1 - (1 - p) ** 2
export const easeIn = (p        ) => p * p
export const curve = (p        , peak        ) => 4 * peak * p * (1 - p)

// How a Pokémon shows this tick: stretched or squashed (`scale`), lifted, sunk below the grass,
// shaken sideways and dimmed.
// `rise`: the lift finer than its pixel, where it has one.
                                                                                                             

const REST       = { scale: 1, lift: 0, sink: 0, shake: 0, light: 1 }

const lifted = (rise        ) => ({ ...REST, lift: Math.round(rise), rise })
// Up and down again within `long` of the way walked: half of it nearer the upper pixel, as a lift of whole ones has it.
const bob = (stride        , long        ) => 0.5 - 0.5 * Math.sin((2 * Math.PI * stride) / long)
// How much of it there is, so that it neither starts nor stops at a stroke.
const gait = (v        ) => Math.min(1, Math.max(0, Math.abs(v) - 0.05) * 8)

function hopPose(t        )       {
  if (t < CROUCH) return { ...REST, scale: 0.85 }
  if (t < CROUCH + AIR) {
    const p = (t - CROUCH + 1) / (AIR + 1)
    return { ...lifted(curve(p, HEADROOM)), scale: p < 0.2 ? 1.08 : 1 }
  }
  return { ...REST, scale: t - CROUCH - AIR < LAND / 2 ? 0.85 : 0.95 }
}

function faintPose(t        , height        )       {
  if (t < SHAKE) return { ...REST, shake: t % 4 < 2 ? 1 : -1 }
  t -= SHAKE
  if (t < SINK) {
    const p = easeIn(t / SINK)
    return { ...REST, sink: Math.round(height * p), light: 1 - 0.55 * p }
  }
  t -= SINK
  if (t < GONE) return { ...REST, sink: height, light: 0.45 }
  t -= GONE
  if (t < RISE) {
    const p = easeOut(t / RISE)
    return { ...REST, sink: Math.round(height * (1 - p)), light: 0.45 + 0.55 * p }
  }
  return lifted(curve((t - RISE + 1) / (BOUNCE + 1), 2))
}

export function pose(s        , height        , actor = 0)       {
  const { mood } = s
  const scene = s.actors[actor] ?? newScene()
  if (s.isCompacting) {
    const t = s.compactT
    const scale =
      t < SQUASH_IN ? 1 - 0.55 * easeOut(t / SQUASH_IN) : 0.45 + 0.03 * Math.sin((2 * Math.PI * t) / ticks(600))
    return { ...REST, scale }
  }
  if (mood?.kind === 'spring') {
    const t = mood.t
    return { ...REST, scale: 1 - 0.55 * Math.exp(-t / ticks(150)) * Math.cos((2 * Math.PI * t) / ticks(350)) }
  }
  if (mood?.kind === 'faint') return faintPose(mood.t, height)
  if ((mood?.kind === 'hop' || mood?.kind === 'cheer') && (mood.actor === undefined || mood.actor === actor))
    return hopPose(mood.t % HOP)
  if (mood?.kind === 'cringe') return actor === 0 ? { ...REST, scale: 0.82, shake: mood.t % 4 < 2 ? 1 : 0 } : REST
  if (mood?.kind === 'evolve' || mood?.kind === 'confused') return REST
  if (actor === 0 && s.strength) {
    const { t, dust } = s.strength
    // Dusting off: a quick shake. Pushing: crouched, heaving into the boulder every so often.
    if (dust !== undefined) return { ...REST, shake: dust % 4 < 2 ? 1 : -1 }
    return { ...REST, scale: 0.92, shake: Math.floor(t / HEAVE) % 2 ? scene.facing : 0 }
  }
  // Digging: crouching down and up again, paws in the dirt.
  if (actor === 0 && s.stash !== undefined && 1 - s.stash / STASH < STASH_DIG)
    return { ...REST, scale: Math.floor(s.stash / ticks(200)) % 2 ? 0.86 : 0.95 }
  if (s.alert > ALERT - STARTLE) return lifted(curve((ALERT - s.alert + 1) / (STARTLE + 1), 2))
  // Sitting by the campfire.
  if (s.camp && scene.v === 0) return { ...REST, scale: 0.9 }
  if (isAsleep(s)) {
    const breath = 0.5 + 0.5 * Math.sin((2 * Math.PI * (scene.t + actor * 13)) / ticks(3000))
    return { ...REST, scale: 1 - 0.05 * breath, sink: 1, light: 0.8 }
  }
  if (scene.roam.kind === 'skip') return lifted(curve(scene.roam.age / ticks(400), 2))
  if (Math.abs(scene.v) > 0.05) return lifted(gait(scene.v) * bob(scene.stride, 5))
  return REST
}

// Where a wild Pokémon's sprite goes in a band `height` pixels tall: facing its way, feet on the ground, bobbing
// as it walks and lifted while it hops.
export function wildPlacement(w      , img        , height        )                            {
  const isStill = Boolean(w.pause || w.isHeld)
  const hop = w.hop ? curve(1 - w.hop / WILD_HOP, 3) : 0
  const ground = height - 2
  return {
    img: w.facing === 1 ? mirror(img) : img,
    left: Math.round(w.x),
    floor: ground - (isStill ? 0 : Math.floor(w.stride / 2.5) % 2) - Math.round(hop),
    glide: { id: 'wild', left: w.x, floor: ground - (isStill ? 0 : Math.min(1, w.stride) * bob(w.stride, 5)) - hop },
  }
}

// One thing drawn: a picture with its upper left corner at (left, top), its rows below `clip` left out (sunk into the
// grass). With a `tint` its pixels say how much of that colour covers what is under them, 0 to 1. `who`: what a click
// on it meets.
// `isLate`: rain, snow, fog or glints, which may come a moment after their landscape.
                     
             
              
             
              
               
             
                  
               
 
// A picture made of layers, the last on top. `land`: how many of the first are the landscape.
                                                                                                     
/** Where a fight's signs go: the middle of each and how high over the ground, in pixels, finer than one. */
                                            
                     
                                                   
               
                                   
 

// The wild Pokémon, or party member i as PARTY + i. A clone and all else are no one's, and hide who is under them; a
// mote, a shimmer and the landscape hide no one.
const NOBODY = 0
const WILD_BODY = 1
const PARTY = 2
const HIDES_NONE = -1
let figures         = { layers: [], width: 0, height: 0 }

const bodyAt = ({ layers }        , x        , y        ) => {
  for (let k = layers.length - 1; k >= 0; k--) {
    const { img, left, top, clip, who } = layers[k] 
    if (who === HIDES_NONE || x < left || x >= left + img.width || y < top || y > clip) continue
    if ((img.pixels[(y - top) * img.width + x - left] ?? CLEAR) !== CLEAR) return who
  }
  return NOBODY
}

/** What a click is on from now: a frame may be made and not shown. */
export const showing = (frame        ) => void (figures = frame)

// Whose pixel (x, y) of the last frame is, the topmost Pokémon painted there.
export function paintedBy(x        , y        )                                    {
  if (x < 0 || x >= figures.width || y < 0) return null
  const who = bodyAt(figures, x, y)
  return who === WILD_BODY ? 'wild' : who >= PARTY ? { party: who - PARTY } : null
}

const AROUND = [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => [a, b]         ))
/** Who a click is meant for: up to 2 pixels beside one that walks still is on it, and the wild one comes first. */
export function paintedNear(x        , ys          ) {
  for (const d of [0, 1, 2]) {
    const all = ys.flatMap(y => AROUND.map(([a, b]) => paintedBy(x + a * d, y + b * d)))
    const who = all.includes('wild') ? 'wild' : all.find(it => it !== null)
    if (who) return who
  }
  return null
}

// Puts `img` over the rest with its feet on row `floor`, or `isBehind` every Pokémon in the frame, if any of it shows.
function paint(
  into        ,
  img        ,
  left        ,
  floor        ,
  clip = into.height - 1,
  isBehind = false,
  who = NOBODY,
  glide        ,
) {
  const top = floor + 1 - img.height
  const { layers } = into
  const isHidden = (_        , i        ) =>
    bodyAt(into, left + (i % img.width), top + Math.floor(i / img.width)) !== NOBODY
  if (isBehind && img.pixels.every(isHidden)) return
  const first = isBehind ? layers.findIndex(l => l.who > NOBODY) : -1
  layers.splice(first < 0 ? layers.length : first, 0, { img, left, top, clip, who, ...(glide && { glide }) })
}

/** Paints layers over a picture. */
export function flatten({ layers }                        , out        ) {
  for (const { img, left, top, clip, tint } of layers)
    // Its own pixels alone, whether it has them all or few (`glassOver`).
    for (const key of Object.keys(img.pixels)) {
      const i = Number(key)
      const c = img.pixels[i] ?? CLEAR
      const [x, y] = [left + (i % img.width), top + Math.floor(i / img.width)]
      if (c === CLEAR || x < 0 || x >= out.width || y < 0 || y >= out.height || y > clip) continue
      const at = y * out.width + x
      out.pixels[at] = tint === undefined ? c : mix(out.pixels[at] ?? 0, tint, c)
    }
  return out
}

// The first and last columns the lower half of a picture fills: a Pokémon's body near the ground, which a boulder
// in front of it touches (its picture's own width runs on past an ear or a tail).
function reach(img        )                   {
  let [first, last] = [img.width, -1]
  for (let y = Math.floor(img.height / 2); y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (img.pixels[y * img.width + x] !== CLEAR) [first, last] = [Math.min(first, x), Math.max(last, x)]
  return last < 0 ? [0, img.width - 1] : [first, last]
}

const dot = (c        )         => ({ pixels: [c], width: 1, height: 1 })
const pick = (colors          , p        ) =>
  colors[Math.min(colors.length - 1, Math.floor(p * colors.length))] ?? CLEAR
const glyph = (bits          , width        , c        )         => ({
  pixels: bits.map(on => (on ? c : CLEAR)),
  width,
  height: bits.length / width,
})

const RUSTLE_COLUMNS = 9
const RUSTLE_GRASS = [0x8fe36a, 0x6fcf4f, 0x4fa845]

// Tall grass blades thrashing at the edge a wild Pokémon is about to step out of.
function rustle(out        , from        , t        ) {
  const ground = out.height - 2
  const phase = Math.floor(t / 2) % 3
  for (let k = 0; k < RUSTLE_COLUMNS; k++) {
    const tall = 2 + ((k + phase) % 3)
    const lean = (k + phase) % 2 ? 1 : -1
    for (let j = 0; j < tall; j++) {
      const x = from + k + (j >= 2 ? lean : 0)
      paint(out, dot(RUSTLE_GRASS[(k + j) % 3] ?? 0), x, ground - j, ground)
    }
  }
}

// A thought bubble behind the lead's head while Claude works; its dots count up one, two, three.
function thoughtBubble(
  out        ,
  lead       ,
  width        ,
  top        ,
  t        ,
  glide                                        ,
) {
  const x = Math.round(lead.x)
  const bottom = top + 4
  const left = lead.facing === 1 ? x - 10 : x + width + 1
  const put = (img        , x        , y        ) => paint(out, img, x, y, out.height - 2, true, NOBODY, glide(x, y))
  put(BUBBLES[Math.floor(t / ticks(350)) % 4] , left, bottom)
  const [near, far] = lead.facing === 1 ? [left + 9, left + 10] : [left - 1, left - 2]
  put(dot(BUBBLE), near, bottom + 1)
  put(dot(BUBBLE), far, bottom + 2)
}

// Gold motes drifting up from a Pokémon's feet and twinkling out above its head: it's ready to evolve.
// They stay left of `right`, in the party's part of the band (never in the ₽ button's corner).
function motes(
  out        ,
  { img, left, floor, glide }                  ,
  clip        ,
  t        ,
  seed        ,
  right        ,
) {
  const top = floor + 1 - img.height
  for (let j = 0; j < MOTES; j++) {
    const offset = Math.floor(((j * 0.618 + seed * 0.37) % 1) * MOTE_LIFE)
    const age = (t + offset) % MOTE_LIFE
    const p = age / MOTE_LIFE
    // Fading out: drawn every other step.
    if (p > 0.8 && Math.floor(t / MOTE_STEP) % 2) continue
    const cycle = Math.floor((t + offset) / MOTE_LIFE)
    const x = left + Math.floor(noise(j + seed * 31, cycle) * (img.width + 4)) - 2
    const y = floor - Math.round(p * (img.height + 4))
    const color = p > 0.55 && (t + j) % 6 < 2 ? MOTE[2] : p < 0.25 ? MOTE[0] : MOTE[1]
    if (x >= 0 && x < Math.min(right, out.width) && y >= Math.max(0, top - 6) && y <= clip)
      paint(out, dot(color ?? CLEAR), x, y, clip, false, HIDES_NONE, {
        id: glide.id,
        left: x + glide.left - left,
        floor: y + glide.floor - floor,
      })
  }
}

// A steady pseudo-random number in [0, 1) for a pair of numbers.
const noise = (a        , b        ) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export { phaseAt } from './backdrop.js'
                                                  

// `overlays`: painted last, over everything (a Poké Ball and its sparkles).
// `ready`: per party member, whether it's waiting to evolve (gold motes rise around it). `moon`: the moon's shape
// tonight, 0 (new) to 7 (moon.ts), full when left out.
                    
              
                       
                   
               
               
                     
                   
 

// A sheet to paint on that shows `pixels` where nothing is painted, and has as its own only what is.
const glassOver = (pixels          )           => Object.create(pixels)

// What a landscape's layers keep from one frame to the next: its still picture, the sun or moon, and the fog.
let settled                                                       = null
let fog                = null

// The landscape in layers. Its still parts and the fog are the same pictures from frame to frame.
function land(width        , rows        , look      , t        , scene        )          {
  const { phase, landscape = 'meadow', weather = 'clear', moon } = look
  const height = rows * 2
  const layerOf = (img        , more         )        => ({
    img,
    left: 0,
    top: 0,
    clip: height - 1,
    who: HIDES_NONE,
    ...more,
  })
  const still = stillOf(width, height, phase, landscape, scene, moon)
  const key = [width, rows, phase, landscape, weather, moon, scene].join()
  if (settled?.key !== key) {
    const img = { pixels: still.pixels.slice(), width, height }
    drawOvercast(img, still.kind, weather, phase, img.pixels.keys())
    if (weather === 'snow') layDown(img, phase)
    const light = { pixels: glassOver([]), width, height }
    img.pixels.forEach((c, i) => still.kind[i] === LIGHT && (light.pixels[i] = c))
    settled = { key, still: img, light }
  }
  const moving = { pixels: glassOver(settled.still.pixels), width, height }
  drawMoving(moving, still, phase, t, 1000 / TICK_MS)
  drawOvercast(moving, still.kind, weather, phase, Object.keys(moving.pixels).map(Number))
  const glints = landscape === 'lake' ? glintsAt(phase, width, height, t, 1000 / TICK_MS) : []
  const falling = fallingAt(moving, still.kind, weather, phase, t, 1000 / TICK_MS)
  const late = (sheet       ) => layerOf(sheet.img, { ...sheet, isLate: true })
  const out = [layerOf(settled.still), ...glints.map(late), layerOf(moving), ...falling.map(late)]
  if (falling.length) return [...out, layerOf(settled.light)]
  if (weather !== 'fog') return out
  const columns = width + Math.ceil(FOG_ROLL)
  if (fog?.width !== columns || fog.height !== height) {
    const pixels           = []
    for (let y = 0; y < height; y++)
      for (let x = 0; x < columns; x++)
        pixels.push(y < fogTop(height) || y > height - 3 ? CLEAR : Math.round(fogAt(x, y, height) * 255) / 255)
    fog = { pixels, width: columns, height }
  }
  // To a whole pixel, as the rest: at most 1.5 of 255 off the fog between two.
  const drift = Math.round(fogDrift(t, 1000 / TICK_MS) % FOG_ROLL)
  return [...out, layerOf(fog, { left: -drift, tint: SHADES[phase].fog, isLate: true }), layerOf(settled.light)]
}

// The band's picture in layers: the meadow, clones trailing the lead, a wild visitor, the party in their poses with
// feet in the grass (lead in front, but an evolving Pokémon in front of all), then dust, sparks, confetti and Zs. `lefts`: the party facing left.
// `total`: how wide the whole picture is: the party keeps to the left `width` columns, the landscape (and a wild
// visitor, who may use the button's corner while it is out) beyond.
export function layersOf(s        , lefts          , width        , rows        , look      , total        )         {
  const layers = land(total, rows, look, s.t, width)
  // Each layer that goes with a Pokémon has a `glide`, or it would shake on it as it walks.
  const out         = (figures = { layers, width: total, height: rows * 2, land: layers.length })
  const ground = out.height - 2
  if (s.wild && s.wild.rustle > 0) rustle(out, s.wild.facing === 1 ? 0 : total - RUSTLE_COLUMNS, s.t)
  const night = look.phase === 'night' ? 0.85 : 1
  const lead = s.actors[0] ?? newScene()
  const leadLeft = lefts[0]
  // How far the lead is off the pixel it is on, and with it all that keeps its distance to it.
  const off = lead.x - Math.round(lead.x)
  const beside = (left        , floor        )        => ({ id: 'party', left: left + off, floor })

  if (s.clones.length && leadLeft) {
    const mini = shrink(leadLeft, 2)
    const flipped = mirror(mini)
    const center = Math.round(lead.x) + Math.round(leadLeft.width / 2)
    const on = lead.x + Math.round(leadLeft.width / 2) - (s.trail[0] ?? center)
    s.clones.forEach((born, i) => {
      const back = Math.round((leadLeft.width + mini.width) / 2) + 1 + (mini.width + 2) * i
      const at = s.trail[back] ?? center - lead.facing * back
      const ahead = s.trail[back - 1] ?? at
      const dir = ahead === at ? lead.facing : ahead > at ? 1 : -1
      const rise = Math.min(1, (s.t - born) / EMERGE)
      const sink = Math.round(mini.height * (1 - easeOut(rise)))
      const stride = lead.stride + i * 1.3
      const [left, floor] = [at - Math.round(mini.width / 2), ground + sink]
      // On its way to the next column as far as the lead is.
      const glide = { id: 'party', left: left + on * lead.facing * dir, floor: floor - gait(lead.v) * bob(stride, 4) }
      const lift = Math.floor(stride / 2) % 2
      paint(out, dim(dir === 1 ? flipped : mini, night), left, floor - lift, ground, false, NOBODY, glide)
    })
  }

  const { fight, stage } = s
  const spots        = { party: [], pops: [] }
  if (s.wild || fight || stage) out.spots = spots
  // The middle of each and its height, which a hit goes by.
  const bodies                                                      = {}
  const paintWild = () => {
    if (!s.wild || !look.wild) return
    const { x = 0, up = 0, face = s.wild.facing, isWhite, light = 1, down = 0 } = stage?.acts.wild ?? {}
    const p = wildPlacement({ ...s.wild, x: s.wild.x + x, facing: face }, look.wild, out.height)
    // Not while it strolls, for a minute: it steps out, breaks free, runs or fights. Nor as it sinks, or it would not be cut
    // off at the ground.
    const isSmooth = Boolean(s.alert || s.wild.isHeld || s.wild.isFleeing || stage?.acts.wild) && !down
    const lift = up - down * (p.img.height + 1)
    const glide = { ...p.glide, floor: p.glide.floor - lift, isSmooth }
    const img = isWhite ? silhouette(p.img) : dim(p.img, night * light)
    paint(out, img, p.left, p.floor - Math.round(lift), ground, false, WILD_BODY, glide)
    const { width, height } = p.img
    bodies.wild = { x: p.glide.left + width / 2, height }
    if (s.wild.rustle <= 0) spots.foe = { x: bodies.wild.x, up: height + Math.max(0, up), width, isSmooth }
  }
  if (!fight) paintWild()

  // The boulder the lead pushes, on the ground a column ahead of its body (gone while it dusts off); a tall
  // Pokémon pushes a bigger one.
  if (s.strength && s.strength.dust === undefined && leadLeft) {
    const rock = leadLeft.height >= 20 ? BIG_BOULDER : BOULDER
    const [first, last] = reach(lead.facing === 1 ? mirror(leadLeft) : leadLeft)
    const left = Math.round(lead.x)
    const stone = lead.facing === 1 ? left + last + 2 : left + first - 1 - rock.width
    paint(out, dim(rock, night), stone, ground, ground, false, NOBODY, beside(stone, ground))
  }

  // The campfire: logs that dim at night like the rest, flames that never do.
  if (s.camp?.x !== undefined) {
    const x = s.camp.x
    paint(out, dim(LOGS, night), x, ground, ground)
    const flame = FLAMES[Math.floor(s.t / FLICKER) % FLAMES.length] ?? LOGS
    paint(out, flame, x + 1, ground - 1, ground)
  }

  const tops           = []
  // How much lower than its top each really is.
  const drops           = []
  const ready                                          = []
  // Last over the lead, so a Pokémon standing behind it never evolves out of sight.
  const evolving = s.mood?.kind === 'evolve' ? s.mood.actor : undefined
  // As in a fight the one whose turn it is.
  const first = evolving ?? stage?.still
  const order = s.actors.map((_, i) => s.actors.length - 1 - i).filter(i => i !== first)
  if (typeof first === 'number' && first < s.actors.length) order.push(first)
  // In a fight the wild one is in front, and before it only who falls or lies while all watch.
  const falls = (i        ) => Boolean(stage && fight && fight.party[i]?.hp === 0)
  const paintOne = (i        ) => {
    const a = s.actors[i]
    const left = lefts[i]
    if (!a || !left) return
    const act = stage?.acts[i]
    const { x = 0, up = 0, face = a.facing, isWhite } = act ?? {}
    const middle = a.x + left.width / 2
    bodies[i] = { x: middle + x, height: left.height }
    spots.party[i] = { x: middle, up: 0 }
    if (fight?.party[i]?.isDown) {
      const img = face === 1 ? mirror(lying(left)) : lying(left)
      const glide = { id: `party${i}`, left: middle + x - img.width / 2, floor: ground - up, isSmooth: Boolean(act) }
      paint(out, dim(img, night), Math.round(glide.left), Math.round(glide.floor), ground, false, PARTY + i, glide)
      // Stars at first, then a still sign of sleep, which costs nothing.
      const dizzy = s.fx.find(p => p.kind === 'dizzy' && p.owner === i)
      if (!dizzy && act) return
      const name = !dizzy ? 'rest' : Math.floor(dizzy.age / ticks(250)) % 2 ? 'dizzy2' : 'dizzy'
      const sign = shapeOf(name, dizzy ? 0xffd75e : 0xdde4ff)
      const at = Math.round(face === 1 ? glide.left : glide.left + img.width - sign.width)
      // On the head of one that lies high, or it would be cut at the strip's top.
      paint(out, sign, at, Math.max(sign.height - 1, ground - img.height + (dizzy ? 1 : 0)))
      return
    }
    const facing = face === 1 ? mirror(left) : left
    const p = pose(s, facing.height, i)
    const scaled = scaleY(facing, p.scale)
    const sprite = isWhite ? silhouette(scaled) : dim(scaled, p.light * night)
    const drop = (drops[i] = p.lift - (p.rise ?? p.lift))
    const at = {
      img: sprite,
      left: Math.round(a.x + x) + p.shake,
      floor: ground - p.lift + p.sink - Math.round(up),
    }
    const glide = {
      id: act ? `party${i}` : 'party',
      left: a.x + x + p.shake,
      floor: ground - p.lift + p.sink - up + drop,
      ...(act && { isSmooth: true }),
    }
    if (look.ready?.[i]) ready.push({ ...at, glide, seed: i })
    paint(out, sprite, at.left, at.floor, ground, false, PARTY + i, glide)
    if (!act) tops[i] = ground + 1 - sprite.height - p.lift + p.sink
  }
  order.filter(i => !falls(i)).forEach(paintOne)
  if (fight) paintWild()
  order.filter(falls).forEach(paintOne)
  // In the middle over a member's head, `half` its width to the left, its feet on row `floor`: for the tallest Pokémon that
  // would be above the band, so it sinks onto the head instead, unless it `rises` from there.
  const crown = (i        , img        , half        , floor        , rises = false) => {
    const x = (s.actors[i] ?? lead).x + (lefts[i]?.width ?? 0) / 2 - half
    const least = rises ? -Infinity : img.height - 1
    const glide = { id: 'party', left: x, floor: Math.max(least, floor + (drops[i] ?? 0)) }
    paint(out, img, Math.round(x), Math.max(least, floor), out.height - 1, false, NOBODY, glide)
  }

  // Hidden while the party's "!" is up; back afterwards if Claude is still working.
  if (s.isWorking && !s.mood && !s.isCompacting && !s.alert && leadLeft && tops[0] !== undefined)
    thoughtBubble(out, lead, leadLeft.width, tops[0], s.t, (left, floor) => beside(left, floor + drops[0] ))
  if (s.alert > 0 || s.isBlocked)
    tops.forEach((top, i) => {
      const mark = { pixels: ALERT_GLYPH.map(v => (v === 2 ? ALERT_MARK : v ? BUBBLE : CLEAR)), width: 5, height: 6 }
      crown(i, mark, 2, top)
    })
  // A box held over each head after an install, bobbing as they walk; a "?!" over the lead at a merge conflict.
  if (s.boxes !== undefined) tops.forEach((top, i) => crown(i, dim(BOX, night), 2, top - 1))
  // A stash ahead of the lead, in front of the party: a Poké Ball on the ground, then sinking out of sight, then a heap of dirt over it.
  if (s.stash !== undefined && leadLeft) {
    const p = 1 - s.stash / STASH
    const [first, last] = reach(lead.facing === 1 ? mirror(leadLeft) : leadLeft)
    const left = Math.round(lead.x)
    const spot = lead.facing === 1 ? left + last + 2 : left + first - 1 - STASH_BALL.width
    if (p < STASH_SINK) {
      const sunk = p < STASH_DIG ? 0 : Math.round(((p - STASH_DIG) / (STASH_SINK - STASH_DIG)) * STASH_BALL.height)
      paint(out, dim(STASH_BALL, night), spot, ground + sunk, ground, false, NOBODY, beside(spot, ground + sunk))
    } else paint(out, dim(MOUND, night), spot, ground, ground, false, NOBODY, beside(spot, ground))
  }
  if (s.mood?.kind === 'confused' && tops[0] !== undefined && leadLeft) crown(0, CONFUSED, 3, tops[0] - 1)
  if (s.mood?.kind === 'cringe' && tops[0] !== undefined && leadLeft) crown(0, SQUINT, 3, tops[0] - 1)

  for (const fx of s.fx) {
    const age = fx.age / fx.life
    if (fx.kind === 'dust') {
      const puff = { pixels: [pick(DUST, age), pick(DUST, age)], width: 2, height: 1 }
      paint(out, puff, Math.round(fx.x), ground + fx.y - Math.floor(age * 2), ground, true)
    }
    if (fx.kind === 'confetti') {
      const head = ground + 1 - (lefts[fx.owner ?? 0]?.height ?? 0)
      paint(out, dot(fx.color ?? 0xffffff), Math.round(fx.x), head + Math.round(fx.y), ground, true)
    }
    if (fx.kind === 'spark') {
      const owner = Math.max(
        0,
        s.actors.findIndex((a, i) => Math.abs(a.x + (lefts[i]?.width ?? 0) / 2 - fx.x) < (lefts[i]?.width ?? 0)),
      )
      const top = tops[owner] ?? ground
      const half = Math.max(1, Math.ceil((lefts[owner]?.height ?? 2) / 2))
      for (const [dx, dy] of BOLT)
        paint(out, dot(pick(SPARK, age)), fx.x + (dx ?? 0), top + (fx.y % half) + (dy ?? 0), ground, true)
    }
    // A twinkle: a dot that opens into a four-pointed star and closes again.
    if (fx.kind === 'twinkle') {
      const top = tops[0] ?? ground
      const half = Math.max(2, Math.ceil((leadLeft?.height ?? 4) / 2))
      const [x, y] = [fx.x, top - 2 + (fx.y % (half + 2))]
      paint(out, dot(0xffffff), x, y, ground, true)
      if (age > 0.25 && age < 0.75)
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ])
          paint(out, dot(SPARK[1] ?? 0xffffff), x + (dx ?? 0), y + (dy ?? 0), ground, true)
    }
    if (fx.kind === 'heart') {
      const rise = Math.floor(age * HEART_RISE)
      crown(fx.owner ?? 0, glyph(HEART, 5, HEART_RED), 2, (tops[fx.owner ?? 0] ?? ground) - 1 - rise, true)
    }
    if (fx.kind === 'z') {
      const actor = s.actors[fx.y] ?? lead
      const rise = Math.floor(fx.age / ticks(300))
      const drift = Math.floor(fx.age / ticks(500)) * actor.facing
      paint(out, glyph(Z_GLYPH, 4, pick(ZZZ, age)), fx.x + drift, (tops[fx.y] ?? ground) + 2 - rise, ground, true)
    }
  }
  // Not while one evolves: everyone watches it, and nothing is painted over it.
  if (s.mood?.kind !== 'evolve') for (const r of ready) motes(out, r, ground, s.t - (s.t % MOTE_STEP), r.seed, width)
  // A push's Pidgey crosses the whole band, high up, flapping, its letter hanging below it.
  if (s.flight !== undefined) {
    const p = 1 - s.flight / FLIGHT
    const bird = Math.floor(s.flight / 3) % 2 ? PIDGEY[1] : PIDGEY[0]
    const left = Math.round(-bird.width + p * (total + bird.width))
    const floor = bird.height + Math.round(Math.sin(p * Math.PI * 4))
    paint(out, dim(bird, night), left, floor)
    paint(out, dim(LETTER, night), left + 3, floor + LETTER.height)
  }
  if (s.warp !== undefined) shimmer(out, 1 - s.warp / WARP)
  // Half its height up, and not over the top.
  const chest = (who     , img        ) => {
    const { x, height } = bodies[who] 
    return { left: x - img.width / 2, floor: Math.max(img.height - 1, ground - height / 2 + img.height / 2) }
  }
  const across = (img        , { left, floor }                                 , id        , isSmooth = false) =>
    paint(out, img, Math.round(left), Math.round(floor), out.height - 1, false, NOBODY, { id, left, floor, isSmooth })
  stage?.shots?.forEach(({ from, to, img, q }, i) => {
    if (!bodies[from] || !bodies[to]) return
    const [a, b] = [chest(from, img), chest(to, img)]
    across(img, { left: a.left + (b.left - a.left) * q, floor: a.floor + (b.floor - a.floor) * q }, `shot${i}`, true)
  })
  if (stage?.burst && bodies[stage.burst.on]) {
    const { on, img } = stage.burst
    across(img, chest(on, img), 'burst')
  }
  for (const { actor, text, up } of stage?.pops ?? []) {
    const body = bodies[actor]
    if (body) spots.pops.push({ x: body.x, up: body.height * 0.6 + up, text })
  }
  for (const o of look.overlays ?? [])
    paint(out, dim(o.img, night), o.left, o.floor, out.height - 1, false, NOBODY, o.glide)
  return out
}

// A rebase rewinding time: a band of pale light sweeps right to left, twice, over a faint lavender wash.
function shimmer(out        , p        ) {
  const { width, height } = out
  const sweep = (p * 2) % 1
  const band = 10
  const at = Math.round(width - sweep * (width + band))
  const wash = 0.18 * Math.sin(p * Math.PI)
  const row = Array.from({ length: width }, (_, x) => {
    const d = x - at
    const k = wash + (d >= 0 && d < band ? 0.55 * Math.sin((Math.PI * (d + 0.5)) / band) : 0)
    return k > 0 ? Math.min(1, k) : CLEAR
  })
  const img = { pixels: Array.from({ length: height }, () => row).flat(), width, height }
  out.layers.push({ img, left: 0, top: 0, clip: height - 1, tint: WARP_TINT, who: HIDES_NONE })
}
