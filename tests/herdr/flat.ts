// The scene painted flat, as Claude Code's band had it: what the layers of the strip are held against. Its parts are
// the game's own painter as it was, but for how `frame` gets at the figures.
import { drawMoving, glintsAt, LIGHT, stillOf } from '../../src/game/backdrop'
import type { Landscape, Phase, Sheet } from '../../src/game/backdrop'
import { FULL_MOON } from '../../src/game/moon'
import { initialStatus, layersOf, TICK_MS } from '../../src/game/scene'
import type { Layers, Look, Status } from '../../src/game/scene'
import { CLEAR } from '../../src/game/sprite'
import type { Pixels } from '../../src/game/sprite'
import { drawOvercast, fallingAt, fogAt, fogDrift, fogTop, layDown, SHADES } from '../../src/game/weather'
import type { Weather } from '../../src/game/weather'

const mix = (a: number, b: number, k: number) =>
  [16, 8, 0].reduce((c, sh) => c | (Math.round(((a >> sh) & 0xff) * (1 - k) + ((b >> sh) & 0xff) * k) << sh), 0)

/** Paints sheets over a landscape, but never over the sun or moon. */
function drawSheets({ width, pixels }: Pixels, kind: Uint8Array, sheets: Sheet[]) {
  for (const { img, left, top, clip, tint } of sheets)
    img.pixels.forEach((p, k) => {
      const [x, y] = [left + (k % img.width), top + Math.floor(k / img.width)]
      const i = y * width + x
      if (p !== CLEAR && x >= 0 && x < width && y >= 0 && y <= clip && kind[i] !== LIGHT)
        pixels[i] = mix(pixels[i] ?? 0, tint, p)
    })
}

// Paints the landscape into `out` (sized to the band): the still layer, then drifting clouds, twinkling
// stars, shimmering water and fireflies at tick `t`. The sun and moon stay within the left `scene` columns; `moon`
// is the moon's shape at night (moon.ts), part of the cached layer, so a new shape costs one rebuild. Returns what
// each pixel is (`SKY`, `WATER`, `LAND`, `LIGHT`), for weather drawn on top.
export function backdrop(
  out: Pixels,
  phase: Phase,
  landscape: Landscape,
  t: number,
  ticksPerSecond = 20,
  scene = out.width,
  moon = FULL_MOON,
) {
  const layer = stillOf(out.width, out.height, phase, landscape, scene, moon)
  for (let i = 0; i < layer.pixels.length; i++) out.pixels[i] = layer.pixels[i] ?? CLEAR
  if (landscape === 'lake') drawSheets(out, layer.kind, glintsAt(phase, out.width, out.height, t, ticksPerSecond))
  drawMoving(out, layer, phase, t, ticksPerSecond)
  return layer.kind
}

// Paints `weather` over a landscape `backdrop` just drew into `out`, `kind` being what it said each pixel is, at
// tick `t`. Everything follows from `t`, so the band moves it only on the frames it draws (one in four when calm),
// and nothing lands on the sun or moon.
export function drawWeather(
  out: Pixels,
  kind: Uint8Array,
  weather: Weather,
  phase: Phase,
  t: number,
  ticksPerSecond = 20,
) {
  drawOvercast(out, kind, weather, phase, out.pixels.keys())
  drawSheets(out, kind, fallingAt(out, kind, weather, phase, t, ticksPerSecond))
  if (weather === 'snow') layDown(out, phase)
  if (weather !== 'fog') return
  const { width, height, pixels } = out
  const top = fogTop(height)
  for (let x = 0; x < width; x++)
    for (let y = top; y < height - 2; y++) {
      const i = y * width + x
      if (kind[i] !== LIGHT)
        pixels[i] = mix(pixels[i] ?? 0, SHADES[phase].fog, fogAt(x + fogDrift(t, ticksPerSecond), y, height))
    }
}

/** Paints layers over a picture. */
export function flatten({ layers }: Pick<Layers, 'layers'>, out: Pixels) {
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

// The landscape alone, `total` columns wide at tick `t`, the ₽ button's corner included. The sun and moon stay in
// the scene's left `scene` columns, so they never hide under the wallet nor go when the button does.
export function scenery(total: number, rows: number, look: Look, t: number, scene = total): Pixels {
  const out: Pixels = { pixels: Array<number>(total * rows * 2).fill(CLEAR), width: total, height: rows * 2 }
  const kind = backdrop(out, look.phase, look.landscape ?? 'meadow', t, 1000 / TICK_MS, scene, look.moon)
  if (look.weather) drawWeather(out, kind, look.weather, look.phase, t, 1000 / TICK_MS)
  return out
}

// The band's picture: the meadow, clones trailing the lead, a wild visitor, the party in their poses with
// feet in the grass (lead in front, but an evolving Pokémon in front of all), then dust, sparks, confetti and Zs. `lefts`: the party facing left.
// `total`: how wide the whole picture is: the party keeps to the left `width` columns, the landscape (and a wild
// visitor, who may use the button's corner while it is out) beyond.
export function frame(
  s: Status,
  lefts: Pixels[],
  width: number,
  rows: number,
  look: Look = { phase: 'day' },
  total = width,
): Pixels {
  // The same landscape with no one in it, first: `paintedBy` tells of the scene last laid out.
  const land = layersOf(
    { ...initialStatus(), t: s.t },
    [],
    width,
    rows,
    { ...look, wild: undefined, overlays: [] },
    total,
  )
  const { layers } = layersOf(s, lefts, width, rows, look, total)
  return flatten({ layers: layers.slice(land.layers.length) }, scenery(total, rows, look, s.t, width))
}
