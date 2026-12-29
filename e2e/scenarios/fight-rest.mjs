// The rest of `fight`: all of them fainted, a window and a hidden strip in the middle of a hit, a small and a narrow strip.
import { fight } from './fight.mjs'

export { cap, store, vars } from './fight.mjs'
export default fight(process.env.FIGHT ? process.env.FIGHT.split(',') : ['faint', 'cut'])
