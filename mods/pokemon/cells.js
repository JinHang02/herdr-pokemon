import { h_flex, v_flex } from 'gpui-base'
import { div, image } from 'gpui-kit'
                                              
import { settings, theme as herdrTheme } from 'herdr'

                                           
                                             
import { CELL, piecesOf } from './grid.js'
                                          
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
export const zoom = () => Number(settingsNow().zoom) || 1
export const fontFamily = () => String(settingsNow().font_family)

// Herdr's `theme()` and the game call their colours plain strings, but its elements take `#…` alone.
const ink = (colour        ) => colour         
export const theme = () => (kept.theme ??= herdrTheme()                         )

/**
 * The scene, `p` points a pixel.
 * @param scale the points of the screen a pixel takes, the zoom included.
 */
export function scene(layers        , p        , scale        , pictures          )            {
  const place = (it         , x        , y        , w        , h        ) =>
    it
      .absolute()
      .left(x * p)
      .top(y * p)
      .w(w * p)
      .h(h * p)
  // An element costs more than what it shows: a picture has a box about it only to be cut off, the same as its neighbours'.
  const out                                      = []
  for (const { x, y, w, h, colour, picture } of boxesOf(
    layers,
    (img, tint) => pictures.of(img, scale, tint),
    pictures.isSlow(),
  )) {
    const cut = picture && h < picture.h ? y + h : 0
    if (out.at(-1)?.cut !== cut) out.push({ cut, parts: [] })
    out
      .at(-1) 
      .parts.push(
        picture ? place(image(picture.path), x, y, picture.w, picture.h) : place(div(), x, y, w, h).bg(colour ),
      )
  }
  pictures.shown()
  return out.flatMap(({ cut, parts }) =>
    cut ? place(div(), 0, 0, layers.width, cut).overflow_hidden().children(parts) : parts,
  )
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

/** Coloured text on a grid of cells, as a terminal shows it. Half blocks are drawn, not written: a font leaves gaps. */
export const grid = (lines             )            =>
  lines.map(runs =>
    h_flex().children(
      piecesOf(runs).map(({ text, cells, fg, bg }) => {
        const piece = v_flex()
          .flex_none()
          .w(cells * CELL.width)
          .h(CELL.height)
          .whitespace_nowrap()
        if (bg) piece.bg(ink(bg))
        if (/^[▀▄]/.test(text))
          return (text[0] === '▄' ? piece.justify_end() : piece).child(
            div()
              .w_full()
              .h(CELL.height / 2)
              .bg(ink(fg)),
          )
        if (fg) piece.text_color(ink(fg))
        return text.trim() ? piece.child(text) : piece
      }),
    ),
  )
