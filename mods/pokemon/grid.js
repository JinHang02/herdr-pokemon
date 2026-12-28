                                        

                                                           
import { widthOf } from './game/save.js'
                                             

// A cell of a screen in points, as a terminal draws it: half a cell is a square, so its pictures keep their shape.
export const CELL = { width: 8, height: 16 }
// Of a line in the dialogs. A row each, for the keys to scroll by: no line wraps by itself.
export const COLUMNS = 80
// The most a paste gives: a name or a search, never a document.
const PASTE_MAX = 200

                                                                    
const cut = new WeakMap                    ()
/**
 * A line cut into pieces that each start on their own cell, whatever width the font gives a letter: words, spaces,
 * blocks of a picture, and every other character alone. Worked out once a line.
 */
export function piecesOf(runs           )          {
  const pieces =
    cut.get(runs) ??
    runs.flatMap(([text, fg, bg]) =>
      (text.match(/▀+|▄+| +|[!-~]+|./gu) ?? []).map(piece => ({ text: piece, cells: widthOf(piece), fg, bg })),
    )
  cut.set(runs, pieces)
  return pieces
}

/** What a screen says, its pictures left out. */
export const wordsOf = (lines             ) =>
  lines
    .map(runs =>
      runs
        .map(([text]) => text)
        .join('')
        .replace(/[▀▄]/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n')

/**
 * A key as the game's screens take it.
 * @param pasted the clipboard's text.
 * @returns null for one that is no screen's: a shortcut, an accent still waiting for its letter, or Enter held down.
 */
export function keyOf(e          , pasted                          )                        {
  const { shift, control, alt, platform } = e.modifiers
  // Windows tells of AltGr, which types @ or ż, as of both.
  const isAltGr = control && alt && e.key_char
  if (platform || (control && !isAltGr)) {
    const text = e.key === 'v' && pasted()?.slice(0, PASTE_MAX)
    // Ended by a character no screen types: a pasted `x` or `up` is text, not the key of that name.
    return text ? { key: `${text}\u0000` } : null
  }
  // Held down since the press that opened the Mart, or since a buy, Enter buys nothing.
  if (e.key === 'enter') return e.is_held ? null : { key: 'return' }
  const key = e.key.length > 1 ? e.key : (e.key_char ?? (alt ? null : e.key))
  return key === null ? null : { key, ...(shift ? { shift } : {}) }
}

// The screen the last click of its own met.
let met = ''
/**
 * Whether a press is a double click's second one, on a screen its first has opened: meant for the screen before.
 * @param clicks how many presses in a row this is, as Herdr counts them.
 */
export function isStray(clicks        , { element, lines }                                         ) {
  const words = wordsOf(lines)
  // The Mart is one screen, whatever its title bar says, but for the Sail that takes the place of a ticket's Buy; the
  // others are told apart by their titles.
  const shown = element === 'mart' ? `mart ${/\bSail$/.test(words)}` : words.split('\n')[0] 
  if (clicks < 2) met = shown
  return shown !== met
}

                                             
// Herdr's notifications pile up in this much of the window's right side.
const TOASTS = 360

// A click on the scene: its share of the app window's width, and the scene's top in points from the window's bottom.
// It names the same spot after the window or its zoom has changed.
                                                

/**
 * Where a screen's window opens, in the app window's pixels: above the scene by the click, or in the middle.
 * @param size of the screen, before the zoom.
 */
export function placeOf({ width, height }      , app      , zoom        , click       ) {
  const [across, down] = [width * zoom, height * zoom]
  const at = click && click.x * app.width
  const x = at === undefined ? (app.width - across) / 2 : click .x > 0.5 ? at - across : at
  const y = click ? app.height - click.bottom * zoom - down : (app.height - down) / 2
  return { x: Math.max(0, Math.min(app.width - TOASTS * zoom - across, x)), y: Math.max(0, y) }
}

/** What `pane.focus` takes to give the keyboard back to what `focused()` told of; null for nothing. */
export const focusOf = (at                                                         ) =>
  at?.pane ? { pane: at.pane } : at?.terminal ? { terminal: at.terminal } : null
