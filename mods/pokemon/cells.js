import { h_flex, v_flex } from 'gpui-base'
import { div, image } from 'gpui-kit'
                                       

                                           
                                             
import { CELL, piecesOf } from './grid.js'
import { sideOf } from './pictures.js'
                                          
import { colourOf, roughOf, runsOf } from './strip.js'

/**
 * The scene from the bottom up, `p` points a pixel: a layer is its picture, or a block per run of a colour while it
 * has none that can be shown.
 * @param scale the points of the screen a pixel takes, the zoom included.
 */
export function scene({ layers }        , p        , scale        , pictures           )            {
  const loading            = []
  const out            = []
  for (const { img, left, top, clip, tint } of layers) {
    const height = Math.min(img.height, clip + 1 - top)
    const box = (x        , y        , w        , h        ) =>
      div().absolute().left((left + x) * p).top((top + y) * p).w(w * p).h(h * p)
    const file = pictures?.of(img, scale, tint)
    const picture = file && image(file.path).absolute().left(0).top(0).w(sideOf(img.width) * p).h(sideOf(img.height) * p)
    if (picture && file.isLoaded) out.push(box(0, 0, img.width, Math.max(0, height)).overflow_hidden().child(picture))
    else {
      // Under the landscape, where it loads unseen.
      if (picture) loading.push(picture)
      for (const [x, y, w, c] of runsOf(tint === undefined ? img : roughOf(img))) if (y < height) out.push(box(x, y, w, 1).bg(colourOf(c, tint)))
    }
  }
  return [...loading, ...out]
}

/** Coloured text, a row of runs per line. */
export const textLines = (lines             )            =>
  lines.map(runs =>
    h_flex().children(
      runs.map(([text, fg, bg]) => {
        const run = div().whitespace_nowrap().child(text)
        if (fg) run.text_color(fg)
        return bg ? run.bg(bg) : run
      }),
    ),
  )

/** Coloured text on a grid of cells, as a terminal shows it. Half blocks are drawn, not written: a font leaves gaps. */
export const grid = (lines             )            =>
  lines.map(runs =>
    h_flex().children(
      piecesOf(runs).map(({ text, cells, fg, bg }) => {
        const piece = v_flex().flex_none().w(cells * CELL.width).h(CELL.height).whitespace_nowrap()
        if (bg) piece.bg(bg)
        if (/^[▀▄]/.test(text)) return (text[0] === '▄' ? piece.justify_end() : piece).child(div().w_full().h(CELL.height / 2).bg(fg))
        if (fg) piece.text_color(fg)
        return text.trim() ? piece.child(text) : piece
      }),
    ),
  )
