import type { Host } from '../engine/claude-code'

export type Io = {
  // null for a missing file; anything else in the way is an error.
  read(path: string): Promise<string | null>
  // Only over the text `expected` (null: no file there yet), in one step; the folders are made.
  write(path: string, text: string, expected: string | null): Promise<void>
  exec(cmd: string, args: string[], opts?: { timeout?: number }): Promise<{ code: number; stdout: string }>
  fetch(url: string): Promise<{ status: number; text: string }>
  now(): number
  after(ms: number, fn: () => void): { cancel(): void }
  toast(text: string, ms?: number): void
  redraw(): void
  fill(text: string): boolean
  home: string
  dataDir: string
  claudeDir: string
}
type Store = Record<string, unknown>

/** @param cx the one `init` or a spawned task got: the timers end with its copy of the mod. */
export async function createIo(
  herdr: Pick<typeof import('herdr'), 'readTextFile' | 'writeTextFile' | 'exec' | 'notify' | 'home' | 'appHome'>,
  cx: { timer: { after(ms: number, fn: () => void): { cancel(): void } } },
  view: Pick<Io, 'redraw' | 'fill'>,
): Promise<Io> {
  const claudeDir = (await herdr.exec('printenv', ['CLAUDE_CONFIG_DIR'], { timeout: 5000 })).stdout.trim()
  return {
    ...view,
    async read(path) {
      try {
        return await herdr.readTextFile(path)
      } catch (err) {
        throw new Error(`can't read ${path}: ${err}`)
      }
    },
    write: async (path, text, expected) => void (await herdr.writeTextFile(path, text, expected)),
    exec: (cmd, args, opts) => herdr.exec(cmd, args, opts),
    async fetch(url) {
      const res = await fetch(url)
      return { status: res.status, text: await res.text() }
    },
    now: () => Date.now(),
    after: (ms, fn) => cx.timer.after(ms, () => fn()),
    toast: (title, timeout) => void herdr.notify({ title, timeout }),
    home: herdr.home(),
    dataDir: `${herdr.appHome()}/data/pokemon`,
    claudeDir: claudeDir || `${herdr.home()}/.claude`,
  }
}

const storePath = (io: Io) => `${io.dataDir}/store.json`
const isObject = (v: unknown): v is Store => typeof v === 'object' && v !== null && !Array.isArray(v)

// What a store file holds, or null when it is damaged.
function parse(text: string | null): Store | null {
  try {
    const store: unknown = JSON.parse(text ?? '')
    return isObject(store) && (store.save === undefined || isObject(store.save)) ? store : null
  } catch {
    return null
  }
}

// What no one can answer for: logged, and its caller goes on.
function safely(work: () => unknown) {
  try {
    work()
  } catch (err) {
    console.log(`Pokémon: ${err}`)
  }
}
const sleep = (io: Io, ms: number) => new Promise<void>(resolve => safely(() => io.after(ms, resolve)))

export function createHost(io: Io): Host {
  const path = storePath(io)
  async function load() {
    const text = await io.read(path)
    const store = text === null ? {} : parse(text)
    if (!store) throw new Error(`${path} is damaged: restart Herdr to set it aside`)
    return { text, store }
  }
  async function write(edit: (store: Store) => void) {
    for (;;) {
      const { text, store } = await load()
      edit(store)
      try {
        return await io.write(path, JSON.stringify(store), text)
      } catch (err) {
        // Another write landed first: made again on what it left. With the file as it was, the write itself failed.
        if ((await io.read(path)) === text) throw err
      }
    }
  }
  // One at a time: whether Herdr's compare and its write are one step for two writes at once isn't promised.
  let last: Promise<unknown> = Promise.resolve()
  function change(edit: (store: Store) => void) {
    const run = last.catch(() => {}).then(() => write(edit))
    last = run
    return run
  }
  const pass = async () => ({})
  return {
    ui: {
      toast: async e => safely(() => io.toast(e.text, e.timeoutMs)),
      invalidate: async () => safely(() => io.redraw()),
      close: pass,
      blit: pass,
      message: pass,
    },
    store: {
      get: async e => (await load()).store[e.key],
      keys: async () => Object.keys((await load()).store),
      set: e => change(store => void (store[e.key] = e.value)),
      delete: e => change(store => void delete store[e.key]),
    },
    clock: { now: async () => io.now(), sleep: e => sleep(io, e.ms) },
    // The game keeps its downloads in the cache folder these name.
    env: { get: async e => ({ XDG_CACHE_HOME: io.dataDir, HOME: io.home })[e.name as string] },
    fs: {
      exists: async e => (await io.read(e.path)) !== null,
      async stat(e) {
        const { code, stdout } = await io.exec('date', ['-r', e.path, '+%s'], { timeout: 5000 })
        if (code) throw new Error(`no ${e.path}`)
        return { mtimeMs: Number(stdout) * 1000 }
      },
      async read(e) {
        const text = await io.read(e.path)
        if (text === null) throw new Error(`no ${e.path}`)
        return text
      },
      write: async e => io.write(e.path, e.text, await io.read(e.path)),
    },
    http: {
      async fetch(e) {
        const { status, text } = await io.fetch(e.url)
        return { ok: status >= 200 && status < 300, status, text }
      },
    },
    process: { run: ({ argv: [cmd, ...args], init }) => io.exec(cmd, args, { timeout: init?.timeoutMs }) },
    session: { start: pass, compact: pass },
    classic: { SessionStart: pass },
    turn: { start: pass, complete: pass },
    tool: { call: pass },
    command: { register: pass, run: pass },
    prompt: {
      submit: pass,
      edit: pass,
      autocomplete: async () => ({ suggestions: [] }),
      fill: async e => ({ isFilled: io.fill(e.text) }),
    },
  }
}

// The newest store of the released Claude Code mod that holds a save, or null. One that can't be read is an error, not
// a reason to take an older one: its progress would be gone for good once the game saves over the import.
async function claudeStore(io: Io): Promise<Store | null> {
  const dir = `${io.claudeDir}/plugins/store`
  const list = await io.exec('sh', ['-c', '[ ! -e "$1" ] || ls -t "$1"', 'sh', dir], { timeout: 5000 })
  if (list.code) throw new Error(`can't list ${dir}`)
  for (const name of list.stdout.split('\n').filter(n => /^pokemon_claude-code-pokemon-.*\.json$/.test(n))) {
    const path = `${dir}/${name}`
    let store = parse(await io.read(path))
    // Claude Code may be writing it at this moment.
    for (let tries = 1; !store && tries < 3; tries++) {
      await sleep(io, 200)
      store = parse(await io.read(path))
    }
    if (!store) throw new Error(`${path} is damaged`)
    if (store.save) return store
  }
  return null
}

/**
 * Brings the party over from Claude Code while there is no save here, before the game starts. Claude Code's files are
 * only read.
 * @returns 'kept': there is a save here already, or a store.json that can't be read now and may hold one.
 */
export async function importSave(io: Io): Promise<'imported' | 'none' | 'kept'> {
  const path = storePath(io)
  let text = await io.read(path).catch(() => undefined)
  if (text === undefined) return 'kept'
  const own = parse(text)
  if (own?.save) return 'kept'
  try {
    if (text !== null && !own) {
      const bad = `${path}.bad-${io.now()}`
      await io.write(bad, text, null)
      await io.write(path, '{}', text)
      text = '{}'
      safely(() => io.toast(`Pokémon: your save was damaged. It is kept as ${bad}`, 10_000))
    }
    const theirs = await claudeStore(io)
    if (!theirs) return 'none'
    // Earned here before there was a party: only that is kept. Another key of ours would hide what an old save holds.
    const earned = Object.entries(own ?? {}).filter(([key]) => key.startsWith('xp:'))
    await io.write(path, JSON.stringify({ ...Object.fromEntries(earned), ...theirs }), text)
    safely(() => io.toast('Brought your party over from Claude Code'))
    return 'imported'
  } catch (err) {
    const help = 'Your Claude Code save is untouched: restart Herdr to try again before you pick a starter.'
    safely(() => io.toast(`Pokémon: couldn't load your party. ${err}. ${help}`, 15_000))
    return 'none'
  }
}
