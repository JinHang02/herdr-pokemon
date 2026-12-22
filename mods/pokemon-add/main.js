import { View, div } from 'gpui-kit'
import { checking, closeOverlay, openOverlay, props } from 'herdr'

// Herdr sends a mod's own commands only to its copies in sight, and before the strip is in a layout there is none; a
// palette entry can open a mod, but not with props. So this one opens the other's dialog, and goes.
export default class Add extends View {
  init() {
    if (checking()) return
    openOverlay({ mod: 'pokemon', kind: 'dialog', modal: true, width: 640, props: { view: 'connect', how: 'add' } })
    closeOverlay(props().overlay)
  }

  render() {
    return div()
  }
}
