// The command box: a dialog with one line, for what was typed as `/pokemon …` in Claude Code.
import { h_flex, Input, InputState, ScrollHandle, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                                                                     
import { closeOverlay, focused, notify, run, settings, theme } from 'herdr'

                                                  
import { viewport, zoom } from './cells.js'
import { game } from './game.js'
import { focusOf } from './grid.js'
import { fillIn, route, rowsFor } from './line.js'

const WATCH_MS = 50
// Herdr gives the keys back to the terminal a moment after its palette has closed, as its own dialogs know too.
const KEYS_LATE_MS = 600
// Held down, Enter comes again and again, from the palette too: the same line runs again only after this rest.
const ENTER_MS = 600
const DUE_MS = 1000
// A screen that comes later came by itself, and the answer is still being read.
const SCREEN_MS = 3000
// What fits in the width mod.json gives the box.
const COLUMNS = 74
const TEXT = { size: 13, line: 18 }
const ROW = 24
// How much of the window Herdr lets a dialog fill, and what of it goes to all but the rows and the answer.
const MOST = 0.85
const AROUND = 130

const ABOUT = `Pokémon Journey for Herdr
Your party levels up while your coding agents work.

Sprites: pokemon-colorscripts by phoneybadger (MIT), built from PokéSprite.
Evolutions: PokeAPI.

An unofficial, free fan project. It's not affiliated with, endorsed or sponsored by Nintendo, Game Freak, Creatures Inc. or The Pokémon Company. Pokémon and all related names are trademarks of their respective owners.

help lists every command.`

let box             = null
// What the box that is opening starts with.
let next = { text: '', isRun: false }
let dueAt = 0
let isBound = false

/** Opens the box, or goes on in the one there is, with `text` typed into it. */
export function openBox(text        , isRun = false) {
  if (box) return box.take(text, isRun)
  const isDue = isBoxDue()
  next = { text: (isDue ? next.text : '') + text, isRun }
  if (isDue) return
  dueAt = Date.now()
  run('mod.open', { name: 'pokemon' })
}

/** Asked for and not there yet; one that never came is no longer waited for. */
export const isBoxDue = () => !box && Date.now() - dueAt < DUE_MS

/**
 * Closes a box whose line has just been run, as the screen it asked for comes up.
 * @returns whether the screen takes over the keys; null without a box.
 */
export function giveWay()                 {
  if (!box) return null
  if (box.asked !== box.input.value() || Date.now() - box.enteredAt > SCREEN_MS) return false
  box.hasGivenWay = true
  closeOverlay(box.id)
  return true
}

/** For the e2e tests: what is typed into the box, and what it shows. */
export const typeKey = (key        , char        ) => box?.type(key, char)
export const pickRow = (i        ) => box?.pick(i)
export const boxState = () =>
  box && { line: box.input.value(), asked: box.asked, rows: box.rows.map(r => r.label ?? r.text), at: box.at, answer: box.answer, scrolled: box.scroll.offset().y }

export class Box {
  id        
  input            
  handle             
  scroll = ScrollHandle.new()
  openedAt = Date.now()
  enteredAt = Date.now()
  rows               = []
  // The row chosen, which the line shows, and the line as it was typed.
  at = -1
  typed = { text: '', cursor: 0 }
  asked                = null
  answer = ''
  // Counts what was asked for: an answer that comes late is another line's.
  runs = 0
  looks = 0
  isDirty = false
  isShut = false
  hasGivenWay = false

  constructor(id        , cx              ) {
    this.id = id
    box = this
    dueAt = 0
    if (!isBound) cx.bind_keys([{ keystroke: 'tab', action: 'pokemon_box_tab', context: 'PokemonBox' }])
    isBound = true
    this.handle = cx.focus_handle()
    this.input = InputState.new({ placeholder: 'party, give, mart, dex pikachu, wild… or help' })
    this.input.on('change', () => this.look())
    this.input.on('submit', () => this.enter())
    this.input.focus()
    const { text, isRun } = next
    next = { text: '', isRun: false }
    this.take(text, isRun)
    cx.timer.every(WATCH_MS, cx => {
      if (Date.now() - this.openedAt < KEYS_LATE_MS) this.input.focus()
      if (!this.isDirty) return
      this.isDirty = false
      cx.notify()
    })
  }

  take(text        , isRun         ) {
    const line = this.input.value()
    this.write(isRun ? { text, cursor: text.length } : { text: line + text, cursor: line.length + text.length })
    if (isRun) void this.run(text)
    else this.look()
  }

  write({ text, cursor }                                  ) {
    this.input.set_value(text)
    this.input.set_selected_range({ start: cursor, end: cursor })
    this.isDirty = true
  }

  look() {
    this.typed = { text: this.input.value(), cursor: this.input.selected_range().end }
    this.at = -1
    const look = ++this.looks
    rowsFor(this.typed.text.slice(0, this.typed.cursor), text => game.suggest(text))
      .then(rows => {
        if (look !== this.looks) return
        this.rows = rows
        this.isDirty = true
      })
      .catch(err => console.error(`Pokémon: ${err}`))
  }

  // Past the last row and before the first is the line as it was typed.
  move(by        ) {
    const all = this.rows.length + 1
    this.at = ((this.at + 1 + by + all) % all) - 1
    this.write(this.at < 0 ? this.typed : fillIn(this.typed.text, this.typed.cursor, this.rows[this.at] ))
  }

  pick(i        ) {
    const row = this.rows[i]
    if (!row) return
    this.write(fillIn(this.typed.text, this.typed.cursor, row))
    this.look()
    this.input.focus()
  }

  enter() {
    const since = Date.now() - this.enteredAt
    this.enteredAt = Date.now()
    const line = this.input.value()
    if (since >= ENTER_MS || line !== (this.asked ?? '')) void this.run(line)
  }

  async run(line        ) {
    const turn = ++this.runs
    this.looks++
    this.rows = []
    this.at = -1
    this.asked = line
    this.answer = '…'
    this.isDirty = true
    // The next line is typed over it.
    this.input.set_selected_range({ start: 0, end: line.length })
    const { command, args } = route(line)
    const answer = args.toLowerCase() === 'about' ? ABOUT : await game.command(command, args, COLUMNS)
    if (!this.isShut && turn === this.runs) {
      this.answer = answer
      this.isDirty = true
      this.scroll.scroll_to_item(0)
      // What a line did is told even when no one waited for it; a list was only to be read.
    } else if (!this.hasGivenWay && answer && !answer.includes('\n')) notify({ title: answer })
  }

  /** Answers whether the key is the box's own, and not the line's. */
  press(key        )          {
    const by = { up: -1, down: 1, pageup: -1, pagedown: 1 }[key]
    if (key === 'escape') closeOverlay(this.id)
    else if (key === 'tab') this.pick(Math.max(0, this.at))
    else if (!by) return false
    else if (key.length < 5 && this.rows.length) this.move(by)
    else {
      const lines = this.answer.split('\n').length
      const [top, seen] = [this.scroll.offset().y, this.scroll.viewport_size().height].map(px => Math.round(px / zoom() / TEXT.line))                    
      const step = key.length < 5 ? 1 : seen - 1
      this.scroll.scroll_to_item(Math.max(0, Math.min(lines - 1, by < 0 ? top - step : top + seen - 1 + step)))
      this.isDirty = true
    }
    return true
  }

  type(key        , char        ) {
    if (this.press(key)) return
    if (key === 'enter') return this.enter()
    const { start, end } = this.input.selected_range()
    if (key === 'backspace' && start === end) this.input.set_selected_range({ start: Math.max(0, start - 1), end })
    this.input.replace(key === 'backspace' ? '' : char)
  }

  close() {
    if (this.isShut) return
    this.isShut = true
    if (box === this) box = null
    this.input.release()
    this.scroll.release()
    const at = !this.hasGivenWay && focusOf(focused())
    if (at) run('pane.focus', at)
  }

  render()          {
    const t = theme()
    const font = String(settings().font_family)
    const room = Math.max(TEXT.line * 6, (viewport().height / zoom()) * MOST - AROUND - this.rows.length * ROW)
    const arrows = this.rows.length ? '↑ ↓ choose   ' : this.answer.split('\n').length * TEXT.line > room ? '↑ ↓ scroll   ' : ''
    const press = (key        , cx         ) => {
      if (this.press(key)) cx.stop_propagation()
    }
    const row = ({ text, label = text, description = '' }            , i        ) => {
      const isChosen = i === this.at
      return h_flex()
        .id(`row-${i}`)
        .role('list_box_option')
        .accessibility_label(`${label}: ${description}`)
        .aria_selected(isChosen)
        .when(isChosen, el => el.aria_active_descendant().bg(t.selected ))
        .h(ROW)
        .px(10)
        .gap(12)
        .items_center()
        .rounded(5)
        .cursor_pointer()
        .hover(s => s.bg(t.hover ))
        .on_click(() => this.pick(i))
        .child(div().flex_none().w(200).truncate().font_family(font).child(label))
        .child(div().flex_1().min_w(0).truncate().text_color(t.muted ).child(description))
    }
    return v_flex()
      .id('box')
      .role('dialog')
      .accessibility_label('Pokémon command')
      .key_context('PokemonBox')
      .track_focus(this.handle)
      .on_action('pokemon_box_tab', (_e, cx) => press('tab', cx))
      .on_key_down((e          , cx) => press(e.key, cx))
      .w_full()
      .p(18)
      .gap(10)
      .bg(t.popover )
      .text_size(TEXT.size)
      .text_color(t.foreground )
      .child(
        Input.new(this.input).h(36).flex_none().px(10).rounded(9).border(1).border_color(t.accent ).bg(t.background ).font_family(font),
      )
      .when(this.rows.length > 0, el => el.child(v_flex().id('rows').role('list_box').accessibility_label('Commands').children(this.rows.map(row))))
      .when(this.answer !== '', el =>
        el.child(
          v_flex()
            .id('answer')
            .role('status')
            .accessibility_label(this.answer)
            .px(10)
            .max_h(room)
            .min_h(0)
            .overflow_y_scroll()
            .track_scroll(this.scroll)
            .font_family(font)
            .line_height(`${TEXT.line}px`)
            .children(this.answer.split('\n').map(line => div().flex_none().min_h(TEXT.line).child(line))),
        ),
      )
      .child(div().px(10).text_size(11.5).text_color(t.muted ).child(`${arrows}Tab completes   Enter runs   Esc closes`))
  }
}
