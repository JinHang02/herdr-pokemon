// Every scene the strip can show, the same on every run: each hour, landscape and weather, and each mood and happening.
import { LANDSCAPES, PHASES } from '../../src/game/backdrop'
import {
  evolve,
  initialStatus,
  newScene,
  paintedBy,
  pet,
  react,
  SLEEP_TICKS,
  startWild,
  step,
} from '../../src/game/scene'
import type { Happening, Layers, Look, Status } from '../../src/game/scene'
import { CLEAR } from '../../src/game/sprite'
import type { Pixels } from '../../src/game/sprite'
import { WEATHERS } from '../../src/game/weather'
import { boxesOf } from '../../src/herdr/strip'
import type { PictureOf } from '../../src/herdr/strip'
import { frame } from './flat'

export const TOTAL = 160
export const WIDTH = 136

// Numbers in [0, 1) that are the same on every run.
export function dice(seed = 1) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647
}

/** What is seen of the scene, painted box by box; with `shown`, a layer it gives a picture is that picture. */
export function pictureOf(scene: Layers, shown?: PictureOf): Pixels {
  const { width, height } = scene
  const out = { pixels: Array<number>(width * height).fill(CLEAR), width, height }
  const paint = (x: number, y: number, colour: string) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return
    const [c, k] = [parseInt(colour.slice(1, 7), 16), colour.length > 7 ? parseInt(colour.slice(7), 16) / 255 : 1]
    const under = out.pixels[y * width + x]!
    out.pixels[y * width + x] = [16, 8, 0].reduce(
      (sum, s) => sum | (Math.round(((under >> s) & 255) * (1 - k) + ((c >> s) & 255) * k) << s),
      0,
    )
  }
  for (const { x, y, w, h, colour, picture } of boxesOf(scene, shown)) {
    if (colour) for (let i = 0; i < w * h; i++) paint(x + (i % w), y + Math.floor(i / w), colour)
    // A picture as svgOf writes it, cut off at its box.
    for (const [, fill, d] of picture?.path.matchAll(/fill="(#\w+)" d="([^"]+)"/g) ?? [])
      for (const [, px, py, pw] of d!.matchAll(/M(\d+) (\d+)h(\d+)/g))
        for (let i = 0; i < Number(pw); i++)
          if (Number(px) + i < w && Number(py) < h) paint(x + Number(px) + i, y + Number(py), fill!)
  }
  return out
}

// A made-up Pokémon: an oval of patches of colour, clear around it.
export function creature(width: number, height: number, seed: number): Pixels {
  const rand = dice(seed)
  const colours = Array.from({ length: 6 }, () => Math.floor(rand() * 0x1000000))
  const pixels = Array.from({ length: width * height }, (_, i) => {
    const [dx, dy] = [((i % width) + 0.5) / width - 0.5, (Math.floor(i / width) + 0.5) / height - 0.5]
    return dx * dx + dy * dy > 0.25 ? CLEAR : colours[Math.floor(rand() * 6)]!
  })
  return { pixels, width, height }
}

export const SIZES = [
  { name: 'normal', rows: 14, lefts: [creature(21, 20, 3), creature(17, 18, 5), creature(19, 21, 7)] },
  { name: 'small', rows: 9, lefts: [creature(12, 11, 11), creature(10, 10, 13), creature(11, 11, 17)] },
]
export type Size = (typeof SIZES)[number]
export type Shot = { name: string; status: Status; look: Look }

const party = (xs: number[]): Status => ({ ...initialStatus(), actors: xs.map(x => newScene(x)) })
const HAPPENINGS: Happening[] = [
  'turn-start',
  'turn-answer',
  'tool-error',
  'cheer',
  'compact-start',
  'compact-end',
  'push',
  'boxes',
  'confused',
  'boulder-start',
  'stash',
  'rebase',
  'sparkle',
  'eyes',
  'camp-start',
]

export function* shots({ lefts }: Size): Generator<Shot> {
  const widths = lefts.map(l => l.width)
  const walk = (s: Status, n: number, rand = dice()) => {
    for (let i = 0; i < n; i++) s = step(s, WIDTH, widths, widths[1]!, rand, TOTAL)
    return s
  }
  const walking = walk(react(party([10, 50, 90]), 'turn-start'), 90)
  for (const phase of PHASES)
    for (const landscape of LANDSCAPES)
      for (const weather of WEATHERS)
        for (const t of [0, 137, 5000])
          yield {
            name: `${phase} ${landscape} ${weather} ${t}`,
            status: { ...walking, t },
            look: { phase, landscape, weather, moon: t % 8 },
          }

  const starts: [string, Status, Partial<Look>?][] = [
    ...HAPPENINGS.map((h): [string, Status] => [h, react(walking, h)]),
    ['boulder-end', react(walk(react(walking, 'boulder-start'), 20), 'boulder-end')],
    ['camp-end', react(walk(react(walking, 'camp-start'), 20), 'camp-end')],
    // Each stands where another does.
    ['heap', party([40, 44, 48])],
    ['asleep', { ...party([10, 50, 90]), idleTicks: SLEEP_TICKS }],
    ['evolve', evolve(walking, 1), { evolveFrom: lefts[2]! }],
    ['pet', pet(party([10, 50, 90]), 1)],
    ['ready', party([10, 50, 120]), { ready: [true, false, true] }],
    ['clones', { ...walking, agents: 3 }],
    ['wild', startWild(party([10, 50, 90]), TOTAL, widths[1]!, dice(2)), { wild: lefts[1]! }],
    [
      'ball',
      party([10, 50, 90]),
      {
        overlays: [
          { img: lefts[0]!, left: -4, floor: 6 },
          { img: lefts[1]!, left: 60, floor: 14 },
        ],
      },
    ],
  ]
  for (const [name, start, more] of starts)
    for (const [phase, weather] of [
      ['day', 'clear'],
      ['night', 'fog'],
      ['dusk', 'rain'],
    ] as const) {
      let status = start
      const rand = dice(9)
      for (let n = 0; n < 24; n++) {
        yield { name: `${name} ${phase} ${n}`, status, look: { phase, weather, landscape: 'hills', ...more } }
        status = walk(status, 4, rand)
      }
    }
}

/** A digest per scene, over its moments: each pixel, and whose it is to a click. */
export function digests(size: Size) {
  const digests: Record<string, string> = {}
  for (const { name, status, look } of shots(size)) {
    const { pixels } = frame(status, size.lefts, WIDTH, size.rows, look, TOTAL)
    const scene = `${size.name} ${name.replace(/ \d+$/, '')}`
    let hash = parseInt(digests[scene] ?? '811c9dc5', 16)
    const add = (n: number) => (hash = Math.imul(hash ^ n, 0x01000193) >>> 0)
    pixels.forEach((c, i) => {
      const who = paintedBy(i % TOTAL, Math.floor(i / TOTAL))
      add(c)
      add(who === null ? -1 : who === 'wild' ? -2 : who.party)
    })
    digests[scene] = hash.toString(16)
  }
  return digests
}

/** How far noon is from now, for a game whose colours a test looks for: at night they are others. */
export const NOON = new Date().setHours(12, 0, 0, 0) - Date.now()
