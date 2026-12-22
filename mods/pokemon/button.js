// The Poké Ball that hides the strip and shows it again: a block of its own, in sight either way.
import { Button } from 'gpui-base'
import { div } from 'gpui-kit'
                                       
import { focused, notify, run, theme } from 'herdr'

import { BALL } from './game/catch.js'
import { zoom } from './cells.js'
import { focusOf } from './grid.js'
import { colourOf, runsOf } from './strip.js'

// The line around the game's ball, in a grey that shows on a dark bar, a light one and the ball's white: alone, with the
// ball's button, it is an empty one.
const RING = ['.####.', '##..##', '#....#', '#....#', '##..##', '.####.']
const BUTTON = '#.##.#'
const POINTS = 3

/** The ball's blocks, `[x, y, colour]` a pixel; the line's colour is ''. */
export function ballOf(isFull         )                                           {
  const line = RING.flatMap((row, y) =>
    [...(isFull || y !== 2 ? row : BUTTON)].flatMap((c, x)                             => (c === '#' ? [[x, y, '']] : [])),
  )
  if (!isFull) return line
  return [...line, ...runsOf(BALL).flatMap(([x, y, w, c]) => Array.from({ length: w }, (_, i)                           => [x + i + 1, y + 1, colourOf(c)]))]
}

                                                                 
export const labelOf = (strip       ) => (strip && !strip.hidden ? 'Hide Pokémon' : 'Show Pokémon')

export function pressBall(strip       ) {
  if (strip?.id) run(strip.hidden ? 'layout.show' : 'layout.hide', { id: strip.id })
  else notify({ title: 'There is no Pokémon strip in this layout.' })
}

let isPointer = false
export function ballButton(strip       )          {
  const t = theme()
  const isShown = Boolean(strip && !strip.hidden)
  // A whole number of the screen's points at every zoom, or its edges would blur.
  const p = Math.round(POINTS * zoom()) / zoom()
  return Button.new('ball')
    .accessibility_label(labelOf(strip))
    .tooltip(labelOf(strip))
    .tab_index(0)
    .size_full()
    .flex()
    .items_center()
    .justify_center()
    .bg(t.chrome )
    .border_t(1)
    .border_color(t.border )
    .cursor_pointer()
    .hover(s => s.bg(t.hover ))
    .focus(s => s.border(1).border_color(t.accent ))
    .on_mouse_down('left', () => void (isPointer = true))
    .on_click(() => {
      pressBall(strip)
      // Pressed by pointer, it leaves the keys where the person was typing.
      const at = isPointer && focusOf(focused())
      isPointer = false
      if (at) run('pane.focus', at)
    })
    .child(
      div()
        .relative()
        .size(6 * p)
        .children(ballOf(isShown).map(([x, y, colour]) => div().absolute().left(x * p).top(y * p).size(p).bg(colour || t.muted ))),
    )
}
