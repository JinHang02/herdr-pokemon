import { Button, h_flex, v_flex } from 'gpui-base'
import { div, View } from 'gpui-kit'
                                                              
import * as herdr from 'herdr'
import { checking, exec, layout, nextCommand, run, setShared, settings, theme, window } from 'herdr'

import { rows, textLines } from './cells.js'
import { game } from './game.js'
                                   
import { createIo } from './host.js'
                                     
import { SIZES, snapTo } from './strip.js'

// Points a sprite pixel takes: the scene is never stretched.
const P = 5
// Cells at the normal size; the small one is the game's to know.
const ROWS = (SIZES.normal - 1) / P / 2
const WATCH_MS = 50
const SNAP_MS = 400

                                                                                                                      
// The strip's own block, hidden when anything around it is; undefined when the layout has none.
function blockIn(node       , isHidden = false)                    {
  isHidden ||= Boolean(node.hidden)
  if (node.content?.mod === 'pokemon') return { ...node, hidden: isHidden }
  for (const child of node.children ?? []) {
    const found = blockIn(child, isHidden)
    if (found) return found
  }
}

const zoom = () => Number(settings().zoom) || 1

// The game draws one strip. Should there be several copies, the first in sight gives it its width and its height.
let leader                 = null
// Set by the e2e tests: the window counts as in sight, as nothing can uncover it on a locked screen.
let isWatched = false
const toasts           = []
const startedAt = Date.now()

export default class Pokemon extends View {
  width = 0
  error = ''
  seen = -1
  // The height last asked for, and one the person dragged to: how long it has stayed.
  height = 0
  dragged                                       = null
  // What the e2e tests follow, in a test's Herdr only.
  test                                                                                                        = null

  init(_props         , cx              ) {
    if (checking()) return
    cx.spawn(cx => this.start(cx))
    cx.timer.every(WATCH_MS, cx => this.watch(cx))
  }

  async start(cx              ) {
    try {
      const io = await createIo(herdr)
      if ((await exec('printenv', ['POKEMON_E2E'], { timeout: 5000 })).stdout.trim()) this.listen(cx, io)
      game.start(cx, io)
    } catch (err) {
      console.error(`Pokémon: ${err}`)
      this.error = `The Pokémon can't start: ${err instanceof Error ? err.message : err}`
      cx.notify()
    }
  }

  startAgain(cx         ) {
    // Pressed twice before the repaint, it starts once.
    if (!this.error) return
    this.error = ''
    cx.spawn(cx => this.start(cx))
  }

  close() {
    if (leader === this) leader = null
    game.cutOff()
  }

  watch(cx              ) {
    const block = blockIn(layout()         )
    const isInSight = !block?.hidden && (isWatched || Boolean(window()?.visible))
    if (isInSight) leader ??= this
    else if (leader === this) leader = null
    if (!leader) game.view('strip', 0, ROWS)
    if (leader === this) {
      this.view()
      if (block?.size?.px !== undefined) this.fit(block.id , block.size.px)
    }
    if (this.test && (leader ?? this) === this) this.publish(this.test, block)
    if (this.seen === game.changes() || !isInSight) return
    this.seen = game.changes()
    cx.notify()
  }

  view()               {
    return game.view('strip', leader ? Math.ceil(leader.width / zoom() / P) : 0, ROWS)
  }

  // The block as tall as the size chosen. Once a drag has let it stay at another height, it snaps to the nearer size.
  fit(id        , px        ) {
    const drawn = this.view()
    if (drawn?.kind !== 'pixels') return
    const height = drawn.img.height * P + 1
    if (height !== this.height) {
      this.height = height
      this.dragged = null
      if (px !== height) run('layout.resize', { id, px: height })
      return
    }
    if (px === height) return void (this.dragged = null)
    if (this.dragged?.px !== px) return void (this.dragged = { px, since: Date.now() })
    if (Date.now() - this.dragged.since < SNAP_MS) return
    // Once: a height that can't be had, or a size that can't be saved, isn't asked for over and over.
    this.dragged.since = Infinity
    const size = snapTo(px)
    if (SIZES[size] === height) run('layout.resize', { id, px: height })
    else void game.command('pokemon', `size ${size}`)
  }

  render(_cx         )          {
    const t = theme()
    const root = div()
      .id('root')
      .size_full()
      .relative()
      .overflow_hidden()
      .bg(t.background )
      .on_size_change(size => {
        this.width = size.width
      })
    if (this.error) return root.child(this.notice(this.error, [['Try again', cx => this.startAgain(cx)]]))
    const trouble = game.trouble()
    if (trouble) return root.child(this.trouble(trouble))
    const drawn = this.view()
    if (drawn?.kind !== 'pixels')
      return game.state().isOff ? root.child(this.notice('Your Pokémon are resting in their Poké Balls.', [])) : root
    const from = Date.now()
    root.child(
      v_flex()
        .id('scene')
        .absolute()
        .left(0)
        .bottom(0)
        .on_mouse_down('left', ({ local_position: at }) => {
          if (at) this.click(at.x / zoom() / P, at.y / zoom() / P)
        })
        .children(rows(drawn.img, P)),
    )
    if (this.test) {
      this.test.frames++
      this.test.drawMs += Date.now() - from
    }
    return root.children(drawn.pills.map((pill, i) => this.pill(pill, i > 0)))
  }

  click(x        , y        ) {
    game.input('strip', { x, y })
  }

  press(element        ) {
    game.input('strip', { press: element })
  }

  pill({ element, lines }                                 , isRight         ) {
    const pill = Button.new(element)
      .accessibility_label(element === 'region' ? 'Open the ticket shop' : 'Open the PokéMart')
      .tab_index(0)
      .absolute()
      .top(6)
      .text_size(13)
      .line_height('20px')
      .font_family(String(settings().font_family))
      .cursor_pointer()
      .focus(s => s.border(1).border_color(theme().accent ))
      // Or the press would reach the scene under it as well.
      .on_mouse_down('left', (_e, cx) => cx.stop_propagation())
      .on_click(() => this.press(element))
      .child(v_flex().children(textLines(lines)))
    return isRight ? pill.right(6) : pill.left(6)
  }

  notice(text        , buttons                                      ) {
    const t = theme()
    return h_flex()
      .size_full()
      .p(12)
      .gap(12)
      .items_center()
      .text_size(13)
      .text_color(t.foreground )
      .child(div().flex_1().min_w(0).child(text))
      .children(
        buttons.map(([label, act]) =>
          Button.new(label)
            .flex_none()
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
      )
  }

  trouble({ text, isAsking }                                     ) {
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

  // For the e2e tests, as nothing outside can click a mod: `pokemon.<command>` does what the click would.
  listen(cx              , io         ) {
    const { toast } = io
    io.toast = (text, ms) => {
      toasts.push(text)
      toast(text, ms)
    }
    const test = (this.test = { frames: 0, drawMs: 0, isQuiet: false, answer: '', at: 0, last: '' })
    cx.spawn(async () => {
      for (;;) {
        const [name = '', ...args] = (await nextCommand()).split(' ')
        if (name === 'watched') isWatched = args[0] === 'yes'
        // Every copy hears a command.
        else if (leader !== this) continue
        else if (name === 'click') this.click(Number(args[0]), Number(args[1]))
        else if (name === 'press') this.press(args[0] )
        else if (name === 'run') test.answer = await game.command(args[0] , args.slice(1).join(' '))
        else if (name === 'quiet') test.isQuiet = args[0] === 'yes'
        else if (name === 'again') game.tryAgain()
        else if (name === 'new') game.startNew()
        else if (name === 'yes') void game.confirmNew()
        else if (name === 'back') game.back()
      }
    })
  }

  publish(test                              , block                   ) {
    if (test.isQuiet || Date.now() - test.at < 200) return
    // Nothing in Herdr shows the screen yet: this is its size, for the state to tell what is on it.
    game.view('screen', 100, 24)
    const { frames, drawMs, answer } = test
    const state = { ...game.state(), frames, drawMs, answer, toasts, startedAt, height: block?.size?.px, width: this.width }
    const text = JSON.stringify(state)
    if (text === test.last) return
    Object.assign(test, { at: Date.now(), last: text })
    setShared('pokemon.state', state)
  }
}
