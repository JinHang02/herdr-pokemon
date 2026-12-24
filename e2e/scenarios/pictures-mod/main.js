import { h_flex, v_flex, v_virtual_list, VirtualListScrollHandle } from 'gpui-base'
import { div, image, View } from 'gpui-kit'
import * as herdr from 'herdr'

import { createArt } from './art.js'
import { SPECIES } from './game/species-data.js'
import { createIo } from './host.js'

// The first 60 species in a window, and the one chosen in large, as a silhouette too: what the game's windows do with
// their pictures, for pictures.mjs to drive.
const COLUMNS = 6
const ROWS = 10
const SIDE = 96
const NAMES = Object.keys(SPECIES).slice(0, ROWS * COLUMNS)
let art
let win = null
let overlay
let isShiny = false

export default class Pictures extends View {
  init(_props, cx) {
    if (herdr.props()?.overlay) {
      win = this
      this.scroll = VirtualListScrollHandle.new()
      this.seen = -1
      this.shown = null
      this.told = 'null'
      cx.timer.every(50, cx => {
        if (win !== this) return
        art.make()
        const shown = JSON.stringify(this.shown)
        if (shown !== this.told) herdr.setShared('pictures.shown', JSON.parse((this.told = shown)))
        if (this.seen === art.changes()) return
        this.seen = art.changes()
        cx.notify()
      })
      return
    }
    cx.spawn(async () => {
      art = createArt(await createIo(herdr, () => {}), herdr.appHome())
      const does = {
        open: () => void (overlay = herdr.openOverlay({ mod: 'pictures-mod', kind: 'window' })),
        close: () => void herdr.closeOverlay(overlay),
        shiny: () => void (isShiny = true),
        scroll: row => win.scroll.scroll_to_item(Number(row)),
        clear: () => art.clear(),
      }
      herdr.setShared('pictures.done', '')
      for (;;) {
        const command = await herdr.nextCommand()
        const [name, arg] = command.split(' ')
        await does[name](arg)
        herdr.setShared('pictures.done', command)
      }
    })
  }

  close() {
    if (win !== this) return
    win = null
    herdr.setShared('pictures.shown', null)
    return art.close()
  }

  render() {
    if (win !== this) return div()
    const t = herdr.theme()
    const picture = art.draw()
    const [large, shape] = [{}, { ink: '#808080' }].map(how =>
      picture('charizard', { size: 240, form: 'mega-x', isShiny, ...how }),
    )
    const list = v_virtual_list('list', ROWS, SIDE, String, ({ start, end }) => {
      const picture = art.draw('list')
      const rows = Array.from({ length: end - start }, (_, i) =>
        NAMES.slice((start + i) * COLUMNS, (start + i + 1) * COLUMNS).map(name => picture(name, { size: 64, isShiny })),
      )
      const shown = rows.flat()
      this.shown = { start, end, isLarge: Boolean(large && shape), missing: shown.filter(path => !path).length }
      return rows.map(row =>
        h_flex()
          .h(SIDE)
          .children(
            row.map(path =>
              div()
                .size(80)
                .m(8)
                .rounded(10)
                .bg(t.surface)
                .when(path, el => el.child(image(path).size(64).m(8))),
            ),
          ),
      )
    })
    return h_flex()
      .size_full()
      .bg(t.background)
      .child(
        div()
          .w(COLUMNS * SIDE)
          .h_full()
          .child(list.track_scroll(this.scroll).size_full()),
      )
      .child(
        v_flex()
          .p(20)
          .when(large, el => el.child(image(large).size(240)))
          .when(shape, el => el.child(image(shape).size(240))),
      )
  }
}
