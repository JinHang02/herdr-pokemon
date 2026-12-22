import { div, View } from 'gpui-kit'

import { createEngine } from '../engine/claude-code'
import { register } from '../game/register'
import { createHost } from './host'

// Loads the game and starts nothing: the strip comes next.
export default class Pokemon extends View {
  init() {
    createEngine(register, createHost({} as any))
  }

  render() {
    return div()
  }
}
