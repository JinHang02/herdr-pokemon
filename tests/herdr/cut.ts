// Run by game.test.ts.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { setFlagsFromString } from 'node:v8'
import { runInThisContext } from 'node:vm'

import { member } from '../game/world'
import { claude, open, save, stored } from './opened'

// Herdr runs a timer or an answer with all the promises it settles in one go, and ends whatever goes on for 500 ms: no
// catch and no finally runs, and what waits for it waits for ever.
setFlagsFromString('--allow-natives-syntax')
type Opened = Awaited<ReturnType<typeof open>>
async function cut({ box }: Opened, work: () => void) {
  // From outside any promise, or the promises would wait for this one.
  await new Promise(setImmediate)
  await new Promise<void>((resolve, reject) =>
    setImmediate(() => {
      Object.assign(globalThis, { entered: () => (work(), (box.isEndless = () => true)) })
      try {
        assert.throws(() => runInThisContext('entered(); %PerformMicrotaskCheckpoint()', { timeout: 600 }), /timed out/)
        resolve()
      } catch (err) {
        reject(err)
      } finally {
        box.isEndless = () => false
      }
    }),
  )
}

// Goes on to the first file read once `isTime`; what it answers with lets it go on.
async function held({ box, until }: Opened, work: () => void, isTime = () => true) {
  let goOn: (() => void) | undefined
  box.wait = () => (isTime() ? new Promise(resolve => (goOn = resolve)) : null)
  work()
  await until(() => goOn)
  box.wait = () => null
  return goOn!
}

// The party goes on, the strip is drawn and the game saves, whatever was cut off.
async function goesOn(workOf: (opened: Opened, redraw: () => void) => Promise<() => void>) {
  const opened = await open(claude(JSON.stringify({ save })))
  const { game, box, copy, until, view } = opened
  const close = copy()
  await until(view)
  let columns = 190
  await cut(opened, await workOf(opened, () => game.view('strip', columns++, 14)))
  const ticks = () => (game.state() as { ticks: number }).ticks
  const [at, shown] = [ticks(), game.changes('strip')]
  await until(() => (view(), ticks() > at + 5 && game.changes('strip') > shown + 2))
  void game.command('pokemon', 'size small')
  await until(() => stored(box.files).save.size === 'small')
  close()
}

// An evolution whose last steps were cut off, once it was in the save, still has its screen.
async function evolves() {
  const party = [member('eevee')]
  const opened = await open(claude(JSON.stringify({ save: { ...save, party, bag: { 'water-stone': 1 } } })))
  const { game, box, copy, until, view } = opened
  const close = copy()
  await until(view)
  game.view('screen', 100, 24)
  await until(() => stored(box.files).save.party[0].next)
  const has = () => stored(box.files).save.party[0].species === 'vaporeon'
  const goOn = await held(opened, () => void game.command('pokemon', 'give water-stone eevee'), has)
  assert.notEqual(game.state().screen, 'scene')
  await cut(opened, goOn)
  await until(() => game.state().screen === 'scene')
  close()
}

// A tick, once it is due.
await goesOn(
  async ({ game, box }) =>
    () => ((box.later += 50), game.beat()),
)
// A drawing, which has a time of its own.
await goesOn(async ({ game, until }, redraw) => {
  let draws: (() => void) | undefined
  await until(() => (redraw(), game.beat(work => (draws ??= work)), draws))
  return draws!
})
// The middle of a save, which the next ones wait for.
await goesOn(opened => held(opened, () => void opened.game.command('pokemon', 'deposit eevee')))
await evolves()
console.log('all is done')
process.exit()
