import { h_flex } from 'gpui-base'
import { div } from 'gpui-kit'
import type { Element } from 'gpui-kit'

import type { Pixels, TextRun } from '../game/sprite'

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`

/** The picture, a row of blocks per row of pixels, one block per run of a colour, `p` points a pixel. */
export function rows({ pixels, width, height }: Pixels, p: number): Element[] {
  const out: Element[] = []
  for (let y = 0; y < height; y++) {
    const blocks: Element[] = []
    const end = (y + 1) * width
    for (let i = y * width, from = i; i < end; from = i) {
      const c = pixels[i]!
      while (i < end && pixels[i] === c) i++
      const block = div().w((i - from) * p).h(p)
      blocks.push(c < 0 ? block : block.bg(hex(c)))
    }
    out.push(h_flex().children(blocks))
  }
  return out
}

/** Coloured text, a row of runs per line. */
export const textLines = (lines: TextRun[][]): Element[] =>
  lines.map(runs =>
    h_flex().children(
      runs.map(([text, fg, bg]) => {
        const run = div().whitespace_nowrap().child(text)
        if (fg) run.text_color(fg)
        return bg ? run.bg(bg) : run
      }),
    ),
  )
