// The whole game on files in memory, for the tests that play it.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import type { Outside } from '../../src/herdr/host'
import type { Seen } from '../../src/herdr/feed'
import { emptySave } from '../../src/game/save'
import { ART, fox, LIST, member } from '../game/world'
import { createCores } from './core'
import { NOON } from './scenes'

export const STORE = '/data/store.json'
const REQUEST = '/data/request.json'
export const VERSION = '/mod/version.txt'
export const CLAUDE = '/claude/plugins/store/pokemon_claude-code-pokemon-a.json'
export const save = { ...emptySave(), party: [member('pikachu'), member('eevee')] }

let count = 0
/** The number of the copy opened last. */
export const copies = () => count
// The game over files in memory, its copy of the module its own. `hold`: writes made while it is set never settle.
export async function open(files: Record<string, string>) {
  const { game } = (await import(`../../src/herdr/game.ts?test=${++count}`)) as typeof import('../../src/herdr/game')
  const box = {
    files,
    hold: false,
    full: false,
    writes: 0,
    lists: 0,
    looks: 0,
    later: NOON,
    commit: '',
    agents: [] as Seen[],
    sh: null as null | ((args: string[]) => number),
    toasts: [] as string[],
    // What a click on each of them runs, if anything.
    actions: {} as Record<string, string>,
    // Those taken down again.
    hidden: [] as string[],
    // Answers for Herdr's cores; without it none does. The requests are apart from the files, and not counted.
    cores: null as null | ((cmd: string, args: string[]) => Promise<{ code: number; stdout: string }>),
    request: null as string | null,
    // Has more to do than Herdr gives it time for.
    isEndless: () => false as boolean,
    // Until it is done, a file is not read.
    wait: (): Promise<void> | null => null,
    // Until it is done, what a file held when it was read is not answered.
    answer: (_path: string): Promise<void> | null => null,
    // The same for a write, `isIn` the file already or not yet, and for a download.
    landing: (_isIn: boolean): Promise<void> | null => null,
    download: (_url: string): Promise<void> | null => null,
    // What no host has.
    isGone: (_url: string) => false as boolean,
    // What GitHub has for the version of the mod.
    github: async () => ({ status: 404, text: '404: Not Found' }),
  }
  const outside: Outside = {
    async read(path) {
      if (path === REQUEST) return box.request
      await box.wait()
      while (box.isEndless());
      const text = box.files[path] ?? null
      await box.answer(path)
      return text
    },
    async write(path, text, expected) {
      if (path === REQUEST) return void (box.request = text)
      box.writes++
      await box.landing(false)
      while (box.isEndless());
      if (box.full) throw new Error('No space left on device')
      if ((box.files[path] ?? null) !== expected) throw new Error('The file changed outside Herdr')
      box.files[path] = text
      await box.landing(true)
      if (box.hold) await new Promise(() => {})
    },
    agents: () => (box.looks++, box.agents),
    exec: async (cmd, args) =>
      args.includes('herdr-core') || cmd === 'herdr-core'
        ? (box.cores?.(cmd, args) ?? { code: 127, stdout: '' })
        : (cmd === 'sh' && box.lists++, cmd === 'sh' && box.sh)
          ? { code: box.sh(args), stdout: '' }
          : { code: 0, stdout: cmd === 'env' ? box.commit : cmd === 'sh' ? `${CLAUDE.split('/').at(-1)}\n` : '' },
    fetch: async url => (
      await box.download(url),
      url.endsWith('/version.txt')
        ? box.github()
        : {
            status: box.isGone(url) ? 404 : 200,
            text: url.endsWith('pokemon.json')
              ? JSON.stringify(LIST)
              : url.includes('colorscripts')
                ? ART
                : url.endsWith('-species/eevee')
                  ? '{"evolution_chain":{"url":"https://pokeapi.co/api/v2/evolution-chain/1/"}}'
                  : url.endsWith('chain/1/')
                    ? JSON.stringify({ chain: fox })
                    : '{}',
          }
    ),
    now() {
      while (box.isEndless());
      return Date.now() + box.later
    },
    toast(text, _ms, action) {
      box.toasts.push(text)
      if (action) box.actions[text] = action
      return () => void box.hidden.push(text)
    },
    fill: () => {},
    home: '/home',
    dataDir: '/data',
    claudeDir: '/claude',
    codexDir: '/codex',
    piDir: '/pi',
    hook: '/hook.mjs',
    version: VERSION,
  }
  // One copy of the mod: its timers end with it.
  const copy = () => {
    const timers: NodeJS.Timeout[] = []
    game.start(outside)
    timers.push(setInterval(game.beat, 50))
    return () => {
      timers.forEach(clearInterval)
      game.cutOff()
    }
  }
  const until = async (check: () => unknown) => {
    for (let i = 0; i < 300 && !check(); i++) await sleep(20)
    assert.ok(check(), `still not so: ${check}`)
  }
  const view = () => game.view('strip', 200, 14)
  return { game, io: outside, box, copy, until, view }
}
export const claude = (text: string) => ({ [CLAUDE]: text })
export const stored = (files: Record<string, string>) => JSON.parse(files[STORE] ?? '{}')

// This machine is `me`, and plays with the party on a.
export async function away(isDown: boolean, me = 'b', cores = createCores('a', me)) {
  cores.names.a = 'den'
  cores.isDown = isDown
  const theirs = { ...save, party: [member('pikachu', { id: 'p' }), member('eevee', { id: 'e' })] }
  if (!cores.get('a').version)
    cores.put('a', { format: 1, state: 'live', writers: {}, store: JSON.stringify({ save: theirs }) })
  const own = { save: { ...save, party: [member('mew', { id: 'mine' })] }, shared: { id: 'a', name: 'Mac a' } }
  const opened = await open({ [STORE]: JSON.stringify(own) })
  const { box, until } = opened
  box.cores = cores.execOn(me, { read: async () => box.request })
  const doc = () => JSON.parse(cores.get('a').value.store)
  const xp = () =>
    Object.entries(doc()).reduce((sum, [key, l]: any) => sum + (key.startsWith('xp:') ? (l.xp.p ?? 0) : 0), 0)
  return { ...opened, cores, own, doc, xp, party: () => (opened.game.state() as any).party?.map((m: any) => m.id) }
}
