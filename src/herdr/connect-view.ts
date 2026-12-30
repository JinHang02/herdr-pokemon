// The dialog that asks before the mod changes a file of the person's, or whose party is played: a page each, with what
// goes in or out and a yes of its own. Here the pages of the agents; install.ts has the layout's, shared.ts the party's.
import { h_flex, ScrollHandle, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
import type { AsyncContext, Element, FocusHandle, KeyEvent } from 'gpui-kit'
import { closeOverlay, focused, openOverlay, run } from 'herdr'

import { fitting, rowsOf, scroller, scrollRows, tallest } from './box'
import { fontFamily, theme, viewport, zoom } from './cells'
import { apply, NAMES, planFor } from './connect'
import type { Agent, How, Plan as AgentPlan } from './connect'
import { COLUMNS, focusOf } from './grid'
import { messageOf } from './host'
import type { Outside } from './host'
import { font, icon, paletteFor, ring } from './kit'
import type { Fill, IconName } from './kit'
import type { Wish } from './shared'
import { takeKeys } from './shell'

const AGENTS: Agent[] = ['claude', 'codex', 'pi']
// A tile each.
type Fact = { icon: IconName; title: string; text: string }
/** `why`: under the title. `last`: what to remember, beside the buttons. */
type Plan = {
  file: string
  entries: string
  notes: string[]
  why?: string
  facts?: Fact[]
  last?: string
  refusal?: string
  isCut?: true
}
/** One line of what scrolls, all of them of one height. `tile`: which part of a tile it is; `fact`: the one it begins. */
type Row = { text: string; tile?: 'top' | 'in' | 'end'; fact?: Fact; isCode?: true }
// What a page waits for, for some seconds at most: answers whether it came.
type Until = (check: () => boolean) => Promise<boolean>
export type Page = {
  id: string
  name: string
  title: string
  verb: string
  /** Its yes takes something away. */
  isBad?: boolean
  /** After its yes no other page follows. */
  isLast?: true
  /** What a yes would do. Writes nothing, so it may be asked again at any time. */
  look(io: Outside): Promise<Plan>
  /** The yes: answers what came of it, or throws, in words for the person. */
  apply(io: Outside, plan: Plan, until: Until): Promise<string>
}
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
// How wide the dialog is where there is room, and what of that goes to its edges.
const WIDE = 720
const EDGE = 20
// A tile's words: so high is a line, so wide a letter. `pad`: round them. `head`: its title.
const TILE = { line: 18, letter: 6.2, pad: 12, head: 24, gap: 10 }
// What of the dialog goes to all but the words and the entries.
const AROUND = 181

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
const HOME = '~/.local/state/pokemon-herdr'
const READS = {
  claude: 'Each shell command and its result, failed edits, each finished reply, subagents and compactions.',
  codex:
    "Each shell command and its result, subagents and compactions. Whether a command failed is read from Codex's own log of the session.",
  pi: 'Each shell command and its result, failed edits, subagents and compactions.',
}
const KEEPS = `Only what happened, when, in which terminal, failures in a row and, from the result, a commit's short id, in ${HOME}. The game's save keeps the last 200 of those ids, the time of the first note, how far the notes are read, and for some minutes when and where subagents' tests passed and notes of an agent Herdr doesn't show yet.`
const PI_STAYS = 'Your other extensions and your settings stay as they are.'
const factsOf = (agent: Agent, how: How): Fact[] =>
  how === 'connect'
    ? [
        { icon: 'eye', title: 'Reads', text: `${READS[agent]} A Node.js script on this computer is told of them.` },
        {
          icon: 'box',
          title: 'Keeps',
          text: KEEPS + (agent === 'codex' ? ' A short code made from the folder is kept to find its terminal.' : ''),
        },
        {
          icon: 'pen',
          title: 'Changes',
          text:
            agent === 'pi'
              ? `Puts this file, a small extension, among your Pi extensions, or renews it. ${PI_STAYS} Only for Pi on this computer, inside Herdr.`
              : 'Adds the entries below to this file, or renews them. The rest stays, and no copy is kept. Only for agents on this computer, inside Herdr.',
        },
      ]
    : [
        {
          icon: 'x',
          title: 'Removes',
          text:
            agent === 'pi'
              ? `This file is deleted, as it is shown here. ${PI_STAYS}`
              : 'Takes the entries below out of this file. The rest stays, and no copy is kept.',
        },
        {
          icon: 'box',
          title: 'Stays',
          text: `The notes in ${HOME}: delete that folder if you like. The last 200 commit ids stay in the game's save, with the time of the first note and how far they were read.`,
        },
      ]
const NOTES: Record<How, { [agent in Agent]?: string }> = {
  connect: {
    codex:
      'Codex runs nothing new until you trust it: it asks at its next start, or in /hooks. Hooks in config.toml are left as they are.',
    pi: 'Only a Pi that you see in a terminal tells: not pi -p, and not the Pi that a subagent runs in, whose work is its own.',
  },
  disconnect: {},
}
const MOVES = "Codex may ask you to trust your own hooks again; until then they don't run: type /hooks there."

// What goes wrong otherwise is said over the tiles.
const isFirst = (note: string) => note === UNDONE || note === MOVES

export const agentPages = (how: How): Page[] =>
  AGENTS.map(agent => ({
    id: agent,
    name: NAMES[agent],
    title: `${how === 'connect' ? 'Connect' : 'Disconnect'} ${NAMES[agent]}`,
    verb: how,
    isBad: how === 'disconnect',
    look: async io => {
      const plan = await planFor(io, agent, how)
      return {
        ...plan,
        notes: [plan.moves && MOVES, NOTES[how][agent]].filter(note => typeof note === 'string'),
        facts: factsOf(agent, how),
        ...(how === 'connect' && {
          why: 'So your Pokémon react to tests, commits, pushes and more.',
          last: 'Disconnect before you remove the mod.',
        }),
      }
    },
    apply: (io, plan) => apply(io, plan as Plan & AgentPlan).then(() => DONE[how][agent]),
  }))

const widthNow = () => Math.min(WIDE, viewport().width / zoom())

const tileWidth = (count: number) => (widthNow() - 2 * EDGE + TILE.gap) / Math.max(1, count) - TILE.gap

let view: ConnectView | null = null

export function openConnect(how: How | 'remove' | Wish['do']) {
  if (!view)
    openOverlay({ mod: 'pokemon', kind: 'dialog', modal: true, width: widthNow(), props: { view: 'connect', how } })
}

/** For the e2e tests. */
export const connectKey = (key: string) => view?.press(key)
export const connectState = () =>
  view && {
    openedAt: view.openedAt,
    agent: view.pages[view.page]!.id,
    file: view.plan?.file,
    entries: view.plan?.entries,
    notes: view.notes(),
    text: view.text(),
    buttons: view.buttons(),
    at: view.at,
    scrolled: view.scroll.offset().y,
  }

export class ConnectView {
  id: string
  pages: Page[]
  handle: FocusHandle
  scroll = ScrollHandle.new()
  io: Outside | null = null
  openedAt = Date.now()
  page = 0
  // null while it is being made, or carried out.
  plan: Plan | null = null
  isBusy = true
  // What came of the yes, and whether it was carried out.
  said = ''
  isDone = false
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
  waits: { check: () => boolean; from: number; done(is: boolean): void }[] = []

  constructor(id: string, pages: Page[], cx: AsyncContext) {
    this.id = id
    this.pages = pages
    view = this
    this.handle = cx.focus_handle()
    this.handle.focus()
    cx.timer.every(WATCH_MS, cx => {
      if (this.isShut) return
      const now = Date.now()
      if (Math.abs(now - this.openedAt) < KEYS_LATE_MS) this.handle.focus()
      if (this.isBusy && now - this.beatAt >= CUT_MS) this.cutAt = now
      this.beatAt = now
      if (this.io && !this.waits.length && now - this.cutAt >= (this.plan ? UNTIL_MS : SETTLE_MS)) this.lookAgain()
      this.waits = this.waits.filter(({ check, from, done }) => {
        const is = check()
        if (is || Math.abs(Date.now() - from) > UNTIL_MS) done(is)
        else return true
      })
      if (!this.isDirty) return
      this.isDirty = false
      cx.notify()
    })
  }

  async show(io: Outside) {
    this.io = io
    this.turn++
    this.cuts = 0
    await this.look(io)
  }

  /** After a cut, never the yes itself: a look tells whether it was carried out, and can't write anything twice. */
  lookAgain() {
    this.cutAt = Infinity
    if (this.cuts++) this.rest({ file: '', entries: '', notes: [], refusal: CUT, isCut: true })
    else void this.look(this.io!, this.plan ? [UNDONE] : [])
  }

  async look(io: Outside, first: string[] = []) {
    const { turn } = this
    Object.assign(this, { plan: null, isBusy: true, said: '', isDirty: true })
    const plan = await this.pages[this.page]!.look(io).catch(err => ({
      file: '',
      entries: '',
      notes: [],
      refusal: `It didn't work: ${messageOf(err)}`,
    }))
    if (!this.isShut && (this.isBusy || this.plan?.isCut) && turn === this.turn)
      this.rest({ ...plan, notes: [...first, ...plan.notes] })
  }

  /** What it needs didn't start: that alone is left to say. */
  fail(refusal: string) {
    if (this.isShut) return
    this.pages = [this.pages[this.page]!]
    this.rest({ file: '', entries: '', notes: [], refusal })
  }

  rest(plan: Plan, said = '') {
    this.cutAt = Infinity
    Object.assign(this, { plan, said, isDone: false, isBusy: false, at: 0, shownAt: Date.now(), isDirty: true })
    this.scroll.scroll_to_item(0)
    // A click gave them to a button that is gone.
    this.handle.focus()
  }

  /** All that is said before a yes, the tiles too. */
  notes(): string[] {
    const { notes = [], why, facts = [], last } = this.plan ?? {}
    return [...notes, why, ...facts.map(({ title, text }) => `${title}: ${text}`), last].filter(
      note => note !== undefined,
    )
  }

  text() {
    return this.isBusy ? 'One moment…' : this.said || this.plan?.refusal || ''
  }

  buttons(): string[] {
    if (this.isBusy) return []
    if (!this.text()) return ['No', `Yes, ${this.pages[this.page]!.verb}`]
    const on = this.isAtEnd() ? 'Close' : `Next: ${this.pages[this.page + 1]!.name}`
    return this.plan?.isCut ? ['Try again', on] : [on]
  }

  isAtEnd() {
    return this.page + 1 === this.pages.length || (this.said !== '' && this.pages[this.page]!.isLast === true)
  }

  choose(i: number) {
    if (this.isBusy || Math.abs(Date.now() - this.shownAt) < REST_MS) return
    if (i === 1 && !this.text()) return void this.yes(this.plan!)
    if (i === 0 && this.plan?.isCut) return void this.show(this.io!)
    // Drawn once more before it is gone, the last page stays the page.
    if (this.isAtEnd()) return closeOverlay(this.id)
    this.page++
    void this.show(this.io!)
  }

  async yes(plan: Plan) {
    const turn = ++this.turn
    Object.assign(this, { isBusy: true, isDirty: true, yesAt: Date.now(), cuts: 0 })
    const until: Until = check => new Promise(done => this.waits.push({ check, from: Date.now(), done }))
    let isDone = true
    const said = await this.pages[this.page]!.apply(this.io!, plan, until).catch(
      err => ((isDone = false), `It didn't work: ${messageOf(err)}`),
    )
    if (this.isShut || turn !== this.turn) return
    this.rest(plan, said)
    this.isDone = isDone
  }

  /** What scrolls: the entries, or, where the words leave no room for three rows of them, `isAll`, the tiles over them too. */
  rows(): { isAll: boolean; rows: Row[] } {
    const text = this.text()
    // What came of a yes names its own file: it may be a copy.
    const file = this.said ? '' : (this.plan?.file ?? '')
    const { why = '', facts = [], notes = [], last = '' } = (!text && this.plan) || {}
    const columns = fitting(COLUMNS)
    const code = (part: string): Row[] => rowsOf(part, columns).map(text => ({ text, isCode: true }))
    const rows = text ? [] : code(this.plan?.entries ?? '')
    const letters = Math.floor((tileWidth(facts.length) - 2 * TILE.pad) / TILE.letter)
    const tiles = facts.map(({ text }) => rowsOf(text, letters).length * TILE.line + TILE.head + 2 * TILE.pad)
    const high = (part: string, line: number, more: number) =>
      part ? rowsOf(part, fitting(NOTE.letters)).length * line + more : 0
    const tall =
      high(file, TILE.line, 2) +
      high(why, TILE.line, 2) +
      high(text, NOTE.line, NOTE.gap) +
      notes.reduce((n, note) => n + high(note, TILE.line, 2 * TILE.pad + NOTE.gap), 0) +
      (facts.length && Math.max(...tiles) + NOTE.gap)
    const isAll = tall + Math.min(3, rows.length) * LINE > tallest() - AROUND
    if (!isAll) return { isAll, rows }
    // One under another, as wide as the dialog. Letters are counted wide here: a line that broke would be higher.
    const across = Math.floor((widthNow() - 4 * TILE.pad) / (TILE.letter + 1))
    const words = (part: string): Row[] => (part ? rowsOf(part, across).map(text => ({ text })) : [])
    const inTile = (rows: Row[]): Row[] => [
      { text: '', tile: 'top' },
      ...rows.map(row => ({ ...row, tile: 'in' as const })),
      { text: '', tile: 'end' },
      { text: '' },
    ]
    const tilesOf = (of: string[]) => of.flatMap(note => inTile(words(note)))
    return {
      isAll,
      rows: [
        ...words(why),
        ...(file ? code(file) : []),
        { text: '' },
        ...tilesOf([text, ...notes.filter(isFirst)].filter(Boolean)),
        ...facts.flatMap(fact => inTile([{ text: fact.title, fact }, ...words(fact.text)])),
        ...tilesOf(notes.filter(note => !isFirst(note))),
        ...(last ? [...words(last), { text: '' }] : []),
        ...(rows.length ? inTile(rows) : []),
      ],
    }
  }

  /** Answers whether the key is the dialog's own. */
  press(key: string): boolean {
    const count = this.buttons().length
    // Closed while a yes is carried out, it could neither put a file back nor say what came of it.
    if (key === 'escape') {
      if (!this.isBusy || !this.plan || Math.abs(Date.now() - this.yesAt) >= STUCK_MS) closeOverlay(this.id)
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
    const at = !takeKeys() && focusOf(focused())
    if (at) run('pane.focus', at)
  }

  render(): Element {
    const p = paletteFor(theme().background!)
    const { plan } = this
    const text = this.text()
    const { isAll, rows } = this.rows()
    const file = this.said ? '' : (plan?.file ?? '')
    const { title, isBad } = this.pages[this.page]!
    const isTold = !text && !isAll
    const { notes = [], why, facts = [], last } = plan ?? {}
    const muted = (words: string) => div().text_size(13).line_height(`${TILE.line}px`).text_color(p.muted).child(words)
    const box = () => v_flex().flex_none().p(TILE.pad).rounded(14).bg(p.ground).line_height(`${TILE.line}px`)
    const several = (of: string[]) =>
      box()
        .gap(6)
        .children(of.map(note => div().child(note)))
    const fact = ({ icon: sign, title, text }: Fact) =>
      box()
        .id(`fact-${title}`)
        .role('group')
        .accessibility_label(`${title}: ${text}`)
        .flex_1()
        .min_w(0)
        .child(
          h_flex()
            .h(TILE.head)
            .gap(7)
            .text_size(15)
            .font_bold()
            .child(icon(sign, 17, p.ink))
            .child(title),
        )
        .child(div().child(text))
    const [first, rest] = [notes.filter(isFirst), notes.filter(note => !isFirst(note))]
    const row = ({ text, tile, fact, isCode }: Row) =>
      h_flex()
        .min_h(LINE)
        .gap(7)
        .when(tile !== undefined, el => el.px(TILE.pad).bg(p.ground))
        .when(tile === 'top', el => el.rounded_t(14))
        .when(tile === 'end', el => el.rounded_b(14))
        .when(isCode === true, el => el.font_family(fontFamily()).text_size(11.5))
        .when(fact !== undefined, el =>
          el
            .id(`fact-${text}`)
            .text_size(15)
            .font_bold()
            .child(icon(fact!.icon, 15, p.ink)),
        )
        // Non-breaking, or the indent is lost.
        .child(text.replace(/^ +/, s => '\u00a0'.repeat(s.length)))
    const isAsking = !this.isBusy && !text
    const button = (label: string, i: number) => {
      const plain: Fill = { fill: p.ink, hover: p.ink, press: p.ink, ink: p.ground }
      const { fill, hover, ink } = !isAsking || i === 0 ? plain : isBad ? p.bad : p.family.box
      return h_flex()
        .id(`choice-${i}`)
        .role('button')
        .accessibility_label(label)
        .relative()
        .flex_none()
        .h(36)
        .px(16)
        .items_center()
        .rounded(13)
        .bg(fill)
        .text_color(ink)
        .text_size(14)
        .font_bold()
        .whitespace_nowrap()
        .cursor_pointer()
        .hover(s => s.bg(hover))
        .on_click(() => this.choose(i))
        .child(label)
        .when(i === this.at, el => el.aria_active_descendant().child(ring(13, p.ink)))
    }
    return (
      v_flex()
        .id('connect')
        .role('dialog')
        .accessibility_label([title, file, text].filter(Boolean).join('. '))
        .track_focus(this.handle)
        .on_key_down((e: KeyEvent, cx) => {
          if (e.is_held && (e.key === 'enter' || e.key === 'space')) return cx.stop_propagation()
          if (this.press(e.key)) cx.stop_propagation()
        })
        .w_full()
        .max_h(tallest())
        .p(isAll ? 12 : EDGE)
        .gap(isAll ? 8 : 12)
        // As Herdr rounds the dialog, or its corners stand out of it.
        .rounded(8)
        .bg(p.card)
        .font_family(font())
        .text_size(13)
        .text_color(p.ink)
        .child(
          v_flex()
            .flex_none()
            .gap(2)
            .child(
              h_flex()
                .gap(12)
                .child(div().flex_1().min_w(0).text_size(22).line_height('28px').font_bold().child(title))
                .when(this.pages.length > 1 && !(this.said && this.isAtEnd()), el =>
                  el.child(muted(`${this.page + 1} of ${this.pages.length}`).flex_none()),
                ),
            )
            .when(isTold && why !== undefined, el => el.child(muted(why!)))
            .when(Boolean(file) && !isAll, el => el.child(muted(file).font_family(fontFamily()))),
        )
        .when(isTold && first.length > 0, el => el.child(several(first)))
        .when(isTold && facts.length > 0, el =>
          el.child(h_flex().flex_none().items_stretch().gap(TILE.gap).children(facts.map(fact))),
        )
        .when(isTold && rest.length > 0, el => el.child(several(rest)))
        .when(isAll || (!text && plan !== null), el =>
          el.child(
            scroller('entries', this.scroll, LINE, rows.map(row))
              .accessibility_label(rows.map(({ text }) => text).join('\n'))
              .when(!isAll, el => el.p(10).rounded(14).bg(p.ground))
              .line_height(`${LINE}px`),
          ),
        )
        .when(text !== '' && !isAll, el =>
          el.child(
            h_flex()
              .id('said')
              .role('status')
              .accessibility_label(text)
              .gap(12)
              .text_size(15)
              .line_height(`${NOTE.line}px`)
              .when(this.isDone, el => el.child(icon('ok', 30, p.good)))
              .child(div().flex_1().min_w(0).child(text)),
          ),
        )
        .child(
          h_flex()
            .flex_none()
            .gap(14)
            .items_center()
            .child(
              div()
                .flex_1()
                .min_w(0)
                .when(isTold && last !== undefined, el => el.child(muted(last!))),
            )
            .children(this.buttons().map(button)),
        )
        .child(
          div()
            .flex_none()
            .text_size(12)
            .text_color(p.muted)
            .child(`${text ? '' : '← → choose   '}${text && !isAll ? '' : '↑ ↓ scroll   '}Enter presses   Esc closes`),
        )
    )
  }
}
