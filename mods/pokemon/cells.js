import { h_flex, v_flex } from 'gpui-base'
import { div, image } from 'gpui-kit'
                                              
import { settings, theme as herdrTheme } from 'herdr'

                                           
                                             
import { piecesOf } from './grid.js'
                                          
                                      
import { boxesOf } from './strip.js'
                                  

// The app's window, in its own pixels: `window` from 'herdr' has no size.
export const viewport = () =>
  (globalThis.window                                                                     ).viewport_size()

// Herdr makes the whole of either anew at every call, which costs more than what is done with it: kept until `reread`.
let kept                                                                            = {}
export const reread = () => void (kept = {})
const settingsNow = () => (kept.settings ??= settings())
/** For the e2e tests: the longest, in ms, that each kind of call from Herdr took. It stops a drawing after some 50. */
export const longest                         = {}
export const took = (what        , from        ) =>
  void (longest[what] = Math.max(longest[what] ?? 0, Date.now() - from))
/** The render that goes on. Left so by one that Herdr stopped for taking too long, which no code can catch. */
export const rendering = { what: '', at: 0 }
export function timed(what        , draw               ) {
  Object.assign(rendering, { what, at: Date.now() })
  try {
    return draw()
  } catch (err) {
    console.error(`Pokémon: a render failed: ${err}`)
    throw err
  } finally {
    took(what, rendering.at)
    rendering.what = ''
  }
}
// So long after a drawing that Herdr stopped, the next one it stops is the first again.
const CALM_MS = 10_000
/**
 * Herdr shows the last whole drawing of a view under a red line until the next whole one, and asks for none by itself. For
 * each view: when to draw it again.
 */
export class Cut {
  /** Set while it is drawn, and left so by a drawing that was stopped. */
  isCut = false
          at = 0
  // How many in a row, and how long after the last it is drawn again.
          count = 0
          wait = Infinity
  /** To be asked by a timer of the view's own. */
  isDue(now = Date.now()) {
    if (this.isCut) {
      this.isCut = false
      if (Math.abs(now - this.at) > CALM_MS) this.count = 0
      this.at = now
      // At once, then ever more seldom: where it stops them all Herdr would have time for nothing else.
      this.wait = Math.min(8000, this.count++ && 250 * 2 ** this.count)
    }
    // Either way: the clock may have been set back.
    if (Math.abs(now - this.at) < this.wait) return false
    this.wait = Infinity
    return true
  }
}
export const zoom = () => Number(settingsNow().zoom) || 1
export const fontFamily = () => String(settingsNow().font_family)

// Herdr's `theme()` and the game call their colours plain strings, but its elements take `#…` alone.
const ink = (colour        ) => colour         
export const theme = () => (kept.theme ??= herdrTheme()                         )

/**
 * To be added to a block's sides: half a point of the screen. Herdr rounds its place and its size each for itself, which
 * left a line between two of them now and then, such as at a zoom of 80%.
 */
export const slack = () => 0.5 / zoom()

/**
 * The scene, `p` points a pixel.
 * @param scale the points of the screen a pixel takes, the zoom included.
 * @param sheets the views that have some of the layers.
 * @param ms how long Herdr takes to move what glides to its new place, on its own, a picture each time the screen shows one.
 */
export function scene(
  layers        ,
  p        ,
  scale        ,
  pictures          ,
  ms        ,
  sheets                ,
)            {
  const place = (it         , x        , y        , w        , h        ) =>
    it
      .absolute()
      .left(x * p)
      .top(y * p)
      .w(w * p)
      .h(h * p)
  const more = slack() / p
  // As large as its file is: stretched by a part of a point its pixels would blend, and differently at each place.
  const whole = (n        ) => Math.round(n * scale) / scale
  const land = layers.land === 0 ? undefined : layers.layers[0]
  // An element costs more than what it shows: a picture has a box about it only to be cut off, the same as its neighbours'.
  const out                                                           = []
  for (const { x: left, y: top, w, h, colour, picture, view, glide } of boxesOf(
    layers,
    (img, tint) => pictures.of(img, scale, tint),
    pictures.isSlow(),
    land && pictures.before(land.img, scale),
    sheets?.drawing(),
  )) {
    // Only what Herdr moves needs an element to move.
    const moved = glide?.isSmooth ? glide : undefined
    const x = left - (glide?.left ?? 0) + (moved ? 0 : (glide?.x ?? 0))
    const y = top - (glide?.top ?? 0) + (moved ? 0 : (glide?.y ?? 0))
    const cut = !moved && picture && h < picture.h ? top + h : 0
    if (out.at(-1)?.cut !== cut || out.at(-1)?.glide !== moved) out.push({ cut, glide: moved, parts: [] })
    out
      .at(-1) 
      .parts.push(
        picture
          ? place(image(picture.path), x, y, whole(picture.w), whole(picture.h))
          : view
            ? place(div(), x, y, w, h).child(view)
            : place(div(), x, y, w + more, h + more).bg(colour ),
      )
  }
  pictures.shown()
  const glided = { duration: ms, easing: 'linear' }         
  return out.flatMap(({ cut, glide, parts }) => {
    if (glide)
      return div()
        .id(glide.id)
        .absolute()
        .left(glide.x * p)
        .top(glide.y * p)
        .transition('left', glided)
        .transition('top', glided)
        .children(parts)
    return cut ? place(div(), 0, 0, layers.width, cut).overflow_hidden().children(parts) : parts
  })
}

/** Coloured text, a row of runs per line. */
export const textLines = (lines             )            =>
  lines.map(runs =>
    h_flex().children(
      runs.map(([text, fg, bg]) => {
        const run = div().whitespace_nowrap().child(text)
        if (fg) run.text_color(ink(fg))
        return bg ? run.bg(ink(bg)) : run
      }),
    ),
  )

/**
 * Coloured text on a grid of cells, `width` by `height` points each, as a terminal shows it. Half blocks are drawn, not
 * written: a font leaves gaps.
 */
export const grid = (lines             , width        , height        )            =>
  lines.map(runs =>
    h_flex().children(
      piecesOf(runs).map(({ text, cells, fg, bg }) => {
        const piece = v_flex()
          .flex_none()
          .w(cells * width)
          .h(height)
          .whitespace_nowrap()
        if (bg) piece.bg(ink(bg))
        if (/^[▀▄]/.test(text))
          return (text[0] === '▄' ? piece.justify_end() : piece).child(
            div()
              .w_full()
              .h(height / 2)
              .bg(ink(fg)),
          )
        if (fg) piece.text_color(ink(fg))
        return text.trim() ? piece.child(text) : piece
      }),
    ),
  )
