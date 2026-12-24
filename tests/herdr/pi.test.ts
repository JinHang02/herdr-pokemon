import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

import { isTestOrBuild } from '../../src/game/reactions'
import { extensionOf } from '../../src/herdr/connect'
import { after, before, event, ID, RUNS } from './payloads'
import { commandsOf } from './words'

const MOD = path.join(import.meta.dirname, '../../mods/pokemon')
type Handler = (e: object, ctx: object) => unknown

// Pi as far as an extension sees it, with the file the dialog writes loaded, over a home of its own.
async function pi(t: TestContext, { inHerdr = true, hook = '' } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pokemon's pi "))
  const mod = `${home}/mods/pokemon`
  fs.cpSync(MOD, mod, { recursive: true })
  if (hook) fs.writeFileSync(`${mod}/hook.mjs`, hook)
  const was = { HOME: process.env.HOME, HC_TERMINAL_ID: process.env.HC_TERMINAL_ID }
  t.after(() => {
    for (const [name, value] of Object.entries(was))
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  process.env.HOME = home
  if (inHerdr) process.env.HC_TERMINAL_ID = 't7'
  else delete process.env.HC_TERMINAL_ID
  fs.writeFileSync(`${home}/extension.mjs`, extensionOf(`${mod}/hook.mjs`))
  const handlers: [string, Handler][] = []
  const load = async () => {
    const { default: extend } = await import(`${pathToFileURL(`${home}/extension.mjs`)}?${Math.random()}`)
    await extend({ on: (name: string, handler: Handler) => void handlers.push([name, handler]) })
  }
  await load()
  // Whatever a handler answers would change what Pi does.
  const emit = (events: any[], ctx: object = { mode: 'tui' }) => {
    for (const e of events)
      for (const [name, handler] of handlers) if (name === e.type) assert.equal(handler(e, ctx), undefined)
  }
  const file = `${home}/.local/state/pokemon-herdr/events.jsonl`
  const lines = () =>
    fs.existsSync(file)
      ? fs
          .readFileSync(file, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map(l => JSON.parse(l))
      : []
  const told = async (count: number) => {
    for (const end = Date.now() + 10_000; lines().length < count && Date.now() < end;) await sleep(20)
    return lines().map(({ t: _, terminal, ...rest }) => (assert.equal(terminal, 't7'), rest))
  }
  return { home, mod, handlers, load, emit, told, lines }
}

test("Pi: each happening comes from Pi's own events, in the order they came", async t => {
  const { emit, told } = await pi(t)
  for (const run of Object.values(RUNS)) emit(after('pi', run))
  assert.deepEqual(await told(13), [
    { happenings: ['boulder-start'] },
    { happenings: ['boulder-end', 'cheer'], tests: true },
    { happenings: ['boulder-start'] },
    { happenings: ['boulder-end', 'tool-error'] },
    { happenings: ['cheer'], commit: ID.slice(0, 7) },
    { happenings: ['push'] },
    { happenings: ['boxes'] },
    { happenings: ['confused'], streak: 1 },
    { happenings: ['stash'], streak: 0 },
    { happenings: ['rebase'] },
    { happenings: ['boulder-start'] },
    { happenings: ['boulder-end', 'sparkle'] },
    { happenings: ['eyes'] },
  ])
})

test('Pi: a run is judged by its exit and by all it printed, not by the end that Pi shows the model', async t => {
  const { emit, told } = await pi(t)
  const summary = '  1 failed\n    [chromium] › a.spec.ts:3:1 › adds\n'
  const long = `${summary}${'x\n'.repeat(30_000)}  4 passed (3.2s)`
  emit(after('pi', { command: 'npx playwright test | cat', output: long, shown: long.slice(-50_000) }))
  emit(after('pi', { command: 'npm test | tail -3', output: 'Tests:       5 passed, 5 total' }))
  emit(after('pi', { command: 'npm test', output: 'no words', fails: true }))
  // A tool of another extension in the place of Pi's gives text alone.
  emit(after('pi', { command: 'npm test', output: 'Tests: 5 passed, 5 total', result: null }))
  const ends = (await told(8)).filter(o => !o.happenings.includes('boulder-start'))
  assert.deepEqual(
    ends.map(o => [o.happenings.at(-1), o.tests]),
    [
      ['tool-error', undefined],
      ['boulder-end', undefined],
      ['tool-error', undefined],
      ['cheer', true],
    ],
  )
})

test('Pi: a test stopped by the person or never run is over, and neither passed nor failed', async t => {
  const { emit, told } = await pi(t)
  const [start, end] = after('pi', { command: 'npm test', output: 'Command aborted', fails: true, result: null })
  emit([start, end], { mode: 'tui', signal: AbortSignal.abort() })
  const { durationMs: _, ...refused } = end as any
  emit([start, { ...refused, result: { content: [{ type: 'text', text: 'Blocked by user' }] } }], {
    mode: 'tui',
    signal: new AbortController().signal,
  })
  const over = [{ happenings: ['boulder-start'] }, { happenings: ['boulder-end'] }]
  assert.deepEqual(await told(4), [...over, ...over])
})

test('Pi: a failed edit is told, a good one, a refused one and any other tool are not', async t => {
  const { emit, told } = await pi(t)
  const edit = (toolName: string, more: object) => [
    { type: 'tool_execution_start', toolCallId: 'e', toolName, args: { path: 'x', content: 'secret' } },
    { type: 'tool_execution_end', toolCallId: 'e', toolName, result: { content: [] }, isError: true, ...more },
  ]
  emit(edit('edit', { isError: false, durationMs: 1 }))
  emit(edit('write', {}))
  emit(edit('read', { durationMs: 1 }))
  emit(edit('constructor', { durationMs: 1 }))
  // An end whose start was before this Pi was connected.
  emit(edit('edit', { durationMs: 1 }).slice(1))
  emit(edit('edit', { durationMs: 1 }))
  emit(edit('write', { durationMs: 1 }))
  emit(after('pi', RUNS.push!))
  assert.deepEqual(await told(3), [
    { happenings: ['tool-error'] },
    { happenings: ['tool-error'] },
    { happenings: ['push'] },
  ])
})

test('Pi: compaction and the subagent tool start and end in that order, however quick', async t => {
  const { emit, told } = await pi(t)
  emit(event('pi', 'PreCompact'))
  emit(event('pi', 'PostCompact'))
  emit(event('pi', 'PreCompact'))
  emit([{ type: 'session_compact_failed', aborted: true }])
  emit(event('pi', 'SubagentStart'))
  emit(event('pi', 'SubagentStop'))
  assert.deepEqual(
    (await told(6)).flatMap(o => o.happenings),
    ['compact-start', 'compact-end', 'compact-start', 'compact-end', 'clone-start', 'clone-end'],
  )
})

test("Pi: what a subagent's own Pi does, or a `pi -p`, gives nothing", async t => {
  const { emit, told } = await pi(t)
  for (const mode of ['json', 'print', 'rpc'])
    emit([...after('pi', RUNS.passed!), ...after('pi', RUNS.push!)], { mode })
  emit(after('pi', RUNS.boxes!))
  assert.deepEqual(await told(1), [{ happenings: ['boxes'] }])
})

test('Pi: before a command Node starts only for a test or a build, and for each of them', async t => {
  const { home, emit } = await pi(t, {
    hook: `import fs from 'node:fs'; fs.appendFileSync(process.env.HOME + '/given', fs.readFileSync(0) + '\\n')`,
  })
  const commands = [...commandsOf('TEST'), ...commandsOf('BUILD')]
  for (const command of commands) assert.ok(isTestOrBuild(command), command)
  // Nor for a good edit, or a tool the game knows nothing of.
  for (const [toolName, isError] of [
    ['edit', false],
    ['read', true],
  ]) {
    emit([{ type: 'tool_execution_start', toolCallId: 'x', toolName, args: {} }])
    emit([{ type: 'tool_execution_end', toolCallId: 'x', toolName, isError, durationMs: 1 }])
  }
  for (const command of ['ls -la', 'git push', 'rg "x" src', ...commands]) emit(before('pi', command))
  const given = () =>
    fs.existsSync(`${home}/given`)
      ? fs
          .readFileSync(`${home}/given`, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map(l => JSON.parse(l).tool_input.command)
      : []
  for (const end = Date.now() + 25_000; given().length < commands.length && Date.now() < end;) await sleep(50)
  assert.deepEqual(given(), commands)
})

test('the words before which Node starts are the same in the shell and in Pi', () => {
  const read = (name: string) => fs.readFileSync(path.join(import.meta.dirname, '../../src/hook', name), 'utf8')
  const shell = [...read('before.sh').matchAll(/\*(\w+)\*/g)].map(m => m[1]!)
  const pi = /const LONG =\s*\/([\w|]+)\//.exec(read('pi.ts'))![1]!.split('|')
  assert.ok(shell.length > 15)
  assert.deepEqual(pi.sort(), shell.sort())
})

test('Pi: outside Herdr, or without the mod, the file registers nothing and says nothing', async t => {
  const out = await pi(t, { inHerdr: false })
  assert.deepEqual(out.handlers, [])
  process.env.HC_TERMINAL_ID = 't7'
  fs.rmSync(out.mod, { recursive: true })
  await out.load()
  assert.deepEqual(out.handlers, [])
})

test('Pi: with the mod removed under it, Node missing, or a hook that fails, says things or hangs, Pi notices nothing', async t => {
  const { mod, emit, lines } = await pi(t, { hook: `console.log('out'); console.error('err'); process.exit(3)` })
  const odd = [
    { type: 'tool_execution_start' },
    { type: 'tool_execution_start', toolCallId: 'o', toolName: 'bash', args: null },
    { type: 'tool_execution_end', toolCallId: 'o', toolName: 'bash', durationMs: 1 },
    { type: 'tool_execution_start', toolCallId: 'p', toolName: 'bash', args: { command: 7 } },
    { type: 'tool_execution_end', toolCallId: 'p', toolName: 'bash', result: { content: 'x' }, durationMs: 1 },
  ]
  emit([...odd, ...after('pi', RUNS.passed!)])
  await sleep(500)
  const PATH = process.env.PATH
  process.env.PATH = '/nowhere'
  emit(after('pi', RUNS.passed!))
  await sleep(200)
  process.env.PATH = PATH
  fs.rmSync(mod, { recursive: true })
  emit(after('pi', RUNS.passed!))
  await sleep(300)
  assert.deepEqual(lines(), [])
})

test('Pi: its handlers take next to no time, with the most that a command can print', async t => {
  const { emit } = await pi(t, { hook: 'setTimeout(() => {}, 3000)' })
  const output = 'x'.repeat(99).concat('\n').repeat(10_000)
  const began = performance.now()
  for (let n = 0; n < 20; n++) emit(after('pi', { command: 'npm test', output }))
  assert.ok(performance.now() - began < 200, `${performance.now() - began} ms for 20 calls`)
})

test('Pi: the file it is given is whole in few lines, and names the folder safely', () => {
  const text = extensionOf('/x/it\'s "$(touch y)" \\ `z`/mods/pokemon/hook.mjs')
  assert.ok(text.split('\n').length < 20)
  assert.ok(text.includes(JSON.stringify('/x/it\'s "$(touch y)" \\ `z`/mods/pokemon/pi.mjs')))
})
