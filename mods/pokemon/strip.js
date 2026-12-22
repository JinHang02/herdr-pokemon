                                           
import { CLEAR } from './game/sprite.js'
                                            

// The strip's two heights in points, a line for the drag above it included: 9 and 14 rows of 2 pixels, 5 points each.
export const SIZES = { small: 91, normal: 141 }

export const snapTo = (px        )                     =>
  Math.abs(px - SIZES.small) < Math.abs(px - SIZES.normal) ? 'small' : 'normal'

/** A picture as runs of a colour along a row: column, row, length, colour. Worked out once a picture. */
                                                              
const known = new WeakMap               ()
export function runsOf(img        )        {
  const kept = known.get(img)
  if (kept) return kept
  const runs        = []
  // Only the pixels that are its own, in order: a layer of dots has few.
  for (const key of Object.keys(img.pixels)) {
    const i = Number(key)
    const [x, y, c] = [i % img.width, Math.floor(i / img.width), img.pixels[i] ]
    if (c === CLEAR) continue
    const last = runs.at(-1)
    if (last && last[1] === y && last[0] + last[2] === x && last[3] === c) last[2]++
    else runs.push([x, y, 1, c])
  }
  // Kept once whole: Herdr can stop a render anywhere.
  known.set(img, runs)
  return runs
}

/**
 * Fog in fewer steps, so in 600 to 2700 blocks: all of its own are too many for one render, which Herdr stops at some
 * 60 ms. In fewer still on a window wider than usual, whose landscape takes more.
 */
function roughOf(img        )         {
  const runs = runsOf(img).length
  if (runs < 2700) return img
  const steps = 255 / (8 * Math.ceil(runs / 9000) ** 2)
  const rough = roughs.get(img) ?? { ...img, pixels: img.pixels.map(c => (c === CLEAR ? c : Math.round(c * steps) / steps)) }
  roughs.set(img, rough)
  return rough
}
const roughs = new WeakMap                ()

/** Each row in the colour it begins with. */
const rowsOf = (img        )        =>
  runsOf(img).filter(([, y], i, all) => y !== all[i - 1]?.[1]).map(([, y, , c]) => [0, y, img.width, c])

const hex = (c        , digits = 6) => c.toString(16).padStart(digits, '0')
/** A pixel's colour, or how much of `tint` it is, 0 to 1. */
export const colourOf = (c        , tint         ) =>
  tint === undefined ? `#${hex(c)}` : `#${hex(tint)}${hex(Math.round(c * 255), 2)}`

/**
 * A picture's side, in pixels. Herdr blurs the edges of one that isn't a whole number of points: an odd one at a zoom of
 * 130%, or one made with that zoom as Herdr gives it, 1.2999999523.
 */
export const sideOf = (n        ) => n + (n % 2)

/** How a layer's picture is shown, or null while it has to be drawn. */
                                                                                                  
/** A block of one colour, or a picture from its upper left corner, cut off at the box. In pixels. */
                                                                                                                                   

/**
 * The scene as boxes, from the bottom up: a layer is its picture, or a block per run of a colour while it has none to show.
 * @param isSlow a large layer without its picture is a block a row, and what moves in the landscape waits for that one's.
 */
export function boxesOf({ layers, width }                                  , shown            , isSlow = false)        {
  const loading        = []
  const out        = []
  let hasLand = false
  for (const [i, { img, left, top, clip, tint }] of layers.entries()) {
    const height = Math.min(img.height, clip + 1 - top)
    const file = shown?.(img, tint)
    const picture = file && { path: file.path, w: sideOf(img.width), h: sideOf(img.height) }
    if (i === 0) hasLand = !!file?.isLoaded
    if (picture && file.isLoaded) out.push({ x: left, y: top, w: img.width, h: Math.max(0, height), picture })
    else {
      // Under the landscape, where it loads unseen.
      if (picture) loading.push({ x: 0, y: 0, w: picture.w, h: picture.h, picture })
      const isLarge = isSlow && runsOf(img).length > 400
      const isMoving = i > 0 && tint === undefined
      // A sheet of rain, snow or glints is small and tinted, the fog large and tinted: that one is drawn.
      if (isSlow && !hasLand && i > 0 && isLarge === isMoving) continue
      for (const [x, y, w, c] of isLarge && !isMoving ? rowsOf(img) : runsOf(tint === undefined ? img : roughOf(img)))
        if (y < height && top + y >= 0 && left + x < width && left + x + w > 0) out.push({ x: left + x, y: top + y, w, h: 1, colour: colourOf(c, tint) })
    }
  }
  return [...loading, ...out]
}

const isSameImg = (a        , b        ) => {
  if (a === b) return true
  const [was, now] = [runsOf(a), runsOf(b)]
  return a.width === b.width && was.length === now.length && was.every((run, i) => run.every((n, k) => n === now[i] [k]))
}
export const isSameScene = (a        , b        ) =>
  a.width === b.width &&
  a.height === b.height &&
  a.layers.length === b.layers.length &&
  a.layers.every((l, i) => {
    const m = b.layers[i] 
    return l.left === m.left && l.top === m.top && l.clip === m.clip && l.tint === m.tint && isSameImg(l.img, m.img)
  })
