// The Poké Ball that hides the strip and shows it again: a block of its own, in sight either way.
import { Button } from 'gpui-base'
import { div } from 'gpui-kit'
                                              
import { focused, notify, run } from 'herdr'

import { theme, zoom } from './cells.js'
import { focusOf } from './grid.js'
import { openDesk } from './shell.js'

// `o` is the outline, all there is of it while the strip is hidden.
const ART = [
  '.....oooooo.....',
  '...ooorrrrooo...',
  '..oorrrrrrrroo..',
  '.oorhhrrrrrrroo.',
  '.orhhrrrrrrrrro.',
  'oorrrroooorrrroo',
  'orrrroowwoorrrro',
  'oooooowwwwoooooo',
  'oooooowwwwoooooo',
  'owwwwoowwoowwWWo',
  'oowwwwoooowwWWoo',
  '.owwwwwwwwwWWWo.',
  '.oowwwwwwwWWWoo.',
  '..oowwwwwWWWoo..',
  '...ooowwWWooo...',
  '.....oooooo.....',
]
const PALETTE                        = { r: '#e83a30', h: '#ff9a8c', w: '#f6f6f6', W: '#c4c8d0' }
// Its rows as blocks of one colour: `[x, y, width, letter]`.
const BLOCKS = ART.flatMap((row, y) =>
  [...row.matchAll(/([^.])\1*/g)].map((m)                                   => [m.index, y, m[0].length, m[1] ]),
)

// The commands that bring it into sight: it, or what it is in, may be hidden or behind another tab.
                                                                              
                                                                                
export const labelOf = (strip       ) => (strip && !strip.hidden ? 'Hide Pokémon' : 'Show Pokémon')

export function pressBall(strip       ) {
  if (strip?.hidden) for (const [name, args] of strip.opens ?? []) run(name, args)
  else if (strip?.id) run('layout.hide', { id: strip.id })
  else
    notify({ title: 'There is no Pokémon strip in this layout. “Pokemon: add to my layout” in the palette adds it.' })
}

const redOf = (colour        ) => parseInt(colour.slice(1, 3), 16)

let isPointer = false
export function ballButton(strip       )          {
  const t = theme()
  const isShown = Boolean(strip && !strip.hidden)
  // Around the colours the darker of the theme's two, as a Poké Ball's band is dark; alone, the grey of the bar's icons.
  const line = !isShown ? t.muted  : redOf(t.background ) < redOf(t.foreground ) ? t.background  : t.foreground 
  // A whole number of the screen's points at every zoom, or its edges would blur.
  const p = Math.round(zoom()) / zoom()
  return (
    Button.new('ball')
      .accessibility_label(labelOf(strip))
      .tooltip(`${labelOf(strip)}. Right-click: Pokédex and Box`)
      .tab_index(0)
      .size_full()
      .flex()
      .items_center()
      .justify_center()
      .bg(t.chrome )
      .border_t(1)
      // As much as the line above, or the middle would fall between two points.
      .pb(1)
      .border_color(t.border )
      .cursor_pointer()
      .hover(s => s.bg(t.hover ))
      .focus(s => s.border(1).pb(0).border_color(t.accent ))
      .on_mouse_down('right', (_e, cx) => (cx.stop_propagation(), openDesk()))
      .on_mouse_down('left', () => void (isPointer = true))
      // A press that was let go elsewhere is over.
      .on_key_down(() => void (isPointer = false))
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
          .size(ART.length * p)
          .children(
            BLOCKS.filter(([, , , c]) => isShown || c === 'o').map(([x, y, w, c]) =>
              div()
                .absolute()
                .left(x * p)
                .top(y * p)
                .w(w * p)
                .h(p)
                .bg(PALETTE[c] ?? line),
            ),
          ),
      )
  )
}
