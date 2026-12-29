import assert from 'node:assert/strict'
import { execFile, execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { isTestOrBuild } from '../../src/game/reactions'
import { apply, connect, disconnect, extensionOf, planFor } from '../../src/herdr/connect'
import type { Agent, How } from '../../src/herdr/connect'
import { commandsOf } from './words'

const SCRIPT = '/Users/nobody/.config/herdr-app/mods/pokemon/hook.mjs'
const AGENTS = ['claude', 'codex'] as const
const on = (text: string, agent: 'claude' | 'codex' = 'claude') => connect(text, agent, SCRIPT)
const off = (text: string, agent: 'claude' | 'codex' = 'claude') => disconnect(text, agent)

const theirs = { type: 'command', command: "echo '}],[{\"' && ./x.sh", timeout: 5 }
const full = {
  $schema: 'https://json.schemastore.org/claude-code-settings.json',
  env: { TOKEN: 'secret "quoted" \\ \u{1f600}', PATH: '{[,]}' },
  hooks: {
    PreToolUse: [
      { matcher: 'Bash', hooks: [theirs] },
      { matcher: 'Edit', hooks: [theirs, theirs] },
    ],
    Stop: [{ hooks: [theirs] }],
    PostToolUse: [],
  },
  permissions: { allow: ['Bash(ls)'], deny: [] },
}
// Files as people and tools leave them.
const CONFIGS: Record<string, string> = {
  'two spaces': `${JSON.stringify(full, null, 2)}\n`,
  'four spaces, no newline at the end': JSON.stringify(full, null, 4),
  tabs: `${JSON.stringify(full, null, '\t')}\n\n`,
  'one line': JSON.stringify(full),
  'Windows newlines': JSON.stringify(full, null, 2).replaceAll('\n', '\r\n'),
  'nothing in it': '{}',
  'nothing in it but spaces': ' { \n } \n',
  'no hooks': '{\n  "model": "opus"\n}\n',
  'empty hooks': '{"model":"opus","hooks":{}}',
  'empty hooks over two lines': '{\n  "hooks": {\n  }\n}\n',
  'empty hooks with the lines of ours':
    '{\n  "hooks": {\n    "PreToolUse": [\n    ],\n    "PostToolUse": [ ]\n  }\n}\n',
  'by hand':
    '{ "hooks":\n{"PreToolUse" : [ {"matcher":"Bash", "hooks":[ {"type":"command","command":"a"} ] } ]  , "Stop":[]}\n   ,"a" :1 }',
  'numbers and words': '{"a":-1.5e+10,"b":true,"c":null,"d":[1,2,[3,{"e":[]}]],"hooks":{"PreToolUse":[]}}',
  'a key twice': '{"hooks":{"Stop":[]},"hooks":{"PreToolUse":[]}}',
}

for (const agent of AGENTS)
  for (const [name, text] of Object.entries(CONFIGS))
    test(`${agent}, ${name}: connected keeps all there was, twice adds nothing, and disconnected is the file it was`, () => {
      const connected = on(text, agent)
      assert.notEqual(connected, text)
      const [was, is] = [JSON.parse(text), JSON.parse(connected)]
      for (const [event, groups] of Object.entries(is.hooks) as [string, unknown[]][]) {
        const before = was.hooks?.[event] ?? []
        assert.deepEqual(groups.slice(0, before.length), before, `${event}: theirs first, in order`)
        assert.ok(groups.length - before.length <= 1)
      }
      assert.deepEqual({ ...is, hooks: 0 }, { ...was, hooks: 0 })
      const ours = JSON.stringify(is.hooks).match(/\/mods\/pokemon\/(hook\.mjs|before\.sh)' >/g)!.length
      assert.equal(ours, agent === 'claude' ? 8 : 6, 'in the object that counts')
      assert.equal(on(connected, agent), connected)
      assert.equal(off(connected, agent), text)
      assert.equal(off(text, agent), text)
    })

test('the entries are written as the rest of the file is', () => {
  for (const [indent, newline] of [
    [4, '\n'],
    ['\t', '\n'],
    [2, '\r\n'],
  ] as const) {
    const write = (value: object) => JSON.stringify(value, null, indent).replaceAll('\n', newline)
    const connected = on(write({ model: 'opus' }))
    assert.equal(connected, write(JSON.parse(connected)))
  }
})

test('the entries: each event the game needs and no other, in the background, silent without the mod or Herdr', () => {
  const { hooks } = JSON.parse(on('{}'))
  assert.deepEqual(
    Object.entries(hooks).map(([event, [group]]: any) => [event, group.matcher, group.hooks.length]),
    [
      ['PreToolUse', 'Bash', 1],
      ['PostToolUse', 'Bash', 1],
      ['PostToolUseFailure', 'Bash|Edit|Write|NotebookEdit', 1],
      ['Stop', undefined, 1],
      ['PreCompact', undefined, 1],
      ['PostCompact', undefined, 1],
      ['SubagentStart', undefined, 1],
      ['SubagentStop', undefined, 1],
    ],
  )
  const codex = JSON.parse(on('{}', 'codex')).hooks
  assert.deepEqual(
    Object.entries(codex).map(([event, [group]]: any) => [event, group.matcher]),
    [
      ['PreToolUse', '^Bash$'],
      ['PostToolUse', '^Bash$'],
      ['PreCompact', undefined],
      ['PostCompact', undefined],
      ['SubagentStart', undefined],
      ['SubagentStop', undefined],
    ],
  )
  for (const group of [...Object.values(hooks), ...Object.values(codex)] as any[]) {
    const { command, ...rest } = group[0].hooks[0]
    assert.deepEqual(rest, { type: 'command', async: true, timeout: 10 })
  }
  const { command } = hooks.PostToolUse[0].hooks[0]
  const run = (env: NodeJS.ProcessEnv) =>
    execFileSync('/bin/sh', ['-c', `${command}; echo "$?"`], {
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  assert.equal(run({}), '0\n')
  assert.equal(run({ HC_TERMINAL_ID: 't1' }), '0\n')
})

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
const asOn = (t: TestContext, value: string) => {
  t.after(() => Object.defineProperty(process, 'platform', platform))
  Object.defineProperty(process, 'platform', { ...platform, value })
}

test('Claude Code is asked for its PowerShell commands too, on Windows alone', t => {
  const matchers = () =>
    ['PreToolUse', 'PostToolUse', 'PostToolUseFailure'].map(event => JSON.parse(on('{}')).hooks[event][0].matcher)
  asOn(t, 'darwin')
  const mac = on('{}')
  assert.deepEqual(matchers(), ['Bash', 'Bash', 'Bash|Edit|Write|NotebookEdit'])
  for (const value of ['win32', 'windows']) {
    asOn(t, value)
    assert.deepEqual(matchers(), ['Bash|PowerShell', 'Bash|PowerShell', 'Bash|PowerShell|Edit|Write|NotebookEdit'])
    assert.notEqual(on(mac), mac, 'one connected before is renewed')
    assert.equal(off(on(mac)), '{}')
  }
})

test("Codex isn't connected on Windows, where it runs hooks without sh; its entries still come out", async t => {
  const { files, plan } = mac(t)
  asOn(t, 'windows')
  assert.match((await plan('codex')).refusal!, /can't be connected on Windows/)
  fs.writeFileSync(files.codex, on('{}', 'codex'))
  assert.match((await plan('codex')).refusal!, /can't be connected on Windows/)
  assert.doesNotMatch((await plan('codex', 'disconnect')).refusal ?? '', /Windows/)
})

for (const agent of AGENTS)
  test(`${agent}: before a command Node starts only for a test or a build, and for each of them`, t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon case '))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    const script = `${root}/mods/pokemon/hook.mjs`
    fs.mkdirSync(path.dirname(script), { recursive: true })
    fs.writeFileSync(script, '')
    fs.copyFileSync(path.join(import.meta.dirname, '../../mods/pokemon/before.sh'), `${path.dirname(script)}/before.sh`)
    // It keeps what it is given, and says something on both of its outputs.
    fs.writeFileSync(`${root}/node`, `#!/bin/sh\ncat > '${root}/given'\necho out; echo err >&2\n`, { mode: 0o755 })
    const { hooks } = JSON.parse(connect('{}', agent, script))
    assert.ok(hooks.PreToolUse[0].hooks[0].command.length < 100 + 2 * script.length, 'short enough to read')
    const given = (event: string, payload: object, env: NodeJS.ProcessEnv = { HC_TERMINAL_ID: 't1' }) => {
      const input = JSON.stringify(payload)
      fs.rmSync(`${root}/given`, { force: true })
      const { status, stdout, stderr } = spawnSync('/bin/sh', ['-c', hooks[event][0].hooks[0].command], {
        input,
        encoding: 'utf8',
        env: { PATH: `${root}:/usr/bin:/bin`, ...env },
      })
      assert.deepEqual([status, stdout, stderr], [0, '', ''])
      if (!fs.existsSync(`${root}/given`)) return false
      assert.equal(fs.readFileSync(`${root}/given`, 'utf8'), input)
      return true
    }
    const commands = [...commandsOf('TEST'), ...commandsOf('BUILD')]
    assert.ok(commands.length > 60, `${commands.length}`)
    for (const command of commands) {
      assert.ok(isTestOrBuild(command), command)
      assert.ok(given('PreToolUse', { tool_input: { command } }), command)
    }
    for (const command of ['ls -la', 'git push', 'rg "x" src', 'cat "a\\b" \'%s\' $HOME'])
      assert.equal(given('PreToolUse', { tool_input: { command } }), false, command)
    assert.ok(given('PostToolUse', { tool_input: { command: 'ls "%s" \\n' } }))
    for (const event of ['PreToolUse', 'PostToolUse'])
      assert.equal(given(event, { tool_input: { command: 'npm test' } }, {}), false, 'outside Herdr')
  })

test('a folder with a quote in its name is one word to the shell', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "it's $(touch x) "))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const script = `${root}/mods/pokemon/hook.mjs`
  fs.mkdirSync(path.dirname(script), { recursive: true })
  fs.writeFileSync(script, `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(`${root}/ran`)}, '')`)
  const text = connect('{}', 'claude', script)
  execFileSync('/bin/sh', ['-c', JSON.parse(text).hooks.PostToolUse[0].hooks[0].command], {
    cwd: root,
    env: { ...process.env, HC_TERMINAL_ID: 't1' },
  })
  assert.deepEqual(fs.readdirSync(root).sort(), ['mods', 'ran'])
  assert.equal(off(text), '{}')
})

test('entries of an earlier version are changed for the ones of now, and what a person added beside ours stays', () => {
  const connected = JSON.parse(on(CONFIGS['two spaces']!))
  const own = connected.hooks.PreToolUse.pop()
  connected.hooks.PreToolUse.unshift({ ...own, matcher: 'Bash|Read' })
  connected.hooks.Notification = [own]
  connected.hooks.PreCompact[0].hooks.push(theirs)
  const text = JSON.stringify(connected, null, 2)
  const again = JSON.parse(on(text))
  assert.deepEqual(again.hooks.PreToolUse, [own, ...full.hooks.PreToolUse], 'where it stood')
  assert.equal(again.hooks.PreCompact.length, 2)
  assert.deepEqual(again.hooks.PreCompact[0].hooks, [theirs])
  assert.ok(!JSON.stringify(again.hooks.Notification ?? '').includes(SCRIPT))
  const left = JSON.parse(off(text)).hooks
  assert.ok(!JSON.stringify(left).includes(SCRIPT))
  assert.deepEqual(left.PreCompact, [{ hooks: [theirs] }])
})

test("Codex trusts a hook by its place: the person's own keep theirs, or the plan says that they can't", async t => {
  const { io, files, plan } = mac(t)
  const mine = (command: string) => ({ matcher: '^Bash$', hooks: [{ type: 'command', command }] })
  const config = JSON.parse(connect('{}', 'codex', '/moved/mods/pokemon/hook.mjs'))
  config.hooks.PreToolUse.unshift(mine('./first.sh'))
  config.hooks.PreToolUse.push(mine('./guard.sh'))
  for (const indent of [0, 2]) {
    fs.writeFileSync(files.codex, JSON.stringify(config, null, indent))
    const renew = await plan('codex')
    assert.equal(renew.moves, false)
    await apply(io, renew)
    const text = fs.readFileSync(files.codex, 'utf8')
    const now = JSON.parse(on('{}', 'codex')).hooks
    assert.deepEqual(JSON.parse(text).hooks, {
      ...now,
      PreToolUse: [mine('./first.sh'), now.PreToolUse[0], mine('./guard.sh')],
    })
    assert.equal(text.includes('\n'), indent > 0)
    const end = await plan('codex', 'disconnect')
    assert.equal(end.moves, false)
    await apply(io, end)
    const left = fs.readFileSync(files.codex, 'utf8')
    assert.deepEqual(JSON.parse(left).hooks.PreToolUse, [
      mine('./first.sh'),
      { matcher: '^Bash$', hooks: [] },
      mine('./guard.sh'),
    ])
    assert.ok(!left.includes('/mods/pokemon/'))
    assert.equal(off(on(left, 'codex'), 'codex'), left)
  }
  // Theirs after ours in one entry: nothing can stand in for ours there.
  config.hooks.PostToolUse[0].hooks.push(theirs)
  fs.writeFileSync(files.codex, JSON.stringify(config))
  for (const how of ['connect', 'disconnect'] as const) assert.equal((await plan('codex', how)).moves, true, how)
  fs.writeFileSync(files.claude, JSON.stringify(config))
  assert.equal((await plan('claude', 'disconnect')).moves, false, 'Claude Code asks for no trust')
})

test('entries whose keys the agent put in another order are still connected; a changed value is not', () => {
  const turned = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(turned)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .reverse()
              .map(([k, x]) => [k, turned(x)]),
          )
        : v
  for (const agent of AGENTS) {
    const text = JSON.stringify(turned(JSON.parse(on('{}', agent))), null, 2)
    assert.equal(on(text, agent), text)
    const slow = text.replace('"timeout": 10', '"timeout": 11')
    assert.notEqual(slow, text)
    assert.notEqual(on(slow, agent), slow)
  }
})

test('the mod of another Herdr home, or of one since moved, is ours: its entries are changed for these, or taken out', () => {
  const other = connect('{}', 'claude', '/elsewhere/mods/pokemon/hook.mjs')
  assert.equal(off(other), '{}')
  assert.equal(on(other), on('{}'))
  const theirs = other.replaceAll('/mods/pokemon/', '/mods/other/')
  assert.equal(off(theirs), theirs)
  assert.equal(off(on(theirs)), theirs)
  assert.equal(off(''), '')
})

test('a file that is not what it should be is refused, not mended', () => {
  for (const text of [
    '{',
    '{"a":1,}',
    '{"a":1} // mine',
    '/* mine */ {}',
    '\ufeff{}',
    'hooks = 1',
    '{"a":1}{"b":2}',
    "{'a':1}",
  ])
    for (const work of [on, off])
      assert.throws(() => work(text), text[0] === '\ufeff' ? /byte order mark/ : /isn't valid JSON/, text)
  for (const text of [
    '[]',
    'null',
    '1',
    '"x"',
    '{"hooks":[]}',
    '{"hooks":null}',
    '{"hooks":{"PreToolUse":{}}}',
    '{"hooks":{"PreToolUse":"x"}}',
  ])
    assert.throws(() => on(text), /hooks aren't written as/, text)
})

// A Mac as Herdr has it, over a folder of its own.
function mac(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon connect '))
  asOn(t, 'darwin')
  t.after(() => (execFileSync('chmod', ['-R', 'u+rwx', root]), fs.rmSync(root, { recursive: true, force: true })))
  const box = { node: 'v22.18.0' as string | null, before: () => {} }
  const io = {
    async read(file: string) {
      return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
    },
    async write(file: string, text: string, expected: string | null) {
      box.before()
      if ((await io.read(file)) !== expected) throw new Error('The file changed outside Herdr. Reload before saving')
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, text)
    },
    exec: (cmd: string, args: string[]) =>
      cmd === 'node'
        ? box.node === null
          ? Promise.reject(new Error('No such file or directory'))
          : Promise.resolve({ code: 0, stdout: `${box.node}\n` })
        : new Promise<{ code: number; stdout: string; stderr?: string }>(resolve =>
            execFile(cmd, args, (err, stdout) => resolve({ code: err ? 1 : 0, stdout })),
          ),
    claudeDir: `${root}/claude`,
    codexDir: `${root}/codex`,
    piDir: `${root}/pi`,
    hook: SCRIPT,
  }
  const files = {
    claude: `${root}/claude/settings.json`,
    codex: `${root}/codex/hooks.json`,
    pi: `${root}/pi/extensions/pokemon-herdr.js`,
  }
  for (const dir of [io.claudeDir, io.codexDir, io.piDir]) fs.mkdirSync(dir)
  const plan = (agent: Agent = 'claude', how: How = 'connect') => planFor(io, agent, how)
  return { root, box, io, files, plan }
}

for (const agent of AGENTS)
  test(`${agent}: a plan names the file and the entries; its yes writes them, disconnect gives the file back`, async t => {
    const { io, files, plan } = mac(t)
    const file = files[agent]
    fs.writeFileSync(file, CONFIGS['two spaces']!)
    const first = await plan(agent)
    assert.equal(first.file, file)
    assert.equal(first.refusal, undefined)
    assert.deepEqual(
      Object.keys(JSON.parse(first.entries).hooks),
      Object.keys(JSON.parse(connect('{}', agent, SCRIPT)).hooks),
    )
    assert.equal(fs.readFileSync(file, 'utf8'), CONFIGS['two spaces'], 'a plan writes nothing')
    await apply(io, first)
    assert.equal(fs.readFileSync(file, 'utf8'), connect(CONFIGS['two spaces']!, agent, SCRIPT))
    const { refusal } = await plan(agent)
    assert.match(refusal!, /already connected/)
    assert.equal(/trust.*\/hooks/.test(refusal!), agent === 'codex')
    await apply(io, await plan(agent, 'disconnect'))
    assert.equal(fs.readFileSync(file, 'utf8'), CONFIGS['two spaces'])
    assert.match((await plan(agent, 'disconnect')).refusal!, /isn't connected/)
  })

test('one connected before there was a Stop entry is offered it, and disconnect takes all of them out', async t => {
  const { io, files, plan } = mac(t)
  const was = CONFIGS['no hooks']!
  const { hooks, ...rest } = JSON.parse(on(was))
  const { Stop: _, ...earlier } = hooks
  const text = `${JSON.stringify({ ...rest, hooks: earlier }, null, 2)}\n`
  assert.equal(off(text), was)
  fs.writeFileSync(files.claude, text)
  const offer = await plan()
  assert.equal(offer.refusal, undefined)
  await apply(io, offer)
  assert.deepEqual(JSON.parse(fs.readFileSync(files.claude, 'utf8')), JSON.parse(on(was)))
  assert.match((await plan()).refusal!, /already connected/)
  await apply(io, await plan('claude', 'disconnect'))
  assert.equal(fs.readFileSync(files.claude, 'utf8'), was)
})

test('a missing file is made and one with nothing in it filled; without the folder the agent was never here', async t => {
  const { io, files, plan } = mac(t)
  await apply(io, await plan())
  assert.ok(JSON.parse(fs.readFileSync(files.claude, 'utf8')).hooks.PreToolUse)
  await apply(io, await plan('claude', 'disconnect'))
  assert.deepEqual(JSON.parse(fs.readFileSync(files.claude, 'utf8')), {})
  fs.writeFileSync(files.codex, ' \n')
  await apply(io, await plan('codex'))
  assert.ok(JSON.parse(fs.readFileSync(files.codex, 'utf8')).hooks.PreToolUse)
  fs.rmSync(io.codexDir, { recursive: true })
  assert.match((await plan('codex')).refusal!, /no folder .*codex/)
  assert.match((await plan('codex', 'disconnect')).refusal!, /isn't connected/)
  assert.ok(!fs.existsSync(io.codexDir))
})

test('a link, a file or folder closed to writing, a folder in its place and bad JSON are refused with nothing written', async t => {
  const { root, files, plan } = mac(t)
  const refused = async (why: RegExp, how: How = 'connect') => {
    const { refusal, file } = await plan('claude', how)
    assert.match(refusal!, why)
    assert.match(refusal!, /, then |try again/, 'what to do next')
    assert.equal(file, files.claude)
  }
  fs.writeFileSync(`${root}/real.json`, '{}')
  fs.symlinkSync(`${root}/real.json`, files.claude)
  await refused(/is a link/)
  await refused(/is a link/, 'disconnect')
  fs.rmSync(files.claude)
  fs.symlinkSync(`${root}/nowhere`, files.claude)
  await refused(/is a link/)
  fs.rmSync(files.claude)
  fs.writeFileSync(files.claude, '{}', { mode: 0o444 })
  await refused(/can't be changed/)
  fs.chmodSync(files.claude, 0o644)
  fs.chmodSync(path.dirname(files.claude), 0o555)
  await refused(/can't be changed/)
  fs.chmodSync(path.dirname(files.claude), 0o755)
  fs.rmSync(files.claude)
  fs.mkdirSync(files.claude)
  await refused(/can't be changed/)
  fs.rmdirSync(files.claude)
  fs.writeFileSync(files.claude, '{"a":1} // mine')
  await refused(/isn't valid JSON/)
  await refused(/isn't valid JSON/, 'disconnect')
  assert.equal(fs.readFileSync(files.claude, 'utf8'), '{"a":1} // mine')
  assert.equal(fs.readFileSync(`${root}/real.json`, 'utf8'), '{}')
})

test('a file changed, or turned into a link, since the plan was shown is left as it is', async t => {
  const { root, box, io, files, plan } = mac(t)
  fs.writeFileSync(files.claude, '{}')
  const first = await plan()
  fs.writeFileSync(files.claude, '{"a":1}')
  await assert.rejects(apply(io, first), /changed meanwhile/)
  assert.equal(fs.readFileSync(files.claude, 'utf8'), '{"a":1}')
  const second = await plan()
  box.before = () => fs.writeFileSync(files.claude, '{"b":1}')
  await assert.rejects(apply(io, second), /changed/)
  assert.equal(fs.readFileSync(files.claude, 'utf8'), '{"b":1}')
  box.before = () => {}
  const third = await plan()
  fs.renameSync(files.claude, `${root}/real.json`)
  fs.symlinkSync(`${root}/real.json`, files.claude)
  await assert.rejects(apply(io, third), /is a link/)
  assert.equal(fs.readFileSync(`${root}/real.json`, 'utf8'), '{"b":1}')
})

test("Pi gets one file among its extensions, shown before; disconnect deletes it and leaves a person's own", async t => {
  const { io, files, plan } = mac(t)
  const extensions = path.dirname(files.pi)
  const first = await plan('pi')
  assert.deepEqual([first.file, first.refusal, first.entries], [files.pi, undefined, extensionOf(SCRIPT)])
  assert.ok(!fs.existsSync(extensions), 'a plan writes nothing')
  await apply(io, first)
  assert.equal(fs.readFileSync(files.pi, 'utf8'), first.entries)
  assert.match((await plan('pi')).refusal!, /^Pi is already connected\.$/)
  fs.writeFileSync(`${extensions}/theirs.ts`, 'theirs')
  fs.writeFileSync(`${io.piDir}/settings.json`, '{ "theirs":1 }')
  const last = await plan('pi', 'disconnect')
  assert.equal(last.entries, first.entries)
  await apply(io, last)
  assert.deepEqual(fs.readdirSync(extensions), ['theirs.ts'])
  assert.equal(fs.readFileSync(`${io.piDir}/settings.json`, 'utf8'), '{ "theirs":1 }')
  assert.match((await plan('pi', 'disconnect')).refusal!, /Pi isn't connected/)
})

test("Pi's file of an earlier version, or of a mod since moved, is renewed; what goes is shown as it is there", async t => {
  const { io, files, plan } = mac(t)
  fs.mkdirSync(path.dirname(files.pi))
  for (const old of [extensionOf('/elsewhere/mods/pokemon/hook.mjs'), `${extensionOf(SCRIPT)}// by hand\n`]) {
    fs.writeFileSync(files.pi, old)
    assert.equal((await plan('pi', 'disconnect')).entries, old)
    await apply(io, await plan('pi'))
    assert.equal(fs.readFileSync(files.pi, 'utf8'), extensionOf(SCRIPT))
  }
})

test("a file of Pi's folder that isn't the mod's, a link, and a closed or missing folder are left as they are", async t => {
  const { root, io, files, plan } = mac(t)
  const extensions = path.dirname(files.pi)
  const refused = async (why: RegExp, how: How = 'connect') => assert.match((await plan('pi', how)).refusal!, why)
  fs.chmodSync(io.piDir, 0o555)
  await refused(/can't be changed.*try again/)
  fs.chmodSync(io.piDir, 0o755)
  fs.writeFileSync(extensions, 'a file')
  await refused(/can't be changed/)
  fs.rmSync(extensions)
  fs.mkdirSync(extensions)
  fs.writeFileSync(files.pi, 'export default () => {}')
  await refused(/isn't the mod's.*try again.*Nothing was written/)
  await refused(/Pi isn't connected/, 'disconnect')
  assert.equal(fs.readFileSync(files.pi, 'utf8'), 'export default () => {}')
  fs.writeFileSync(files.pi, extensionOf(SCRIPT), { mode: 0o444 })
  fs.chmodSync(files.pi, 0o444)
  await refused(/can't be changed/, 'disconnect')
  fs.chmodSync(files.pi, 0o644)
  const seen = await plan('pi', 'disconnect')
  fs.appendFileSync(files.pi, '// more')
  await assert.rejects(apply(io, seen), /changed meanwhile/)
  assert.ok(fs.existsSync(files.pi))
  fs.renameSync(files.pi, `${root}/real.js`)
  fs.symlinkSync(`${root}/real.js`, files.pi)
  await refused(/is a link/)
  await refused(/is a link/, 'disconnect')
  fs.rmSync(io.piDir, { recursive: true })
  await refused(/no folder .*\/pi\. Start Pi once/)
  await refused(/Pi isn't connected/, 'disconnect')
  assert.ok(!fs.existsSync(io.piDir))
})

test("Pi's file with something of the person's on top is still ours to Pi: neither way touches it, and both say what to do", async t => {
  const { files, plan } = mac(t)
  fs.mkdirSync(path.dirname(files.pi), { recursive: true })
  const ours = extensionOf(SCRIPT)
  for (const text of [`// @ts-nocheck\n${ours}`, `\n${ours}`, `\ufeff${ours}`, ours.slice(ours.indexOf('\n') + 1)]) {
    fs.writeFileSync(files.pi, text)
    for (const how of ['connect', 'disconnect'] as const) {
      const { file, refusal } = await plan('pi', how)
      assert.equal(file, files.pi)
      assert.match(refusal!, /^The file was changed by hand.* Delete it yourself, .*Nothing was written/)
    }
    assert.equal(fs.readFileSync(files.pi, 'utf8'), text)
  }
})

test('a file of Pi that the system keeps is not said to be gone', async t => {
  const { io, files, plan } = mac(t)
  await apply(io, await plan('pi'))
  const exec: typeof io.exec = async (cmd, args) =>
    cmd === 'rm' ? { code: 1, stdout: '', stderr: 'rm: busy' } : io.exec(cmd, args)
  await assert.rejects(apply({ ...io, exec }, await plan('pi', 'disconnect')), /can't be deleted: rm: busy/)
  assert.ok(fs.existsSync(files.pi))
})

test('Pi is connected on Windows too', async t => {
  const { plan } = mac(t)
  asOn(t, 'windows')
  assert.equal((await plan('pi')).refusal, undefined)
})

test('Node missing or older than 22.18 is said, to connect only', async t => {
  const { box, files, plan } = mac(t)
  fs.writeFileSync(files.claude, on('{}'))
  for (const [version, why] of [
    [null, /Node.js 22.18 or newer.*finds none.*quit Herdr and open it again/],
    ['v22.17.1', /this computer has v22.17.1/],
    ['v18.20.0', /this computer has v18/],
    ['what?', /finds none/],
  ] as const) {
    box.node = version
    assert.match((await plan('codex')).refusal!, why)
    assert.equal((await plan('claude', 'disconnect')).refusal, undefined)
  }
  for (const version of ['v22.18.0', 'v24.0.0', 'v100.1.0']) {
    box.node = version
    assert.equal((await plan('codex')).refusal, undefined, version)
  }
})

test('a file is read through once for each entry put in or taken out: a long one took over 500 ms, and no buttons came', t => {
  const text = JSON.stringify({ counted: true }, null, 2)
  let readings = 0
  const { exec } = RegExp.prototype
  t.mock.method(RegExp.prototype, 'exec', function (this: RegExp, of: string) {
    const found = exec.call(this, of)
    if (found?.[0] === '"counted"') readings++
    return found
  })
  const there = on(text)
  assert.equal(readings, 9)
  // The one with all of them was read last.
  readings = 0
  assert.equal(off(there), text)
  assert.equal(readings, 8)
})

test('a file set far in takes no more looks to read than one that is not', t => {
  let looks = 0
  const { exec } = RegExp.prototype
  t.mock.method(RegExp.prototype, 'exec', function (this: RegExp, of: string) {
    looks++
    return exec.call(this, of)
  })
  const [near, far] = [1, 10].map(unit => {
    looks = 0
    on(JSON.stringify({ permissions: { allow: ['a', 'b', 'c'] } }, null, unit))
    return looks
  })
  assert.equal(far, near)
})

test("two entries of ours in one group are renewed to one, and the person's beside them stays", () => {
  for (const agent of AGENTS)
    for (const mine of [[], [theirs]]) {
      const old = JSON.parse(connect('{}', agent, '/gone/mods/pokemon/hook.mjs')).hooks.PostToolUse[0]
      const group = { ...old, hooks: [...old.hooks, ...mine, ...old.hooks] }
      const text = JSON.stringify({ hooks: { PostToolUse: [group] } }, null, 2)
      const there = on(text, agent)
      assert.ok(!there.includes('/gone/'), there)
      assert.equal(on(there, agent), there)
      const commands = JSON.parse(there).hooks.PostToolUse.flatMap((g: any) => g.hooks.map((h: any) => h.command))
      assert.deepEqual([commands.length, commands.includes(theirs.command)], [1 + mine.length, mine.length > 0])
    }
})

test('any formatting comes back to the letter', () => {
  // Every mix of what stands around the four places an entry can go to.
  const gaps = ['', ' ', '\n', '\n  ', '\t']
  const groups = ['', '{"hooks":[]}', '{"matcher":"x","hooks":[{"type":"command","command":"y"}]}']
  let count = 0
  for (const a of gaps)
    for (const b of gaps)
      for (const c of gaps)
        for (const group of groups)
          for (const text of [
            `{${a}"hooks"${b}:${c}{${a}"PreToolUse":${b}[${c}${group}${a}]${b}}${c}}${a}`,
            `{${a}"hooks":{${b}}${c},${a}"x":[${b}${group}]${c}}`,
            `{${a}"x":1${b},"hooks":{"Stop":[${c}${group}${a}]${b}}}`,
            `{${a}}${b}`,
          ])
            for (const agent of AGENTS) {
              assert.equal(off(on(text, agent), agent), text, JSON.stringify(text))
              assert.equal(on(on(text, agent), agent), on(text, agent))
              count++
            }
  assert.ok(count > 2000)
})
