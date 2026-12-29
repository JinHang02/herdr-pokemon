                                             

                                                         
import { CLEAR } from './game/sprite.js'
                                            

/** Points a sprite pixel takes: the scene is never stretched. */
export const P = 7
// The strip's two heights in points, a line for the drag above it included: 9 and 14 rows of 2 pixels.
export const SIZES = { small: 18 * P + 1, normal: 28 * P + 1 }

export const snapTo = (px        )                     =>
  Math.abs(px - SIZES.small) < Math.abs(px - SIZES.normal) ? 'small' : 'normal'

/** A picture as runs of a colour along a row: column, row, length, colour. Worked out once a picture. */
                                                              
const known = new WeakMap               ()
export function runsOf(img        )        {
  const kept = known.get(img)
  if (kept) return kept
  const { pixels, width } = img
  const runs        = []
  // Only the pixels that are its own, in order: a layer of dots has few.
  const own = Array.isArray(pixels) ? null : Object.keys(pixels).map(Number)
  for (let n = 0; n < (own ?? pixels).length;) {
    const i = own ? own[n]  : n
    const [c, x] = [pixels[i] , i % width]
    let w = 1
    while (x + w < width && pixels[i + w] === c && (!own || own[n + w] === i + w)) w++
    if (c !== CLEAR) runs.push([x, Math.floor(i / width), w, c])
    n += w
  }
  // Kept once whole: Herdr can stop a render anywhere.
  known.set(img, runs)
  return runs
}

const covers = new WeakMap               ()
/** A picture without holes in fewer blocks: a row each in its commonest colour first, then the runs of the others. */
function coverOf(img        )        {
  const kept = covers.get(img)
  if (kept) return kept
  const rows                        = []
  for (const [, y, , c] of runsOf(img)) (rows[y] ??= new Map()).set(c, (rows[y] .get(c) ?? 0) + 1)
  const common = rows.map(counts => [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0])
  const cover = [
    ...common.map((c, y)      => [0, y, img.width, c]),
    ...runsOf(img).filter(([, y, , c]) => c !== common[y]),
  ]
  covers.set(img, cover)
  return cover
}

/** Works out what drawing a scene takes. Not in the render, which Herdr stops at some 60 ms: a task has 500. */
export function prepare({ layers }                        ) {
  for (const { img } of layers) runsOf(img)
  if (layers[0]) coverOf(layers[0].img)
}

const hex = (c        , digits = 6) => c.toString(16).padStart(digits, '0')
/** A pixel's colour, or how much of `tint` it is, 0 to 1. */
export const colourOf = (c        , tint         )        =>
  tint === undefined ? `#${hex(c)}` : `#${hex(tint)}${hex(Math.round(c * 255), 2)}`

/**
 * A picture's side, in pixels. Herdr blurs the edges of one that isn't a whole number of points: an odd one at a zoom of
 * 130%, or one made with that zoom as Herdr gives it, 1.2999999523.
 */
export const sideOf = (n        ) => n + (n % 2)

/** How a layer's picture is shown, or null while it has to be drawn. */
                                                                                                  
/** A block of one colour, or a picture from its upper left corner, cut off below when the box is less high. In pixels. */
                   
           
           
           
           
                
                                                  
                                 
               
                                                                                                                                       
                                                                                            
 

/** Fewer blocks than this are cheap enough: no picture is made of them. */
export const BLOCKS = 20
/** How much of a layer is to be seen, from its top down. */
export const heightOf = ({ img, top, clip }                                     ) =>
  Math.min(img.height, clip + 1 - top)
// The most blocks one view draws: some 8 ms on a Mac at rest, four times that on a slow PC, and Herdr stops it at 50.
const PART = 400
/** A layer without a picture, or one part of it. `isSlow`: a landscape in a block a row. */
                                                                                                                    
export function blocksOf({ img, height, isLand, isSlow, part }        ) {
  const all = !isLand ? runsOf(img) : isSlow ? coverOf(img).slice(0, img.height) : coverOf(img)
  return all.filter(([, y], i) => y < height && (part === undefined || Math.floor(i / PART) === part))
}
/** From the bottom up, as what a landscape's first part paints is under the rest. */
export const partsOf = (of        )           =>
  Array.from({ length: Math.ceil(runsOf(of.img).length / PART) }, (_, part) => ({ ...of, part }))

/**
 * The scene as boxes, from the bottom up: a layer is its picture, or a block per run of a colour while it has none to show.
 * What may be late waits for the landscape's picture and for its own, if it gets one.
 * @param isSlow a landscape without its picture is a block a row.
 * @param before the picture of the landscape that stands until this one's has loaded.
 * @param viewOf the view that has these blocks, or null for none.
 */
export function boxesOf(
  { layers, width, land }                                           ,
  shown            ,
  isSlow = false,
  before                = null,
  viewOf                                ,
)        {
  const loading        = []
  const out        = []
  let hasLand = false
  for (const [i, layer] of layers.entries()) {
    const { img, left, top, tint, isLate, glide: to } = layer
    const isLand = i === 0 && land !== 0
    const glide = to && {
      id: to.id,
      isSmooth: Boolean(to.isSmooth),
      left,
      top: top + img.height,
      x: to.left,
      y: to.floor + 1,
    }
    const height = heightOf(layer)
    if (height <= 0 || left >= width || left + img.width <= 0) continue
    const file = shown?.(img, tint)
    const pictured = (path        ) => ({ path, w: sideOf(img.width), h: sideOf(img.height) })
    const picture = file && pictured(file.path)
    if (isLand) hasLand = !!file?.isLoaded
    const shows = file?.isLoaded ? picture : isLand && before ? pictured(before) : null
    const boxOf = (picture                             )      => ({
      x: left,
      y: top,
      w: img.width,
      h: height < img.height ? height : picture.h,
      picture,
      ...(glide && { glide }),
    })
    // It loads unseen under the landscape, or without one under its own blocks.
    if (picture && !file.isLoaded)
      if (land === 0) out.push(boxOf(picture))
      else loading.push({ x: 0, y: 0, w: picture.w, h: picture.h, picture })
    if (shows) out.push(boxOf(shows))
    else {
      // Its clouds would drift over the old night.
      if (i > 0 && before && img.width === layers[0] .img.width) continue
      if (isLate && (!hasLand || runsOf(img).length >= BLOCKS)) continue
      const of = { img, height, tint, isLand, isSlow: isLand && isSlow }
      const views = viewOf ? partsOf(of).map(viewOf) : [null]
      if (views.every(view => view !== null))
        for (const view of views) out.push({ x: left, y: top, w: img.width, h: height, view, ...(glide && { glide }) })
      else
        for (const [x, y, w, c] of blocksOf(of))
          if (top + y >= 0 && left + x < width && left + x + w > 0)
            out.push({ x: left + x, y: top + y, w, h: 1, colour: colourOf(c, tint), ...(glide && { glide }) })
    }
  }
  return [...loading, ...out]
}

const isSameGlide = (a        , b        ) => a?.left === b?.left && a?.floor === b?.floor
const isSameImg = (a        , b        ) => {
  if (a === b) return true
  const [was, now] = [runsOf(a), runsOf(b)]
  return (
    a.width === b.width && was.length === now.length && was.every((run, i) => run.every((n, k) => n === now[i] [k]))
  )
}
export const isSameScene = (a        , b        ) =>
  a.width === b.width &&
  a.height === b.height &&
  a.layers.length === b.layers.length &&
  JSON.stringify(a.spots) === JSON.stringify(b.spots) &&
  a.layers.every((l, i) => {
    const m = b.layers[i] 
    return (
      l.left === m.left &&
      l.top === m.top &&
      l.clip === m.clip &&
      l.tint === m.tint &&
      isSameGlide(l.glide, m.glide) &&
      isSameImg(l.img, m.img)
    )
  })
