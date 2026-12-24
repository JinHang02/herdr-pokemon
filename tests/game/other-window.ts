import type { Register } from 'claude-code'

import { register } from '../../src/game/register'
import { XP } from '../../src/game/save'
import { ART, LIST } from './world'

type Handler = (...args: unknown[]) => Promise<unknown>

/**
 * Another copy of the game over `store`, with its own memory, driven through its hooks. No timers run in it.
 * @returns `run`: a command's reply; `act`: a dialog act posted to its screen; `earn`: a commit's pay; `toasts`;
 *   `gates.set`: its writes held until then; `gates.read`: its `at`-th read of the save from now held until `until`,
 *   answered with what it read then.
 */
export async function otherWindow(store: Map<string, unknown>) {
  const hooks = new Map<string, Handler>()
  const on = ((event: string, ...rest: unknown[]) => {
    const handler = rest[rest.length - 1] as Handler
    const match = rest.length > 1 ? (rest[0] as { command?: string }) : {}
    hooks.set(match.command ? `${event}:${match.command}` : event, handler)
  }) as unknown as Parameters<Register>[0]
  register(on, {} as never)
  const toasts: string[] = []
  const gates: { set?: Promise<void>; read?: { at: number; until: Promise<void> } } = {}
  const state = new Map<string, { value: unknown; version: number }>()
  const ref = (r: { key: string; id?: string }) => `${r.key}|${r.id ?? ''}`
  const nothing = (): unknown =>
    new Proxy(() => {}, { get: (_t, p) => (p === 'then' ? undefined : nothing()), apply: () => Promise.resolve() })
  const within = <T extends object>(t: T) => new Proxy(t, { get: (o, p) => (p in o ? o[p as keyof T] : nothing()) })
  const $ = within({
    store: {
      get: async (key: string) => {
        const value = store.get(key)
        const held = key === 'save' && gates.read && --gates.read.at === 0 ? gates.read.until : undefined
        if (held) await held
        return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
      },
      set: async (key: string, value: unknown) => {
        if (gates.set) await gates.set
        store.set(key, JSON.parse(JSON.stringify(value)))
      },
      keys: async () => [...store.keys()],
      delete: async (key: string) => void store.delete(key),
    },
    state: {
      get: async (r: { key: string; id?: string }) => state.get(ref(r)) ?? { value: undefined, version: 0 },
      set: async (r: { key: string; id?: string }, value: unknown) => {
        const version = (state.get(ref(r))?.version ?? 0) + 1
        state.set(ref(r), { value, version })
        return { isSet: true, version }
      },
    },
    clock: {
      now: async () => Date.now(),
      sleep: () => new Promise<void>(() => {}),
      after: () => ({ cancel: () => {} }),
      every: () => ({ cancel: () => {} }),
    },
    http: {
      fetch: async (url: string) => {
        if (url.endsWith('/pokemon.json')) return { status: 200, ok: true, headers: {}, text: JSON.stringify(LIST) }
        if (/pokemon-species|chain/.test(url))
          return { status: 200, ok: true, headers: {}, text: JSON.stringify({ chain: { evolves_to: [] } }) }
        return { status: 200, ok: true, headers: {}, text: ART }
      },
    },
    env: { get: async () => '/cache' },
    fs: {
      read: () => Promise.reject(new Error('no such file')),
      write: async () => {},
    },
    process: { run: async () => ({ exitCode: 0, stdout: '+0800\n', stderr: '' }) },
    ui: within({ toast: (text: string) => void toasts.push(text) }),
  })
  await hooks.get('session.start')?.($, { cwd: '/tmp' }, async (e: unknown) => e)
  const run = async (command: string, args = '') =>
    ((await hooks.get(`command.run:${command}`)?.($, { command, args })) as { text?: string } | undefined)?.text ?? ''
  const actIn = (a: unknown) =>
    hooks.get('ui.message')?.($, { element: 'dialog', data: { act: a } }, async (e: unknown) => e)
  const earn = () => hooks.get('agent.earn')?.($, { xp: XP.commit, isWork: true })
  // Started up, its save read, before any gate shuts.
  await run('pokemon', 'party')
  return { run, act: actIn, earn, toasts, gates }
}
