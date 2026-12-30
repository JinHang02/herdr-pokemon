// The game on several computers that share a party, on a clock of its own and over a line that is slow and drops.
import assert from 'node:assert/strict'
import { setImmediate as soon } from 'node:timers/promises'

import { createEngine } from '../../src/engine/claude-code'
import type { FightPress, FightSigns } from '../../src/game/bout'
import type { Act, Answer, Balls, Desk } from '../../src/game/desk'
import { CLEAR } from '../../src/game/sprite'
import { createHost, fileKeeper } from '../../src/herdr/host'
import type { Io } from '../../src/herdr/host'
import { createCore, docKeeper } from '../../src/herdr/shared'
import { ART, fox, LIST } from '../game/world'
import { createCores } from './core'

const VISITOR = 1
// Of the first of the party; the others follow.
export const LEAD = 2
// Always the same games.
export function seeded(seed: number) {
  let n = seed
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let t = Math.imul(n ^ (n >>> 15), 1 | n)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

let copies = 0
/** @param now the time it starts at. */
export function world(random: () => number, now = Date.UTC(2026, 11, 23, 4)) {
  let waits: { due: number; fn: () => void }[] = []
  const cores = createCores('a', 'b')
  // How often an answer is lost, and until when the computer that lost one hears nothing more. `artMs`: how long a picture
  // of a Pokémon takes.
  const line = { drops: 0, cutMs: 0, artMs: 0, cut: {} as Record<string, number> }
  const after = (ms: number, fn: () => void) => {
    const wait = { due: now + ms, fn }
    waits.push(wait)
    return { cancel: () => void (waits = waits.filter(w => w !== wait)) }
  }
  const sleep = (ms: number) => new Promise<void>(resolve => after(ms, resolve))
  async function advance(ms: number) {
    const end = now + ms
    for (;;) {
      await soon()
      const due = Math.min(...waits.map(w => w.due))
      if (due > end) break
      now = Math.max(now, due)
      const over = waits.filter(w => w.due <= now)
      waits = waits.filter(w => w.due > now)
      for (const wait of over) wait.fn()
    }
    now = end
  }
  async function until(check: () => unknown, what: string) {
    for (let i = 0; i < 2000 && !check(); i++) await advance(50)
    assert.ok(check(), what)
  }

  /**
   * The game on the computer `id`, over the document that `a` keeps.
   * @param files what it left when it was closed.
   */
  async function player(id: string, files = new Map<string, string>()) {
    let isClosed = false
    let isDue = false
    const toasts: string[] = []
    const read = async (path: string) => files.get(path) ?? null
    const answer = cores.execOn(id, { read })
    const io: Io = {
      read,
      write: async (path, text) => void files.set(path, text),
      async exec(cmd, args) {
        await sleep(random() * 150)
        if (isClosed) return new Promise(() => {})
        if (now < (line.cut[id] ?? 0)) throw new Error('timed out')
        const isSet = cores.asked.length
        if (random() < line.drops) cores.dropNext = random() < 0.3 ? 'before' : 'after'
        const said = await answer(cmd, args).catch(err => {
          if (cores.asked.length > isSet) line.cut[id] = now + line.cutMs
          throw err
        })
        await sleep(random() * 150)
        return said
      },
      fetch: async url => {
        if (line.artMs && url.includes('colorscripts')) await sleep(line.artMs)
        return {
          status: 200,
          text: url.endsWith('pokemon.json')
            ? JSON.stringify(LIST)
            : url.includes('colorscripts')
              ? url.includes('vaporeon')
                ? ART.replaceAll('255;0;0', '255;0;255')
                : ART
              : JSON.stringify(
                  url.includes('pokemon-species') ? { evolution_chain: { url: 'https://x/1/' } } : { chain: fox },
                ),
        }
      },
      agents: () => [],
      now: () => now,
      after: (ms, fn) => after(ms, () => void (isClosed || fn())),
      toast: text => void toasts.push(text),
      redraw: () => void (isDue = true),
      fill() {},
      home: '/home',
      dataDir: '/data',
      claudeDir: '/claude',
      codexDir: '/codex',
      piDir: '/pi',
      hook: '/hook',
    }
    const keeper = docKeeper(io, createCore(io), id === 'a' ? null : 'a', id, () => {})
    // `register` keeps its state in module variables: each computer plays its own copy.
    const { register, glance, ballSign, fightSigns, look } = await import(
      `../../src/game/register.ts?test=${9000 + ++copies}`
    )
    const host = createHost(io, { ...keeper, local: fileKeeper(io, false) })
    const engine = createEngine(register, host)
    let columns = 200
    const draw = (place = 'strip'): Promise<any> =>
      engine.render(
        'AbovePrompt',
        place === 'strip' ? { maxRows: 14, bodyColumns: columns } : { maxRows: 24, bodyColumns: 100 },
        { surface: 'terminal', place },
      )
    void engine.call('session.start', { surface: 'terminal', isInteractive: true })
    await advance(5000)
    await draw()
    return {
      toasts,
      files,
      glance,
      sign: (): Balls | null => ballSign(),
      fight: (): FightSigns | null => fightSigns(),
      // As on the signs of the fight.
      press: (data: FightPress): Promise<unknown> =>
        engine.call('ui.message', { surface: 'terminal', place: 'strip', element: 'fight', data }),
      // As a window opens over the strip, or closes; and as the strip is hidden, or shown.
      window: (isOpen: boolean): Promise<unknown> => engine.call('desk.open', { isOpen }),
      // The strip, or what the game shows on a screen of its own.
      draw,
      // Whether Herdr has been asked to draw since it was last told here.
      due: () => isDue && !(isDue = false),
      // What the agents do, as the feed tells of it.
      agent: (event: string, e: object): void => void engine.call(`agent.${event}`, e),
      // As the window is made narrower, or wider.
      resize: (to: number) => void (columns = to),
      hide: (): Promise<any> =>
        engine.render('AbovePrompt', { maxRows: 14, bodyColumns: 0 }, { surface: 'terminal', place: 'strip' }),
      desk: (): Desk => look(),
      // In the middle of whatever it does.
      close: () => void (isClosed = true),
      use: (ball: string) =>
        void engine.call('ui.message', { surface: 'terminal', place: 'strip', element: 'ball', data: { id: ball } }),
      command: async (command: string, args: string): Promise<string> =>
        (await engine.call('command.run', { command, args, presentation: {} })).text,
      settle: (id: string): Promise<boolean> => engine.call('desk.settle', { id }),
      act: (act: Act, id?: string): Promise<Answer> => engine.call('desk.do', { act, id }),
      wild: (name: string) => void engine.call('command.run', { command: 'pokemon-play', args: `wild ${name}` }),
      // As after Herdr has cut some of it off.
      again() {
        void host.store.letGo()
        void engine.call('session.start', { surface: 'terminal', isInteractive: true, isAgain: true })
      },
      async add(): Promise<Answer> {
        const e = { command: 'pokemon', args: 'add pichu', presentation: {} }
        const { text } = await engine.call('command.run', e)
        return { text, isDone: /joined|went|came|sent/.test(text) }
      },
      /**
       * @param roll what the throw's chances are held against: 0 catches with any ball.
       * @param isAimed at the visitor, else at the sky.
       * @param who another one to click, by its layer.
       */
      async click(roll = () => 0, isAimed = true, who = VISITOR) {
        const drawn = await draw()
        if (!drawn) return
        const { scene } = drawn.props.children.find((c: any) => c.type === 'Raster').props
        const at = scene.layers.find((l: any) => l.who === who)
        if (!at) return
        const n = at.img.pixels.findIndex((c: number) => c !== CLEAR)
        const { width } = at.img
        const [x, y] = isAimed
          ? [at.left + (n % width) + 0.5, (at.top + Math.floor(n / width) + 0.5) / 2]
          : [100.5, 0.5]
        const data = { x: Math.floor(x), y: Math.floor(y), fine: { x, y } }
        const own = Math.random
        Math.random = roll
        const sent = engine.call('ui.message', { surface: 'terminal', place: 'strip', element: 'aim', data })
        Math.random = own
        await sent
      },
    }
  }
  return { cores, line, advance, until, player, now: () => now }
}
