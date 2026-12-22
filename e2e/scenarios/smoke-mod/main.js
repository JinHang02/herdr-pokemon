import { h_flex } from 'gpui-base'
import { View } from 'gpui-kit'
import { agents, appHome, exec, home, readTextFile, setShared, shared, theme, window } from 'herdr'

// Publishes what a mod sees of this Herdr, for smoke.mjs to check.
export default class Smoke extends View {
  init(_props, cx) {
    this.count = (shared('smoke.starts') ?? 0) + 1
    this.agents = ''
    setShared('smoke.agents', '')
    setShared('smoke.starts', this.count)
    // From a timer: a window that isn't on screen renders nothing.
    cx.timer.every(200, cx => {
      const seen = agents()
        .map(a => a.status)
        .join(' ')
      if (seen === this.agents) return
      setShared('smoke.agents', (this.agents = seen))
      cx.notify()
    })
    cx.spawn(async () => {
      const env = (await exec('env')).stdout
      const store = await readTextFile(`${appHome()}/data/pokemon/store.json`)
      setShared('smoke.sees', { env, store, home: home(), appHome: appHome(), visible: window()?.visible })
    })
  }

  render() {
    return h_flex()
      .id('smoke')
      .size_full()
      .p(20)
      .gap(20)
      .bg(theme().surface)
      .text_color(theme().foreground)
      .on_size_change(size => setShared('smoke.size', size))
      .child(`Smoke mod, start ${this.count}`)
      .child(`agents: ${this.agents || 'none'}`)
  }
}
