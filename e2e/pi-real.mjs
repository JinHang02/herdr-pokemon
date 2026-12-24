// The real Pi with the mod's extension: node e2e/pi-real.mjs <path to pi>
// Everything is in a folder of its own, deleted at the end: Pi's home and settings, the notes of the hook, a repository.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { extensionOf } from '../mods/pokemon/connect.js'
import { inTerminal, settle, standIn } from './pi.mjs'

const PI = path.resolve(process.argv[2])
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon real pi ')))
const [agentDir, mod, work] = [`${root}/agent dir`, `${root}/app/mods/pokemon`, `${root}/work`]
const extension = `${agentDir}/extensions/pokemon-herdr.js`
const model = await standIn()
settle(agentDir, model.port)
fs.cpSync(path.join(import.meta.dirname, '../mods/pokemon'), mod, { recursive: true })
fs.mkdirSync(`${agentDir}/extensions`)

// A project with tests of Node's own, and a repository with a place to push to.
fs.mkdirSync(work)
const put = (name, text) => fs.writeFileSync(`${work}/${name}`, text)
const testing = (...lines) => `import { test } from 'node:test'\n${lines.join('\n')}\n`
put('pass.mjs', testing("test('adds', () => {})", "test('takes', () => {})"))
put('fail.mjs', testing("test('adds', () => {})", "test('breaks', () => { throw new Error('no') })"))
put('long.mjs', testing("test('adds', () => {})", "for (let n = 0; n < 9000; n++) console.log('line ' + n)"))
put('slow.mjs', testing("test('waits', () => new Promise(done => setTimeout(done, 20_000)))"))
const scripts = Object.fromEntries(
  ['pass', 'fail', 'long', 'slow'].map(name => [`test:${name}`, `node --test ${name}.mjs`]),
)
put('package.json', JSON.stringify({ private: true, scripts: { ...scripts, test: scripts['test:pass'] } }))
const env = {
  HOME: root,
  PATH: process.env.PATH,
  TERM: 'xterm-256color',
  PI_CODING_AGENT_DIR: agentDir,
  PI_OFFLINE: '1',
  HC_TERMINAL_ID: 't1',
}
const git = (...args) => execFileSync('git', args, { cwd: work, env, encoding: 'utf8', stdio: 'pipe', timeout: 10_000 })
git('init', '-q', '-b', 'main')
git('config', 'user.name', 'Nobody')
git('config', 'user.email', 'nobody@example.invalid')
git('init', '-q', '--bare', `${root}/remote.git`)

const file = `${root}/.local/state/pokemon-herdr/events.jsonl`
const lines = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [])
let read = 0
// What the hook wrote since the last look: once `count` are there, and a while on, no more than that.
const told = async count => {
  for (const end = Date.now() + 10_000; lines().length < read + count && Date.now() < end;) await sleep(50)
  await sleep(700)
  const news = lines().slice(read)
  read += news.length
  return news.map(line => {
    const { t, terminal, ...rest } = JSON.parse(line)
    assert.ok(Math.abs(Date.now() - t) < 30_000 && terminal === 't1')
    return rest
  })
}
const start = (args = [], vars = {}) => inTerminal([PI, ...args], { cwd: work, env: { ...env, ...vars } })
let pi
const ready = () => pi.says('stand-in')
// One prompt: the model asks for each step's calls in turn, then says it is done.
const prompt = async (...steps) => {
  model.plan = steps
  pi.fresh()
  pi.type('go')
  await sleep(100)
  pi.type('\r')
}
const bash = command => ['bash', { command }]
const run = async (...commands) => {
  await prompt(commands.map(bash))
  await pi.says('Done.')
}
const quit = async () => (assert.equal(typeof (await pi.end()), 'number'), (pi = null))
const is = async (what, expected) => {
  assert.deepEqual(await told(expected.length), expected, what)
  console.log(`ok ${what}`)
}
const [START, PASS] = [{ happenings: ['boulder-start'] }, { happenings: ['boulder-end', 'cheer'], tests: true }]
const FAIL = { happenings: ['boulder-end', 'tool-error'] }
const connect = () => fs.writeFileSync(extension, extensionOf(`${mod}/hook.mjs`))

try {
  console.log(`Pi ${execFileSync(PI, ['--version'], { env, encoding: 'utf8', timeout: 20_000 }).trim()}`)

  pi = start()
  await ready()
  await run('npm test')
  connect()
  await run('npm test')
  await is('a Pi started before it was connected tells nothing', [])
  pi.type('/reload')
  await sleep(300)
  pi.type('\r')
  await sleep(2500)
  await run('npm test')
  await is('after /reload it does', [START, PASS])
  await quit()

  pi = start()
  await ready()
  await run('npm test')
  await is('started once connected: tests that pass', [START, PASS])
  await run('npm run test:fail')
  await is('tests that fail', [START, FAIL])
  await run('npm run test:fail 2>&1 | tail -30')
  await is('a failure whose exit a filter hides', [START, FAIL])
  await run('npm test 2>&1 | grep pass')
  await is('tests filtered down to their passes', [START, { happenings: ['boulder-end'] }])
  await run('npm run test:long; true')
  await is('a run longer than Pi shows', [START, PASS])
  await run('npm run test:fail; seq 1 20000')
  await is('a failure that Pi cut out of what it shows', [START, FAIL])

  await run('npm run test:fail; seq 1 200000 | head -c 400000; npm test; true')
  await is('a failure in the middle of what Pi tells', [START, FAIL])
  await run('npm test; seq 1 400000; npm test; true')
  await is('a run of which Pi tells the two ends alone', [START, { happenings: ['boulder-end'] }])
  await run('git add -A && git commit -m "a secret message"')
  const id = git('rev-parse', 'HEAD').slice(0, 7)
  await is('a commit', [{ happenings: ['cheer'], commit: id }])
  await run('git push nowhere main')
  await is('a push that fails', [{ happenings: [], streak: 1 }])
  await run(`git push '${root}/remote.git' main`)
  await is('a push that goes through', [{ happenings: ['push'], streak: 0 }])

  await run('npm test', 'npm run test:fail', 'ls')
  const both = await told(4)
  const sorted = list => list.map(o => JSON.stringify(o)).sort()
  assert.deepEqual(sorted(both), sorted([START, START, PASS, FAIL]))
  console.log('ok two runs and a command at once')

  await prompt([bash('npm run test:slow')])
  await is('a run that has begun', [START])
  pi.type('\x1b')
  await is('stopped with Escape: over, no pass and no failure', [{ happenings: ['boulder-end'] }])
  await prompt([['edit', { path: 'pass.mjs', edits: [{ oldText: 'not there', newText: 'x' }] }]])
  await pi.says('Done.')
  await is('an edit that fails', [{ happenings: ['tool-error'] }])

  pi.type('/compact')
  await sleep(300)
  pi.type('\r')
  await is('a compaction', [{ happenings: ['compact-start'] }, { happenings: ['compact-end'] }])
  pi.type('/new')
  await sleep(300)
  pi.type('\r')
  await sleep(2000)
  await run('npm test')
  await is('a new session in the same Pi: once each', [START, PASS])

  await quit()
  pi = start(['--continue'])
  await pi.says('npm test')
  await sleep(1500)
  await is('that session taken up again: nothing of it twice', [])
  // Another in the same folder, in another terminal.
  const other = start([], { HC_TERMINAL_ID: 't2' })
  await other.says('stand-in')
  await run('npm test')
  await is('a run beside another Pi: told for its own terminal alone', [START, PASS])
  await other.end()

  fs.renameSync(mod, `${root}/gone`)
  await run('npm test', 'npm run test:fail')
  await is('the mod removed while Pi runs', [])
  assert.doesNotMatch(pi.screen(), /ENOENT|hook\.mjs|xtension error/i)
  await quit()
  pi = start()
  await ready()
  await sleep(1500)
  await run('npm test')
  await is('Pi started with the mod gone', [])
  assert.doesNotMatch(pi.screen(), /ENOENT|pi\.mjs|error/i)
  await quit()
  fs.renameSync(`${root}/gone`, mod)

  // Beside extensions of the person's: one that refuses commands, one with a subagent, a Pi of its own.
  fs.writeFileSync(
    `${agentDir}/extensions/theirs.ts`,
    `import { execFile } from 'node:child_process'
export default function (pi: any) {
  pi.on('tool_call', (e: any) => (/slow/.test(e.input.command) ? { block: true, reason: 'not now' } : undefined))
  pi.registerTool({
    name: 'subagent', label: 'x', description: 'x', parameters: { type: 'object', properties: {} },
    execute: () => new Promise(done => execFile(${JSON.stringify(PI)}, ['--mode', 'json', '-p', '--no-session', 'go'], { timeout: 20_000 },
      (_, out) => done({ content: [{ type: 'text', text: String(out.includes('adds') || out.length) }], details: {} })).stdin!.end()),
  })
}\n`,
  )
  pi = start()
  await ready()
  await run('npm run test:slow')
  await is('a run that their extension refuses', [START, { happenings: ['boulder-end'] }])
  const asked = model.asked
  // The second step is taken by the subagent's own Pi.
  await prompt([['subagent', {}]], [bash('npm test')])
  await is('a subagent, and not what its own Pi does', [{ happenings: ['clone-start'] }, { happenings: ['clone-end'] }])
  assert.equal(model.asked - asked, 4, 'two answers for each of the two')
  await quit()

  // Disconnected, theirs is as it was.
  fs.rmSync(extension)
  pi = start()
  await ready()
  await run('npm run test:slow')
  assert.match(pi.screen(), /not now/)
  await is('disconnected: their extension still refuses', [])
  await quit()
  connect()

  pi = start([], { HC_TERMINAL_ID: '' })
  await ready()
  await run('npm test')
  await is('outside Herdr', [])
  await quit()

  // What it costs Pi: the same 40 commands, one after another, with it and without.
  const times = {}
  for (const name of ['without', 'with', 'without', 'with']) {
    if (name === 'with') connect()
    else fs.rmSync(extension)
    pi = start()
    await ready()
    await sleep(1000)
    const began = performance.now()
    await prompt(...Array.from({ length: 40 }, () => [bash('true')]))
    await pi.says('Done.', 25_000)
    ;(times[name] ??= []).push(Math.round((performance.now() - began) / 40))
    await quit()
  }
  console.log(`a command and its answer, in ms: ${JSON.stringify(times)}`)

  const kept = fs.readFileSync(file, 'utf8')
  assert.ok(!/secret|npm|adds/.test(kept) && !kept.includes(root), 'no word of the calls is kept')
  assert.deepEqual(fs.readdirSync(`${agentDir}/extensions`).sort(), ['pokemon-herdr.js', 'theirs.ts'])
  console.log(`ok all of it, ${lines().length} notes`)
} catch (err) {
  process.exitCode = 1
  console.error(err, `\n--- the screen\n${pi?.screen().slice(-3000)}`)
} finally {
  await pi?.end()
  model.close()
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
