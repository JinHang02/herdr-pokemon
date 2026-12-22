import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                       

                                                     
import { CELL, piecesOf } from './grid.js'

const hex = (c        ) => `#${c.toString(16).padStart(6, '0')}`

/** The picture, a row of blocks per row of pixels, one block per run of a colour, `p` points a pixel. */
export function rows({ pixels, width, height }        , p        )            {
  const out            = []
  for (let y = 0; y < height; y++) {
    const blocks            = []
    const end = (y + 1) * width
    for (let i = y * width, from = i; i < end; from = i) {
      const c = pixels[i] 
      while (i < end && pixels[i] === c) i++
      const block = div().w((i - from) * p).h(p)
      blocks.push(c < 0 ? block : block.bg(hex(c)))
    }
    out.push(h_flex().children(blocks))
  }
  return out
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
