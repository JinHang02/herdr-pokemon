// What a window (Pokédex, PC Box, Mart, Region) is made of, and all that the four share but for the drawing: where the
// person is and was, what is on its way, undo, and what changed by itself. Nothing here needs Herdr.
import type { Context, Element, FocusHandle, MouseButtonEvent, Point } from 'gpui-kit'
import type { InputState } from 'gpui-base'

import type { Act, Answer, Desk, EvoStep, Mon } from '../game/desk'
import type { RegionId } from '../game/travel-regions'
import type { Trouble } from './game'

export const NAMES = { dex: 'Pokédex', box: 'PC Box', mart: 'Mart', region: 'Region' } as const
export type Name = keyof typeof NAMES

// ── What a view is ──

// Where a link leads. `at`: what is chosen there.
export type Goal =
  // `at`: a national number. `isUnseen`: only what is left to see.
  | { to: 'dex'; at?: string; region?: RegionId; isUnseen?: true }
  // `species`: only those of one kind.
  | { to: 'box'; at?: string; species?: string }
  // An item's id, a ticket's too.
  | { to: 'mart'; at?: string }
  | { to: 'region'; at?: RegionId }

// Every view's state has these; plain data, as going back copies it. `at`: the key of what is chosen, '' for nobody.
// `q`: what is searched for. `ask`: which question is open.
export type Place = { at: string; q: string; ask?: string }
// What the list shows. A key is a Pokémon's id, a national number, an item's id or a region's. No count in a title: by it
// a group is known again.
export type Group = { title?: string; keys: string[] }
export type Question = { title: string; text: string; keep: string; yes: string; isBad?: true; act: Act }
// Something to press, the same on a button and in the menu of a right click. `off`: why it can't be pressed.
export type Choice<S> = { label: string; off?: string; isBad?: true } & (
  { act: Act } | { go: Goal } | { set: Partial<S> }
)

/**
 * One of the four windows. All but `cell` and `draw` are plain functions of the state and the desk, to be tested without
 * Herdr; none of them changes what it is given.
 */
export type View<S extends Place, N extends Name = Name> = {
  /** The place the first time. */
  start(desk: Desk): S
  /** The place a link leads to. The person's own search and filters come back by themselves later. */
  arrive(s: S, goal: Extract<Goal, { to: N }>, desk: Desk): S
  /** What the list shows, searched, filtered and sorted. */
  list(s: S, desk: Desk): Group[]
  /** What to call it; null once there is no such one any more, and then nobody is chosen. */
  nameOf(key: string, desk: Desk): string | null
  /** Another one is chosen; without it only `at` changes. */
  choose?(s: S, key: string): S
  /** What `s.ask` asks. Null: it can't be asked any more, and it closes. */
  question?(s: S, desk: Desk): Question | null
  /** Escape: the state without its topmost layer (an open choice, a name being typed), or null when it has none. */
  escape?(s: S): S | null
  /** Without what is only for the moment, for coming back to. `ask` goes by itself. */
  leave?(s: S): S
  /** A right click's menu: the actions of the buttons, in the same words. */
  menu?(s: S, desk: Desk): Choice<S>[]
  /** Enter or a double click on what is chosen. */
  enter?(hands: Hands<S>): void
  /** The left button went down on a cell, which is chosen by now: where a drag can start. */
  press?(key: string, e: MouseButtonEvent, hands: Hands<S>, cx: Context): void
  /** How the list is laid out: `row` is a row's height with its gap, in points. */
  grid(size: Size): { columns: number; row: number }
  /** One cell, as large as its place. No `on_click`, `on_mouse_down` or `on_hover` in it: Herdr throws. */
  cell?(key: string, hands: Hands<S>): Element
  /** All right of the rail. */
  draw(hands: Hands<S>): Element
}

export type Size = { width: number; height: number }
/**
 * A choice as a button shows it. `off`: why it can't be pressed, to be said beside it. `isBusy`: only for the moment,
 * while a change is on its way, which needs no words: the label of the one pressed says it.
 */
export type Deal = { label: string; off: string | null; isBad: boolean; isBusy: boolean; press(): void }
/** What a view gets to draw with and to act by. */
export type Hands<S extends Place> = {
  desk: Desk
  s: S
  /** The whole window's, in points. */
  size: Size
  /** Why nothing can be changed now, in words; null when it can. */
  off: string | null
  /** Changes the place. */
  set(next: Partial<S>): void
  /** Asks the game: one at a time, a second press within half a second is none. */
  act(act: Act): void
  /** A link, with a way back. */
  go(goal: Goal): void
  deal(choice: Choice<S>): Deal
  /** Came by a link, whose filter shows; `unlink` brings back the person's own. */
  isLinked: boolean
  unlink(): void
  /** A species' family. Asked for once, and drawn again when it is there. */
  family(number: number): EvoStep[] | 'looking' | 'failed'

  // From here on only while drawing or in an event, in Herdr.

  /** The list, its cells drawn by `cell`: fills what it is put in. */
  list(): Element
  /**
   * The one fixed line that says what will happen, what happened, and has Undo.
   * @param rest what it says otherwise.
   * @param preview what a press would do, while one is pointed at.
   */
  line(rest: string, preview?: string): Element
  /** The text field of `s[key]`. What is typed anywhere goes to the one of `q`. */
  field(key: keyof S & string, placeholder: string): InputState
  /** To name an element (`track_focus`) and to move the keyboard onto it (`focus()`). */
  handle(name: string): FocusHandle
  /** Whose cell is there, in the app window's pixels: for a drag. */
  hit(position: Point): string | null
}

// ── The list ──

export type Row = { title: string } | { keys: string[] }
export const TITLE_ROW = 36
export const rowsOf = (groups: Group[], columns: number): Row[] =>
  groups.flatMap(({ title, keys }) => [
    ...(title ? [{ title }] : []),
    ...Array.from({ length: Math.ceil(keys.length / columns) }, (_, i) => ({
      keys: keys.slice(i * columns, (i + 1) * columns),
    })),
  ])
export const rowOf = (rows: Row[], key: string) => (key ? rows.findIndex(r => 'keys' in r && r.keys.includes(key)) : -1)
const keysOf = (groups: Group[]) => groups.flatMap(g => g.keys)

/**
 * The list after something changed by itself, with nobody moved: one that went leaves its place empty (''), a new one
 * takes such a place, or the end.
 */
export function steady(was: Group[], now: Group[]): Group[] {
  return now.map((group, i) => {
    const shown = was.length === now.length ? was[i] : was.find(g => g.title === group.title)
    if (!shown) return group
    const left = new Set(group.keys)
    const keys = shown.keys.map(key => (left.delete(key) ? key : ''))
    for (const key of left) {
      const hole = keys.indexOf('')
      if (hole < 0) keys.push(key)
      else keys[hole] = key
    }
    while (keys.at(-1) === '') keys.pop()
    return { ...group, keys }
  })
}

/** Who an arrow leads to from `at`, or from the start. `page`: how many rows are in sight. */
export function step(rows: Row[], at: string, arrow: string, page: number): string | null {
  const lines = rows.flatMap(r => ('keys' in r && r.keys.some(Boolean) ? [r.keys] : []))
  const all = lines.flat().filter(Boolean)
  const line = lines.findIndex(keys => at && keys.includes(at))
  if (line < 0 || arrow === 'home') return all[0] ?? null
  if (arrow === 'end') return all.at(-1)!
  const i = all.indexOf(at)
  if (arrow === 'left' || arrow === 'right') return all[i + (arrow === 'left' ? -1 : 1)] ?? at
  const by = { up: -1, down: 1, pageup: -page, pagedown: page }[arrow]
  if (!by) return null
  const to = lines[Math.max(0, Math.min(lines.length - 1, line + by))]!
  if (to === lines[line]) return at
  const column = lines[line]!.indexOf(at)
  return to[column] || to.slice(0, column).findLast(Boolean) || to.find(Boolean)!
}

// ── What changed by itself ──

export type News = { text: string; joy?: string; goal?: Goal }
/** @param mine whose change the person asked for: that is told where it was asked. */
export function newsOf(was: Desk, now: Desk, mine: (id: string) => boolean): News | null {
  const before = new Map([...was.party, ...was.box].map(m => [m.id, m]))
  const evolved: News[] = []
  const came: News[] = []
  const moved: News[] = []
  const grown: News[] = []
  for (const m of [...now.party, ...now.box]) {
    const old = before.get(m.id)
    before.delete(m.id)
    if (mine(m.id) || old === m) continue
    const isNew = m.number !== null && was.page(m.number)?.state === 'unseen'
    const more: Partial<News> = isNew ? { joy: 'New in your Pokédex!', goal: { to: 'dex', at: `${m.number}` } } : {}
    if (!old) came.push({ text: `${m.name} is in your ${m.place} now.`, goal: { to: 'box', at: m.id }, ...more })
    else if (old.kind !== m.kind) evolved.push({ text: `${old.name} evolved into ${m.kind}.`, ...more })
    else if (old.place !== m.place) moved.push({ text: `${m.name} is in your ${m.place} now.` })
    else if (m.place === 'party' && m.level > old.level) grown.push({ text: `${m.name} grew to Lv ${m.level}.` })
  }
  const gone = [...before.values()]
    .filter(m => !mine(m.id))
    .map((m): News => ({ text: `${m.name} is no longer here.` }))
  const full = now.regions
    .filter((r, i) => r.caught === r.total && was.regions[i] && was.regions[i].caught < r.total)
    .map((r): News => ({ joy: `${r.name} is complete!`, text: `All ${r.total} caught.` }))
  const most = [full, evolved, came, moved, gone, grown].find(list => list.length)
  if (!most) return null
  const more = most.length - 2
  const text = most.slice(0, 2).map(n => n.text)
  return { ...(most.find(n => n.joy) ?? most[0]!), text: text.join(' ') + (more > 0 ? ` And ${more} more.` : '') }
}

/** Why an undo no longer fits what is there; null when it does. */
export function undoOff(undo: Act, desk: Desk): string | null {
  const find = (id: string): Mon | undefined => [...desk.party, ...desk.box].find(m => m.id === id)
  const isAt = (id: string, place?: string) => {
    const m = find(id)
    if (!m) return "Can't undo: that Pokémon is no longer here."
    return place && m.place !== place ? `Can't undo: ${m.name} has moved since.` : null
  }
  if (undo.do === 'swap') return isAt(undo.out, 'party') ?? isAt(undo.in, 'box')
  return 'id' in undo && undo.do !== 'buy' ? isAt(undo.id, undo.do === 'move' ? undo.was : undefined) : null
}

// ── The four together ──

/** Where a list stands, in points: how far down, and how much is in sight. */
export type Top = { offset: number; height: number }
export type Views = { [N in Name]: View<any, N> }
type States = { [N in Name]?: Place }
type Step = { tab: Name; states: States; own: States; top: Top; focus: string }
/** What the windows need of the game and of what draws them. */
export type Around = {
  desk(): Desk | null
  trouble(): Trouble | null
  /** Null: another one is still on its way, and this one wasn't asked. */
  act(act: Act): Promise<Answer | null>
  lookUp(number: number): Promise<EvoStep[]>
  toast(text: string): void
  /** Of the list and the keyboard now. */
  top(): Top
  focus(): string
}

const PRESS_MS = 500
// Under this nobody needs to be told that something is waited for.
const SAVING_MS = 300
const LONG_MS = 5000
const NEWS_MS = 10_000
// The desk can show a change a moment after its answer.
const MINE_MS = 1000
const STARTING = 'The game is starting. Changes come back in a moment.'
const since = (at: number) => Math.abs(Date.now() - at)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const idsOf = (act: Act) => (act.do === 'swap' ? [act.out, act.in] : 'id' in act ? [act.id] : [])

/** Outlives the window: closed and opened again, everyone is where they were. */
export class Windows {
  views: Views
  around: Around
  tab: Name = 'dex'
  isOpen = false
  /** Counts what a drawing would show anew. */
  changes = 0
  desk: Desk | null = null
  trouble: Trouble | null = null
  states: States = {}
  // The person's own, where a link has put a filter of its own over it.
  own: States = {}
  steps: Step[] = []
  tops: { [N in Name]?: Top } = {}
  // The list as it is shown, and as the view last had it.
  groups: Group[] = []
  listed: Group[] = []
  /** Where the list is to go next: to the chosen one, to it by the shortest way, or back to where it stood. */
  wants: 'chosen' | 'near' | Top | null = null
  /** Which element gets the keyboard next, '' for the list. */
  focus: string | null = null
  menu: Point | null = null
  said: { text: string; isBad: boolean } | null = null
  undo: Act | null = null
  news: (News & { at: number }) | null = null
  doing: { act: Act; at: number; told: string } | null = null
  mine: { act: Act; at: number } | null = null
  pressedAt = -Infinity
  askedAt = -Infinity
  families = new Map<number, { rev: number; steps: EvoStep[] | 'looking' | 'failed'; isAsking: boolean }>()

  constructor(views: Views, around: Around) {
    this.views = views
    this.around = around
  }

  get view(): View<any> {
    return this.views[this.tab] as View<any>
  }
  /** Of the window shown. Only with a desk. */
  get s(): Place {
    return (this.states[this.tab] ??= this.view.start(this.desk!))
  }
  get off(): string | null {
    if (this.trouble) return this.trouble.text
    return this.around.desk() ? null : STARTING
  }

  // ── Opening, links and back ──

  /** The window at `goal`, from outside. */
  open(goal: Goal) {
    if (this.isOpen) {
      if (this.desk) this.leave()
      this.home()
    }
    // What happened while it was closed is no news.
    else Object.assign(this, { isOpen: true, desk: this.around.desk() ?? this.desk, trouble: this.around.trouble() })
    if (Object.keys(goal).length > 1 && this.desk) this.arrive(goal)
    else this.enter(goal.to, this.tops[goal.to])
  }

  /** What is on its way goes on; its answer is told in a toast. */
  close() {
    if (!this.isOpen) return
    if (this.desk) this.leave()
    this.home()
    Object.assign(this, { isOpen: false, said: null, undo: null, news: null, menu: null })
  }

  /** A click on the rail: where the person left it, with their own filters. */
  show(tab: Name) {
    if (this.desk) this.leave()
    this.home()
    this.enter(tab, this.tops[tab])
  }

  go(goal: Goal) {
    if (!this.desk) return
    const [top, focus] = [this.around.top(), this.around.focus()]
    this.leave()
    this.steps.push({ tab: this.tab, states: { ...this.states }, own: { ...this.own }, top, focus })
    this.arrive(goal)
  }

  back(): boolean {
    const step = this.steps.pop()
    if (!step) return false
    this.states = step.states
    this.own = step.own
    this.enter(step.tab, step.top)
    this.focus = step.focus
    return true
  }

  /** The filter a link brought goes, and the person's own is back. */
  unlink() {
    const own = this.own[this.tab]
    if (!own) return
    delete this.own[this.tab]
    this.states[this.tab] = this.mixed(own, this.s)
    this.enter(this.tab)
  }

  private arrive(goal: Goal) {
    if (!this.desk) return
    const view = this.views[goal.to] as View<any>
    const s = (this.states[goal.to] ??= view.start(this.desk))
    this.own[goal.to] ??= s
    this.states[goal.to] = view.arrive(s, goal, this.desk)
    this.enter(goal.to)
  }

  private enter(tab: Name, top?: Top) {
    this.tab = tab
    this.menu = null
    this.focus = ''
    this.wants = top ?? 'chosen'
    this.changes++
    if (!this.desk) return
    this.check()
    this.groups = this.listed = this.view.list(this.s, this.desk)
  }

  private leave() {
    const { ask: _, ...s } = this.s
    this.states[this.tab] = this.view.leave?.(s) ?? s
    this.tops[this.tab] = this.around.top()
    this.menu = null
  }

  // No way back any more: every window shows the person's own again.
  private home() {
    this.steps = []
    for (const [name, own] of Object.entries(this.own) as [Name, Place][]) {
      this.states[name] = this.mixed(own, this.states[name]!, name)
      delete this.own[name]
    }
  }

  // The person's own place, with the one chosen since if it can be seen there.
  private mixed(own: Place, s: Place, name = this.tab): Place {
    const view = this.views[name] as View<any>
    const isThere = this.desk && keysOf(view.list(own, this.desk)).includes(s.at)
    return isThere ? { ...own, at: s.at } : own
  }

  // ── The place ──

  set(next: Partial<Place>) {
    if (!this.desk) return
    const wasAsking = this.s.ask
    this.states[this.tab] = { ...this.s, ...next }
    if (this.s.ask && this.s.ask !== wasAsking) this.askedAt = Date.now()
    this.changes++
    const list = this.view.list(this.s, this.desk)
    if (same(list, this.listed)) return
    // Nothing can be done with one that is hidden now.
    const isHidden = keysOf(this.listed).includes(this.s.at) && !keysOf(list).includes(this.s.at)
    this.groups = this.listed = list
    this.wants = 'chosen'
    if (isHidden) this.choose(keysOf(list)[0] ?? '')
  }

  choose(key: string) {
    if (!this.desk || key === this.s.at) return
    this.set(this.view.choose?.(this.s, key) ?? { at: key })
  }

  arrow(key: string, columns: number, page: number): boolean {
    const to = this.desk && step(rowsOf(this.groups, columns), this.s.at, key, page)
    if (!to) return false
    this.choose(to)
    this.wants = 'near'
    return true
  }

  /** The topmost layer goes. False: there was none, and the window closes. @param isIn a text field has the keyboard. */
  escape(isIn: string | null): boolean {
    if (this.menu) return (this.closeMenu(), true)
    if (!this.desk) return false
    if (this.s.ask) return (this.set({ ask: undefined }), true)
    const s = this.view.escape?.(this.s)
    if (s) return (this.set(s), (this.focus = ''), true)
    if (isIn === 'q' && this.s.q) return (this.set({ q: '' }), true)
    if (this.back()) return true
    return this.s.q ? (this.set({ q: '' }), true) : false
  }

  openMenu(at: Point) {
    if (!this.choices().length) return
    this.menu = at
    this.changes++
  }
  closeMenu() {
    this.menu = null
    this.changes++
  }
  choices = (): Choice<any>[] => (this.desk && this.view.menu?.(this.s, this.desk)) || []
  question = (): Question | null => (this.desk && this.s.ask ? (this.view.question?.(this.s, this.desk) ?? null) : null)

  /** The yes to what is asked. */
  yes() {
    const question = this.question()
    // The second half of the double click that opened it is no yes.
    if (!question || since(this.askedAt) < PRESS_MS) return
    if (this.act(question.act)) this.set({ ask: undefined })
  }

  // ── Acts ──

  /** Answers whether the game was asked. */
  act(act: Act, isUndo = false): boolean {
    if (this.off || this.doing || since(this.pressedAt) < PRESS_MS) return false
    this.pressedAt = Date.now()
    const doing = (this.doing = { act, at: Date.now(), told: '' })
    this.changes++
    this.around
      .act(act)
      .catch((err): Answer => ({ text: err instanceof Error ? err.message : String(err), isDone: false }))
      .then(answer => {
        if (this.doing !== doing) return
        this.doing = null
        this.mine = { act, at: Date.now() }
        this.changes++
        if (!answer) return void (this.said = { text: 'Another change is still being saved. Try again.', isBad: true })
        const { isDone, isUnsure, undo } = answer
        const text = isUndo && isDone ? `Undone. ${answer.text}` : answer.text
        if (!this.isOpen) return this.around.toast(text)
        this.said = { text, isBad: !isDone }
        // What was refused changed nothing: the one before can still be undone.
        if (isDone || isUnsure) this.undo = (!isUndo && undo) || null
      })
    return true
  }

  takeBack() {
    if (!this.undo || !this.desk || this.doing || this.off) return
    const text = undoOff(this.undo, this.desk)
    if (!text) return void this.act(this.undo, true)
    this.undo = null
    this.said = { text, isBad: true }
    this.changes++
  }

  /** What the fixed line has to say; null for nothing of its own. */
  line(): { text: string | null; isBad: boolean; canUndo: boolean } {
    return {
      text: this.doing?.told || (this.said?.text ?? null),
      isBad: !this.doing?.told && Boolean(this.said?.isBad),
      canUndo: this.undo !== null,
    }
  }

  deal(choice: Choice<any>): Deal {
    const isAct = 'act' in choice
    return {
      label: isAct && this.doing?.told && same(this.doing.act, choice.act) ? 'Saving…' : choice.label,
      off: choice.off ?? (isAct ? this.off : null),
      isBad: Boolean(choice.isBad),
      isBusy: isAct && this.doing !== null,
      press: () => {
        if (choice.off) return
        if (this.menu) this.closeMenu()
        if ('act' in choice) this.act(choice.act)
        else if ('go' in choice) this.go(choice.go)
        else this.set(choice.set)
      },
    }
  }

  family(number: number): EvoStep[] | 'looking' | 'failed' {
    const rev = this.desk?.rev ?? 0
    const kept = this.families.get(number) ?? { rev: -1, steps: 'looking' as const, isAsking: false }
    if (kept.rev === rev || kept.isAsking) return kept.steps
    // What was found stays in sight while it is looked up again: only which of them are seen can be new.
    const asked = { ...kept, rev, isAsking: true }
    this.families.set(number, asked)
    const found = (steps: EvoStep[] | 'failed') => {
      asked.isAsking = false
      if (steps === 'failed' && Array.isArray(asked.steps)) return
      if (!same(steps, asked.steps)) this.changes++
      asked.steps = steps
    }
    this.around.lookUp(number).then(found, () => found('failed'))
    return asked.steps
  }

  // ── Time ──

  closeNews() {
    this.news = null
    this.changes++
  }

  /** Looks what is new. Does next to nothing when nothing is. */
  tick() {
    if (!this.isOpen) return
    const [desk, trouble] = [this.around.desk(), this.around.trouble()]
    if (trouble !== this.trouble) {
      this.trouble = trouble
      this.changes++
    }
    // While the game starts again, what was known stays in sight.
    if (desk && desk !== this.desk) this.settle(desk)
    if (this.doing) {
      const ms = since(this.doing.at)
      const told = ms < SAVING_MS ? '' : ms < LONG_MS ? 'Saving…' : 'Still waiting for an answer…'
      if (told !== this.doing.told) {
        this.doing.told = told
        this.changes++
      }
    }
    if (this.news && since(this.news.at) >= NEWS_MS) this.closeNews()
  }

  private settle(desk: Desk) {
    const was = this.desk
    this.desk = desk
    this.changes++
    if (!was) return this.enter(this.tab)
    const news = newsOf(was, desk, id => this.isMine(id))
    if (news) this.news = { ...news, at: Date.now() }
    this.check(was)
    this.listed = this.view.list(this.s, desk)
    this.groups = steady(this.groups, this.listed)
  }

  private isMine(id: string) {
    const act = this.doing?.act ?? (this.mine && since(this.mine.at) < MINE_MS ? this.mine.act : null)
    // Those that bring or take Pokémon whose ids aren't known beforehand.
    return act !== null && (idsOf(act).includes(id) || ['partner', 'keep', 'fresh'].includes(act.do))
  }

  // Nobody stays chosen, and nothing asked, who isn't there any more.
  private check(was?: Desk) {
    const { at, ask } = this.s
    if (at && this.view.nameOf(at, this.desk!) === null) {
      const name = was && this.view.nameOf(at, was)
      if (name && !this.isMine(at)) this.said = { text: `${name} is no longer here.`, isBad: true }
      this.states[this.tab] = { ...this.s, at: '', ask: undefined }
    } else if (ask && !this.question()) {
      this.states[this.tab] = { ...this.s, ask: undefined }
      this.said = { text: 'It has changed since: look again.', isBad: true }
    }
  }
}
