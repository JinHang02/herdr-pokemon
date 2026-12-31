// The window over the chat that shows what covered the band in Claude Code: the party menu by the Pokémon clicked, and
// the Mart, a dialog, an evolution or a crossing in the middle.
import { div, image } from 'gpui-kit'
                                                                                   
import { closeOverlay, focused, openOverlay, run } from 'herdr'

                                                      
import { askSize, askView, wordsFor } from './ask-view.js'
import { boxState, giveWay, isBoxDue } from './box.js'
import { Cut, fontFamily, grid, viewport, zoom } from './cells.js'
                                    
import { connectState } from './connect-view.js'
import { game } from './game.js'
                                   
import { focusOf, isStray, keyOf, placeOf, wordsOf } from './grid.js'
                                  
                                          
                                    
import { artNow, deskHasKeys, isHandedOn, loader, pictureIn, takeKeys } from './shell.js'
                                    

                                              
                     
                                                 
                                   
           
                                   
                                          
                                    
                  
                   
                   
 

const WATCH_MS = 50
// A cell's width in points. It is twice as high, as in a terminal: half a cell is a square, so pictures keep their shape.
const CELL = 8
// The most cells a screen gets, fewer in a window too small for them.
const MOST = { columns: 100, rows: 24 }
// The widest and tallest the menu gets, whichever of its screens shows: the window stays as it opened. No other screen
// gets fewer cells either: the game would leave out words, or the whole screen.
const MENU = { columns: 60, rows: 14 }
// Cells left free around a screen.
const FREE = { columns: 2, rows: 4 }
// Once a person is typing in a screen, the one that follows it takes over the keys.
const KEYS_KEPT_MS = 1000
// As the system's double click.
const DOUBLE_MS = 500

/** A cell in the app window's whole pixels: as the zoom asks, or the largest that leaves room for the menu. */
export function cell() {
  const { width, height } = viewport()
  const most = Math.min(width / (MENU.columns + FREE.columns), height / (MENU.rows + FREE.rows) / 2)
  const across = Math.min(Math.round(CELL * zoom()), Math.max(1, Math.floor(most)))
  return { width: across, height: 2 * across }
}

export const cells = () => {
  const { width, height } = viewport()
  const at = cell()
  const [columns, rows] = [Math.floor(width / at.width) - FREE.columns, Math.floor(height / at.height) - FREE.rows]
  return game.view('screen', Math.min(MOST.columns, columns), Math.min(MOST.rows, rows))                
}

// `isOver`: it came over one of the five windows, not before it. `isDesks`: that had the keyboard, and has it again after.
let open                                                                                         = null
let keysAt = 0
const hadKeys = (ms        ) => Math.abs(Date.now() - keysAt) < ms
// Its watch comes up to 100 ms late while an evolution is drawn.
export const hasKeys = () => hadKeys(4 * WATCH_MS)
export const overlay = () => open?.id || null
export const isOverDesk = () => Boolean(open?.id && open.isOver)

/**
 * Opens, moves or closes the window as the game asks.
 * @param click where the person last clicked the scene.
 */
export function openScreen(click      ) {
  const drawn = cells()
  // An evolution plays over an open window, which tells of a crossing itself.
  const isOver = game.hasDesk() && Boolean(drawn?.film)
  if (!drawn || (drawn.element === 'scene' && game.hasDesk() && !isOver)) return closeScreen()
  const app = viewport()
  const isMenu = drawn.element === 'menu'
  const size = isMenu
    ? MENU
    : { columns: drawn.lines[0] .reduce((n, [text]) => n + [...text].length, 0), rows: drawn.lines.length }
  const at = cell()
  const { width, height } = drawn.asks
    ? askSize()
    : { width: (size.columns * at.width) / zoom(), height: (size.rows * at.height) / zoom() }
  const what = isMenu ? game.state().menu : (drawn.film ?? drawn.asks?.kind ?? drawn.element)
  const shows = [what, width, height, app.width, app.height, zoom()].join()
  if (shows === open?.shows) return
  // It would lie over the dialog and what that says: it comes once the dialog is closed.
  if (connectState()) return
  if (open?.id) closeOverlay(open.id)
  // What comes by itself, or anew at another size, while the person may be typing to an agent, leaves the keys where they are.
  const isNew = what !== open?.what
  const isGiven = giveWay()
  const isDesks = isGiven !== null || (open?.isDesks ?? deskHasKeys())
  const hasKeys =
    isGiven ?? ((isNew && (isOver ? deskHasKeys() : isMenu || drawn.element === 'mart')) || hadKeys(KEYS_KEPT_MS))
  const id = openOverlay({
    mod: 'pokemon',
    frame: 'none',
    width,
    height,
    // A dialog is in the middle, and dims the window under it; a click beside it closes it.
    ...(isOver
      ? { kind: 'dialog' }
      : { kind: 'window', at: placeOf({ width, height }, app, zoom(), isMenu ? click : undefined) }),
    props: { view: 'screen', hasKeys, isRight: click.x > 0.5 }                ,
  })
  open = { id, what, shows, isOver: game.hasDesk(), isDesks }
}

export function closeScreen() {
  const id = overlay()
  // What is typed until the box is there still goes to it, through the window that had the keys.
  if (id && isBoxDue()) return
  const isDesks = open?.isDesks
  open = null
  if (!id) return
  closeOverlay(id)
  // Herdr promises the keys back only to a text field's pane.
  const at = !boxState() && hasKeys() && !(isDesks && takeKeys()) && focusOf(focused())
  if (at) run('pane.focus', at)
}

let enteredAt = -Infinity
/** A key pressed in the window. Answers whether it is left to the app: a shortcut. */
export function pressKey(e          , pasted                          )          {
  if (e.key === 'escape') return (game.close(), false)
  const key = keyOf(e, pasted)
  if (key?.key === 'return') {
    // The first may have brought the question that the second would say yes to, or the list that it would take from.
    if (Math.abs(Date.now() - enteredAt) < DOUBLE_MS) return false
    enteredAt = Date.now()
  } else if (e.key !== 'enter') enteredAt = -Infinity
  if (key) game.input('screen', key)
  return !key
}

const spotOf = ({ x, y }       ) => ({ x: Math.floor(x / cell().width), y: Math.floor(y / cell().height) })
/**
 * The pointer at a point of the screen's cells, in the app window's pixels.
 * @param clicks how many presses in a row this is.
 */
export function point(type                 , at       , clicks = 1) {
  if (type === 'down') enteredAt = -Infinity
  const drawn = type === 'down' && cells()
  if (drawn && isStray(clicks, drawn)) return
  game.input('screen', { type, button: 'left', ...spotOf(at) })
}

export class Screen {
  handle             
  props       
  isFocused = false
  seen = -1
  over = ''
  cut = new Cut()
  artSeen = 0
  // How many presses in a row the last one was.
  clicks = 1

  constructor(props       , cx              ) {
    this.props = props
    this.handle = cx.focus_handle()
    if (props.hasKeys) this.handle.focus()
    this.isFocused = !!props.hasKeys
    cx.timer.every(WATCH_MS, cx => {
      // Its strip has gone, or the mod was loaded again: no one else is left to close it.
      if (overlay() !== this.props.overlay) return void closeOverlay(this.props.overlay )
      const art = cells()?.asks && artNow()
      if (art) {
        art.make()
        if (this.artSeen !== art.changes()) {
          this.artSeen = art.changes()
          this.seen = -1
        }
      }
      // Also when a page was asked for under it: the person is with the window now, and no longer with an agent.
      if (isOverDesk() && isHandedOn()) {
        open .isDesks = true
        this.handle.focus()
      }
      const isFocused = this.handle.is_focused()
      if (isFocused) keysAt = Date.now()
      if (!this.cut.isDue() && this.seen === game.changes('screen') && this.isFocused === isFocused) return
      this.isFocused = isFocused
      this.seen = game.changes('screen')
      cx.notify()
    })
  }

  // Closed by Herdr and not by the game, it answers no to what it asked.
  close() {
    if (game.hasDesk()) artNow()?.leave()
    else void artNow()?.close()
    if (open?.id !== this.props.overlay) return
    if (open .isDesks && hasKeys()) takeKeys()
    // Until the game has closed it too, or it would open again.
    open .id = ''
    game.close()
  }

  asking(root         , { hits }       , asks      )          {
    const asked = artNow()?.draw() ?? null
    const party = game.desk()?.party ?? []
    const at = (act           ) => hits.find(hit => JSON.stringify(hit.act) === JSON.stringify(act))
    // Where the game has it in its cells: it is pressed there.
    const send = (type                 , act           ) => {
      const hit = at(act)
      if (hit) game.input('screen', { type, button: 'left', x: hit.x0, y: hit.y })
    }
    const { title, text } = wordsFor(asks)
    return root
      .child(loader())
      .role('dialog')
      .accessibility_label(`${title}. ${text}`)
      .child(
        askView({
          asks,
          hasKeys: this.isFocused,
          picture: (n, size) => {
            const it = asks.kind === 'starter' ? asks.cards[n] : party[n]
            const { form, isShiny, gender } = { form: '', isShiny: false, gender: null, ...it }
            const path = it && pictureIn(asked, it.species, { size, form, isShiny, gender })
            return path ? image(path).flex_none().size(size) : null
          },
          can: act => Boolean(at(act)),
          press: act => {
            const drawn = cells()
            if (drawn && !isStray(this.clicks, drawn)) send('down', act)
            this.clicks = 1
          },
          point: n => send('move', { pick: n }),
          close: () => game.close(),
        }).on_mouse_down('left', ({ click_count }, cx) => {
          cx.stop_propagation()
          this.handle.focus()
          this.clicks = click_count
        }),
      )
  }

  render()          {
    const root = div()
      .id('screen')
      .track_focus(this.handle)
      .size_full()
      .relative()
      .overflow_hidden()
      // A press the mod lets by would drag the window.
      .on_mouse_down('left', (_e, cx) => (cx.stop_propagation(), game.close()))
      .on_key_down((e, cx) => {
        if (!pressKey(e, () => cx.read_from_clipboard())) cx.stop_propagation()
      })
    const drawn = cells()
    if (!drawn) return root
    if (drawn.asks) return this.asking(root, drawn, drawn.asks)
    const { box, idle } = drawn
    const lines = idle && !this.isFocused ? [...drawn.lines.slice(0, -1), idle] : drawn.lines
    const [width, height] = [cell().width / zoom(), cell().height / zoom()]
    const text = div()
      .id('cells')
      .absolute()
      .text_size(width / 0.6)
      .line_height(`${height}px`)
      .font_family(fontFamily())
      .on_mouse_down('left', ({ local_position: at, click_count }, cx) => {
        cx.stop_propagation()
        this.handle.focus()
        if (at) point('down', at, click_count)
      })
      .on_mouse_move(({ local_position: at }) => {
        const over = Object.values(spotOf(at)).join()
        if (over === this.over) return
        this.over = over
        point('move', at)
      })
      .children(grid(lines, width, height))
    // The menu's panel stands on its empty cells one in from the left, with one blank row under it.
    if (box) {
      text.bottom(-height)
      if (this.props.isRight) text.left((MENU.columns - box.x1) * width)
      else text.left(-box.x0 * width)
    } else text.top(0).left(0)
    return root.role('dialog').accessibility_label(wordsOf(lines)).child(text)
  }
}
