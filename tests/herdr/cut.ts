// Run by cut.test.ts: without a name it lists its cases.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { setFlagsFromString } from 'node:v8'
import { runInThisContext } from 'node:vm'

import type { Seen } from '../../src/herdr/feed'
import type { Save } from '../../src/game/save'
import { CLEAR } from '../../src/game/sprite'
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

// What asks `ask` first is held until the answer is called.
function hold<A extends unknown[]>(
  ask: (hook: (...args: A) => Promise<void> | null) => void,
  isIt: (...args: A) => boolean,
) {
  const at = { goOn: undefined as (() => void) | undefined }
  ask((...args) => (!at.goOn && isIt(...args) ? new Promise(resolve => (at.goOn = resolve)) : null))
  return at
}
const write = ({ box }: Opened, isIn: boolean) =>
  hold(
    fn => (box.landing = fn),
    is => is === isIn,
  )
const download = ({ box }: Opened, name: string) =>
  hold(
    fn => (box.download = fn),
    url => url.endsWith(name),
  )
const start = async (more: object = {}) => {
  const opened = await open(claude(JSON.stringify({ save: { ...save, ...more } })))
  opened.copy()
  await opened.until(opened.view)
  opened.game.view('screen', 100, 24)
  await sleep(500)
  return { ...opened, saved: () => stored(opened.box.files).save as Save }
}
const DUE = { party: [], journey: { current: 'kanto', tickets: [], starters: { kanto: 'due' } } }
// Whose a layer is, as scene.ts has it.
const VISITOR = 1
const names = (list: { species: string }[] = []) => list.map(m => m.species).sort()

// Long enough without a beat for a new start, but nothing is cut off: whatever was going on goes on beside it.
let starts = 0
console.warn = () => void starts++
async function stall({ until }: Opened) {
  const were = starts
  await sleep(10)
  for (const end = Date.now() + 600; Date.now() < end;);
  await until(() => starts > were)
  await sleep(300)
}

// Balls at the visitor until one catches it; every ball that hits does.
async function throwAt({ game, view }: Opened, isCaught: () => unknown) {
  for (let i = 0; i < 200 && !isCaught(); i++) {
    const drawn = view()
    const at = drawn?.kind === 'pixels' && drawn.scene.layers.find(l => l.who === VISITOR)
    // Every ball that hits catches.
    const { random } = Math
    Math.random = () => 0
    if (at && !(game.state() as { ball?: string }).ball) {
      // At a pixel it has: its rows in turn went round in step with the misses.
      const n = at.img.pixels.findIndex(c => c !== CLEAR)
      const { width } = at.img
      game.input('strip', { x: at.left + (n % width) + 0.5, y: at.top + Math.floor(n / width) + 0.5 })
    }
    await new Promise(setImmediate)
    Math.random = random
    await sleep(50)
  }
}

const cases: Record<string, () => Promise<unknown>> = {
  'a tick, once it is due': () =>
    goesOn(
      async ({ game, box }) =>
        () => ((box.later += 50), game.beat()),
    ),
  'a drawing, which has a time of its own': () =>
    goesOn(async ({ game, until }, redraw) => {
      let draws: (() => void) | undefined
      await until(() => (redraw(), game.beat(work => (draws ??= work)), draws))
      return draws!
    }),
  'the middle of a save, which the next ones wait for': () =>
    goesOn(opened => held(opened, () => void opened.game.command('pokemon', 'deposit eevee'))),
  'the last steps of an evolution': evolves,
  ...Object.fromEntries(
    (['wait', 'answer'] as const).map(when => [
      `the very first start, ${when === 'wait' ? 'before' : 'after'} a file was read`,
      async () => {
        const opened = await open(claude(JSON.stringify({ save })))
        const { box, copy, until, view } = opened
        let goOn: (() => void) | undefined
        box[when] = () => new Promise(resolve => (goOn = resolve))
        copy()
        await until(() => goOn)
        box[when] = () => null
        await cut(opened, goOn!)
        await until(view)
      },
    ]),
  ),
  async 'the first drawing of the empty screen, which tells the game its size'() {
    const journey = { current: 'kanto', tickets: ['johto'], starters: { johto: { species: 'chikorita' } } }
    const opened = await open(claude(JSON.stringify({ save: { ...save, journey } })))
    const { game, copy, until, view } = opened
    copy()
    await until(view)
    const draws: (() => void)[] = []
    game.view('screen', 100, 24)
    game.beat(work => draws.push(work))
    const were = starts
    // The screen's is the last.
    await cut(opened, draws.at(-1)!)
    await until(() => starts > were)
    await sleep(1500)
    await game.command('pokemon', 'travel johto')
    await until(() => game.state().screen === 'scene')
  },

  async 'a write, and an older command saves after the new start'() {
    const opened = await start()
    const { game, until, saved } = opened
    const [picture, landed] = [download(opened, 'raichu'), write(opened, true)]
    void game.command('pokemon', 'add raichu')
    await until(() => picture.goOn)
    void game.command('pokemon', 'nickname eevee Bo')
    await until(() => landed.goOn)
    await cut(opened, landed.goOn!)
    await sleep(1500)
    picture.goOn!()
    await until(() => names(saved().party).includes('raichu'))
    void game.command('pokemon', 'size small')
    await until(() => saved().size === 'small')
  },

  async 'nothing, and an older write comes after a newer one'() {
    const opened = await start()
    const { game, until, saved } = opened
    const landing = write(opened, false)
    const first = game.command('pokemon', 'nickname eevee Bo')
    await until(() => landing.goOn)
    await stall(opened)
    assert.match(await game.command('pokemon', 'nickname pikachu Zap'), /Zap/)
    landing.goOn!()
    // The game can't tell whether it was, from before the new start.
    assert.match(await first, /^Couldn't .*may have been saved.*Look before you do it again/)
    const called = () => saved().party.map(m => m.nickname)
    assert.deepEqual(called(), ['Zap', undefined])
    await game.command('pokemon', 'nickname eevee Bo')
    assert.deepEqual(called(), ['Zap', 'Bo'])
  },

  async 'nothing, and a starter choice was put off'() {
    const opened = await start(DUE)
    const { game, until } = opened
    await until(() => game.state().screen === 'dialog')
    game.close()
    await until(() => !game.state().screen)
    await stall(opened)
    await sleep(1000)
    assert.equal(game.state().screen, null)
  },

  async 'nothing, and a starter was chosen that never reaches the save'() {
    const opened = await start(DUE)
    const { game, box, until, saved } = opened
    await until(() => game.state().screen === 'dialog')
    let isChosen = false
    box.landing = () => ((isChosen = true), new Promise(() => {}))
    game.input('screen', { key: 'return' })
    await sleep(300)
    game.input('screen', { key: 'return' })
    await until(() => isChosen && !game.state().screen)
    await stall(opened)
    await until(() => game.state().screen === 'dialog')
    assert.ok(!saved()?.party.length)
  },

  async 'nothing, and an evolution was being saved'() {
    const opened = await start({ party: [member('eevee')], bag: { 'water-stone': 1 } })
    const { game, box, until, saved } = opened
    await until(() => saved().party[0]!.next)
    const has = hold(
      fn => (box.landing = fn),
      isIn => isIn && saved().party[0]!.species === 'vaporeon',
    )
    void game.command('pokemon', 'give water-stone eevee')
    await until(() => has.goOn)
    await stall(opened)
    has.goOn!()
    let scenes = 0
    for (let i = 0, was = false; i < 480; i++) {
      const is = game.state().screen === 'scene'
      if (is && !was) scenes++
      was = is
      await sleep(25)
    }
    assert.equal(scenes, 1)
    assert.equal(box.toasts.filter(t => t.includes('evolved into Vaporeon')).length, 1, box.toasts.join())
  },

  ...Object.fromEntries(
    [false, true].flatMap(isIn => [
      [
        `a release, its write ${isIn ? 'done' : 'not done'}`,
        async () => {
          const opened = await start({ party: [member('pikachu'), member('eevee'), member('raichu')] })
          const { game, until, saved } = opened
          const landing = write(opened, isIn)
          void game.command('pokemon', 'release eevee')
          await until(() => landing.goOn)
          await cut(opened, landing.goOn!)
          await sleep(2500)
          // Not in yet, it is made again a second later: done, and once.
          const left = ['pikachu', 'raichu']
          assert.deepEqual([names(saved().party), names(saved().box)], [left, []])
          assert.deepEqual(names(partyOf(opened)), left)
        },
      ],
      [
        `a catch, its write ${isIn ? 'done' : 'not done'}`,
        async () => {
          const opened = await start()
          const { game, until, saved } = opened
          await game.command('pokemon-play', 'wild raichu')
          const landing = write(opened, isIn)
          await throwAt(opened, () => landing.goOn)
          assert.ok(landing.goOn, 'caught')
          await cut(opened, landing.goOn)
          await until(() => names(partyOf(opened)).length === 3)
          await sleep(1500)
          const has = ['eevee', 'pikachu', 'raichu']
          assert.deepEqual([names(saved().party), names(saved().box)], [has, []])
          assert.deepEqual(names(partyOf(opened)), has)
        },
      ],
    ]),
  ),

  async 'nothing, and nothing a second time, with the clock set back an hour between them'() {
    const opened = await start()
    await stall(opened)
    const { now } = Date
    Date.now = () => now() - 60 * 60_000
    // There are 10 s between two new starts.
    await sleep(10_000)
    await stall(opened)
  },

  async 'nothing, and a catch lands though its write fails, and can not be looked for'() {
    const opened = await start()
    const { game, box, until, saved } = opened
    await game.command('pokemon-play', 'wild raichu')
    let isCaught = false
    box.landing = isIn => {
      if (!isIn || !names(saved().party).includes('raichu') || isCaught) return null
      isCaught = true
      box.wait = () => {
        box.wait = () => null
        return Promise.reject(new Error('No answer'))
      }
      return Promise.reject(new Error('No answer'))
    }
    await throwAt(opened, () => isCaught)
    await until(() => !(game.state() as unknown as { wild: unknown }).wild)
    await sleep(1500)
    assert.equal(box.toasts.filter(t => /^Gotcha! (✨ Shiny )?Raichu/.test(t)).length, 1, box.toasts.join())
    assert.deepEqual([names(saved().party), names(saved().box)], [['eevee', 'pikachu', 'raichu'], []])
  },

  async 'nothing, and a visitor was on its way'() {
    const opened = await start()
    const { game, box, until } = opened
    const picture = download(opened, 'raichu')
    void game.command('pokemon-play', 'wild raichu')
    await until(() => picture.goOn)
    await stall(opened)
    await game.command('pokemon-play', 'wild caterpie')
    picture.goOn!()
    await sleep(1000)
    assert.equal((game.state() as unknown as { wild: { name: string } }).wild.name, 'Caterpie')
    assert.deepEqual(box.toasts.filter(t => t.includes('appeared')).length, 1, box.toasts.join())
  },

  async 'nothing, and the party camps'() {
    const opened = await start()
    const { game, box, until } = opened
    const isCamping = () => (game.state() as { isCamping: boolean }).isCamping
    const agent = (status: string) =>
      (box.agents = [{ address: 'a', status, focused: true, folder: null, isLocal: true }] as Seen[])
    agent('working')
    await sleep(2500)
    box.later += 11 * 60_000
    await until(isCamping)
    await stall(opened)
    await sleep(1000)
    assert.ok(isCamping())
    agent('done')
    await until(() => !isCamping())
    for (let i = 0; i < 40; i++) {
      await sleep(50)
      assert.ok(!isCamping())
    }
  },
}
const partyOf = ({ game }: Opened) => (game.state() as unknown as { party: { species: string }[] }).party

const name = process.argv[2]
if (name) await cases[name]!()
console.log(name ? 'all is done' : Object.keys(cases).join('\n'))
process.exit()
