                                           
import { CLEAR } from './game/sprite.js'
                                            

// The strip's two heights in points, a line for the drag above it included: 9 and 14 rows of 2 pixels, 5 points each.
export const SIZES = { small: 91, normal: 141 }

export const snapTo = (px        )                     =>
  Math.abs(px - SIZES.small) < Math.abs(px - SIZES.normal) ? 'small' : 'normal'

/** A picture as runs of a colour along a row: column, row, length, colour. Worked out once a picture. */
                                                              
const known = new WeakMap               ()
export function runsOf(img        )        {
  const runs        = known.get(img) ?? []
  if (known.has(img)) return runs
  known.set(img, runs)
  // Only the pixels that are its own, in order: a layer of dots has few.
  for (const key of Object.keys(img.pixels)) {
    const i = Number(key)
    const [x, y, c] = [i % img.width, Math.floor(i / img.width), img.pixels[i] ]
    if (c === CLEAR) continue
    const last = runs.at(-1)
    if (last && last[1] === y && last[0] + last[2] === x && last[3] === c) last[2]++
    else runs.push([x, y, 1, c])
  }
  return runs
}

/** A see-through layer in fewer steps, so in far fewer blocks: its own are too many for one render. */
export function roughOf(img        )         {
  const steps = 255 / 8
  const rough = roughs.get(img) ?? { ...img, pixels: img.pixels.map(c => (c === CLEAR ? c : Math.round(c * steps) / steps)) }
  roughs.set(img, rough)
  return rough
}
const roughs = new WeakMap                ()

const hex = (c        , digits = 6) => c.toString(16).padStart(digits, '0')
/** A pixel's colour, or how much of `tint` it is, 0 to 1. */
export const colourOf = (c        , tint         ) =>
  tint === undefined ? `#${hex(c)}` : `#${hex(tint)}${hex(Math.round(c * 255), 2)}`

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
