// The keyboard, the pointer and the drag of one of the five windows. One element holds the keyboard for the whole window;
// which part has it is remembered here, so that a ring can be drawn, a hidden part is never reached, and a test can type.
import { InputState, ScrollHandle, VirtualListScrollHandle } from 'gpui-base'
import { div, image, View } from 'gpui-kit'
             
               
          
          
         
              
           
                 
        
            
                 
import { window } from 'herdr'

import { reread, theme, viewport, zoom } from './cells.js'
                                       
import { paletteFor, sizesFor } from './look.js'
                                                    

                                       
/** Any part that takes the keyboard. */
             
            
                                                                                     
                            
             
                                                   
                                           
               
                                                                                                       
                
                
                                                
                
                    
 
                                                                                                      
/** Where something dragged comes from, or is over: a list or a card beside it, and which of its keys (`''`: its empty room). */
                                                
                        
                                                                             
                                    
                                        
                                                 
 
/** What the window answers to, whatever part has the keyboard. */
                          
                                                                              
                    
             
     
                                                                                                                      
                                                             
     
                                                   
                                               
                          
                         
                          
                             
 

// The same input again this soon is the same press, or a hand that shook: a double click must not buy two.
const AGAIN_MS = 500
// Less than this is a click.
const DRAG_FROM = 4
const GHOST = 76
const CONTEXT = 'PokemonWindow'
let isBound = false

/** A line to type in. Made in `init`, never in a render, and released with its window. */
export class Field {
  input            
  hasKeys = false
  /** Told by the input itself, and in tests by the key. */
  onEnter      
  constructor(placeholder        , onChange                                     ) {
    this.input = InputState.new({ placeholder })
    this.input.on('change', (_e, cx) => (onChange(this.input.value(), cx), cx.notify()))
    this.input.on('focus', (_e, cx) => ((this.hasKeys = true), cx.notify()))
    this.input.on('blur', (_e, cx) => ((this.hasKeys = false), cx.notify()))
    this.input.on('submit', (_e, cx) => (this.onEnter?.(cx), cx.notify()))
  }
  get text() {
    return this.input.value()
  }
  /** Doesn't call `onChange`: Herdr tells of typing alone. */
  set(text        ) {
    this.input.set_value(text)
  }
  release() {
    this.input.release()
  }
}

/** Where a list is scrolled to. Made in `init`, one a list, and released with its window. */
export class Shelf {
  scroll = VirtualListScrollHandle.new()
  asked                = null
  /** Brings an entry into view in the next drawing, whose rows may be others than now, by the least scrolling needed. */
  show(key        ) {
    this.asked = key
  }
  /** What is seen of it, in points. */
  height = 400
  release() {
    this.scroll.release()
  }
}

                                                                                
// A view of its own, so that a move of the pointer draws it alone and not the window.
class Ghost extends View {
  at             = {}
           update(at            ) {
    this.at = at
  }
           render()          {
    const { x, y, path } = this.at
    if (!path) return div()
    return div()
      .absolute()
      .left(x  - GHOST / 2)
      .top(y  - GHOST / 2)
      .child(image(path).size(GHOST))
  }
}

export class Ui {
  p         
  size       
  /** Which of the five windows it shows. */
  family         = 'dex'
  handle             
  ghost        
  sideScroll = ScrollHandle.new()
  menuScroll = ScrollHandle.new()
  /** The part that has the keyboard. */
  at = ''
  /** Whether keys brought it there: a ring under a mouse says nothing. */
  isByKeys = false
  stops         = []
  /** The drop-down that is open, or `menu`, and the row pointed at in it. */
  open = ''
  row = 0
  menu                                                     = null
  drag                                                                                              = null
  keys             = { onShut() {} }
  /** The menu a press of the right button asked for, until the frame knows where that was. */
  asked             = []
  /** Whether the pointer is over Undo. */
  isOverUndo = false
  /** Set while a question is asked: Escape is its No. */
  no             = null
          pressedAt = -Infinity
  /** The last input: a key by its name, `click` or `typed`. Null: none since the window came, perhaps by such a one. */
          by                = null
          askedAt = -Infinity
          asking                = null
          atBefore = ''
  /** The part that acted last. What becomes of it is then the person's own doing. */
          done = ''
          doneAt = -Infinity
  /** What the keyboard was on went by itself: the next Enter was meant for that, not for the list it is on now. */
          isAdrift = false
  /** The search has the keyboard only as there was no list yet, and no one has typed or pressed anything since. */
          isStandIn = false
          typing                   
          isReleased = false
          cx              
          child                    

  /** In `init`. The width and height the window was opened with, in points. */
  constructor(cx              , width        , height        ) {
    this.cx = cx
    if (!isBound)
      cx.bind_keys([
        { keystroke: 'tab', action: 'pokemon_next', context: CONTEXT },
        { keystroke: 'shift-tab', action: 'pokemon_previous', context: CONTEXT },
      ])
    isBound = true
    this.p = paletteFor(theme().background )
    this.size = sizesFor(width, height)
    // Herdr's types call it a constructor.
    this.ghost = (cx                                                                    ).new(Ghost, {})
    this.handle = cx.focus_handle()
  }

  release() {
    this.isReleased = true
    for (const it of [this.handle, this.sideScroll, this.menuScroll, this.ghost]) it.release()
  }

  resize(width        , height        , cx         ) {
    if (width === this.size.width && height === this.size.height) return
    this.size = sizesFor(width, height)
    cx.notify()
  }

  get sideWidth() {
    const { width, rail, pad, side, sideCard } = this.size
    // The Party's lies under its cards.
    return this.family === 'party' ? width - rail - 2 * pad : this.family === 'region' ? sideCard : side
  }

  // Of the last whole drawing, while another is under way: Herdr can stop one half way.
          whole                                  = null
  /** After a drawing that was stopped the keys go by the last whole one. */
  mend() {
    Object.assign(this, this.whole)
    this.whole = null
  }

  /** The first thing in every render, before any part is made. */
  begin(family        ) {
    this.family = family
    this.whole ??= { stops: this.stops, no: this.no }
    reread()
    this.p = paletteFor(theme().background )
    this.stops = []
    this.no = null
    this.showing = { name: '' }
  }

  /** The one that is drawn: its key in the list, if there is one, and the name over its picture. */
  showing                                 = { name: '' }
          shown                                                   = {}
  /** Called by the frame: the side starts at the top for another one, and stays where it is while the same one changes. */
  startSide() {
    const { family, showing, shown } = this
    const isSame = showing.key === undefined ? showing.name === shown.name : showing.key === shown.key
    if ((family !== shown.family || !isSame) && this.sideScroll.offset().y > 0) this.sideScroll.scroll_to_item(0)
    this.shown = { ...shown, family, ...showing }
  }

  /** A part that takes the keyboard, in the order of the Tab key. */
  stop(stop      ) {
    this.stops.push(this.child === undefined ? stop : { ...stop, child: this.child })
  }

  /** Makes the parts of the scrolled side, remembering which of them each stop is in. */
  inside(parts                   ) {
    return parts.map((part, i) => {
      this.child = i
      try {
        return part()
      } finally {
        this.child = undefined
      }
    })
  }

  /** Whether to draw a part's ring. */
  isAt(id        ) {
    return this.isByKeys && this.at === id
  }

  /** Whether a screen reader is told that a part has the keyboard: under a menu none has. */
  isActive(id        ) {
    return this.at === id && !this.open && !this.menu
  }

  /** How high each part of the side is, in points. */
  sideHeights           = []
  /** To the next of `count` parts that isn't all in sight. */
  scrollSide(key                                , count        ) {
    const top = this.sideScroll.offset().y
    const bottom = top + this.sideScroll.viewport_size().height
    let end = 0
    const parts = Array.from({ length: count }, (_, i) => ({ from: end, to: (end += this.sideHeights[i] ?? 0) }))
    const at = {
      home: 0,
      end: count - 1,
      down: parts.findIndex(part => part.to > bottom + 1),
      up: parts.findLastIndex(part => part.from < top - 1),
    }[key]
    if (at >= 0) this.sideScroll.scroll_to_item(at)
  }

  // The line to type in that should have the keys: none under a menu.
          lineAt() {
    return this.menu ? undefined : this.stops.find(s => s.id === this.at)?.field
  }

  /** Whether the person types in the window. A line tells of it only while the app is the one in use. */
  get hasKeys() {
    return this.handle.is_focused() || Boolean(this.typing && (this.typing.hasKeys || !window()?.active))
  }

  /** Herdr sends the keys to a line that is typed in or to the window. Without `hasKeys` they stay where they are. */
  give(hasKeys = true) {
    this.typing = this.lineAt()
    if (!hasKeys) return
    // Herdr tells of it only once that is drawn.
    if (this.typing) this.typing.hasKeys = true
    ;(this.typing?.input ?? this.handle).focus()
  }

  /** To another part, by the person: with the keyboard, wherever that was. What comes by itself says whether it is here. */
  go(id        , cx         , hasKeys = true) {
    this.at = id
    this.isAdrift = false
    this.give(hasKeys)
    this.keepInSight(cx)
  }

  /** The part that has the keyboard, on the scrolled side. */
  keepInSight(cx         ) {
    const child = this.stops.find(s => s.id === this.at)?.child
    // Under a mouse nothing moves away: its click would miss.
    if (this.isByKeys && child !== undefined) this.sideScroll.scroll_to_item(child)
    cx.notify()
  }

  /** It shows something that no input of its own led to: whatever did may come again. */
  appeared() {
    this.pressedAt = Date.now()
    this.by = null
  }

  /**
   * Every input, before what it does: another one than the last ends the wait for its repetition.
   * @param clicks how many in a row at that spot, as the system counts them.
   */
  heard(by        , clicks = 2) {
    this.isStandIn = false
    if ((this.by !== null && by !== this.by) || clicks < 2) this.pressedAt = -Infinity
    this.by = by
  }

  get isAgain() {
    const isSoon = (at        ) => Math.abs(Date.now() - at) < AGAIN_MS
    // A question is not to be answered unread, by whatever input.
    return isSoon(this.pressedAt) || isSoon(this.askedAt)
  }

  /** Runs what a button does, unless it is the same press again. By its spot, not its button: another may lie there now. */
  fire(act     , cx         , isQuick = false) {
    if (!isQuick && this.isAgain) return
    this.pressedAt = this.doneAt = Date.now()
    this.done = this.at
    act(cx)
    // Where it sent the keyboard, what comes of it is its own doing too.
    this.done = this.at
    cx.notify()
  }

  /**
   * Called by the frame once all but the question is made, with its title: with one asked, the keyboard is on its No,
   * and afterwards where it was. When the part that had it is gone, the list has it, or the search.
   */
  settle(asking               ) {
    const was = this.at
    const before = this.whole?.stops.find(s => s.id === was)
    this.whole = null
    const isOwn = was === this.done && (this.keys.isActing || Math.abs(Date.now() - this.doneAt) < AGAIN_MS * 2)
    if (asking !== null && asking !== this.asking) {
      if (this.asking === null) this.atBefore = this.at
      this.at = 'keep'
      this.menuScroll.scroll_to_item(0)
      this.askedAt = Date.now()
    } else if (asking === null && this.asking !== null) {
      this.at = this.atBefore
      // After a No nothing comes of it.
      if (isOwn) this.done = was === 'keep' ? '' : this.at
      this.askedAt = -Infinity
    }
    this.asking = asking
    const now = this.stops.find(s => s.id === this.at)
    if (asking === null) {
      if (before && !isOwn && (now?.id !== was || now.about !== before.about)) this.isAdrift = true
      const next = ['list', 'search'].find(id => this.stops.some(s => s.id === id))
      // Without those the page may name a part at the next drawing; if it doesn't, the first one has it.
      if (!now || (this.isStandIn && next === 'list')) {
        this.at = next ?? (was ? '' : (this.stops[0]?.id ?? ''))
        this.isStandIn = next === 'search'
      }
    }
    if (this.at === was && this.lineAt() === this.typing) return
    // Asked now: a line that is gone has lost it once this is drawn.
    const { hasKeys } = this
    // Herdr doesn't move the keyboard while it draws, and the parts are drawn by now.
    this.cx.timer.after(0, cx => {
      if (this.isReleased) return
      if (this.lineAt() !== this.typing) this.give(hasKeys)
      cx.notify()
    })
  }

  /** By Tab: a part that has nothing to do is passed over. */
  step(by        , cx         ) {
    this.mend()
    this.heard('tab')
    this.isByKeys = true
    this.shutMenus()
    const at = this.stops.find(s => s.id === this.at)
    const entrance = (of      ) => {
      const group = this.stops.filter(s => s.group === of.group)
      return group.find(s => s.isOn) ?? group[0]
    }
    const stops = this.stops.filter(
      s => s === at || (!s.isIdle?.() && (!s.group || (s.group !== at?.group && s === entrance(s)))),
    )
    if (!stops.length) return
    const from = stops.findIndex(s => s.id === this.at)
    const to = from < 0 ? (by > 0 ? 0 : stops.length - 1) : (from + by + stops.length) % stops.length
    this.go(stops[to] .id, cx)
  }

  /** Where the press was that closed a drop-down: on its own button it is not to open it again. */
  shutBy                                   = null

  shutMenus() {
    this.open = ''
    this.menu = null
  }

  openAsked(x        , y        ) {
    const items = this.asked
    this.asked = []
    this.shutMenus()
    if (items.length) Object.assign(this, { menu: { items, x, y }, row: 0 })
  }

  /** Answers whether the key was the window's own. */
  press(e                                                                            , cx         )          {
    this.mend()
    const { isAdrift } = this
    this.isAdrift = false
    // By the key alone: a line tells of Shift+Enter as of Enter.
    this.heard(e.key)
    const { key } = e
    const stop = this.stops.find(s => s.id === this.at)
    const isTyping = Boolean(stop?.field)
    const isPress = key === 'enter' || (key === 'space' && !isTyping)
    if (e.is_held && (isPress || key === 'escape')) return true
    if (key === 'escape') return (this.escape(cx), true)
    if (this.menu) return ((this.isByKeys = true), this.menuKey(key, this.menu.items, cx))
    if (isPress && isAdrift) return true
    const isPlain = !e.modifiers.control && !e.modifiers.alt && !e.modifiers.platform
    if (/^(cmd|ctrl)-z$/.test(e.keystroke) && !isTyping && this.keys.onUndo && !this.no)
      return (e.is_held || this.fire(this.keys.onUndo, cx), true)
    if (!isPlain) return false
    this.isByKeys = true
    if (stop?.onKey?.(key, cx)) return (cx.notify(), true)
    if (isPress) return stop?.press ? (stop.press(cx), true) : false
    if (stop?.group && /^(left|right|up|down)$/.test(key)) {
      const row = this.stops.filter(s => s.group === stop.group)
      const to = row[row.indexOf(stop) + (key === 'left' || key === 'up' ? -1 : 1)]
      return (to && this.go(to.id, cx), true)
    }
    // The words of a question: its title, and what it says.
    if (this.no && /^(up|down)$/.test(key))
      return (this.menuScroll.scroll_to_item(key === 'up' ? 0 : 1), cx.notify(), true)
    if (isTyping || this.no) return false
    if (key === 'backspace') return this.keys.onBack ? (e.is_held || this.fire(this.keys.onBack, cx), true) : false
    // A letter typed anywhere but in a field is a search.
    const search = this.stops.find(s => s.id === 'search')
    if (!search?.field || !e.key_char?.trim()) return false
    this.go(search.id, cx)
    if (e.key_char !== '/') search.field.input.replace(e.key_char)
    return true
  }

  /** One layer at a time. */
  escape(cx         ) {
    this.done = this.at
    this.doneAt = Date.now()
    if (this.drag) this.endDrag()
    else if (this.menu || this.open) this.shutMenus()
    else if (this.no) this.no(cx)
    else if (!this.keys.onEscape?.(cx)) this.keys.onShut(cx)
    cx.notify()
  }

  /** The keys of a list that is open: a menu's, a drop-down's. */
  menuKey(key        , items                                              , cx         )          {
    const by = { up: -1, down: 1 }[key]
    if (by) this.row = (this.row + by + items.length) % items.length
    else if (key === 'home') this.row = 0
    else if (key === 'end') this.row = items.length - 1
    else if (key === 'enter' || key === 'space') this.pick(items[this.row], cx)
    else return true
    this.menuScroll.scroll_to_item(this.row)
    cx.notify()
    return true
  }

  pick(item                                                        , cx         ) {
    // The press that opened it, told twice, leaves it open.
    if (!item || item.off || this.isAgain) return
    this.shutMenus()
    this.fire(item.onPress, cx)
  }

  // A drag: from a press, past a few points, until the button is up. Positions are the app window's pixels.
  grab(from      , { x, y }       ) {
    const path = this.keys.drag?.picture(from)
    if (path) this.drag = { from, path, x, y, isOn: false, over: null }
  }

  /** `at`: in the window's own points. */
  moveDrag(e                                                     , at       , cx         ) {
    const { drag } = this
    if (!drag) return
    // Let go outside the app, where no one hears it.
    if (e.pressed_button !== 'left') return (this.endDrag(), cx.notify())
    if (!drag.isOn) {
      if (Math.hypot(e.position.x - drag.x, e.position.y - drag.y) < DRAG_FROM * zoom()) return
      drag.isOn = true
      cx.notify()
    }
    this.ghost.set_props({ x: at.x, y: at.y, path: drag.path })
  }

  /** The pointer is over a place, or no longer over any of this zone. Every zone tells, in any order. */
  hover(zone        , key               , cx         ) {
    const { drag } = this
    if (!drag) return
    const to = key === null ? null : { zone, key }
    const over = to && this.keys.drag .canDrop(drag.from, to) ? to : null
    if (!over && drag.over?.zone !== zone) return
    if (over?.key === drag.over?.key && over?.zone === drag.over?.zone) return
    drag.over = over
    cx.notify()
  }

  /** For a place that is one card. */
  hoverSpot({ zone, key }      , isOver         , cx         ) {
    if (isOver) this.hover(zone, key, cx)
    else if (this.drag?.over?.zone === zone && this.drag.over.key === key) this.hover(zone, null, cx)
  }

  drop(cx         ) {
    const { drag } = this
    if (!drag) return
    this.endDrag()
    // Another of your Herdrs may have changed the place meanwhile.
    if (drag.isOn && drag.over && this.keys.drag?.canDrop(drag.from, drag.over))
      this.keys.drag.onDrop(drag.from, drag.over, cx)
    cx.notify()
  }

  endDrag() {
    this.drag = null
    this.ghost.set_props({})
  }

  /** How a card looks in a drag. */
  dragOf(zone        , key        )                                    {
    const { drag } = this
    if (!drag?.isOn) return ''
    if (drag.from.zone === zone && drag.from.key === key) return 'lifted'
    if (drag.over?.zone === zone && drag.over.key === key) return 'over'
    return this.keys.drag .canDrop(drag.from, { zone, key }) ? 'target' : ''
  }

  /** What of the app's window a window may take: a share, so that it fits a small one, and not all of a large one. */
  static room() {
    const app = viewport()
    const fit = (of        , most        ) => Math.min(most, Math.round(of / zoom()) - 24)
    return { width: fit(app.width, 1180), height: fit(app.height, 800) }
  }

  /** The key context of the window's root, for Tab. */
  static context = CONTEXT
}
