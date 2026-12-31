// The window over the chat with the Party, the Pokédex, the PC Box, the Mart and the Region: opens and closes it, and lends the
// views what window.ts knows and kit.ts draws.
import { v_flex } from 'gpui-base'
import { div, image } from 'gpui-kit'
                                                               
import { closeOverlay, focused, openOverlay, run, setShared, shared } from 'herdr'

import { familyOf } from './game/desk-read.js'
                                           
import { Cut, reread, took, zoom } from './cells.js'
import { game } from './game.js'
import { focusOf } from './grid.js'
import { empty, FAMILIES, frame, linesOf, list, message, Shelf, top } from './kit.js'
                                         
import { isOverDesk, overlay as screenOver } from './screen.js'
                                     
import { Field, Ui } from './ui.js'
                                         
import { box } from './view-box.js'
import { dex } from './view-dex.js'
import { mart, shortYen } from './view-mart.js'
import { party } from './view-party.js'
import { region } from './view-region.js'
import { rowTo, Windows } from './window.js'
                                                                                

const views        = { party, dex, box, mart, region }

const WATCH_MS = 50
// How often it asks what the save holds and how large the app's window is.
const LOOK_MS = 250
// Herdr gives the keys back to the terminal a moment after its palette, or what lay over a window, has closed.
const KEYS_LATE_MS = 600
// The second click of a double one on a sign doesn't close what the first has opened, nor open what it has closed.
const DOUBLE_MS = 500
const MINUTE_MS = 60_000
const LIST = 'list'
// Outlives the mod's code, and is the window's own.
const REST = 'desk'
const NOWHERE      = { offset: 0, height: 0 }

                                               

let shell               = null
let art             = null
/** The large pictures: made, and given up, by the window alone. */
export const lendArt = (it     ) => void (art = it)
/** What it lent, for the game's own dialog, which is never there beside one of the five. */
export const artNow = () => art
/** Where Herdr loads what the art has just made: drawn, but out of sight. */
export const loader = () =>
  div()
    .absolute()
    .size(1)
    .overflow_hidden()
    .opacity(0)
    .children((art?.loading() ?? []).map(path => image(path).size(1)))
export const pictureIn = (asked                  , ...[species, wanted]                       ) =>
  asked?.(species, { ...wanted, size: Math.round(wanted.size * zoom()) }) ?? null
let openedAt = -Infinity
// Opened anew at another size, it goes on where it was.
let isMoving = false
// Since when the keyboard is the window's own: it opened, or what lay over it has closed. -Infinity: it came anew while
// the person types elsewhere, or they clicked there.
let keysFrom = -Infinity
/** Whether it is now to be taken again and again: by what lies over the window, or else the window. */
export const isHandedOn = () => shell !== null && Math.abs(Date.now() - keysFrom) < KEYS_LATE_MS

// For the e2e tests: what becomes of answers. `late`: none comes; else nobody can tell.
let loses = ''
// Herdr keeps it when the mod is loaded again and when the app quits.
const NOTE = 'pokemon.change'
// Whose party it was asked of: another one can't tell.
const OF = 'pokemon.change.of'
// Outlives every copy of the window.
export const windows = new Windows(views, {
  desk: () => game.desk(),
  trouble: () => game.trouble(),
  async act(act, id) {
    const answer = await game.act(act, id)
    if (loses === 'late') return new Promise(() => {})
    return loses ? { text: 'It may have been saved.', isDone: false, isUnsure: true } : answer
  },
  settle: async id => (await game.settle(id)) || (shared(OF) === game.party() ? false : null),
  note(id) {
    setShared(OF, id && game.party())
    setShared(NOTE, id)
  },
  noted: () => (shared(NOTE)                             ) ?? null,
  family: familyOf,
  toast: text => game.toast(text),
  top: () => (shell ? { offset: shell.shelf.scroll.offset().y, height: shell.shelf.height } : NOWHERE),
  focus: () => shell?.ui.at ?? '',
  changed: () => shell?.changed(),
  sailed() {
    const plays = game.isCrossing()
    if (plays) shut()
    return plays
  },
})

const overlay = (to      ) => {
  openedAt = Date.now()
  // As large as fits: Herdr keeps a window's points when the app's own gets smaller, and cuts it off.
  const room = Ui.room()
  openOverlay({
    mod: 'pokemon',
    kind: 'window',
    key: 'desk',
    frame: 'none',
    ...room,
    props: { view: 'desk', to, room },
  })
}

/** Opens the window at `goal`, or where the person left it; asked again for what it shows, it closes. */
export function openDesk(goal       = { to: windows.tab }) {
  if (goal.to === windows.tab && Math.abs(Date.now() - openedAt) < DOUBLE_MS) return
  // Still there since it was asked to close: Herdr dropped it without a word.
  if (shell?.isLeaving) shell = null
  if (!shell) {
    keysFrom = Date.now()
    windows.open(goal)
    return overlay(goal.to)
  }
  const isShown = windows.tab === goal.to && Object.keys(goal).length === 1
  if (isShown) shut()
  else {
    windows.open(goal)
    shell.ui.appeared()
    takeKeys()
  }
  openedAt = Date.now()
}

/** Whether the person types in the window. */
export const deskHasKeys = () => shell?.ui.hasKeys ?? true

/** What had the keyboard over the window has closed, or it goes to another page: answers whether there is one to have it. */
export function takeKeys() {
  if (!shell || shell.isLeaving) return false
  keysFrom = Date.now()
  return true
}

function shut() {
  if (!shell) return
  shell.isLeaving = true
  openedAt = -Infinity
  closeOverlay(shell.id)
}

// Perhaps by another version of the mod.
function restStored()              {
  try {
    const { to, at, form, typed, focus, hasKeys } = JSON.parse(localStorage.getItem(REST) )
    return to in views && typeof at === 'string' && typed && typeof focus === 'string'
      ? { to, at, form: `${form ?? ''}`, typed, focus, hasKeys: hasKeys !== false }
      : null
  } catch {
    return null
  }
}

// Herdr may hand it back in another order.
const sizeText = ({ width, height }                                   ) => `${width}x${height}`

export class Shell {
  id        
  ui    
  shelf = new Shelf()
  fields = new Map               ()
  // The size it was opened at, also once the mod is loaded again under it.
  room                                   
  roomSeen        
  lookedAt = -Infinity
  isDirty = false
  drawnAt = Date.now()
  isShut = false
  isLeaving = false
  // Whether the view drew the line with Undo; without it a toast has its words.
  hasLine = false
  // Whether that line, with nothing else to say, has what stays until it is over.
  hasNotice = false
  // Whether that line is for what is about to be done: no Undo stands on it then, nor behind Cmd+Z.
  isPlan = false
  renders = 0
  artSeen = 0
  picture            = () => null
  rowsPicture                   = null
  // Of a drawing, and of the list's rows, which Herdr draws apart.
  cut = new Cut()
  // The list's rows as last drawn.
  lines        = []
  rest = ''
  // Which page, and whom on it.
  shown = ''
  // What the e2e tests press, on the next beat.
  asked        = []

  constructor({ overlay, to, room = Ui.room() }       , cx              ) {
    this.id = overlay 
    this.room = room
    this.roomSeen = sizeText(room)
    if (isMoving) art?.leave()
    isMoving = false
    this.ui = new Ui(cx, this.room.width, this.room.height)
    // The mod was loaded again under it.
    const rest = windows.isOpen ? null : restStored()
    if (rest?.hasKeys ?? (keysFrom !== -Infinity || !windows.isOpen)) {
      keysFrom = Date.now()
      this.ui.give()
    }
    this.ui.appeared()
    for (const [name, view] of Object.entries(views)                         )
      for (const [key, placeholder] of Object.entries(view.fields ?? {}))
        this.fields.set(
          `${name} ${key}`,
          new Field(placeholder          , text => {
            this.ui.heard('typed')
            if (name === windows.tab) windows.set({ [key]: text })
          }),
        )
    for (const [id, field] of this.fields)
      // Once only, though it may be told by the key too, which would then press Enter in the list.
      if (id.endsWith(' q')) field.onEnter = cx => (this.ui.heard('enter'), this.ui.fire(cx => this.toFound(cx), cx))
    if (!windows.isOpen) {
      if (rest) windows.resume(rest)
      else windows.open({ to: to ?? 'party' })
    }
    this.changed()
    cx.timer.every(WATCH_MS, cx => {
      const from = Date.now()
      this.watch(cx)
      took('a look at the save', from)
    })
    // Last, as Herdr may stop any of this: half made, it would be taken for an open window.
    shell = this
    game.opened(true)
  }

  /** Not in a render, where no field may be written to. */
  changed() {
    this.isDirty = true
    this.lookedAt = -Infinity
    if (!windows.desk) return
    // The first to ask for all about one waits for its tables, as long as for the rest of a drawing, which Herdr would stop.
    const { desk, tab, s } = windows
    // The choices of a menu are for the one that was shown: a command, or an answer that was late, can lead to another.
    if (this.shown !== `${tab} ${s.at}`) this.ui.shutMenus()
    this.shown = `${tab} ${s.at}`
    // So does the first to ask for the box.
    void desk.box
    for (const at of tab === 'party' ? desk.party.map(m => m.id) : [s.at]) desk.detail(at)
    for (const [id, field] of this.fields) {
      const [name, key] = id.split(' ')               
      const text = name === windows.tab ? (windows.s[key] ?? '') : field.text
      if (field.text !== text) field.set(text)
    }
  }

  /** To the first one found: as the window has it, for what was typed last may not be drawn yet. */
  toFound(cx                    ) {
    const at = windows.groups.flatMap(g => g.keys).find(Boolean)
    if (!at) return
    if (windows.s.q?.trim()) windows.set({ at, form: '' })
    this.ui.isByKeys = true
    this.ui.go(LIST, cx)
  }

  watch(cx              ) {
    if (this.isShut || isMoving || shell !== this) return
    const now = Date.now()
    const isUnder = screenOver() !== null
    if (isHandedOn() && !isOverDesk()) this.ui.give()
    if (Math.abs(now - this.lookedAt) >= LOOK_MS || windows.doing || windows.isTakingIn) {
      windows.tick(isUnder)
      this.lookedAt = now
      const rest = JSON.stringify({ ...windows.rest(), hasKeys: this.ui.hasKeys })
      if (windows.desk && rest !== this.rest) localStorage.setItem(REST, (this.rest = rest))
      // The one that takes over goes on from here.
      if (this.fit()) return
    }
    if (this.cut.isCut) this.ui.mend()
    if (this.cut.isDue(now)) this.isDirty = true
    art?.make()
    if (art && this.artSeen !== art.changes()) {
      this.artSeen = art.changes()
      this.isDirty = true
    }
    for (const act of this.asked.splice(0)) act(cx                                 )
    if (windows.focus !== null && this.renders) {
      this.ui.go(windows.focus || LIST, cx                                 , this.ui.hasKeys)
      windows.focus = null
    }
    // What time alone changes, such as how long one is with you, is no news to the desk.
    if (Math.abs(now - this.drawnAt) >= MINUTE_MS) this.isDirty = true
    if (!this.isDirty) return
    this.isDirty = false
    this.drawnAt = now
    cx.notify()
  }

  // Once the app's window has stopped changing. Answers whether another one takes over.
  fit()          {
    reread()
    const room = sizeText(Ui.room())
    if (room !== sizeText(this.room) && room === this.roomSeen) {
      isMoving = true
      if (!isHandedOn()) keysFrom = this.ui.hasKeys ? Date.now() : -Infinity
      windows.keep()
      try {
        overlay(windows.tab)
      } catch (err) {
        isMoving = false
        throw err
      }
    }
    this.roomSeen = room
    return isMoving
  }

  close() {
    if (this.isShut) return
    this.isShut = true
    if (shell === this) {
      // Before the list and the keyboard are gone, which it remembers.
      if (!isMoving) {
        windows.close()
        game.opened(false)
        void art?.close()
      }
      shell = null
      const at = !isMoving && focusOf(focused())
      if (at) run('pane.focus', at)
    }
    for (const it of [this.ui, this.shelf, ...this.fields.values()]) it.release()
  }

  // The list draws its rows without the rest while it scrolls: all of one drawing ask together, as the last rows' are let go.
  pictureInRow            = (species, wanted) => {
    if (!this.rowsPicture) {
      this.rowsPicture = art?.draw(LIST) ?? null
      queueMicrotask(() => (this.rowsPicture = null))
    }
    return pictureIn(this.rowsPicture, species, wanted)
  }

  hands(picture = this.picture)             {
    const { ui } = this
    const { tab } = windows
    const was = windows.steps.at(-1)
    return {
      desk: windows.desk ,
      s: windows.s,
      ui,
      off: windows.offShort,
      // One page's place means nothing on another, which may be open before this drawing of the first is gone.
      set: next => windows.tab === tab && windows.set(next),
      act: act => windows.act(act),
      go: goal => windows.go(goal),
      deal: choice => windows.deal(choice),
      isLinked: Boolean(windows.own[windows.tab]),
      unlink: () => windows.unlink(),
      family: number => windows.family(number),
      back: was && { label: FAMILIES.find(([name]) => name === was.tab) [1], onPress: () => void windows.back() },
      list: how => this.list(how),
      line: (rest, preview, isPlan) => this.line(rest, preview, isPlan),
      picture,
      field: key => this.fields.get(`${windows.tab} ${key}`) ,
    }
  }

  list(how                                   )          {
    const { ui, shelf } = this
    const { tab, view, s } = windows
    const hands = this.hands(this.pictureInRow)
    const columns = how.columns ?? ui.size.columns
    const groups = windows.groups.map(({ title, keys }) => ({ ...(title ? { title } : {}), items: keys }))
    const lines = linesOf(groups, columns, how.rowHeight ?? ui.size.cardRow)
    const was = this.lines
    this.lines = lines
    if (windows.wants && !isMoving) {
      this.scroll(windows.wants, lines)
      windows.wants = null
    }
    // One more row over the chosen one, come by itself, doesn't push it out of sight.
    else {
      const [before, now, { offset, height }] = [this.placeIn(was), this.placeIn(lines), windows.around.top()]
      const wasSeen = before && before.to > offset && before.from < offset + height
      if (wasSeen && now && now.from !== before.from && !this.isSeen(lines)) shelf.scroll.scroll_to_item(now.row)
    }
    return list(ui, {
      ...how,
      id: LIST,
      shelf,
      groups,
      keyOf: key => key,
      speechOf: key => view.speech (key, hands.desk),
      face: (key, look) => view.cell (key, hands, look),
      call: make => {
        const from = Date.now()
        this.cut.isCut = true
        const rows = make()
        this.cut.isCut = false
        took('the rows of the list', from)
        return rows
      },
      chosen: s.at,
      onChoose: key => windows.tab === tab && windows.choose(key),
      // As it is now: whom the key before has chosen may not be drawn yet.
      onOpen: () => windows.tab === tab && view.enter?.(this.hands()),
      ...(view.menu ? { menu: () => windows.choices().map((c)           => windows.deal(c)) } : {}),
    })
  }

  /** The row of the chosen one, and where it lies in the list. */
  placeIn(lines       ) {
    const row = lines.findIndex(line => 'items' in line && line.items.includes(windows.s.at))
    const from = lines.slice(0, row).reduce((sum, { height }) => sum + height, 0)
    return row < 0 ? null : { row, from, to: from + lines[row] .height }
  }
  /** Whether that is all in sight. */
  isSeen(lines       , { offset, height }      = windows.around.top()) {
    const place = this.placeIn(lines)
    return place !== null && place.from >= offset && place.to <= offset + height
  }

  scroll({ top, isAsLeft }                               , lines       ) {
    const { scroll } = this.shelf
    const heights = lines.map(line => line.height)
    const row = this.placeIn(lines)?.row ?? -1
    if (row >= 0 && !(top && this.isSeen(lines, top)) && !isAsLeft) return scroll.scroll_to_item(row, 'center')
    const to = top ? rowTo(heights, top, scroll.offset().y) : null
    if (to !== null && lines.length) scroll.scroll_to_item(to)
  }

  said(isPlan          )                                                           {
    const { text, canUndo } = windows.line(isPlan)
    if (!canUndo) return { text }
    // A press beside a name being typed saves it, and is told of before Undo is: only this says that it is on Undo.
    const onPoint = (isOver         ) => void (this.ui.isOverUndo = isOver)
    return {
      text,
      action: {
        id: 'undo',
        label: 'Undo',
        onPress: () => windows.takeBack(),
        onPoint,
      },
    }
  }

  line(rest        , preview         , isPlan = false)          {
    this.hasLine = true
    this.isPlan = isPlan
    const { text, ...more } = this.said(isPlan)
    const news = windows.doing?.told || preview || text
    // With nothing to say it takes no room.
    if (!news && !rest) {
      const notice = this.notice() ?? (windows.off ? { text: windows.off, kind: 'loud'          } : null)
      this.hasNotice = true
      return notice ? message(this.ui, notice) : div().absolute()
    }
    // Beside what a press or a drag would do, Undo would be of the change before.
    const action = news === preview ? {} : more
    return message(this.ui, { text: news || rest, ...(rest ? {} : { kind: 'loud' }), ...action })
  }

  // What stays until it is over.
  notice()                      {
    const { trouble, desk } = windows
    if (trouble)
      return {
        text: trouble.text,
        kind: 'hint',
        action: { id: 'again', label: trouble.isTrying ? 'Trying…' : 'Try again', onPress: () => game.tryAgain() },
      }
    if (!desk?.isResting) return null
    const onPress = () => void game.command('pokemon', 'on').then(text => windows.say(text))
    return {
      text: "Your Pokémon are resting. They can't evolve or eat Rare Candy now.",
      kind: 'hint',
      action: { id: 'wake', label: 'Let them out', onPress },
    }
  }

  toast()                           {
    const { news, trouble, doing, said } = windows
    const isTold = news?.isOwn && !doing && !said?.isBad
    if (!this.hasLine && !isTold && (windows.isFresh || doing)) {
      const { text, ...more } = this.said()
      if (text) return { text, ...more }
    }
    if (news && !trouble) {
      const { goal } = news
      const see = { id: 'see', label: 'See it', onPress: () => (windows.closeNews(), windows.go(goal )) }
      return { text: [news.joy, news.text].filter(Boolean).join(' '), ...(goal ? { action: see } : {}) }
    }
    return (!this.hasNotice && this.notice()) || undefined
  }

  render()          {
    const { ui } = this
    this.renders++
    const asked = art?.draw() ?? null
    this.picture = (species, wanted) => pictureIn(asked, species, wanted)
    this.hasLine = this.isPlan = this.hasNotice = false
    this.cut.isCut = true
    ui.begin(windows.tab)
    const { desk } = windows
    const drawn = desk
      ? windows.view.draw(this.hands())
      : { children: [top(ui, []), empty(ui, { title: 'Your Pokémon are on their way' })], side: v_flex() }
    const question = windows.question()
    const whole = frame(ui, {
      ...drawn,
      money: desk ? shortYen(desk.money) : '',
      onGo: to => windows.show(to),
      onShut: shut,
      onEscape: () => windows.escape(),
      onBack: windows.steps.length ? () => void windows.back() : undefined,
      onUndo: () => void ((this.isPlan && !windows.isFresh) || windows.takeBack()),
      drag: desk ? windows.view.drag?.(this.hands()) : undefined,
      toast: this.toast(),
      isActing: windows.isActing,
      question: question
        ? {
            title: question.title,
            text: question.text,
            keep: { label: question.keep, onPress: () => windows.set({ ask: undefined }) },
            yes: { label: question.yes, isDanger: Boolean(question.isBad), onPress: () => windows.yes() },
          }
        : undefined,
    })
    this.cut.isCut = false
    // The person's own click elsewhere: the keyboard stays there.
    return whole.child(loader()).on_mouse_down_out(() => void (keysFrom = -Infinity))
  }
}

// Where the e2e tests' pointer is.
let spotAt                    
/** For the tests: a part by its name, or by its place among those of a kind: `swap-1` is the second Swap. */
export const partOf = ({ stops }    , id        ) => {
  const [, kind, n] = /^(.+-)(\d+)$/.exec(id) ?? []
  return stops.find(s => s.id === id) ?? (kind ? stops.filter(s => s.id.startsWith(kind))[Number(n)] : undefined)
}
/** For the e2e tests: presses a part, types a key, chooses in the list or from its menu; and what the window shows. */
export function playDesk(how        , what        , char = '') {
  shell?.asked.push(cx => {
    const { ui } = shell 
    const modifiers = { shift: false, control: false, alt: false, platform: what === 'cmd-z', function: false }
    const key = { key: what === 'cmd-z' ? 'z' : what, keystroke: what, key_char: char, is_held: false, modifiers }
    // Several with commas between them: in the same moment.
    // With the pointer on the part; `yes@release` presses Yes with the pointer still where Release was.
    if (how === 'press')
      for (const it of what.split(',')) {
        const [id, spot = id] = it.split('@')
        ui.heard('click', spot === spotAt ? 2 : 1)
        spotAt = spot
        partOf(ui, id )?.press?.(cx)
      }
    else if (how === 'lose') loses = what
    // What a button would ask for, whoever is chosen: with no space in it.
    else if (how === 'act') windows.act(JSON.parse(what))
    else if (what === 'tab') ui.step(1, cx)
    // By a word of its label.
    else if (how === 'menu') windows.deal(windows.choices().find(c => c.label.includes(what)) ).onPress(cx)
    // One of the party over another, `p2,p0`, and let go. The real pointer, its button up, would end it meanwhile.
    else if (how === 'hold') {
      const [from, over] = what.split(',').map(key => ({ zone: 'party', key }))
      const { width, height } = ui.size
      ui.grab(from , { x: 0, y: 0 })
      ui.moveDrag({ position: { x: 90, y: 90 }, pressed_button: 'left' }, { x: width / 3, y: height / 3 }, cx)
      ui.hover(over .zone, over .key, cx)
      Object.assign(ui, { moveDrag() {}, hover() {} })
    } else if (how === 'letgo') {
      Reflect.deleteProperty(ui, 'moveDrag')
      Reflect.deleteProperty(ui, 'hover')
      ui.drop(cx)
    }
    // As by a click on its card.
    else if (how === 'choose') {
      ui.heard('click', 1)
      spotAt = what
      ui.go(LIST, cx)
      windows.choose(what)
      shell .shelf.show(what)
    } else {
      // Herdr gives a letter to the field that has the keyboard.
      const field = char && ui.stops.find(s => s.id === ui.at)?.field
      if (field) field.input.replace(char)
      else ui.press(key            , cx)
    }
    shell .isDirty = true
  })
}
export const deskState = () =>
  shell && {
    tab: windows.tab,
    s: windows.desk && windows.s,
    at: shell.ui.at,
    parts: shell.ui.stops.map(s => s.id),
    line: windows.line(),
    off: windows.off,
    toast: (shell.toast() ?? shell.notice())?.text,
    question: windows.question()?.title,
    isWaiting: windows.doing !== null,
    steps: windows.steps.length,
    size: [shell.ui.size.width, shell.ui.size.height],
    offset: shell.shelf.scroll.offset().y,
    height: shell.shelf.height,
    keys: windows.groups.flatMap(g => g.keys).length,
    isDark: shell.ui.p.isDark,
    hasKeys: shell.ui.handle.is_focused(),
    renders: shell.renders,
  }
