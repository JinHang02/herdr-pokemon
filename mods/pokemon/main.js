import { div, View } from 'gpui-kit'

import { createEngine } from './engine/claude-code.js'
import { register } from './game/register.js'
import { createHost } from './host.js'

// Loads the game and starts nothing: the strip comes next.
export default class Pokemon extends View {
  init() {
    createEngine(register, createHost({}       ))
  }

  render() {
    return div()
  }
}
