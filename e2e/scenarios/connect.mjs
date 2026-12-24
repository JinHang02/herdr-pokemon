// The dialog that connects the agents: no, yes, twice, back to the original bytes, and every file it must leave alone.
// All of it on files in this Herdr's own home.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { person } from '../person.mjs'
import { store, vars } from './commands.mjs'

export { store, vars }

const THEIRS = {
  model: 'opus',
  hooks: {
    PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: './theirs.sh' }] }],
    Stop: [{ hooks: [{ type: 'command', command: 'say "done"' }] }],
  },
}

export default async function (box) {
  const { root, home, app, env, run, shot } = box
  const w = person(box)
  const { now, till, key } = w
  const files = { claude: `${home}/.claude/settings.json`, codex: `${home}/.codex/hooks.json` }
  files.pi = `${home}/.pi/agent/extensions/pokemon-herdr.js`
  const folders = [`${home}/.claude`, `${home}/.codex`, `${home}/.pi/agent`]
  // The only folders the dialog can reach.
  for (const [name, folder] of [
    ['CLAUDE_CONFIG_DIR', folders[0]],
    ['CODEX_HOME', folders[1]],
    ['PI_CODING_AGENT_DIR', folders[2]],
    ['HOME', home],
  ])
    assert.equal(env[name], folder)
  assert.ok(home.startsWith('/private/tmp/herdr-e2e-'))
  const { palette } = JSON.parse(fs.readFileSync(`${app}/mods/pokemon/mod.json`, 'utf8'))
  const open = async how => {
    run(palette.find(p => p.title === `Pokemon: ${how} agents`).command)
    await at('claude')
  }
  const at = agent =>
    till(s => s.connect?.agent === agent && s.connect.buttons.length).then(s => {
      assert.equal(s.connect.file, files[agent])
      return s.connect
    })
  // The Enter that led to a page is not one for it.
  const enter = async () => (await sleep(700), key('enter'))
  const yes = async () => {
    key('right')
    await till(s => s.connect.at === 1)
    await enter()
    return (await till(s => s.connect.text && s.connect.buttons.length)).connect.text
  }
  const shut = async () => {
    key('escape')
    await till(s => !s.connect)
    await box.until(() => !w.windows())
  }
  const read = file => fs.readFileSync(file, 'utf8')
  const node = version => {
    fs.rmSync(`${root}/bin`, { recursive: true, force: true })
    fs.mkdirSync(`${root}/bin`)
    if (version === 'real') fs.symlinkSync(process.execPath, `${root}/bin/node`)
    else if (version) fs.writeFileSync(`${root}/bin/node`, `#!/bin/sh\necho ${version}\n`, { mode: 0o755 })
  }

  await w.ready()
  run('space.new', { name: 'e2e', folder: home, argv: ['/bin/cat'] })
  await sleep(1000)
  const pane = box.status().focused_pane
  node('real')

  // Neither agent was ever here.
  await open('connect')
  assert.match(now().connect.text, /There is no folder .*\/\.claude\. Start Claude Code once/)
  shot('connect-no-folder')
  await enter()
  assert.match((await at('codex')).text, /There is no folder .*\/\.codex/)
  await enter()
  assert.match((await at('pi')).text, /There is no folder .*\/\.pi\/agent\. Start Pi once/)
  await enter()
  await till(s => !s.connect)
  assert.deepEqual(
    folders.map(f => fs.existsSync(f)),
    [false, false, false],
  )

  const originals = {
    claude: `${JSON.stringify(THEIRS, null, 4)}\n`,
    codex: `${JSON.stringify({ hooks: THEIRS.hooks })}`,
  }
  for (const folder of folders) fs.mkdirSync(folder, { recursive: true })
  for (const agent of ['claude', 'codex']) fs.writeFileSync(files[agent], originals[agent], { mode: 0o640 })
  const untouched = () => {
    assert.deepEqual([read(files.claude), read(files.codex)], [originals.claude, originals.codex])
    assert.ok(!fs.existsSync(files.pi))
  }

  // No is chosen first, for both; Escape is a no too.
  await open('connect')
  let page = now().connect
  assert.deepEqual([page.buttons, page.at, page.text], [['No', 'Yes, connect'], 0, ''])
  assert.ok(page.entries.includes(`${app}/mods/pokemon/hook.mjs`))
  key('enter')
  await sleep(300)
  assert.equal(now().connect.agent, 'claude', "the palette's Enter")
  shot('connect-claude')
  // Drawn for a capture only, it knows how tall it is after one.
  key('down')
  await sleep(300)
  shot('connect-claude-scrolled')
  await till(s => s.connect.scrolled > 0)
  for (let n = 0; n < 40; n++) {
    key('down')
    if (n % 5 === 0) shot('connect-claude-end')
  }
  await sleep(300)
  shot('connect-claude-end')
  console.log(`the entries scroll to ${now().connect.scrolled} by the keys`)
  await enter()
  page = await at('codex')
  assert.equal(page.at, 0)
  assert.match(page.notes.join(), /until you trust it: .*\/hooks/)
  await sleep(300)
  shot('connect-codex')
  await till(s => s.connect.scrolled < 17)
  shot('connect-codex')
  await enter()
  page = await at('pi')
  assert.deepEqual([page.at, page.text], [0, ''])
  assert.ok(page.entries.includes(`${app}/mods/pokemon/pi.mjs`))
  await sleep(300)
  shot('connect-pi')
  await till(s => s.connect.scrolled < 17)
  shot('connect-pi')
  await enter()
  await till(s => !s.connect)
  untouched()
  await open('connect')
  key('right')
  await shut()
  untouched()
  await box.until(() => box.status().focused_pane === pane)
  console.log('no, twice, and Escape: both files as they were')

  // Yes to each; the entries are what the page showed; everything else is there, in order.
  await open('connect')
  const shown = {}
  for (const agent of ['claude', 'codex']) {
    shown[agent] = JSON.parse((await at(agent)).entries).hooks
    const text = await yes()
    assert.match(text, agent === 'claude' ? /^Connected\./ : /^Connected\. .*\/hooks/)
    await sleep(300)
    shot(`connect-${agent}-done`)
    const { hooks, ...rest } = JSON.parse(read(files[agent]))
    assert.deepEqual(hooks.PreToolUse, [...THEIRS.hooks.PreToolUse, ...shown[agent].PreToolUse])
    assert.deepEqual(hooks.Stop, [...THEIRS.hooks.Stop, ...(shown[agent].Stop ?? [])])
    assert.deepEqual(rest, agent === 'claude' ? { model: 'opus' } : {})
    for (const event in shown[agent]) assert.deepEqual(hooks[event].at(-1), shown[agent][event][0])
    assert.equal((fs.statSync(files[agent]).mode & 0o777).toString(8), '640', `${agent}: the file's mode`)
    await enter()
  }
  shown.pi = (await at('pi')).entries
  assert.match(await yes(), /^Connected\. .*\/reload/)
  await sleep(300)
  shot('connect-pi-done')
  assert.equal(read(files.pi), shown.pi)
  fs.writeFileSync(`${folders[2]}/extensions/theirs.ts`, 'theirs')
  await enter()
  await till(s => !s.connect)
  const connected = [read(files.claude), read(files.codex)]
  await open('connect')
  assert.equal(now().connect.text, 'Claude Code is already connected.')
  shot('connect-twice')
  await enter()
  assert.match((await at('codex')).text, /^Codex is already connected\. .*\/hooks/)
  shot('connect-twice-codex')
  await enter()
  assert.equal((await at('pi')).text, 'Pi is already connected.')
  await shut()
  assert.deepEqual([read(files.claude), read(files.codex)], connected)
  console.log('yes to both; a second time there is nothing to do')

  // Disconnected, first to No.
  await open('disconnect')
  assert.deepEqual([now().connect.buttons, now().connect.at], [['No', 'Yes, disconnect'], 0])
  await sleep(300)
  shot('disconnect-claude')
  await shut()
  assert.equal(read(files.claude), connected[0])
  await open('disconnect')
  for (const agent of ['claude', 'codex']) {
    await at(agent)
    assert.match(await yes(), /^Disconnected\./)
    await enter()
  }
  assert.equal((await at('pi')).entries, shown.pi)
  shot('disconnect-pi')
  assert.match(await yes(), /^Disconnected, and the file is deleted\. .*\/reload/)
  await sleep(300)
  shot('disconnect-pi-done')
  await enter()
  await till(s => !s.connect)
  untouched()
  assert.deepEqual(fs.readdirSync(`${folders[2]}/extensions`), ['theirs.ts'])
  fs.writeFileSync(files.pi, `// @ts-nocheck\n${shown.pi}`)
  await open('disconnect')
  for (const agent of ['claude', 'codex']) {
    await at(agent)
    await enter()
  }
  const changed = await at('pi')
  assert.equal(changed.file, files.pi)
  assert.match(changed.text, /^The file was changed by hand.* Delete it yourself/)
  await sleep(300)
  shot('disconnect-pi-changed')
  await shut()
  fs.rmSync(files.pi)
  console.log('disconnected: both files byte for byte as they were')

  // What is refused, and stays as it is.
  const refused = async (what, why) => {
    const before = fs.lstatSync(files.claude, { throwIfNoEntry: false })
    await open('connect')
    assert.match(now().connect.text, why, what)
    assert.equal(now().connect.buttons.length, 1, what)
    shot(`connect-refused-${what.replaceAll(' ', '-')}`)
    await shut()
    const after = fs.lstatSync(files.claude, { throwIfNoEntry: false })
    assert.deepEqual([after?.mtimeMs, after?.ino, after?.mode], [before?.mtimeMs, before?.ino, before?.mode], what)
    console.log(`refused: ${what}`)
  }
  const put = text => (fs.rmSync(files.claude, { force: true }), fs.writeFileSync(files.claude, text))
  node(null)
  await refused('no node', /Node.js 22.18 or newer, and Herdr finds none/)
  node('v22.17.0')
  await refused('an old node', /this computer has v22\.17\.0/)
  node('real')
  put('{ "a": 1, } // mine')
  await refused('comments', /isn't valid JSON/)
  put('{"hooks": []}')
  await refused('hooks of another shape', /aren't written as/)
  put(originals.claude)
  fs.chmodSync(files.claude, 0o444)
  await refused('read only', /can't be changed/)
  fs.renameSync(files.claude, `${root}/real.json`)
  fs.symlinkSync(`${root}/real.json`, files.claude)
  await refused('a link', /is a link/)
  assert.equal(read(`${root}/real.json`), originals.claude)

  // Changed while the dialog is open: neither lost nor written over.
  put(originals.claude)
  await open('connect')
  put('{"new": "words"}')
  assert.match(await yes(), /^It didn't work: The file has changed meanwhile\. Nothing was written/)
  shot('connect-changed')
  await shut()
  assert.equal(read(files.claude), '{"new": "words"}')

  // Missing, and empty.
  fs.rmSync(files.claude)
  fs.writeFileSync(files.codex, '')
  await open('connect')
  for (const agent of ['claude', 'codex']) {
    await at(agent)
    assert.match(await yes(), /^Connected\./)
    assert.deepEqual(JSON.parse(read(files[agent])).hooks, shown[agent])
    await enter()
  }
  await at('pi')
  await enter()
  await till(s => !s.connect)
  console.log(`a file made: mode ${(fs.statSync(files.claude).mode & 0o777).toString(8)}`)
  assert.deepEqual(fs.readdirSync(folders[0]), ['settings.json'], 'no copy, no leftover')
  assert.deepEqual(fs.readdirSync(folders[1]), ['hooks.json'])
}
