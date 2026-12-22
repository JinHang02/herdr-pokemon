import { h_flex, v_flex } from 'gpui-base'
import { div, image } from 'gpui-kit'
import type { Color, Element } from 'gpui-kit'
import { settings, theme as herdrTheme } from 'herdr'

import type { Layers } from '../game/scene'
import type { TextRun } from '../game/sprite'
import { CELL, piecesOf } from './grid'
import type { Pictures } from './pictures'
import { boxesOf } from './strip'

// The app's window, in its own pixels: `window` from 'herdr' has no size.
export const viewport = () =>
  (globalThis.window as unknown as { viewport_size(): { width: number; height: number } }).viewport_size()
export const zoom = () => Number(settings().zoom) || 1

// Herdr's `theme()` and the game call their colours plain strings, but its elements take `#…` alone.
const ink = (colour: string) => colour as Color
export const theme = () => herdrTheme() as Record<string, Color>

/**
 * The scene, `p` points a pixel.
 * @param scale the points of the screen a pixel takes, the zoom included.
 */
export function scene(layers: Layers, p: number, scale: number, pictures: Pictures): Element[] {
  const out = boxesOf(layers, (img, tint) => pictures.of(img, scale, tint), pictures.isSlow()).map(
    ({ x, y, w, h, colour, picture }) => {
      const box = div()
        .absolute()
        .left(x * p)
        .top(y * p)
        .w(w * p)
        .h(h * p)
      if (!picture) return box.bg(colour!)
      return box.overflow_hidden().child(
        image(picture.path)
          .absolute()
          .left(0)
          .top(0)
          .w(picture.w * p)
          .h(picture.h * p),
      )
    },
  )
  pictures.shown()
  return out
}

/** Coloured text, a row of runs per line. */
export const textLines = (lines: TextRun[][]): Element[] =>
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
export const grid = (lines: TextRun[][]): Element[] =>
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
