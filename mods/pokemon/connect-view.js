// The dialog that asks before the mod changes a file of the person's, or whose party is played: a page each, with what
// goes in or out and a yes of its own. Here the pages of the agents; install.ts has the layout's, shared.ts the party's.
import { Button, h_flex, ScrollHandle, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                                                            
import { closeOverlay, focused, openOverlay, run } from 'herdr'

import { fitting, rowsOf, scroller, scrollRows, tallest } from './box.js'
import { fontFamily, theme, viewport, zoom } from './cells.js'
import { apply, NAMES, planFor } from './connect.js'
                                                              
import { COLUMNS, focusOf } from './grid.js'
import { messageOf } from './host.js'
                                     
                                    

const AGENTS          = ['claude', 'codex', 'pi']
                                                                                              
// What a page waits for, for some seconds at most: answers whether it came.
                                                       
                    
            
              
               
              
                                             
               
                                                                                   
                                  
                                                                              
                                                               
 
const WATCH_MS = 50
// As for the command box: the keys come late, and the Enter or click that led here may not be over.
const KEYS_LATE_MS = 600
const REST_MS = 600
const UNTIL_MS = 5000
// No yes takes this long: reading or writing a file hangs, and holds no one here.
const STUCK_MS = 30_000
// Herdr ends work of over 500 ms without an error, and what waited for it waits for ever. Nothing else runs meanwhile,
// so the next beat comes late: see game.ts. A look that was only slow does no harm beside a second one; a yes that still
// goes on must not be called undone, and has UNTIL_MS.
const CUT_MS = 500
const SETTLE_MS = 1000
const CUT =
  'This took too long, and Herdr stopped it. The computer may be busy just now. Try again: that only looks, and carries nothing out.'
const UNDONE = 'Your yes took too long, and Herdr stopped it before it was done. Say it again, or leave it at No.'
const LINE = 17
// Of the notes: how high a line is, about how many letters it takes, and the gap under it.
const NOTE = { line: 21, letters: 90, gap: 12 }
// What of the dialog goes to all but the words and the entries.
const AROUND = 162

const DONE = {
  connect: {
    claude: "Connected. Open sessions pick it up by themselves. If one doesn't, restart it.",
    codex:
      'Connected. Now start Codex again and trust these entries: it asks by itself, or type /hooks there. Until then it runs none of them.',
    pi: 'Connected. Now type /reload in each Pi that is open, or start it again: until then it tells nothing.',
  },
  disconnect: {
    claude: 'Disconnected. The rest of its settings.json is as it was.',
    codex: 'Disconnected. The rest of its hooks.json is as it was.',
    pi: 'Disconnected, and the file is deleted. Now type /reload in each Pi that is open, or start it again: until then it goes on telling.',
  },
}
const TOLD =
  'Your Pokémon react to tests, commits, pushes and more. For that a Node.js script on this computer is told each shell command and its result, failed edits, each finished reply, subagents and compactions.'
const KEPT =
  "It keeps only what happened, when, in which terminal, failures in a row and, from the result, a commit's short id, in ~/.local/state/pokemon-herdr. The game's save keeps the last 200 of those ids."
const LEFT =
  "The notes in ~/.local/state/pokemon-herdr stay too: delete that folder if you like. The last 200 commit ids stay in the game's save."
const ENTRIES = {
  connect: [
    TOLD,
    KEPT,
    'These entries are added to the file, or renewed where it has them; the rest stays, and no copy is kept. For agents on this computer, inside Herdr. Disconnect before you remove the mod.',
  ],
  disconnect: [`These entries are taken out of the file; the rest stays, and no copy is kept. ${LEFT}`],
}
const NOTES = {
  connect: {
    claude: ENTRIES.connect,
    codex: [
      ...ENTRIES.connect.map(note => note.replace('failed edits, each finished reply, ', '')),
      "Codex runs nothing new until you trust it: it asks at its next start, or in /hooks. Whether a command failed is read from Codex's own log of the session, and a short code made from the folder is kept to find its terminal. Hooks in config.toml are left as they are.",
    ],
    pi: [
      TOLD.replace('each finished reply, ', ''),
      KEPT,
      'This file, a small extension, is put among your Pi extensions, or renewed if it is there. Your other extensions and your settings stay as they are. For Pi on this computer, inside Herdr. Disconnect before you remove the mod.',
      'Only a Pi that you see in a terminal tells: not pi -p, and not the Pi that a subagent runs in, whose work is its own.',
    ],
  },
  disconnect: {
    claude: ENTRIES.disconnect,
    codex: ENTRIES.disconnect,
    pi: [`This file is deleted, as it is shown here. Your other extensions and your settings stay. ${LEFT}`],
  },
}
const MOVES = "Codex may ask you to trust your own hooks again; until then they don't run: type /hooks there."

export const agentPages = (how     )         =>
  AGENTS.map(agent => ({
    id: agent,
    name: NAMES[agent],
    title: `${how === 'connect' ? 'Connect' : 'Disconnect'} ${NAMES[agent]}`,
    verb: how,
    look: async io => {
      const plan = await planFor(io, agent, how)
      return { ...plan, notes: plan.moves ? [MOVES, ...NOTES[how][agent]] : NOTES[how][agent] }
    },
    apply: (io, plan) => apply(io, plan                    ).then(() => DONE[how][agent]),
  }))

let view                     = null

export function openConnect(how                             ) {
  const width = Math.min(640, viewport().width / zoom())
  if (!view) openOverlay({ mod: 'pokemon', kind: 'dialog', modal: true, width, props: { view: 'connect', how } })
}

/** For the e2e tests. */
export const connectKey = (key        ) => view?.press(key)
export const connectState = () =>
  view && {
    openedAt: view.openedAt,
    agent: view.pages[view.page] .id,
    file: view.plan?.file,
    entries: view.plan?.entries,
    notes: view.notes(),
    text: view.text(),
    buttons: view.buttons(),
    at: view.at,
    scrolled: view.scroll.offset().y,
  }

export class ConnectView {
  id        
  pages        
  handle             
  scroll = ScrollHandle.new()
  io                 = null
  openedAt = Date.now()
  page = 0
  // null while it is being made, or carried out.
  plan              = null
  isBusy = true
  // What came of the yes.
  said = ''
  // The button chosen: No, until the person moves on.
  at = 0
  shownAt = Infinity
  yesAt = 0
  isDirty = false
  isShut = false
  beatAt = Date.now()
  // When Herdr may have cut off what is waited for, and how often in a row.
  cutAt = Infinity
  cuts = 0
  // Counts what the person asked for: an answer to anything before that is dropped.
  turn = 0
  waits                                                                   = []

  constructor(id        , pages        , cx              ) {
    this.id = id
    this.pages = pages
    view = this
    this.handle = cx.focus_handle()
    this.handle.focus()
    cx.timer.every(WATCH_MS, cx => {
      if (this.isShut) return
      const now = Date.now()
      if (now - this.openedAt < KEYS_LATE_MS) this.handle.focus()
      if (this.isBusy && now - this.beatAt >= CUT_MS) this.cutAt = now
      this.beatAt = now
      if (this.io && !this.waits.length && now - this.cutAt >= (this.plan ? UNTIL_MS : SETTLE_MS)) this.lookAgain()
      this.waits = this.waits.filter(({ check, end, done }) => {
        const is = check()
        if (is || Date.now() > end) done(is)
        else return true
      })
      if (!this.isDirty) return
      this.isDirty = false
      cx.notify()
    })
  }

  async show(io         ) {
    this.io = io
    this.turn++
    this.cuts = 0
    await this.look(io)
  }

  /** After a cut, never the yes itself: a look tells whether it was carried out, and can't write anything twice. */
  lookAgain() {
    this.cutAt = Infinity
    if (this.cuts++) this.rest({ file: '', entries: '', notes: [], refusal: CUT, isCut: true })
    else void this.look(this.io , this.plan ? [UNDONE] : [])
  }

  async look(io         , first           = []) {
    const { turn } = this
    Object.assign(this, { plan: null, isBusy: true, said: '', isDirty: true })
    const plan = await this.pages[this.page] .look(io).catch(err => ({
      file: '',
      entries: '',
      notes: [],
      refusal: `It didn't work: ${messageOf(err)}`,
    }))
    if (!this.isShut && (this.isBusy || this.plan?.isCut) && turn === this.turn)
      this.rest({ ...plan, notes: [...first, ...plan.notes] })
  }

  /** What it needs didn't start: that alone is left to say. */
  fail(refusal        ) {
    if (this.isShut) return
    this.pages = [this.pages[this.page] ]
    this.rest({ file: '', entries: '', notes: [], refusal })
  }

  rest(plan      , said = '') {
    this.cutAt = Infinity
    Object.assign(this, { plan, said, isBusy: false, at: 0, shownAt: Date.now(), isDirty: true })
    this.scroll.scroll_to_item(0)
    // A click gave them to a button that is gone.
    this.handle.focus()
  }

  notes() {
    return this.plan?.notes ?? []
  }

  text() {
    return this.isBusy ? 'One moment…' : this.said || this.plan?.refusal || ''
  }

  buttons()           {
    if (this.isBusy) return []
    if (!this.text()) return ['No', `Yes, ${this.pages[this.page] .verb}`]
    const on = this.isAtEnd() ? 'Close' : `Next: ${this.pages[this.page + 1] .name}`
    return this.plan?.isCut ? ['Try again', on] : [on]
  }

  isAtEnd() {
    return this.page + 1 === this.pages.length || (this.said !== '' && this.pages[this.page] .isLast === true)
  }

  choose(i        ) {
    if (this.isBusy || Math.abs(Date.now() - this.shownAt) < REST_MS) return
    if (i === 1 && !this.text()) return void this.yes(this.plan )
    if (i === 0 && this.plan?.isCut) return void this.show(this.io )
    // Drawn once more before it is gone, the last page stays the page.
    if (this.isAtEnd()) return closeOverlay(this.id)
    this.page++
    void this.show(this.io )
  }

  async yes(plan      ) {
    const turn = ++this.turn
    Object.assign(this, { isBusy: true, isDirty: true, yesAt: Date.now(), cuts: 0 })
    const until        = check => new Promise(done => this.waits.push({ check, end: Date.now() + UNTIL_MS, done }))
    const said = await this.pages[this.page] .apply(this.io , plan, until).catch(
      err => `It didn't work: ${messageOf(err)}`,
    )
    if (!this.isShut && turn === this.turn) this.rest(plan, said)
  }

  /** What scrolls: the entries, or, where the words leave no room for three rows of them, `isAll`, those over them too. */
  rows()                                     {
    const text = this.text()
    // What came of a yes names its own file: it may be a copy.
    const words = [this.said ? '' : this.plan?.file, ...(text ? [text] : this.notes())].filter(Boolean)            
    const parts = text ? [] : [this.plan?.entries ?? '']
    const rows = parts.flatMap(part => rowsOf(part, fitting(COLUMNS)))
    const tall = words.reduce((n, part) => n + rowsOf(part, fitting(NOTE.letters)).length * NOTE.line + NOTE.gap, 0)
    const isAll = tall + Math.min(3, rows.length) * LINE > tallest() - AROUND
    return { isAll, rows: isAll ? rowsOf([...words, ...parts].join('\n\n'), fitting(COLUMNS)) : rows }
  }

  /** Answers whether the key is the dialog's own. */
  press(key        )          {
    const count = this.buttons().length
    // Closed while a yes is carried out, it could neither put a file back nor say what came of it.
    if (key === 'escape') {
      if (!this.isBusy || !this.plan || Date.now() - this.yesAt >= STUCK_MS) closeOverlay(this.id)
    } else if (key === 'enter' || key === 'space') this.choose(this.at)
    else if (key === 'tab' || key === 'left' || key === 'right') this.at = count ? (this.at + 1) % count : 0
    else if (key === 'up' || key === 'down') {
      scrollRows(this.scroll, key === 'up' ? -1 : 1, 3, this.rows().rows.length, LINE)
    } else return false
    this.isDirty = true
    return true
  }

  close() {
    if (this.isShut) return
    this.isShut = true
    if (view === this) view = null
    this.handle.release()
    this.scroll.release()
    const at = focusOf(focused())
    if (at) run('pane.focus', at)
  }

  render()          {
    const t = theme()
    const { plan } = this
    const text = this.text()
    const { isAll, rows } = this.rows()
    const file = this.said ? '' : (plan?.file ?? '')
    const font = fontFamily()
    const { title } = this.pages[this.page] 
    const button = (label        , i        ) =>
      Button.new(`choice-${i}`)
        .accessibility_label(label)
        .flex_none()
        .px(14)
        .py(6)
        .rounded(6)
        .border(1)
        .border_color(i === this.at ? t.accent  : t.input )
        .bg(i === this.at ? t.selected  : t.raised )
        .cursor_pointer()
        .hover(s => s.bg(t.hover ))
        .on_click(() => this.choose(i))
        .child(label)
    return v_flex()
      .id('connect')
      .role('dialog')
      .accessibility_label([title, file, text].filter(Boolean).join('. '))
      .track_focus(this.handle)
      .on_key_down((e          , cx) => {
        if (e.is_held && (e.key === 'enter' || e.key === 'space')) return cx.stop_propagation()
        if (this.press(e.key)) cx.stop_propagation()
      })
      .w_full()
      .max_h(tallest())
      .p(18)
      .gap(12)
      .bg(t.popover )
      .text_size(13)
      .text_color(t.foreground )
      .child(
        h_flex()
          .gap(12)
          .child(div().flex_1().text_size(15).child(title))
          .when(this.pages.length > 1 && !(this.said && this.isAtEnd()), el =>
            el.child(
              div()
                .flex_none()
                .text_color(t.muted )
                .child(`${this.page + 1} of ${this.pages.length}`),
            ),
          ),
      )
      .when(Boolean(file) && !isAll, el => el.child(div().font_family(font).child(file)))
      .when(!text && !isAll, el =>
        el.children(this.notes().map(note => div().text_color(t.muted ).line_height(`${NOTE.line}px`).child(note))),
      )
      .when(isAll || (!text && plan !== null), el =>
        el.child(
          // Non-breaking, or the indent is lost.
          scroller(
            'entries',
            this.scroll,
            LINE,
            rows.map(row => row.replace(/^ +/, s => '\u00a0'.repeat(s.length))),
          )
            .accessibility_label(rows.join('\n'))
            .p(10)
            .rounded(6)
            .border(1)
            .border_color(t.input )
            .bg(t.surface )
            .font_family(font)
            .text_size(11.5)
            .line_height(`${LINE}px`),
        ),
      )
      .when(text !== '' && !isAll, el =>
        el.child(div().id('said').role('status').accessibility_label(text).child(text)),
      )
      .child(h_flex().gap(8).justify_end().children(this.buttons().map(button)))
      .child(
        div()
          .text_size(11.5)
          .text_color(t.muted )
          .child(`${text ? '' : '← → choose   '}${text && !isAll ? '' : '↑ ↓ scroll   '}Enter presses   Esc closes`),
      )
  }
}
