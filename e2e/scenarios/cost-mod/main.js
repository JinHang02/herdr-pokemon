import { div, image, View } from 'gpui-kit'
import { nextCommand, setShared, window } from 'herdr'

const P = 5
const at = (it, x, y, w, h) =>
  it
    .absolute()
    .left(x * P)
    .top(y * P)
    .w(w * P)
    .h(h * P)
const picture = (name, x, y, w, h) => at(image(`mods/cost-pictures/${name}.svg`), x, y, w, h)
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i))
const land = () => picture('land', 0, 0, 324, 28)
const cut = () => at(div(), 0, 0, 324, 27).overflow_hidden()

// Every way of drawing cost.mjs measures: how often the script draws it anew, and what it draws at step `n`.
const WAYS = {
  still: [0, () => []],
  empty: [100, () => []],
  // Rain as it was: 40 pictures, each cut off by a box of its own.
  boxed: [100, n => [land(), ...times(40, i => cut().child(picture('one', (i % 7) * 64 - 60, (n % 31) - 31, 64, 31)))]],
  // The same 40, cut off together.
  bare: [100, n => [land(), cut().children(times(40, i => picture('one', (i % 7) * 64 - 60, (n % 31) - 31, 64, 31)))]],
  // Rain as it is: about 24, most of them twice as high.
  tall: [100, n => [land(), cut().children(times(24, i => picture('two', (i % 7) * 64 - 60, (n % 31) - 31, 64, 62)))]],
  // Each sheet as wide as the strip.
  wide: [100, n => [land(), cut().children(times(3, i => picture('six', i * 9 - 60, (n % 31) - 31, 384, 62)))]],
  // Herdr's own animations: ten steps a second, and its smooth ones.
  frames: [0, () => [div().id('frames').frames(['.', ':'], 100)]],
  loop: [0, () => [div().id('loop').absolute().w(5).h(5).left(0).loop('left', { from: 0, to: 500, period: 4000 })]],
  // Twenty timers a second that do nothing.
  timers: [0, () => []],
}

export default class Cost extends View {
  init(_props, cx) {
    this.way = 'still'
    this.step = 0
    this.turn = 0
    cx.spawn(async cx => {
      for (;;) {
        this.way = (await nextCommand()).split(' ')[1]
        this.go(cx, ++this.turn)
        cx.notify()
      }
    })
    cx.timer.every(500, () => setShared('cost.seen', Boolean(window()?.visible)))
  }

  go(cx, turn) {
    const every = this.way === 'timers' ? 50 : WAYS[this.way][0]
    if (!every) return
    cx.timer.after(every, cx => {
      if (turn !== this.turn) return
      this.go(cx, turn)
      if (this.way === 'timers') return
      this.step++
      cx.notify()
    })
  }

  render() {
    return div().id('cost').size_full().relative().overflow_hidden().children(WAYS[this.way][1](this.step))
  }
}
