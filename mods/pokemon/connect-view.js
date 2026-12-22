// The dialog that connects the agents to the mod, or takes that back: one after the other, each with its file, the
// entries and a yes of its own.
import { Button, h_flex, ScrollHandle, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                                                            
import { closeOverlay, focused, openOverlay, run, settings, theme } from 'herdr'

import { MOST, scrollRows } from './box.js'
import { viewport, zoom } from './cells.js'
import { apply, NAMES, planFor } from './connect.js'
                                                 
import { focusOf } from './grid.js'
                                     

const AGENTS          = ['claude', 'codex']
const WATCH_MS = 50
// As for the command box: the keys come late, and the Enter or click that led here may not be over.
const KEYS_LATE_MS = 600
const REST_MS = 600
const LINE = 17
// A row each, for the keys to scroll by: no line wraps by itself.
const COLUMNS = 80
// What of the window goes to all but the entries.
const AROUND = 325

const DONE = {
  connect: {
    claude: 'Connected. Claude Code picks it up by itself; a session that does not, once it is started again.',
    codex: 'Connected. Codex runs a new hook only once you trust it: start Codex again, type /hooks there and trust these.',
  },
  disconnect: { claude: 'Disconnected. The rest of the file is as it was.', codex: 'Disconnected. The rest of the file is as it was.' },
}
const NOTES = {
  connect: [
    'Your Pokémon then react to tests, commits, pushes and more. Only what happened is noted, in ~/.local/state/pokemon-herdr: never a command, its output, a path or a prompt.',
    'For agents on this Mac only, inside Herdr. These entries are added to the file; the rest of it stays, and no copy is kept. "Disconnect agents" takes them out again: do that before you remove the mod.',
  ],
  disconnect: ['These entries are taken out of the file. The rest of it stays, and no copy is kept.'],
}

let view                     = null

export function openConnect(how     ) {
  if (!view) openOverlay({ mod: 'pokemon', kind: 'dialog', width: 640, props: { view: 'connect', how } })
}

/** For the e2e tests. */
export const connectKey = (key        ) => view?.press(key)
export const connectState = () =>
  view && { agent: AGENTS[view.page], file: view.plan?.file, entries: view.plan?.entries, text: view.text(), buttons: view.buttons(), at: view.at, scrolled: view.scroll.offset().y }

export class ConnectView {
  id        
  how     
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
  isDirty = false
  isShut = false

  constructor(id        , how     , cx              ) {
    this.id = id
    this.how = how
    view = this
    this.handle = cx.focus_handle()
    this.handle.focus()
    cx.timer.every(WATCH_MS, cx => {
      if (this.isShut) return
      if (Date.now() - this.openedAt < KEYS_LATE_MS) this.handle.focus()
      if (!this.isDirty) return
      this.isDirty = false
      cx.notify()
    })
  }

  async show(io         ) {
    this.io = io
    Object.assign(this, { plan: null, isBusy: true, said: '', isDirty: true })
    this.rest(await planFor(io, AGENTS[this.page] , this.how))
  }

  rest(plan      , said = '') {
    Object.assign(this, { plan, said, isBusy: false, at: 0, shownAt: Date.now(), isDirty: true })
  }

  text() {
    return this.isBusy ? 'One moment…' : this.said || this.plan?.refusal || ''
  }

  buttons()           {
    if (this.isBusy) return []
    if (!this.text()) return ['No', `Yes, ${this.how}`]
    return [this.page + 1 < AGENTS.length ? `Next: ${NAMES[AGENTS[this.page + 1] ]}` : 'Close']
  }

  choose(i        ) {
    if (this.isBusy || Date.now() - this.shownAt < REST_MS) return
    if (i === 1) return void this.yes(this.plan )
    if (++this.page < AGENTS.length) void this.show(this.io )
    else closeOverlay(this.id)
  }

  async yes(plan      ) {
    Object.assign(this, { isBusy: true, isDirty: true })
    const said = await apply(this.io , plan).then(
      () => DONE[plan.how][plan.agent],
      err => `It didn't work: ${err instanceof Error ? err.message : err}`,
    )
    this.rest(plan, said)
  }

  rows() {
    return this.plan?.entries.split('\n').flatMap(line => line.match(new RegExp(`.{1,${COLUMNS}}`, 'g')) ) ?? []
  }

  /** How tall the entries can be, with the buttons still in sight. */
  room() {
    return Math.max(LINE * 3, (viewport().height / zoom()) * MOST - AROUND)
  }

  /** Answers whether the key is the dialog's own. */
  press(key        )          {
    const count = this.buttons().length
    if (key === 'escape') closeOverlay(this.id)
    else if (key === 'enter' || key === 'space') this.choose(this.at)
    else if (key === 'tab' || key === 'left' || key === 'right') this.at = count ? (this.at + 1) % count : 0
    else if (key === 'up' || key === 'down') {
      scrollRows(this.scroll, key === 'up' ? -1 : 1, 3, this.rows().length, LINE)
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
    const font = String(settings().font_family)
    const title = `${this.how === 'connect' ? 'Connect' : 'Disconnect'} ${NAMES[AGENTS[this.page] ]}`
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
      .accessibility_label([title, plan?.file, text].filter(Boolean).join('. '))
      .track_focus(this.handle)
      .on_key_down((e          , cx) => {
        if (e.is_held && (e.key === 'enter' || e.key === 'space')) return cx.stop_propagation()
        if (this.press(e.key)) cx.stop_propagation()
      })
      .w_full()
      .p(18)
      .gap(12)
      .bg(t.popover )
      .text_size(13)
      .text_color(t.foreground )
      .child(
        h_flex()
          .gap(12)
          .child(div().flex_1().text_size(15).child(title))
          .child(div().flex_none().text_color(t.muted ).child(`${this.page + 1} of ${AGENTS.length}`)),
      )
      .when(plan !== null, el => el.child(div().font_family(font).child(plan .file)))
      .when(!text && plan !== null, el =>
        el
          .child(
            v_flex()
              .id('entries')
              .accessibility_label(plan .entries)
              .p(10)
              .rounded(6)
              .border(1)
              .border_color(t.input )
              .bg(t.background )
              .max_h(this.room())
              .min_h(0)
              .overflow_y_scroll()
              .track_scroll(this.scroll)
              .font_family(font)
              .text_size(11.5)
              .line_height(`${LINE}px`)
              // Non-breaking, or the indent is lost.
              .children(this.rows().map(line => div().flex_none().min_h(LINE).child(line.replace(/^ +/, s => '\u00a0'.repeat(s.length))))),
          )
          .children(NOTES[this.how].map(note => div().text_color(t.muted ).child(note))),
      )
      .when(text !== '', el => el.child(div().id('said').role('status').accessibility_label(text).child(text)))
      .child(h_flex().gap(8).justify_end().children(this.buttons().map(button)))
      .child(div().text_size(11.5).text_color(t.muted ).child(`${text ? '' : '← → choose   ↑ ↓ scroll   '}Enter presses   Esc closes`))
  }
}
