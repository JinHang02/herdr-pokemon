import { Button, h_flex, ScrollHandle, v_flex } from 'gpui-base'
import { div, image, View } from 'gpui-kit'
                                                                                                                       
import * as herdr from 'herdr'
import { checking, layout, nextCommand, props, run, setShared, window } from 'herdr'

                                                          
                                                  
import { TYPE_COLOURS } from './game/moments.js'
import { showing } from './game/scene.js'
                                           
import { fitSheets } from './game/weather.js'
import { createArt } from './art.js'
                                
import { boxState, Box, openBox, pickRow, rowsOf, scroller, scrollRows, typeKey } from './box.js'
import { ballButton, labelOf, pressBall } from './button.js'
                                     
import { Cut, longest, rendering, reread, scene, theme, timed, took, viewport, zoom } from './cells.js'
import { agentPages, connectKey, connectState, ConnectView, openConnect } from './connect-view.js'
import {
  drawTags,
  EDGE,
  fitMoves,
  LOW,
  MORE_ICON,
  moveFace,
  sayMove,
  SIGN,
  SIGN_HEIGHT,
  SIGN_HOVER,
  SIGN_TEXT,
  tagsOf,
  textWidth,
} from './fight-signs.js'
                                        
import { BEAT_MS, EARLY_MS, game } from './game.js'
                                            
import { goodPath } from './goods.js'
import { createIo, messageOf, safely } from './host.js'
                                     
import { layoutPage } from './install.js'
import { FAMILIES, font, icon, iconOf, typeIcon, widthOf } from './kit.js'
import { createPictures } from './pictures.js'
                                          
                                  
import { cell, cells, closeScreen, hasKeys, openScreen, overlay, point, pressKey, Screen } from './screen.js'
                                     
import { deskState, lendArt, openDesk, playDesk, Shell, windows } from './shell.js'
import { sharePages } from './shared.js'
import { createSheets } from './sheets.js'
                                      
import { isSameScene, P, SIZES, snapTo } from './strip.js'
import { LINE } from './update.js'
                                    

// Cells at the normal size; the small one is the game's to know.
const ROWS = (SIZES.normal - 1) / P / 2
// How often it looks where it stands and whether it is in sight, but for a drag, which it follows on every beat:
// Herdr's answers cost more than the rest of a beat.
const LOOK_MS = 250
// How often the ball beats beside a strip, which drives the game.
const BALL_MS = 1000
const SNAP_MS = 400

              
             
               
                                             
                 
                                           
                  
               
                        
                    
 
// The strip's own block, hidden when anything around it is, or in a tab behind another; undefined when the layout has none.
// `opens`: what brings it into sight, from the inside out, as only a child that isn't hidden can be chosen.
function blockIn(node       , around        = [])                    {
  const opens        = node.hidden ? [['layout.show', { id: node.id }], ...around] : around
  // The button is a copy too, told apart by its props.
  if (node.content?.mod === 'pokemon' && !node.content.props?.view) return { ...node, hidden: opens.length > 0, opens }
  const { id, type, active, children = [] } = node
  const seen = children.filter(child => !child.hidden)
  // As Herdr has it: the first one where the one chosen is hidden or gone.
  const front = type === 'stack' ? (seen.find(child => child.id === active) ?? seen[0]) : null
  for (const child of children) {
    const isBehind = type === 'stack' && child !== front
    const found = blockIn(child, isBehind ? [['layout.select', { stack: id, child: child.id }], ...opens] : opens)
    if (found) return found
  }
}

// The game draws one strip. Should there be several copies, the first in sight gives it its width and its height.
let leader                 = null
// When it last did. Silent for longer than Herdr lets anything go on, it was dropped without `close`: another one leads.
let ledAt = 0
const SILENT_MS = 1000
// Every copy but the screen's, the button and the box first: they are in sight when the strip is not, and Herdr sends a
// command only to the copies in sight.
let copies            = []
// The one that answers a command, which each of them hears.
const chief = () => leader ?? copies[0]
// Where the scene was last clicked, in whichever copy.
let clicked       = { x: 0, bottom: 0 }
// Set by the e2e tests: the window counts as in sight, as nothing can uncover it on a locked screen.
let isWatched = false
// Made of six programs, which take Windows a second or more: once for all copies.
let outside                     
let pictures                      
// The windows' pictures.
let art                 
// What the e2e tests follow, in a test's Herdr only.
             
               
                
                
               
                                           
              
                  
                
                
                 
                        
               
              
                  
                
                                                          
                
            
              
 
let test              = null
const toasts           = []
let later = 0
const { random } = Math
// Herdr tells the person that it stopped a render, in red over the strip, and no one else.
function tellStopped() {
  if (!rendering.what) return
  took(rendering.what, rendering.at)
  const { sky, mood } = game.state()                                      
  console.error(
    `Pokémon: Herdr stopped a render of the ${rendering.what}${test ? ` after "${test.command}"` : ''}, ${sky?.join(' ')} ${mood ?? ''}`,
  )
  rendering.what = ''
}
const startedAt = Date.now()
const SIGN_INK = '#ffd75e'
const [COIN, COIN_INK, GAIN] = ['#ffc83d', '#5c3d00', '#8ff0a4']         
const SIGN_PAD = 10
const SIGN_ICON = 15
const DUE = 'Click to choose your first partner'
const SIGN_GAP = 6
// What Menu takes with the edges around it, its word of that, and the coin with the gap beside it.
const MENU_WIDTH = 110
const MENU_WORD = 42
const COIN_WIDTH = 22
// A notice: its letters are 0.61 of their size wide, as in `widthOf`.
const NOTICE = { text: 13, line: 20, letter: 8, pad: 12 }
const SLIDE = { duration: 180, easing: 'ease-out' }         
// So long the pages beside Menu stay once the pointer has left them.
const FAN_MS = 1500
const START_MS = 3000
// Its circle is four fifths of it.
const BALL_ICON = 22
// Of how many there are, and of a ball that would do no better than the free one.
const [COUNT_INK, OFF_INK] = ['#b4b9c6', '#a8adba']         
// Past the edge of an open row, where it still has the pointer. Shut, what walks under it is near.
const SLACK = 16
const DIVIDER = 1

const row = (id        ) =>
  h_flex()
    .id(id)
    .flex_none()
    .rounded(SIGN_HEIGHT / 2)
    .bg(SIGN)
    .text_color('#ffffff')
    .text_size(SIGN_TEXT)
    .font_family(font())
    .font_semibold()
    .whitespace_nowrap()
// Herdr slides it to its new width by itself.
const slide = (width        , children           ) =>
  h_flex().flex_none().items_center().overflow_hidden().w(width).transition('width', SLIDE).children(children)
const divider = () => div().flex_none().w(DIVIDER).h(14).bg('#ffffff40')
const wide = (text        ) => textWidth(text) + 2 * SIGN_PAD

// What a ball says beside its picture, and what a screen reader says of it.
                               
const ballTexts = ({ count, isBest, off }         , name        , hasCount = true) =>
  (
    [
      [name, off ? OFF_INK : '#ffffff'],
      [isBest ? 'best' : '', GAIN],
      [hasCount ? (count === null ? 'free' : `×${count}`) : '', off ? OFF_INK : COUNT_INK],
    ]              
  ).filter(([text]) => text)
const ballWidth = (texts            ) =>
  texts.reduce((sum, [text]) => sum + SIGN_GAP + textWidth(text), BALL_ICON + 2 * SIGN_PAD)
const sayBall = ({ name, count, isBest, off }         ) =>
  [name, count === null ? 'free' : `${count} left`, off, isBest && 'your best'].filter(Boolean).join(', ')
// Of the ball that flies, with its name and without.
const ballForms = ({ next, rows }       ) => {
  const flies = rows.find(b => b.id === next) 
  const own = { ...flies, isBest: false }
  return [ballTexts(own, own.name), ballTexts(own, ''), []]
}
const moneyOf = (pills                 ) =>
  (pills.find(p => p.element === 'shop')?.lines ?? []).map(runs =>
    runs
      .map(([text]) => text)
      .join('')
      .replace(/[🛒₽ ]/gu, ''),
  )
                                                
                           
const isWindow = (name        )               => name in windows.views

export default class Pokemon extends View {
  width = 0
  error = ''
  // This copy is the window over the chat, not the strip.
  screen                = null
  // This copy is the command box or the dialog of the agents, or the button.
  box                                   = null
  isButton = false
  // Before the yes to adding the strip nothing is brought over or saved.
  isAdding = false
  seen = -1
  lookedAt = 0
  screenSeen = -1
  isInSight = false
  // The next render was asked for here, and not by Herdr, whose settings or theme may then be others.
  isOwn = false
  // What it is to show, as its views have it: the game may have gone on by then.
  ready               = null
  block                   
  // The height last asked for, and one the person dragged to: how long it has stayed.
  height = 0
  dragged                                              = null
  // When it was last drawn anew, and how long the time before that one: what glides is under way for about as long.
  drawnAt = 0
  glideMs = 0
  // When its next beat is due.
  beatAt = 0
  // The landscape, and all that is in front of it: each in a view of its own, or a step of the party would draw the rest
  // of the strip anew. Null: Herdr refused one, and the strip draws all of it itself.
  land                = null
  figures                = null
  parts                                            
  // Those of the two that were drawn before all their pictures were there.
  partial = new Set        ()
  sheets                = null
  signed = ''
  cut = new Cut()
  cuts = { land: new Cut(), figures: new Cut() }
  // How far the notice is scrolled, and which it was.
  scroll               
  noticed = ''
  // Which of the two rows is out, the pages beside Menu or the balls, and whether it stays so without the pointer.
  // `turn`: how often that came or went.
  out             = null
  isPinned = false
  turn = 0
  // The keyboard's place on the balls' sign, and whether the last press there was by a key.
  handle              
  isByKeys = false
  // For the e2e tests: the signs there are, what a screen reader says of them, and what the money's says.
  presses = new Map                               ()
  said           = []
  money           = []
  // The signs of a fight, and where its row lies: the moves, what is happening, or the sign that one can fight. It stays
  // where it came, though its Pokémon walks on: the pointer is on its way. `isLow`: on a line of its own.
  fight                    = null
  row                                                                  = null

  init(_props         , cx              ) {
    if (checking()) return
    const given        = props() ?? {}
    if (given.view === 'screen') return void (this.screen = new Screen(given, cx))
    this.scroll = ScrollHandle.new()
    this.handle = cx.focus_handle()
    this.isButton = given.view === 'button'
    if (given.view === 'connect') {
      const { how } = given
      const pages =
        how === 'add' || how === 'remove'
          ? [
              layoutPage(how, herdr, async () => {
                await art?.clear()
                await pictures?.clear()
              }),
            ]
          : how === 'connect' || how === 'disconnect'
            ? agentPages(how)
            : sharePages(how , { ...game, restart: () => this.restart() })
      this.isAdding = how === 'add'
      this.box = new ConnectView(given.overlay , pages, cx)
    } else if (given.view === 'desk') this.box = new Shell(given, cx)
    else if (given.overlay) this.box = new Box(given.overlay, cx)
    if (this.isButton || this.box) copies.unshift(this)
    else copies.push(this)
    this.listen(cx)
    cx.spawn(cx => this.start(cx))
  }

  async start(cx              ) {
    // Herdr can cut off any of this without a word, and it would never beat: then it begins again. The first to get
    // through counts, should one be slow only.
    cx.timer.after(START_MS, cx => {
      if (!this.beatAt && !this.error && copies.includes(this)) cx.spawn(cx => this.start(cx))
    })
    try {
      let io = outside
      if (!io) {
        io = await createIo(herdr, openBox)
        const later = Number((await io.exec('printenv', ['POKEMON_E2E'], { timeout: 5000 })).stdout)
        if (later && !test) this.follow(io, later)
        if (this.beatAt || this.error) return
        outside = io
      }
      pictures ??= createPictures({ exec: io.exec, writeTextFile: herdr.writeTextFile, appHome: herdr.appHome })
      lendArt((art ??= createArt(io, herdr.appHome())))
      if (!this.isAdding) game.start(io)
      if (this.box instanceof ConnectView) void this.box.show(io)
      this.goOn(cx)
    } catch (err) {
      if (this.beatAt) return
      console.error(`Pokémon: ${err}`)
      this.error = `The Pokémon can't start: ${err instanceof Error ? err.message : err}`
      game.failed = this.error
      if (this.box instanceof ConnectView) this.box.fail(this.error)
      cx.notify()
    }
  }

  goOn(cx              ) {
    const ms = !leader
      ? LOOK_MS
      : this.isButton || this.box instanceof Shell
        ? BALL_MS
        : (game.isBatched() ? 2 : 1) * BEAT_MS
    // A timer comes late, by up to 16 ms on Windows, and the game with it: while a visitor or a ball is there the next
    // beat makes up for it, by less than the game takes for early.
    const now = Date.now()
    const late = game.isVisited() ? Math.min(EARLY_MS - 1, Math.max(0, now - this.beatAt)) : 0
    this.beatAt = now + ms - late
    cx.timer.after(ms - late, cx => {
      // Herdr runs a timer that was due when it closed the copy, which must not lead again.
      if (!copies.includes(this)) return
      const from = Date.now()
      this.goOn(cx)
      tellStopped()
      if (this.cut.isDue()) cx.notify()
      for (const name of ['land', 'figures']         )
        if (this.cuts[name].isDue() && this.parts) cx.notify(this.parts[name])
      if (leader !== this && Math.abs(Date.now() - ledAt) >= SILENT_MS) leader = null
      // The leader's beats alone, or a frame drawn on another copy's would come early and the next one late.
      if (!leader || leader === this)
        game.beat(work => {
          cx.timer.after(0, cx => {
            cx.spawn(async cx => {
              await work()
              this.watch(cx)
            })
          })
        })
      pictures .make()
      this.watch(cx)
      if (leader === this) ledAt = Date.now()
      took('a beat', from)
    })
  }

  startAgain(cx         ) {
    // Pressed twice before the repaint, it starts once.
    if (!this.error) return
    this.error = ''
    cx.spawn(cx => this.start(cx))
  }

  close() {
    if (this.screen) return this.screen.close()
    this.box?.close()
    this.release()
    // Herdr closes a copy that it only made to check the mod too.
    this.scroll?.release()
    this.handle?.release()
    copies = copies.filter(copy => copy !== this)
    if (leader === this) {
      leader = null
      game.view('strip', 0, ROWS)
      closeScreen()
    }
    game.cutOff()
  }

  watch(cx              ) {
    // Closed meanwhile, it must not lead again.
    if (!copies.includes(this)) return
    if (test && chief() === this) this.publish(test)
    if (this.isButton || this.box) return
    if (
      !leader ||
      this.dragged ||
      Math.abs(Date.now() - this.lookedAt) >= LOOK_MS ||
      this.screenSeen !== game.changes('screen')
    )
      this.look()
    const isBehind = pictures .isBehind()
    // Under an evolution or a crossing nothing moves, as when it covered the band.
    if ((this.seen === game.changes('strip') && !isBehind) || !this.isInSight || game.screen() === 'scene') return
    this.seen = game.changes('strip')
    const drawn = this.view()
    const was = { land: this.land, figures: this.figures }
    if (drawn?.kind === 'pixels') {
      const { scene } = drawn
      // Where they stand is not of the landscape: it would be drawn anew at each step.
      this.land = { ...scene, spots: undefined, layers: scene.layers.slice(0, scene.land) }
      this.figures = { ...scene, layers: scene.layers.slice(scene.land), land: 0 }
      // Or the first picture after a notice would show who was there before it.
    } else this.land = this.figures = null
    this.layRow(drawn)
    const { scene = null, ...signs } = drawn?.kind === 'pixels' ? drawn : {}
    const signed = JSON.stringify([
      drawn?.kind,
      signs,
      this.row,
      scene?.width,
      scene?.height,
      this.width,
      zoom(),
      game.trouble(),
    ])
    const isAll = isBehind || signed !== this.signed
    const moved = (['land', 'figures']         ).filter(
      name => isAll || this.partial.has(name) || (this[name] && !isSameScene(was[name] , this[name])),
    )
    if (!moved.length) return
    // A little longer, or it would stand still whenever a frame is late; the clock may have been set back.
    const now = Date.now()
    this.glideMs = Math.min(150, Math.max(BEAT_MS, now - this.drawnAt)) * 1.2
    this.drawnAt = now
    if (test) test.asked++
    if (this.parts !== null) {
      const isNew = !this.parts
      try {
        if (drawn?.kind === 'pixels') {
          this.parts ??= { land: this.part('land', cx), figures: this.part('figures', cx) }
          ;(this.sheets ??= createSheets(pictures )).prepare(this.all() , cx)
        }
        for (const name of this.parts ? moved : []) cx.notify(this.parts [name])
      } catch (err) {
        this.release()
        // Views die with the call they were made in when Herdr cuts that off: made anew at the next beat.
        if (!isNew) return void Object.assign(this, { signed: '', seen: -1 })
        console.error(`Pokémon: drawn without views: ${err}`)
        this.parts = null
      }
    }
    // The strip itself has its signs and its size.
    if (this.parts && signed === this.signed) return
    this.signed = signed
    this.ready = drawn
    this.isOwn = true
    cx.notify()
  }

  all()                {
    const { land, figures } = this
    return land && figures && { ...land, layers: [...land.layers, ...figures.layers] }
  }

  part(name                    , cx              )         {
    const strip = this
    class Part extends View {
               render() {
        const of = strip[name]
        // Asked for after a cut while a notice stands there: nobody to draw.
        if (!of) return div()
        const cut = strip.cuts[name]
        cut.isCut = true
        const boxes = timed(`${name} at ${zoom()}`, () =>
          div()
            .children(strip.boxes(of))
            .children(name === 'figures' ? strip.tags(of) : []),
        )
        cut.isCut = false
        if (pictures .isWhole()) strip.partial.delete(name)
        else strip.partial.add(name)
        return boxes.relative().size_full()
      }
    }
    // Herdr's types call it a constructor.
    return (cx                                                 ).new(Part)
  }

  boxes(of        )            {
    const from = Date.now()
    const shown = test && of.land !== 0 ? this.counted(test, of) : pictures 
    const out = scene(of, P, P * zoom(), shown, this.glideMs, this.sheets)
    if (test) {
      if (of !== this.land) test.frames++
      test.drawMs += Date.now() - from
    }
    return out
  }

  // The signs that go with the Pokémon: drawn with them, to go as smoothly.
  tagsIn(of        ) {
    return this.fight ? tagsOf(this.fight, of, this.width / zoom(), Boolean(this.row?.isLow)) : []
  }

  tags(of        )            {
    return drawTags(this.tagsIn(of), this.glideMs)
  }

  release() {
    this.sheets?.release()
    this.sheets = null
    // Herdr refuses for one that is gone already.
    for (const part of Object.values(this.parts ?? {})) safely(() => part.release())
    this.parts = undefined
  }

  look() {
    reread()
    this.lookedAt = Date.now()
    this.screenSeen = game.changes('screen')
    const block = (this.block = blockIn(layout()         ))
    this.isInSight = !block?.hidden && (isWatched || Boolean(window()?.visible))
    // Herdr doesn't tell that the pointer left what is hidden under it.
    if (!this.isInSight && !this.isPinned) this.out = null
    if (this.isInSight) leader ??= this
    else if (leader === this) leader = null
    if (!leader) game.view('strip', 0, ROWS)
    if (leader === this) {
      this.view()
      if (block?.size?.px !== undefined) this.fit(block.id , block.size.px)
      openScreen(clicked)
    } else if (!leader) closeScreen()
  }

  view()               {
    fitSheets(P * zoom())
    return game.view('strip', leader ? Math.ceil(leader.width / zoom() / P) : 0, ROWS)
  }

  // The block as tall as the size chosen. Once a drag has let it stay at another height, it snaps to the nearer size.
  fit(id        , px        ) {
    const drawn = this.view()
    if (drawn?.kind !== 'pixels') return
    const height = drawn.scene.height * P + 1
    if (height !== this.height) {
      this.height = height
      this.dragged = null
      if (px !== height) run('layout.resize', { id, px: height })
      return
    }
    if (px === height) return void (this.dragged = null)
    if (this.dragged?.px !== px) return void (this.dragged = { px, since: Date.now() })
    if (this.dragged.since === null || Math.abs(Date.now() - this.dragged.since) < SNAP_MS) return
    // Once: a height that can't be had, or a size that can't be saved, isn't asked for over and over.
    this.dragged.since = null
    const size = snapTo(px)
    if (SIZES[size] === height) run('layout.resize', { id, px: height })
    else this.resize(size)
  }

  // The strip shows what was done. What wasn't, or with no strip to be seen, is told.
  ask(line        , isSeen               ) {
    void game.command('pokemon', line).then(answer => {
      if (!isSeen()) game.toast(answer)
    })
  }

  resize(size        ) {
    this.ask(`size ${size}`, () => Boolean(leader) && (game.state()                     ).size === size)
  }

  render(_cx         )          {
    tellStopped()
    if (!this.isOwn) reread()
    const { box, screen, ready } = this
    this.isOwn = false
    this.ready = null
    const what = `${this.isButton ? 'ball' : box instanceof Shell ? 'window' : box ? 'box' : screen ? 'screen' : 'strip'} at ${zoom()}`
    // The window over the chat sees to its own.
    const { cut } = screen ?? this
    cut.isCut = !(box instanceof Shell)
    const drawn = timed(what, () => this.draw(ready))
    cut.isCut = false
    return drawn
  }

  draw(ready               )          {
    if (this.screen) return this.screen.render()
    if (this.box) return this.box.render()
    if (this.isButton) {
      if (test) test.balls++
      return ballButton(blockIn(layout()         ))
    }
    const t = theme()
    const root = div()
      .id('root')
      .size_full()
      .relative()
      .overflow_hidden()
      .bg(t.surface )
      .on_size_change(size => {
        this.width = size.width
        this.lookedAt = 0
      })
    if (this.error) return root.child(this.notice(this.error, [['Try again', cx => this.startAgain(cx)]]))
    const trouble = game.trouble()
    if (trouble) return root.child(this.trouble(trouble))
    const drawn = ready ?? this.view()
    if (drawn?.kind !== 'pixels')
      return game.state().isOff
        ? root.child(
            this.notice('Your Pokémon are resting in their Poké Balls.', [
              ['Let them out', () => this.ask('on', () => !game.state().isOff)],
            ]),
          )
        : root
    this.layRow(drawn)
    const over = (part        ) => div().absolute().top(0).left(0).size_full().child(part)
    root.child(
      div()
        .id('scene')
        .absolute()
        .left(0)
        .bottom(0)
        .w(drawn.scene.width * P)
        .h(drawn.scene.height * P)
        .overflow_hidden()
        .on_mouse_down('left', (e, cx) => this.click(e, cx))
        .children(
          this.parts && this.figures
            ? [over(this.parts.land), over(this.parts.figures)]
            : [...this.boxes(this.all() ?? drawn.scene), ...this.tags(this.figures ?? drawn.scene)],
        ),
    )
    // Under Menu's pages, on a strip so narrow that they come this far down. It lets the click through to the scene.
    if (drawn.isDue)
      root.child(
        h_flex()
          .absolute()
          .top(SIGN_HEIGHT + 12)
          .left(6)
          .right(6)
          .justify_center()
          .child(
            div()
              .id('due')
              .role('status')
              .accessibility_label(DUE)
              .min_w(0)
              .px(SIGN_PAD)
              .py(4)
              .rounded(SIGN_HEIGHT / 2)
              .bg(SIGN)
              .text_color('#ffffff')
              .text_size(SIGN_TEXT)
              .font_family(font())
              .font_semibold()
              .child(DUE),
          ),
      )
    const signs = this.signs(drawn.pills, drawn.balls)
    // Under them, as Menu's pages may come down that far.
    return root.children([...this.fightRow(), signs])
  }

  // How many of the rain's, snow's, fog's and glints' pictures are to be seen, of how many: `late`.
  counted(test      , { layers }        )           {
    const late = new Set(layers.filter(l => l.isLate).map(l => l.img))
    test.late = [0, late.size]
    return {
      ...pictures ,
      of(img, scale, tint) {
        const file = pictures .of(img, scale, tint)
        if (file?.isLoaded && late.delete(img)) test.late[0]++
        return file
      },
    }
  }

  click(
    { position, local_position: at }                                                       ,
    cx                        ,
  ) {
    this.fan(null, cx)
    if (!at) return
    const { width, height } = viewport()
    clicked = { x: position.x / width, bottom: (height - position.y + at.y) / zoom() }
    const spot = { x: at.x / zoom() / P, y: at.y / zoom() / P }
    if (this.figures) showing(this.figures)
    // The sign over its head, or at its feet, is part of it.
    const [px, py] = [spot.x * P, spot.y * P]
    const on = (this.figures ? this.tagsIn(this.figures) : []).findLast(
      ({ tag }) => px >= tag.left && px < tag.left + tag.w && py >= tag.top && py < tag.top + tag.h,
    )?.tag.who
    this.send(typeof on === 'number' ? { moves: on } : on === 'wild' ? { foe: true } : spot, cx)
  }

  send(what                                                          , cx                        ) {
    cx.spawn(async cx => {
      await game.input('strip', what)
      this.watch(cx)
    })
  }

  press(element        ) {
    game.input('strip', { press: element })
  }

  // The pointer is at Menu and its pages or at the balls, or has left them: a hand that slipped off has time to come back.
  point(row     , isOver         , cx         ) {
    const turn = ++this.turn
    // Beside the moves there is no room for either: a press on it is what shuts them.
    if (isOver) return this.fight?.moves || this.fight?.words ? undefined : this.fan(row, cx)
    cx.timer.after(FAN_MS, cx => {
      if (turn === this.turn && this.out === row && !this.isPinned) this.fan(null, cx)
    })
  }

  fan(out            , cx         ) {
    if (this.out === out) return
    this.isPinned = false
    this.out = out
    cx.notify()
  }

  // For the keyboard, and to have it stay without the pointer: until it is pressed again, or the scene is.
  pin(row     , cx         ) {
    const isPinned = this.out !== row || !this.isPinned
    this.fan(isPinned ? row : null, cx)
    this.isPinned = isPinned
    if (isPinned && this.fight?.moves) this.send({ shut: true }, cx)
    cx.notify()
  }

  sign(
    id        ,
    label        ,
    onPress                       ,
    children           ,
    { pad, gap }                           = { pad: SIGN_PAD, gap: SIGN_GAP },
  ) {
    this.presses.set(id, onPress)
    this.said.push(label)
    return (
      Button.new(id)
        .accessibility_label(label)
        .tab_index(0)
        .flex_none()
        .cursor_pointer()
        .rounded(SIGN_HEIGHT / 2)
        .hover(s => s.bg(SIGN_HOVER))
        .focus(s => s.border(1).border_color(SIGN_INK))
        // Or the press would reach the scene under it as well.
        .on_mouse_down('left', (_e, cx) => {
          this.isByKeys = false
          cx.stop_propagation()
        })
        .on_click((_e, cx) => onPress(cx))
        .child(h_flex().h(SIGN_HEIGHT).px(pad).gap(gap).items_center().children(children))
    )
  }

  // The ball that flies at the next click, and beside it the others there are, the best one marked. `room`: what is left
  // beside Menu, which makes way for the open row where that is too little.
  balls(balls       , room        ) {
    const { next, rows } = balls
    const isOut = this.out === 'balls'
    const kinds = rows.filter(b => b.count !== 0)
    // Among the others alone one is called the best.
    const flies = { ...kinds.find(b => b.id === next) , isBest: false }
    const others = kinds.filter(b => b.id !== next)
    // Its form goes by its width shut, or the row would come under a pointer that is about to press the sign.
    const form = ballForms(balls).findIndex(texts => ballWidth(texts) <= room)
    // Where not even its picture fits, Menu goes without its word; or it makes room for Menu, as the money does.
    const isTight = form < 0
    const most = this.out === 'menu' ? room : room + MENU_WORD
    if (isTight && !isOut && ballWidth([]) > most) return { el: div() }
    const own = ballTexts(flies, form ? '' : flies.name, form === 0 || form === 1)
    const left = room - ballWidth(own)
    const whole = room + MENU_WIDTH - EDGE - SLACK
    const fan = isOut ? others : []
    const fanTexts = (isNamed         , hasCount         ) =>
      fan.map(b => ballTexts(b, isNamed ? b.name.replace(' Ball', '') : '', hasCount))
    const width = () => texts.reduce((sum, of) => sum + ballWidth(of), DIVIDER)
    let texts = fanTexts(true, true)
    if (width() > left) texts = fanTexts(false, true)
    const isAlone = isOut && width() > left
    const isUnder = width() > whole - ballWidth(own)
    if (isUnder) texts = fanTexts(false, false)
    // Two to a line at least, or the last ones would be past the small strip's edge.
    if (isUnder && Math.max(...texts.map(ballWidth)) * 2 > whole) texts = fan.map(() => [])
    const face = (b         , texts            ) => [
      image(goodPath(b.id) )
        .flex_none()
        .size(BALL_ICON)
        .opacity(b.off ? 0.45 : 1),
      ...texts.map(([text, ink]) => div().text_color(ink).child(text)),
    ]
    const says = `${flies.name} flies next, ${flies.count === null ? 'free' : `${flies.count} left`}`
    const label = others.length ? `${says}. Change the ball` : says
    const sign = this.sign('balls', label, cx => this.pin('balls', cx), face(flies, own)).track_focus(this.handle )
    const signs = fan.map((b, i) => {
      const label = sayBall(b)
      const sign = this.sign(`ball-${b.id}`, label, cx => this.use(b, cx), face(b, texts[i] )).tooltip(label)
      return isUnder ? sign : sign.flex_grow_1()
    })
    // The sign is the first for the Tab key, and stays where the pointer is.
    const line = row('balls-row').child(form ? sign.tooltip(label) : sign)
    const el = div()
      .id('balls-edge')
      .min_w(0)
      .pt(EDGE)
      .pr(EDGE)
      .pl(isOut ? SLACK : 0)
      .pb(isOut ? SLACK : 0)
      .on_hover((isOver, cx) => this.point('balls', isOver, cx))
      .on_key_down(({ key }, cx) => {
        this.isByKeys = true
        if (key === 'escape') this.shutBalls(cx)
      })
      .child(
        isUnder
          ? line.flex_col().items_end().child(h_flex().flex_wrap().justify_end().children(signs))
          : line
              .flex_row_reverse()
              .child(slide(signs.length ? width() : 0, signs.length ? [...signs, divider()] : []).justify_end()),
      )
    return { isAlone, isTight, el }
  }

  use({ id, name, off }         , cx         ) {
    if (off) return game.toast(`${name}: ${off}.`)
    this.shutBalls(cx)
    this.send({ ball: id }, cx)
  }

  // What the row of a fight shows, how wide it is and where it lies: between Menu and what is at the right, or under them.
  layRow(drawn              ) {
    const { fight = null, balls, pills = [], scene } = drawn?.kind === 'pixels' ? drawn : {}
    this.fight = fight
    const shown = this.shownRow()
    if (!shown || !scene) return void (this.row = null)
    const room = this.width / zoom()
    const { actor, w } = shown
    const [money] = moneyOf(pills)
    const rights = balls ? ballForms(balls).slice(0, 2).map(ballWidth) : [money ? wide(money) + COIN_WIDTH : 0]
    const isLow = this.out !== null || MENU_WIDTH + w + SIGN_GAP + Math.min(...rights) + EDGE > room
    const right = rights.find(it => MENU_WIDTH + w + SIGN_GAP + it + EDGE <= room) ?? 0
    const [from, to] = isLow ? [EDGE, room - EDGE] : [MENU_WIDTH, room - EDGE - right - SIGN_GAP]
    const middle = (scene.spots?.party[actor]?.x ?? 0) * P
    // The sign alone keeps near the one it stands over.
    const key = JSON.stringify([
      shown.kind,
      shown.kind === 'words' && shown.text,
      actor,
      room,
      isLow,
      shown.kind === 'hint' && Math.round(middle / 100),
    ])
    const wish = this.row?.key === key ? this.row.left : Math.round(middle - w / 2)
    this.row = { key, w, isLow, left: Math.max(from, Math.min(to - w, wish)) }
  }

  // One of the three at a time; the sign that one can fight makes way for an open row.
  shownRow() {
    const { words, moves, hint } = this.fight ?? {}
    const room = this.width / zoom() - 2 * EDGE
    if (words)
      return {
        kind: 'words',
        text: words.text,
        actor: words.actor,
        w: Math.min(room, textWidth(words.text) + 24),
      }         
    if (moves) return { kind: 'moves', moves, actor: moves.actor, ...fitMoves(moves.rows, room) }         
    if (hint && !this.out) return { kind: 'hint', hint, actor: 0, w: wide('Fight') + SIGN_ICON + SIGN_GAP }         
    return null
  }

  fightRow()            {
    const [shown, at] = [this.shownRow(), this.row]
    if (!shown || !at) return []
    const line = row('fight-row')
      .absolute()
      .top(at.isLow ? LOW : EDGE)
      .left(at.left)
      .w(at.w)
      .overflow_hidden()
      .transition('left', SLIDE)
      // Or a press between them would throw a ball.
      .on_mouse_down('left', (_e, cx) => cx.stop_propagation())
    if (shown.kind === 'words')
      return [
        line
          .role('status')
          .accessibility_label(shown.text)
          .h(SIGN_HEIGHT)
          .items_center()
          .justify_center()
          .child(div().min_w(0).text_ellipsis().child(shown.text)),
      ]
    if (shown.kind === 'hint') {
      const face = [icon('fight', SIGN_ICON, SIGN_INK), div().child('Fight')]
      return [line.child(this.sign('hint', shown.hint, cx => this.send({ moves: 0 }, cx), face))]
    }
    const { moves, names, fit } = shown
    const { actor, of, rows } = moves
    const buttons = rows.map((move, i) => {
      const name = sayMove(move, this.fight?.foe?.name)
      const colour = TYPE_COLOURS[move.type ?? 'normal'] ?? '#ffffff'
      const type = icon(move.type ? typeIcon(move.type) : 'minus', SIGN_ICON, colour)
      const face = moveFace(move, type, shown, names[i] )
      return this.sign(`move-${move.id}`, name, cx => this.send({ move: move.id }, cx), face, fit)
    })
    const more = this.sign(
      'more',
      `More: ${of}'s menu`,
      cx => this.send({ more: actor }, cx),
      [icon('more', MORE_ICON, '#ffffff')],
      fit,
    ).tooltip(`${of}'s menu`)
    return [
      line
        .role('group')
        .accessibility_label(`${of}'s moves`)
        .on_key_down(({ key }, cx) => key === 'escape' && this.send({ shut: true }, cx))
        .children([...buttons.flatMap(button => [button, divider()]), more]),
    ]
  }

  // By the pointer it leaves the keys where the person was typing.
  shutBalls(cx         ) {
    this.fan(null, cx)
    if (this.isByKeys) this.handle?.focus()
  }

  // Over the scene, whose clicks go through between them: the way into the window, and what there is to spend.
  signs(pills                 , balls        ) {
    this.presses.clear()
    this.said = []
    // Herdr doesn't tell that the pointer left what went from under it.
    if (!balls && this.out === 'balls') this.out = null
    const isOut = this.out === 'menu'
    // By their names, or on a narrow strip by their pictures, and there the money makes room.
    const named = isOut ? FAMILIES.reduce((sum, [, name]) => sum + wide(name), 0) : 0
    const isNarrow = this.width / zoom() < named + MENU_WIDTH
    const pages = (isOut ? FAMILIES : []).map(([to, name]) => {
      const shows = isNarrow ? icon(iconOf(to), SIGN_ICON, '#ffffff') : div().child(name)
      const page = this.sign(`menu-${to}`, `Open ${name}`, cx => (this.fan(null, cx), openDesk({ to })), [shows])
      return (isNarrow ? page.tooltip(name) : page).flex_grow_1()
    })
    const out = isNarrow ? pages.length * (SIGN_ICON + 2 * SIGN_PAD) : named
    // Without room beside Menu even for the pictures, they go under it.
    const isUnder = this.width / zoom() < out + MENU_WIDTH
    const [money, gain] = (this.money = moneyOf(pills))
    const coin = h_flex()
      .flex_none()
      .size(16)
      .items_center()
      .justify_center()
      .rounded_full()
      .bg(COIN)
      .border(1)
      .border_color('#fff1b8')
      .text_size(11)
      .line_height('14px')
      .font_bold()
      .text_color(COIN_INK)
      .child('₽')
    // What is left beside Menu and a fight's row: first for the money, then for what was earned.
    const taken = this.row && !this.row.isLow ? this.row.w + SIGN_GAP : 0
    const beside = this.width / zoom() - out - MENU_WIDTH - taken
    const room = beside - wide(money ?? '') - COIN_WIDTH
    const gained = gain && room >= wide(gain) ? gain : ''
    const purse =
      money && room >= 0
        ? row('money')
            .mt(EDGE)
            .mr(EDGE)
            .child(
              this.sign('shop', `You have ₽${money}. Open the Mart`, () => openDesk({ to: 'mart' }), [
                coin,
                div().child(money),
              ]),
            )
            .child(
              slide(
                gained ? wide(gained) - SIGN_PAD : 0,
                gained ? [div().pr(SIGN_PAD).text_color(GAIN).child(gained)] : [],
              ),
            )
        : div()
    const ball = balls && this.balls(balls, beside)
    const over = h_flex().absolute().top(0).left(0).right(0).items_start()
    if (ball?.isAlone) return over.child(div().flex_1()).child(ball.el)
    return over
      .child(
        div()
          .id('menu-edge')
          .min_w(0)
          .pt(EDGE)
          .pl(EDGE)
          .pr(isOut ? SLACK : 0)
          .pb(isOut ? SLACK : 0)
          .on_hover((isOver, cx) => this.point('menu', isOver, cx))
          .child(
            row('menu-row')
              .flex_wrap()
              .child(
                // Once it stays, its sign is what the next press does.
                this.sign(
                  'menu',
                  isOut ? (this.isPinned ? 'Close Menu' : 'Menu, open') : 'Menu',
                  cx => this.pin('menu', cx),
                  [
                    icon(isOut && this.isPinned ? 'x' : 'menu', SIGN_ICON, SIGN_INK),
                    ...(ball?.isTight ? [] : [div().child('Menu')]),
                  ],
                ),
              )
              .child(isUnder ? h_flex().flex_wrap().children(pages) : slide(out, isOut ? [divider(), ...pages] : [])),
          ),
      )
      .child(div().flex_1())
      .child(ball?.el ?? purse)
  }

  notice(text        , buttons                                      ) {
    const t = theme()
    // It takes the place of the signs, and Herdr doesn't tell that the pointer left them.
    this.out = null
    const room = (this.width || 1000) / zoom() - 2 * NOTICE.pad
    // On a narrow strip the buttons go under the words, which would be a letter wide beside them.
    const beside = buttons.reduce((left, [label]) => left - widthOf(label) * NOTICE.text - 22 - NOTICE.pad, room)
    const isUnder = beside < 150
    const rows = rowsOf(text, Math.max(1, Math.floor((isUnder ? room : beside) / NOTICE.letter)))
    const scroll = this.scroll 
    if (text !== this.noticed) scroll.scroll_to_item(0)
    this.noticed = text
    return (isUnder ? v_flex().justify_center() : h_flex().items_center())
      .size_full()
      .p(NOTICE.pad)
      .gap(NOTICE.pad)
      .text_size(NOTICE.text)
      .line_height(`${NOTICE.line}px`)
      .text_color(t.foreground )
      .on_key_down((e, cx) => {
        const by = { up: -1, down: 1, pageup: -1, pagedown: 1 }[e.key]
        if (!by) return
        scrollRows(scroll, by, e.key.length < 5 ? 1 : 0, rows.length, NOTICE.line)
        cx.stop_propagation()
        cx.notify()
      })
      .child(
        // What doesn't fit scrolls, and the buttons stay.
        scroller('notice', scroll, NOTICE.line, rows)
          .role('status')
          .accessibility_label(text)
          .when(!isUnder, el => el.flex_1().max_h_full()),
      )
      .child(
        h_flex()
          .flex_none()
          .when(isUnder, el => el.flex_wrap())
          .gap(isUnder ? 6 : NOTICE.pad)
          .children(
            buttons.map(([label, act], i) =>
              Button.new(`notice-${i}`)
                .accessibility_label(label)
                .tab_index(0)
                .max_w_full()
                .px(10)
                .py(5)
                .rounded(5)
                .bg(t.raised )
                .border(1)
                .border_color(t.input )
                .cursor_pointer()
                .hover(s => s.bg(t.hover ))
                .focus(s => s.border_color(t.accent ))
                .on_click((_e, cx) => act(cx))
                .child(label),
            ),
          ),
      )
  }

  trouble({ text, isAsking, isAway, isTrying }         ) {
    if (isAway) return this.notice(text, [[isTrying ? 'Trying…' : 'Try again', () => game.tryAgain()]])
    return isAsking
      ? this.notice("Start a new game? Your party stays in Claude Code and won't be brought over later.", [
          ['Yes, start new', () => void game.confirmNew()],
          ['Back', () => game.back()],
        ])
      : this.notice(text, [
          ['Try again', () => game.tryAgain()],
          ['Start new', () => game.startNew()],
        ])
  }

  // A click on the scene as Herdr reports it: at the right of the window, over the 28 points of the tests' status bar.
  eventAt(x        , y        ) {
    const { width, height } = viewport()
    const at = { x: x * P * zoom(), y: y * P * zoom() }
    const top = height - (28 + this.height - 1) * zoom()
    return { position: { x: width - this.width + at.x, y: top + at.y }, local_position: at }
  }

  restart() {
    // Herdr would come back without a test's folders, as the person's own.
    if (test) test.restarts++
    else run('app.restart')
  }

  // A click on the message about an update, or the palette. Told at once, also over a window and when the game can't start.
  copyUpdate(cx              ) {
    // The person's clipboard is no test's to change.
    if (test) test.copied = LINE
    else cx.write_to_clipboard(LINE)
    herdr.notify({ title: game.copied() })
  }

  switchSize() {
    const isSmall = (game.state()                     ).size === 'small'
    this.resize(isSmall ? 'normal' : 'small')
  }

  // `pokemon.<command>`, from the palette or a key the person bound.
  listen(cx              ) {
    const refused = (err         ) => {
      console.error(`Pokémon: ${err}`)
      safely(() => herdr.notify({ title: `Couldn't do that: ${messageOf(err)}` }))
    }
    cx.spawn(async () => {
      for (;;) {
        const [name = '', ...args] = (await nextCommand()).split(' ')
        if (chief() !== this) continue
        // One that Herdr refuses must not end this, or no entry would do anything any more.
        try {
          if (name === 'size') this.switchSize()
          else if (isWindow(name)) openDesk({ to: name })
          else if (name === 'about') openBox('about', true)
          else if (name === 'update') this.copyUpdate(cx)
          else if (name === 'updates') void game.switchUpdates().then(title => herdr.notify({ title }))
          else if (name === 'connect' || name === 'disconnect' || name === 'remove') openConnect(name)
          else if (name === 'share' || name === 'use' || name === 'stop') openConnect(name)
          // Nothing here is waited for: once one copy listens again later than another, Herdr gives each command to only
          // one of them, in turns.
          else if (test) this.play(test, name, args, cx).catch(refused)
        } catch (err) {
          refused(err)
        }
      }
    })
  }

  // For the e2e tests, as nothing outside can click a mod: `pokemon.<command>` does what the click would.
  async play(test      , name        , args          , cx              ) {
    test.command = [name, ...args].join(' ')
    if (name === 'timed') for (const what of Object.keys(longest)) delete longest[what]
    if (name === 'watched') isWatched = args[0] === 'yes'
    else if (name === 'click') this.click(this.eventAt(Number(args[0]), Number(args[1])), cx)
    else if (name === 'down' || name === 'move') {
      const [x, y] = args.map(n => Number(n) + 0.5)
      point(name, { x: x  * cell().width, y: y  * cell().height }, Number(args[2] ?? 1))
    } else if (name === 'key') {
      const [key = '', key_char] = args
      const modifiers = {
        shift: false,
        control: false,
        alt: false,
        platform: key === 'v' && !key_char,
        function: false,
      }
      if (connectState()) connectKey(key)
      else if (boxState()) typeKey(key, key_char ?? '')
      else pressKey({ key, keystroke: key, key_char, modifiers }, () => 'Paste')
    }
    // A line as a person types it, a letter at a time.
    else if (name === 'type') for (const c of args.join(' ')) typeKey('', c)
    else if (name === 'row') pickRow(Number(args[0]))
    else if (name === 'ball') pressBall(blockIn(layout()         ))
    else if (name === 'press') this.press(args[0] )
    // As the pointer comes to Menu or to the balls and goes; a press on one of the signs, if it is there.
    else if (name === 'point') leader?.point(args[1] === 'balls' ? 'balls' : 'menu', args[0] === 'over', cx)
    else if (name === 'sign') leader?.presses.get(args[0] )?.(cx)
    else if (name === 'desk') playDesk(args[0] , args[1] , args[2])
    else if (name === 'run') test.answer = await game.command(args[0] , args.slice(1).join(' '))
    // All that the game holds, as its windows have it.
    else if (name === 'holds') {
      const { party, box, bag, money, regions } = game.desk() ?? {}
      test.answer = JSON.stringify({ party, box, bag, money, regions })
    }
    // Every chance the game takes until `dice` alone gives them back: a throw catches, breaks free or flees as asked.
    else if (name === 'dice') Math.random = args.length ? () => (args.push(args.shift() ), Number(args.at(-1))) : random
    else if (name === 'later') later += Number(args[0])
    else if (name === 'quiet') test.isQuiet = args[0] === 'yes'
    else if (name === 'again') game.tryAgain()
    else if (name === 'new') game.startNew()
    else if (name === 'yes') void game.confirmNew()
    else if (name === 'back') game.back()
  }

  // `ahead`: the game's clock is this many ms ahead, for what depends on the hour.
  follow(io         , ahead        ) {
    const { toast, agents, exec } = io
    later = ahead
    io.now = () => Date.now() + later
    io.toast = (text, ms, action) => {
      toasts.push(text)
      if (action) all.action = action
      return toast(text, ms, action)
    }
    const all = (test = {
      asked: 0,
      frames: 0,
      drawMs: 0,
      balls: 0,
      told: 0,
      isQuiet: false,
      answer: '',
      agents: '',
      command: '',
      late: [0, 0],
      looks: 0,
      gits: 0,
      restarts: 0,
      copied: '',
      action: '',
      at: 0,
      last: '',
    })
    io.agents = () => {
      const seen = agents()
      all.agents = seen.map(a => a.status + (a.focused ? '*' : '')).join(' ')
      all.looks++
      return seen
    }
    io.exec = (cmd, args, opts) => {
      if (args.includes('git')) all.gits++
      return exec(cmd, args, opts)
    }
  }

  publish(test      ) {
    if (test.isQuiet || Date.now() - test.at < 200) return
    const { asked, frames, drawMs, balls, answer, late, agents, looks, gits, restarts, copied, action } = test
    const shown = cells()
    const lines = shown?.lines.map(runs => runs.map(([text]) => text).join('')) ?? []
    const strip = leader ?? copies.find(c => !c.isButton && !c.box)
    const state = {
      ...game.state(),
      lines,
      hits: shown?.hits ?? [],
      draws: game.changes('screen'),
      hasKeys: hasKeys(),
      overlay: overlay(),
      asked,
      frames,
      drawMs,
      answer,
      late,
      agents,
      looks,
      gits,
      restarts,
      copied,
      action,
      toasts,
      startedAt,
      height: strip?.block?.size?.px,
      width: strip?.width,
      out: strip?.out,
      signs: strip && [...strip.presses.keys()],
      said: strip?.said,
      words: strip?.fight?.words?.text,
      money: strip?.money,
      box: boxState(),
      connect: connectState(),
      desk: deskState(),
      longest: { ...longest },
      balls,
      label: labelOf(blockIn(layout()         )),
    }
    const text = JSON.stringify(state)
    if (text === test.last) return
    Object.assign(test, { at: Date.now(), last: text })
    setShared('pokemon.state', { ...state, told: test.told++ })
  }
}
