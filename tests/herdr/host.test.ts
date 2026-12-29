import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'

import { createEngine } from '../../src/engine/claude-code'
import { register } from '../../src/game/register'
import { startFresh } from '../../src/game/journey'
import { emptySave, extraMoney, foldLedger, loadSave } from '../../src/game/save'
import { createHost, createIo, importSave as importInto } from '../../src/herdr/host'
import type { Io } from '../../src/herdr/host'
import { ART, LIST } from '../game/world'

const MIB = 1024 * 1024
const member = (species: string) => ({
  id: `${species}-1`,
  species,
  form: 'regular',
  isShiny: false,
  xp: 2,
  evolutions: 0,
  next: [],
  gender: 'male',
})
const claudeStore = (species: string) => ({
  save: { party: [member(species)], dex: {}, recent: [], size: 'auto', evolution: 'manual', version: 2 },
  journey: { current: 'kanto', tickets: [], starters: { kanto: { species } } },
  together: { at: 5, ms: { [`${species}-1`]: 60_000 } },
  work: { ms: {} },
  'xp:session-1': { at: 1, xp: { [`${species}-1`]: 7 }, money: 0 },
})
const brought = (species: string) => ({ ...claudeStore(species), imported: true })

let root = ''
let toasts: string[] = []
let reasons: string[] = []
const importSave = (io: Io) => importInto(io, reason => void reasons.push(reason))
const BROUGHT = 'Brought your party over from Claude Code. The two saves are separate from now on.'
let written: string[] = []
// What the machine does next: runs just before a write lands, or refuses it.
let beforeWrite: (file: string) => void = () => {}
const file = () => path.join(root, 'app/data/pokemon/store.json')
const lastFile = () => `${file()}.last`
const claude = (name: string) => path.join(root, 'claude/plugins/store', name)

function put(target: string, content: unknown, ageMinutes = 0) {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content))
  const at = Date.now() / 1000 - ageMinutes * 60
  fs.utimesSync(target, at, at)
}
const stored = () => JSON.parse(fs.readFileSync(file(), 'utf8'))
const setAside = () => fs.readdirSync(path.dirname(file())).filter(n => n.startsWith('store.json.bad-'))

// Herdr's file calls as its app answers them (see readTextFile and writeTextFile in herdr.d.ts, and a probe of 0.1.21):
// null only for a missing file, nothing over 1 MiB either way, a write only over the text expected, folders made. The
// compare and the write are two steps here, the worst it could do.
const herdr = {
  home: () => root,
  appHome: () => path.join(root, 'app'),
  async readTextFile(target: string) {
    if (!fs.existsSync(target)) return null
    if (fs.statSync(target).size > MIB) throw new Error('Text file exceeds 1 MiB')
    return fs.readFileSync(target, 'utf8')
  },
  async writeTextFile(target: string, text: string, expected: string | null) {
    beforeWrite(target)
    if (Buffer.byteLength(text) > MIB) throw new Error('Text file exceeds 1 MiB')
    const now = await herdr.readTextFile(target)
    if (now !== expected) throw new Error('The file changed outside Herdr. Reload before saving')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, text)
    written.push(target)
    return null
  },
  exec: (command: string, args: string[] = [], { timeout }: { timeout?: number } = {}) =>
    new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) =>
      execFile(command, args, { timeout }, (err, stdout, stderr) =>
        err && typeof err.code !== 'number' ? reject(err) : resolve({ code: Number(err?.code ?? 0), stdout, stderr }),
      ),
    ),
  notify: ({ title }: { title: string }) => `o${toasts.push(title)}`,
  closeOverlay: (id: string) => void toasts.splice(Number(id.slice(1)) - 1, 1),
}
const mine = {
  after(ms: number, fn: () => void) {
    const timer = setTimeout(fn, ms).unref()
    return { cancel: () => clearTimeout(timer) }
  },
  redraw() {},
}
globalThis.fetch = (async (url: string) => ({
  status: url.includes('missing') ? 404 : 200,
  text: async () => (url.endsWith('pokemon.json') ? JSON.stringify(LIST) : url.includes('colorscripts') ? ART : '{}'),
})) as any
const filled: string[] = []
const open = async (more = {}) => ({
  ...(await createIo({ ...herdr, ...more } as any, text => void filled.push(text))),
  ...mine,
})

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-host-'))
  process.env.CLAUDE_CONFIG_DIR = path.join(root, 'claude')
  toasts = []
  reasons = []
  written = []
  beforeWrite = () => {}
})
afterEach(() => {
  delete process.env.CLAUDE_CONFIG_DIR
  fs.rmSync(root, { recursive: true, force: true })
})

test("the agents' folders are where their own variables say, or in the home folder", async t => {
  t.after(() => delete process.env.CODEX_HOME)
  process.env.CODEX_HOME = '/somewhere/codex'
  assert.equal((await open()).codexDir, '/somewhere/codex')
  delete process.env.CODEX_HOME
  const { codexDir, piDir, hook } = await open()
  assert.deepEqual(
    [codexDir, piDir, hook],
    [`${root}/.codex`, `${root}/.pi/agent`, `${root}/app/mods/pokemon/hook.mjs`],
  )
  t.after(() => delete process.env.PI_CODING_AGENT_DIR)
  for (const [given, dir] of [
    ['/somewhere/pi', '/somewhere/pi'],
    ['~/pi', `${root}/pi`],
    ['/a/~/pi', '/a/~/pi'],
  ]) {
    process.env.PI_CODING_AGENT_DIR = given
    assert.equal((await open()).piDir, dir)
  }
})

// What Git's sh is given when Herdr starts it on Windows: one line of text, as Rust quotes it, which that sh takes apart
// itself (`build_argv` and `globify` of MSYS2's dcrt0.cc).
function onWindows(args: string[]) {
  const line = args
    .map(arg => arg.replace(/(\\*)"/g, '$1$1\\"'))
    .map(arg => (/^$|[ \t]/.test(arg) ? `"${arg.replace(/\\+$/, '$&$&')}"` : arg))
    .join(' ')
  const words = line.match(/(?:"(?:\\[^]|[^\\"])*(?:"|$)|'[^']*(?:'|$)|[^\s"'])+/g) ?? []
  return words.map(word =>
    word.replace(/"((?:\\[^]|[^\\"])*)(?:"|$)|'([^']*)(?:'|$)/g, (_, double, single) =>
      (double ?? single).replace(double === undefined ? /\\(['\\])/g : /\\(["\\])/g, '$1'),
    ),
  )
}

test("on Windows a folder's name comes to a program as it is, whatever is in it", async t => {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  t.after(() => Object.defineProperty(process, 'platform', platform))
  Object.defineProperty(process, 'platform', { ...platform, value: 'windows' })
  const io = await open({
    exec: async (cmd: string, args: string[]) => {
      if (cmd === 'git') return { code: 0, stdout: 'C:/Program Files/Git/mingw64/libexec/git-core\n', stderr: '' }
      return { code: 0, stdout: spawnSync('/bin/sh', onWindows(args), { encoding: 'utf8' }).stdout, stderr: '' }
    },
  })
  const words = [
    "C:\\Users\\O'Brien\\what's-next",
    "C:\\Users\\Conan O'Brien/.config",
    'C:\\Users\\Jörg Müller\\',
    'C:\\dev\\{a,b}[1]*?~(x)',
    '\\\\server\\my share\\me',
    '\\\\server\\share\\',
    'a "quoted\\" $HOME `id` word',
    '',
    'last',
  ]
  const shown = words.map(word => `${word}\n`).join('')
  assert.equal((await io.exec('printf', ['%s\\n', ...words], { timeout: 5 })).stdout, shown)
  assert.equal((await io.exec('sh', ['-c', `printf '%s\\n' "$@"`, 'sh', ...words], { timeout: 5 })).stdout, shown)
})

test("on Windows every program is started through Git's own sh; without Git, the start says what is missing", async t => {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  t.after(() => Object.defineProperty(process, 'platform', platform))
  // Node's name for it, and Herdr's.
  for (const value of ['win32', 'windows']) {
    Object.defineProperty(process, 'platform', { ...platform, value })
    const calls: unknown[][] = []
    const exec = async (...call: unknown[]) => {
      calls.push(call)
      return {
        code: 0,
        stdout: call[0] === 'git' ? 'C:/Program Files/Git/mingw64/libexec/git-core\r\n' : '',
        stderr: '',
      }
    }
    const io = await open({ exec })
    calls.length = 0
    await io.exec('date', ['+%z'], { timeout: 5 })
    assert.deepEqual(calls, [
      ['C:/Program Files/Git/bin/sh.exe', ['-c', `set -- 'date' '+%z'\nexec "$@"`], { timeout: 5 }],
    ])
    calls.length = 0
    await io.exec('sh', ['-c', 'ls "$1"', 'sh', '/x'], { timeout: 5 })
    assert.deepEqual(calls, [['C:/Program Files/Git/bin/sh.exe', ['-c', `set -- '/x'\nls "$1"`], { timeout: 5 }]])
    const git = (answer: object | Error) =>
      open({ exec: async () => (answer instanceof Error ? Promise.reject(answer) : answer) })
    const needed = /needs Git for Windows .*Install it/
    // Herdr's own words.
    await assert.rejects(git(new Error('`herdr.exec`: cannot run git: program not found')), needed)
    // WSL's Git, and MSYS2's.
    for (const stdout of ['/usr/lib/git-core\n', 'C:/msys64/usr/lib/git-core\n'])
      await assert.rejects(git({ code: 0, stdout, stderr: '' }), needed)
    for (const [answer, why] of [
      [new Error('`herdr.exec`: git took longer than 5 s and was stopped'), /took longer than 5 s/],
      [{ code: 128, stdout: '', stderr: 'fatal: bad config\n' }, /fatal: bad config/],
    ] as const)
      await assert.rejects(git(answer), (err: Error) => why.test(err.message) && !/Install/.test(err.message))
  }
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' })
  const calls: unknown[][] = []
  const io = await open({ exec: async (...call: unknown[]) => (calls.push(call), { code: 0, stdout: '', stderr: '' }) })
  await io.exec('date', ['+%z'], { timeout: 5 })
  assert.deepEqual(calls.at(-1), ['date', ['+%z'], { timeout: 5 }], 'on a Mac as it is')
})

test('an agent is what Herdr says of it, its folder asked for only when wanted', async () => {
  let asked = 0
  const panes = () => (
    asked++,
    [
      { pane: 'p1', cwd: '/work' },
      { pane: 'p2', cwd: null },
    ]
  )
  const agents = () => [
    { address: 't1', pane: 'p1', status: 'working', focused: true, title: 'secret', app: 'codex' },
    { address: 'vps/t1', pane: 'vps/p1', status: 'done', focused: false },
    { address: 't2', pane: 'p2', status: 'blocked', focused: false },
    { address: 't3', pane: 'p2', status: 'blocked', focused: false },
  ]
  const terminals = () => [
    { address: 't2', status: 'blocked' },
    { address: 't3', status: 'error' },
  ]
  const [here, there, ...rest] = (await open({ agents, panes, terminals, machines: () => [] })).agents()
  assert.equal(asked, 0)
  assert.deepEqual(
    { ...here },
    { address: 't1', status: 'working', focused: true, isLocal: true, isCodex: true, isAway: false, folder: '/work' },
  )
  assert.deepEqual(
    { ...there },
    { address: 'vps/t1', status: 'done', focused: false, isLocal: false, isCodex: false, isAway: false, folder: null },
  )
  assert.deepEqual(
    rest.map(a => a.status),
    ['blocked', 'error'],
  )
  // Herdr goes on listing the agents of a machine it can't reach.
  const machines = () => [
    { name: null, layout: 'unavailable' },
    { name: 'vps', layout: 'unavailable' },
    { name: 'den', layout: 'ready' },
  ]
  const three = () => ['t1', 'vps/t1', 'den/t1'].map(address => ({ address, status: 'working' }))
  assert.deepEqual(
    (await open({ agents: three, machines })).agents().map(a => a.isAway),
    [false, true, false],
  )
})

describe('the store', () => {
  test('what is set, listed and deleted is there for a new host over the same files', async () => {
    const first = createHost(await open())
    assert.equal(await first.store.get({ key: 'save' }), undefined)
    await first.store.set({ key: 'save', value: { party: [] } })
    await first.store.set({ key: 'xp:a', value: { at: 1 } })
    await first.store.set({ key: 'work', value: {} })
    await first.store.delete({ key: 'xp:a' })
    const second = createHost(await open())
    assert.deepEqual(await second.store.get({ key: 'save' }), { party: [] })
    assert.deepEqual(await second.store.keys({}), ['save', 'work'])
    assert.deepEqual(stored(), { save: { party: [] }, work: {} })
  })

  test('an unchanged store is parsed once, and what a caller does to a value stays with the caller', async t => {
    put(file(), { save: { party: ['a'] } })
    const { store } = createHost(await open())
    const whole = fs.readFileSync(file(), 'utf8')
    const parse = t.mock.method(JSON, 'parse')
    const parsed = () => parse.mock.calls.filter(c => c.arguments[0] === whole).length
    const got = await store.get({ key: 'save' })
    got.party.push('b')
    assert.deepEqual(await store.get({ key: 'save' }), { party: ['a'] })
    await store.keys({})
    assert.equal(parsed(), 1)
    beforeWrite = () => {
      throw new Error('No space left on device')
    }
    await assert.rejects(store.set({ key: 'save', value: {} }))
    assert.deepEqual(await store.get({ key: 'save' }), { party: ['a'] })
    put(file(), { save: { party: ['c'] } })
    assert.deepEqual(await store.get({ key: 'save' }), { party: ['c'] })
  })

  test('writes made at once all land, also after one that fails', async () => {
    beforeWrite = () => {
      beforeWrite = () => {}
      throw new Error('No space left on device')
    }
    const { store } = createHost(await open())
    const writes = ['a', 'b', 'c', 'd'].map((key, i) => store.set({ key, value: i }))
    await assert.rejects(writes[0], /No space left/)
    await Promise.all(writes.slice(1))
    assert.deepEqual(stored(), { b: 1, c: 2, d: 3 })
  })

  test('a write over a snapshot gone stale is made again on what stands', async () => {
    put(file(), { save: { party: [] } })
    beforeWrite = () => {
      beforeWrite = () => {}
      put(file(), { save: { party: [] }, other: 1 })
    }
    await createHost(await open()).store.set({ key: 'work', value: 2 })
    assert.deepEqual(stored(), { save: { party: [] }, other: 1, work: 2 })
  })

  test('a write the disk refuses fails once, for its caller to hear, and leaves the store whole', async () => {
    put(file(), claudeStore('eevee'))
    let tries = 0
    beforeWrite = () => {
      tries++
      throw new Error('No space left on device')
    }
    const { store } = createHost(await open())
    await assert.rejects(store.set({ key: 'save', value: {} }), /No space left/)
    assert.equal(tries, 1)
    assert.deepEqual(stored(), claudeStore('eevee'))
  })

  test('a write that lands and fails is made once, and is unsure when it can not be looked for', async () => {
    const io = await open()
    const { read, write } = io
    io.write = async (...args) => {
      await write(...args)
      io.write = write
      throw new Error('No answer')
    }
    const { store } = createHost(io)
    await store.set({ key: 'work', value: 1 })
    assert.deepEqual(stored(), { work: 1 })
    io.write = async () => {
      io.read = () => Promise.reject(new Error('No answer'))
      throw new Error('No answer')
    }
    await assert.rejects(store.set({ key: 'work', value: 2 }), (err: Error) => err.name === 'Unsure')
    io.read = read
  })

  test('refused as a new start has saved since, a write may have landed before that: also when nothing can be read then', async () => {
    let isAway = false
    const host = createHost(await open(), {
      async load() {
        if (isAway) throw new Error('No answer')
        return { store: {}, mark: null }
      },
      async write() {
        await host.store.letGo()
        isAway = true
        return false
      },
    })
    await assert.rejects(host.store.set({ key: 'work', value: 1 }), (err: Error) => err.name === 'Unsure')
  })

  test('a store that cannot be read or is damaged fails every call, and nothing is written over it', async () => {
    for (const content of ['x'.repeat(MIB + 1), '{"save":{"par', '{"save":null}', '[]', '']) {
      put(file(), content)
      const { store } = createHost(await open())
      await assert.rejects(store.get({ key: 'save' }), /store\.json/)
      await assert.rejects(store.keys({}))
      await assert.rejects(store.set({ key: 'save', value: {} }))
      await assert.rejects(store.delete({ key: 'save' }))
      assert.equal(fs.readFileSync(file(), 'utf8'), content)
    }
    assert.deepEqual(written, [])
  })
})

test('a message can be taken down again', async () => {
  const io = await open()
  const hide = io.toast('Hello')
  io.toast('Bye')
  hide()
  assert.deepEqual(toasts, ['Bye'])
})

describe('the first start', () => {
  test("Claude Code's newest store comes over key for key, once, and stays as it was", async () => {
    put(claude('pokemon_claude-code-pokemon-old.json'), claudeStore('pikachu'), 60)
    put(claude('pokemon_claude-code-pokemon-new.json'), claudeStore('eevee'), 5)
    put(claude('pokemon_inline-1.json'), claudeStore('mewtwo'))
    put(claude('other_plugin.json'), claudeStore('mewtwo'))
    const before = fs.readFileSync(claude('pokemon_claude-code-pokemon-new.json'), 'utf8')
    const io = await open()
    assert.equal(await importSave(io), 'imported')
    assert.deepEqual(stored(), brought('eevee'))
    assert.deepEqual(toasts, [BROUGHT])
    // Still playing in Claude Code: what it saves later is its own.
    put(claude('pokemon_claude-code-pokemon-new.json'), claudeStore('pikachu'))
    assert.equal(await importSave(await open()), 'kept')
    assert.deepEqual(stored(), brought('eevee'))
    assert.equal(toasts.length, 1)
    assert.equal(before, JSON.stringify(claudeStore('eevee')))
    assert.deepEqual(written, [file(), lastFile()])
  })

  test('without CLAUDE_CONFIG_DIR, the store is looked for in ~/.claude', async () => {
    delete process.env.CLAUDE_CONFIG_DIR
    put(path.join(root, '.claude/plugins/store/pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    assert.equal(await importSave(await open()), 'imported')
    assert.deepEqual(stored(), brought('eevee'))
  })

  test('with nothing to bring over, nothing is written or said', async () => {
    assert.equal(await importSave(await open()), 'none')
    put(claude('pokemon_inline-1.json'), claudeStore('mewtwo'))
    assert.equal(await importSave(await open()), 'none')
    assert.deepEqual([written, toasts], [[], []])
  })

  test('what is still owed here, and what the hooks told and was paid, is known after it', async () => {
    const mine = { owed: { by: 'me', n: 3, xp: 500, work: 9, sent: {}, got: [] }, hooks: { offset: 70 } }
    put(file(), mine)
    put(claude('pokemon_claude-code-pokemon-new.json'), claudeStore('eevee'))
    assert.equal(await importSave(await open()), 'imported')
    assert.deepEqual(stored(), { ...brought('eevee'), ...mine })
  })

  test('a store with no save in it is passed over for one that has', async () => {
    put(claude('pokemon_claude-code-pokemon-new.json'), { together: { ms: {} } })
    put(claude('pokemon_claude-code-pokemon-old.json'), claudeStore('pikachu'), 60)
    assert.equal(await importSave(await open()), 'imported')
    assert.deepEqual(stored(), brought('pikachu'))
  })

  test('a newest store that cannot be read is told of, not replaced by older progress, and comes over later', async () => {
    const newest = claude('pokemon_claude-code-pokemon-new.json')
    put(claude('pokemon_claude-code-pokemon-old.json'), claudeStore('pikachu'), 60)
    for (const content of ['{"save":{"par', 'x'.repeat(MIB + 1)]) {
      put(newest, content)
      assert.equal(await importSave(await open()), 'failed')
      assert.match(reasons.pop()!, /^[^/]+: \/.*pokemon-new\.json$/)
    }
    assert.deepEqual([written, toasts], [[], []])
    // The game writes its other keys before there is a save.
    const { store } = createHost(await open())
    await store.set({ key: 'together', value: { ms: {} } })
    await store.set({ key: 'xp:here', value: { at: 9 } })
    // A save from before time together had its own key: the game takes it from the save, unless there is one.
    const { together, ...older } = claudeStore('eevee')
    put(newest, older)
    assert.equal(await importSave(await open()), 'imported')
    assert.deepEqual(stored(), { 'xp:here': { at: 9 }, ...older, imported: true })
  })

  test('a store caught half written by Claude Code is read again', async () => {
    const target = claude('pokemon_claude-code-pokemon-a.json')
    put(target, '{"save":{"par')
    const io = await open()
    const { after } = io
    io.after = (ms, fn) => {
      put(target, claudeStore('eevee'))
      return after(0, fn)
    }
    assert.equal(await importSave(io), 'imported')
    assert.deepEqual(stored(), brought('eevee'))
  })

  test('quitting or a full disk before the write leaves nothing behind, and the next start brings it over', async () => {
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    beforeWrite = () => {
      throw new Error('No space left on device')
    }
    assert.equal(await importSave(await open()), 'failed')
    assert.deepEqual(reasons, ['No space left on device'])
    assert.equal(fs.existsSync(file()), false)
    beforeWrite = () => {}
    assert.equal(await importSave(await open()), 'imported')
  })

  test('a save written while the import was reading is never replaced', async () => {
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    beforeWrite = () => put(file(), claudeStore('pikachu'))
    assert.equal(await importSave(await open()), 'failed')
    assert.deepEqual(stored(), claudeStore('pikachu'))
    beforeWrite = () => {}
    assert.equal(await importSave(await open()), 'kept')
  })

  test('a save with no one in it is no save: a setting changed after a failed import does not end the import', async () => {
    const newest = claude('pokemon_claude-code-pokemon-a.json')
    put(newest, '{"save":{"par')
    const io = await open()
    assert.equal(await importSave(io), 'failed')
    const engine = createEngine(register, createHost(io))
    await engine.call('session.start', { source: 'startup' })
    await engine.call('command.run', { command: 'pokemon', args: 'size small' })
    assert.equal(stored().save.size, 'small')
    put(newest, claudeStore('eevee'))
    assert.equal(await importSave(await open()), 'imported')
    assert.deepEqual(stored().save, claudeStore('eevee').save)
  })

  test('starting over after an import stays: a later start brings nothing over again, and counts nothing twice', async () => {
    const target = claude('pokemon_claude-code-pokemon-a.json')
    const theirs = { ...claudeStore('eevee'), 'xp:session-1': { at: 1, xp: {}, money: 100 } }
    put(target, theirs)
    assert.equal(await importSave(await open()), 'imported')
    const { store } = createHost(await open())
    const ledgers = { 'xp:session-1': await store.get({ key: 'xp:session-1' }) }
    await store.set({ key: 'save', value: startFresh(loadSave(await store.get({ key: 'save' })), ledgers).save })
    // Claude Code has folded the ledger that came over, and deleted it, since.
    const { 'xp:session-1': _, ...folded } = theirs
    put(target, { ...folded, save: { ...theirs.save, earned: 100 } })
    const before = fs.readFileSync(file(), 'utf8')
    assert.equal(await importSave(await open()), 'kept')
    assert.equal(fs.readFileSync(file(), 'utf8'), before)
  })

  test('a new game chosen after a failed import is kept at the next start', async () => {
    const target = claude('pokemon_claude-code-pokemon-a.json')
    put(target, '{"save":{"par')
    const io = await open()
    assert.equal(await importSave(io), 'failed')
    await createHost(io).store.set({ key: 'imported', value: true })
    put(target, claudeStore('eevee'))
    assert.equal(await importSave(await open()), 'kept')
    assert.deepEqual(stored(), { imported: true })
  })

  test('a party only in the PC Box is a save', async () => {
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    put(file(), { save: { party: [], box: [member('pikachu')] } })
    assert.equal(await importSave(await open()), 'kept')
  })

  test('money earned here before the party came is kept once, whether or not its ledger was folded', async () => {
    const mine = {
      'xp:gone': { at: 1, xp: {}, money: 50 },
      'xp:folded': { at: 1, xp: {}, money: 20 },
      'xp:grown': { at: 1, xp: {}, money: 35 },
      'xp:open': { at: 1, xp: {}, money: 7 },
    }
    const ledgers = (s: object) => Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('xp:'))) as any
    // Folded as the game folds them; one ledger has gone since, another has earned more.
    let save = emptySave()
    for (const key of ['xp:gone', 'xp:folded', 'xp:grown'] as const)
      save = foldLedger(save, key, { ...mine[key], money: key === 'xp:grown' ? 30 : mine[key].money })
    const { 'xp:gone': _, ...left } = mine
    put(file(), { save, together: { at: 0, ms: {} }, ...left })
    const theirs = claudeStore('eevee')
    put(claude('pokemon_claude-code-pokemon-a.json'), { ...theirs, save: { ...theirs.save, earned: 1000 } })
    assert.equal(await importSave(await open()), 'imported')
    const now = stored()
    const { earned, folded, foldedMoney } = now.save
    assert.equal(earned + extraMoney(ledgers(now), folded, foldedMoney), 1000 + 50 + 20 + 35 + 7)
    assert.deepEqual(now.together, theirs.together)
  })

  test('a newest store with no one in it is passed over for an older one with a party', async () => {
    put(claude('pokemon_claude-code-pokemon-new.json'), { save: { party: [], size: 'small' } })
    assert.equal(await importSave(await open()), 'none')
    put(claude('pokemon_claude-code-pokemon-old.json'), claudeStore('pikachu'), 60)
    assert.equal(await importSave(await open()), 'imported')
    assert.deepEqual(stored(), brought('pikachu'))
  })
})

describe('a damaged store.json', () => {
  test('is set aside whole, said so, and the import runs again', async () => {
    put(file(), '{"save":{"par')
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    assert.equal(await importSave(await open()), 'imported')
    const [aside, ...more] = setAside()
    assert.deepEqual(more, [])
    assert.match(aside, /^store\.json\.bad-\d+$/)
    assert.equal(fs.readFileSync(path.join(path.dirname(file()), aside), 'utf8'), '{"save":{"par')
    assert.deepEqual(stored(), brought('eevee'))
    assert.ok(toasts[0].includes(aside))
    assert.equal(toasts[1], BROUGHT)
  })

  test('stays where it is when it cannot be set aside', async () => {
    put(file(), '[]')
    beforeWrite = () => {
      throw new Error('No space left on device')
    }
    assert.equal(await importSave(await open()), 'failed')
    assert.equal(fs.readFileSync(file(), 'utf8'), '[]')
    assert.deepEqual([reasons, toasts], [['No space left on device'], []])
  })

  test('with nothing to bring over, the game can start anew; a later start still brings a party over', async () => {
    put(file(), '')
    assert.equal(await importSave(await open()), 'none')
    assert.equal(setAside().length, 1)
    assert.equal(await createHost(await open()).store.get({ key: 'save' }), undefined)
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    assert.equal(await importSave(await open()), 'imported')
  })
})

describe('the copy of the last good save', () => {
  const speciesOf = (store: any) => store.save.party.map((m: any) => m.species).join()
  const copy = () => JSON.parse(fs.readFileSync(lastFile(), 'utf8'))
  const damage = (content = '') => put(file(), content)
  beforeEach(() => put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('pikachu')))

  test('stands in for a damaged save before the party of Claude Code does, which is told once', async () => {
    put(file(), brought('raichu'))
    assert.equal(await importSave(await open()), 'kept')
    assert.deepEqual([copy(), toasts], [brought('raichu'), []])
    for (const content of ['', '{"save":{"par']) {
      damage(content)
      toasts = []
      assert.equal(await importSave(await open()), 'kept')
      assert.deepEqual(stored(), brought('raichu'))
      assert.equal(toasts.length, 1)
      assert.match(toasts[0]!, /damaged.*earlier copy.*kept as .*store\.json\.bad-\d+$/)
    }
    assert.equal(fs.readFileSync(path.join(path.dirname(file()), setAside()[0]!), 'utf8'), '')
  })

  test('is made at each start, and not again where nothing changed', async () => {
    put(file(), brought('raichu'))
    await importSave(await open())
    await importSave(await open())
    assert.deepEqual(written, [lastFile()])
    put(file(), brought('eevee'))
    await importSave(await open())
    assert.equal(speciesOf(copy()), 'eevee')
  })

  test('is made once an hour too, whichever way the clock was set, for a Herdr open for weeks', async () => {
    put(file(), brought('raichu'))
    let now = 1_000_000_000
    const io = { ...(await open()), now: () => now }
    await importSave(io)
    const { store } = createHost(io)
    const save = (species: string) => store.set({ key: 'save', value: { party: [member(species)] } })
    for (const [species, after, kept] of [
      ['eevee', 3_599_999, 'raichu'],
      ['mew', 1, 'mew'],
      ['ditto', 3_599_999, 'mew'],
      ['abra', -7_200_000, 'abra'],
    ] as const) {
      now += after
      await save(species)
      assert.equal(speciesOf(copy()), kept, species)
    }
  })

  test('damaged too, or not there, leaves the party to Claude Code', async () => {
    for (const content of [null, '', '[]']) {
      fs.rmSync(lastFile(), { force: true })
      if (content !== null) put(lastFile(), content)
      damage()
      assert.equal(await importSave(await open()), 'imported')
      assert.deepEqual([stored(), copy()], [brought('pikachu'), brought('pikachu')])
    }
  })

  test('that cannot be read just now is told of, and nothing older takes its place', async () => {
    put(file(), brought('raichu'))
    await importSave(await open())
    damage()
    const readTextFile = async (p: string) => {
      if (p === lastFile()) throw new Error('Too many open files')
      return herdr.readTextFile(p)
    }
    assert.equal(await importSave(await open({ readTextFile })), 'failed')
    assert.match(reasons[0]!, /Too many open files.*store\.json\.last$/)
    assert.equal(fs.readFileSync(file(), 'utf8'), '')
    assert.equal(await importSave(await open()), 'kept')
    assert.deepEqual(stored(), brought('raichu'))
  })

  test('that the disk has no room for stops no start, and the older one stays whole', async t => {
    t.mock.method(console, 'error', () => {})
    put(file(), brought('raichu'))
    await importSave(await open())
    put(file(), brought('eevee'))
    beforeWrite = target => {
      if (target === lastFile()) throw new Error('No space left on device')
    }
    assert.equal(await importSave(await open()), 'kept')
    assert.equal(speciesOf(copy()), 'raichu')
  })

  test('on a full disk, a damaged save and its copy both stay until there is room', async () => {
    put(file(), brought('raichu'))
    await importSave(await open())
    damage()
    beforeWrite = target => {
      if (target === file()) throw new Error('No space left on device')
    }
    assert.equal(await importSave(await open()), 'failed')
    beforeWrite = () => {}
    assert.equal(await importSave(await open()), 'kept')
    assert.deepEqual(stored(), brought('raichu'))
  })

  test('never undoes a restart, nor the new party after it', async () => {
    put(file(), brought('raichu'))
    const io = await open()
    await importSave(io)
    const { store } = createHost(io)
    const restarted = startFresh(loadSave(await store.get({ key: 'save' })), {}).save
    await store.set({ key: 'save', value: restarted })
    const before = fs.readFileSync(file(), 'utf8')
    damage()
    assert.equal(await importSave(await open()), 'kept')
    assert.equal(fs.readFileSync(file(), 'utf8'), before)
    await createHost(await open()).store.set({ key: 'save', value: { ...restarted, party: [member('mew')] } })
    damage()
    assert.equal(await importSave(await open()), 'kept')
    assert.equal(speciesOf(stored()), 'mew')
  })

  test('never undoes a new game chosen after a failed import', async () => {
    const io = await open()
    put(claude('pokemon_claude-code-pokemon-a.json'), '{"save":')
    assert.equal(await importSave(io), 'failed')
    await createHost(io).store.set({ key: 'imported', value: true })
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('pikachu'))
    damage()
    assert.equal(await importSave(await open()), 'kept')
    assert.deepEqual(stored(), { imported: true })
  })

  test('of a save without a mark of its own holds the first partner a new player chose', async () => {
    fs.rmSync(claude('pokemon_claude-code-pokemon-a.json'))
    assert.equal(await importSave(await open()), 'none')
    assert.equal(fs.existsSync(lastFile()), false)
    const { store } = createHost(await open())
    await store.set({ key: 'together', value: { ms: {} } })
    await store.set({ key: 'save', value: { party: [member('squirtle')] } })
    damage()
    assert.equal(await importSave(await open()), 'kept')
    assert.equal(speciesOf(stored()), 'squirtle')
  })

  test('is not used for a save the person deleted', async () => {
    put(file(), brought('raichu'))
    await importSave(await open())
    fs.rmSync(file())
    assert.equal(await importSave(await open()), 'imported')
    assert.deepEqual([stored(), copy()], [brought('pikachu'), brought('pikachu')])
  })
})

test('a store.json that cannot be read just now is not a missing save: no import, nothing written', async () => {
  put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
  put(file(), 'x'.repeat(MIB + 1))
  assert.equal(await importSave(await open()), 'kept')
  put(file(), claudeStore('pikachu'))
  const readTextFile = async () => {
    throw new Error('Permission denied (os error 13)')
  }
  assert.equal(await importSave(await open({ readTextFile })), 'kept')
  // Nor does a read that takes it for missing get a save written over it.
  await importSave(await open({ readTextFile: async (p: string) => (p === file() ? null : herdr.readTextFile(p)) }))
  assert.deepEqual([stored(), written], [claudeStore('pikachu'), []])
})

test('on a computer by itself the balls are still there after an older version had the save', async () => {
  const save = { ...emptySave(), earned: 9000, spent: 900 }
  const bag = { 'great-ball': 2, 'net-ball': 1 }
  const { store } = createHost(await open())
  await store.set({ key: 'save', value: { ...save, bag: { ...bag, 'fire-stone': 1 } } })
  const older = (more = {}) => put(file(), { ...stored(), save: { ...save, bag: { 'fire-stone': 1 }, ...more } })
  const bagNow = async () => loadSave(await createHost(await open()).store.get({ key: 'save' })).bag
  older({ earned: 9500, spent: 3900 })
  assert.deepEqual(await bagNow(), { ...bag, 'fire-stone': 1 })
  // All used up here, or a game started over there: none comes back.
  older({ spent: 0 })
  assert.deepEqual(await bagNow(), { 'fire-stone': 1 })
  await store.get({ key: 'save' })
  await store.set({ key: 'save', value: { ...save, bag: { 'fire-stone': 1 } } })
  assert.ok(!('balls' in stored()))
  // Damaged by hand, it harms nothing and invents nothing; one of a newer version stays, as in the Bag.
  const reads = async (balls: unknown) => (
    put(file(), { save: { ...save, bag: { 'fire-stone': 1 } }, balls }),
    bagNow()
  )
  for (const balls of [
    5,
    null,
    [],
    'great-ball',
    { bag: null },
    { spent: 900, bag: { 'great-ball': 'x', 'No such': 3 } },
  ])
    assert.deepEqual(await reads(balls), { 'fire-stone': 1 }, JSON.stringify(balls))
  assert.deepEqual(await reads({ spent: 900, bag: { 'moon-ball': 3 } }), { 'fire-stone': 1, 'moon-ball': 3 })
  // It is put aside from here too: a computer can stay on this version while another goes on.
  for (const more of [{ 'great-ball': 1 }, {}]) {
    await store.get({ key: 'save' })
    await store.set({ key: 'save', value: { ...save, bag: { ...more, 'moon-ball': 3, 'fire-stone': 2 } } })
    // It has used up one of the stones, which it knows.
    older()
    assert.deepEqual(await bagNow(), { ...more, 'fire-stone': 1, 'moon-ball': 3 })
  }
})

describe('the rest of the host', () => {
  test('files read back with their time, and a rewrite replaces them', async () => {
    const { fs: files } = createHost(await open())
    const target = path.join(root, 'app/data/pokemon/a/b.txt')
    await assert.rejects(files.read({ path: target }))
    await assert.rejects(files.stat({ path: target }))
    await files.write({ path: target, text: 'one' })
    await files.write({ path: target, text: 'two' })
    assert.equal(await files.read({ path: target }), 'two')
    fs.utimesSync(target, 1_700_000_000, 1_700_000_000)
    assert.deepEqual(await files.stat({ path: target }), { mtimeMs: 1_700_000_000_000 })
  })

  test('a fetch says whether it went well, a program gives its output, what the prompt would take goes to the box', async () => {
    const host = createHost(await open())
    assert.deepEqual(await host.http.fetch({ url: 'https://x/colorscripts/a' }), { ok: true, status: 200, text: ART })
    assert.equal((await host.http.fetch({ url: 'https://x/missing' })).ok, false)
    assert.equal((await host.process.run({ argv: ['echo', 'hi'], init: { timeoutMs: 5000 } })).stdout, 'hi\n')
    await host.prompt.fill({ text: 'a' })
    assert.deepEqual(filled, ['a'])
  })

  test('two downloads that fail alike say the same, so the game says it once', async t => {
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      throw new Error(`fetching ${url} failed`)
    })
    const { http } = createHost(await open())
    for (const url of ['https://x.org/a', 'https://x.org/b'])
      await assert.rejects(http.fetch({ url }), { message: "x.org doesn't answer" })
  })

  test('a toast, a redraw or a timer Herdr refuses does not fail its caller', async t => {
    const log = t.mock.method(console, 'error', () => {})
    const refuse = () => {
      throw new Error('no window')
    }
    const io = { ...(await open({ notify: refuse })), after: refuse, redraw: refuse }
    const { ui, clock } = createHost(io)
    await ui.toast({ text: 'a' })
    await ui.invalidate({})
    void clock.sleep({ ms: 1 })
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    assert.equal(await importSave(io), 'imported')
    assert.equal(log.mock.callCount(), 4)
  })

  test('the game starts on a party brought over, and keeps its downloads under the data folder', async () => {
    put(claude('pokemon_claude-code-pokemon-a.json'), claudeStore('eevee'))
    const io = await open()
    await importSave(io)
    const engine = createEngine(register, createHost(io))
    await engine.call('session.start', { source: 'startup' })
    const { text } = await engine.call('command.run', { command: 'pokemon', args: 'party' })
    assert.match(text, /Eevee/)
    await engine.call('command.run', {})
    await engine.call('ui.message', { element: 'edge' })
    assert.deepEqual(await engine.call('prompt.autocomplete', { text: '', cursor: 0, token: '', start: 0 }), {
      suggestions: [],
    })
    const cached = written.filter(f => f !== file() && f !== lastFile())
    assert.ok(cached.some(f => f.endsWith('sprites/regular/eevee')))
    assert.ok(cached.every(f => f.startsWith(path.dirname(file()))))
    assert.equal(stored().save.party[0].species, 'eevee')
  })
})

test('a click on a message runs a command only when it was given one', async () => {
  const asked: object[] = []
  const io = await open({ notify: (it: object) => (asked.push(it), 'o1') })
  io.toast('Hello', 5)
  io.toast('Bye', 5, 'pokemon.update')
  assert.deepEqual(asked, [
    { title: 'Hello', timeout: 5 },
    { title: 'Bye', timeout: 5, action: { name: 'pokemon.update' } },
  ])
  assert.equal(io.version, `${root}/app/mods/pokemon/version.txt`)
})
