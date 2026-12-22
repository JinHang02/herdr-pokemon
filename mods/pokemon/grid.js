                                        

                                                           
import { widthOf } from './game/save.js'
                                             

// A cell of a screen in points, as a terminal draws it: half a cell is a square, so its pictures keep their shape.
export const CELL = { width: 8, height: 16 }
// The most a paste gives: a name or a search, never a document.
const PASTE_MAX = 200

/**
 * A line cut into pieces that each start on their own cell, whatever width the font gives a letter: words, spaces,
 * blocks of a picture, and every other character alone.
 */
export const piecesOf = (runs           ) =>
  runs.flatMap(([text, fg, bg]) =>
    (text.match(/▀+|▄+| +|[!-~]+|./gu) ?? []).map(piece => ({ text: piece, cells: widthOf(piece), fg, bg })),
  )

/** What a screen says, its pictures left out. */
export const wordsOf = (lines             ) =>
  lines
    .map(runs => runs.map(([text]) => text).join('').replace(/[▀▄]/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

/**
 * A key as the game's screens take it.
 * @param pasted the clipboard's text.
 * @returns null for one that is no screen's: a shortcut, an accent still waiting for its letter, or Enter held down.
 */
export function keyOf(e          , pasted                          )                        {
  const { shift, control, alt, platform } = e.modifiers
  if (platform || control) {
    const text = e.key === 'v' && pasted()?.slice(0, PASTE_MAX)
    // Ended by a character no screen types: a pasted `x` or `up` is text, not the key of that name.
    return text ? { key: `${text}\u0000` } : null
  }
  // Held down since the press that opened the Mart, or since a buy, Enter buys nothing.
  if (e.key === 'enter') return e.is_held ? null : { key: 'return' }
  const key = e.key.length > 1 ? e.key : (e.key_char ?? (alt ? null : e.key))
  return key === null ? null : { key, ...(shift ? { shift } : {}) }
}

                                             
// Herdr's notifications pile up in this much of the window's right side.
const TOASTS = 360

/**
 * Where a screen's window opens, in the app window's pixels: above the scene by the click, or in the middle.
 * @param size of the screen, before the zoom.
 */
export function placeOf({ width, height }      , app      , zoom        , click                             ) {
  const [across, down] = [width * zoom, height * zoom]
  const x = !click ? (app.width - across) / 2 : click.x > app.width / 2 ? click.x - across : click.x
  const y = click ? click.top - down : (app.height - down) / 2
  return { x: Math.max(0, Math.min(app.width - TOASTS * zoom - across, x)), y: Math.max(0, y) }
}
