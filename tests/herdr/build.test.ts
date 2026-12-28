import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

import { build, versionOf } from '../../build.mjs'
import { LINE } from '../../src/herdr/update'

const contents = (dir: string) =>
  Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter(f => fs.statSync(path.join(dir, f)).isFile())
      .sort()
      .map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]),
  )

test('the mod builds the same twice, from its own files alone, and the game in it loads', async t => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-build-'))
  t.after(() => fs.rmSync(out, { recursive: true, force: true }))
  fs.writeFileSync(path.join(out, 'mod.json'), '{}')
  build(out)
  const first = contents(out)
  // A module no longer imported goes; what the build didn't make stays.
  fs.writeFileSync(path.join(out, 'game/gone.js'), '')
  build(out)
  assert.deepEqual(contents(out), first)
  assert.equal(first['mod.json'], '{}')
  assert.ok('main.js' in first && 'game/register.js' in first && 'engine/claude-code.js' in first)
  for (const [name, text] of Object.entries(first)) {
    assert.ok(!text.includes("claude-code'"), `${name} asks for Claude Code`)
    if (!name.endsWith('.mjs')) assert.ok(!text.includes('node:'), `${name} asks for Node`)
  }
  assert.deepEqual(
    first['hook.mjs']!.match(/^import .*/gm),
    [
      "import { stripVTControlCharacters } from 'node:util'",
      "import fs from 'node:fs'",
      "import { homedir } from 'node:os'",
    ],
    'the hook is whole in one file',
  )
  assert.deepEqual(first['pi.mjs']!.match(/^import .*/gm), ["import { spawn } from 'node:child_process'"])
  const committed = contents(path.join(import.meta.dirname, '../../mods/pokemon'))
  const scripts = (files: Record<string, string>) =>
    Object.entries(files).filter(([name]) => /\.(m?js|sh|txt)$/.test(name))
  assert.ok(isDeepStrictEqual(scripts(committed), scripts(first)), 'mods/pokemon is out of date: npm run build')
  const game = await import(pathToFileURL(path.join(out, 'game/register.js')).href)
  assert.equal(typeof game.register, 'function')
})

test('the version is of every file of both mods, the same on any system, and another one with any change', () => {
  const mods = path.join(import.meta.dirname, '../../mods')
  // What `herdr-app check` writes there, and a Mac's Finder, is no part of them.
  const files = Object.entries(contents(mods)).filter(([name]) => !/\.d\.ts$|jsconfig\.json$|\.DS_Store$/.test(name))
  const all = Object.fromEntries(files.map(([name, text]) => [name.replaceAll('\\', '/'), text]))
  const { 'pokemon/version.txt': version, ...rest } = all
  assert.match(version!, /^[0-9a-f]{12}\n$/)
  assert.equal(versionOf(rest), version, 'mods/ is out of date: npm run build')
  const other = Object.entries(rest).map(([name, text]) => [name, text.replaceAll('\n', '\r\n')])
  assert.equal(versionOf(Object.fromEntries(other.reverse())), version, 'files in another order, with other line ends')
  for (const name of ['pokemon/main.js', 'pokemon/mod.json', 'pokemon/icons/ball.svg', 'pokemon-add/main.js'])
    assert.notEqual(versionOf({ ...rest, [name]: `${rest[name]} ` }), version, name)
})

test('the line that is copied is the one at the top of docs/UPDATE.md', () => {
  const guide = fs.readFileSync(path.join(import.meta.dirname, '../../docs/UPDATE.md'), 'utf8')
  assert.equal(LINE, /^```text\n(.*)\n```$/m.exec(guide)![1])
})

test("the palette's names have no é, as Herdr takes e and é for two letters; typed with it, as the game writes them, they are found too", () => {
  // Herdr looks for the letters typed, one after another, in an entry's group and title.
  const isFound = (typed: string, text: string) => {
    let at = 0
    return [...typed.toLowerCase().replace(/\s+/g, '')].every(c => (at = text.toLowerCase().indexOf(c, at) + 1))
  }
  for (const mod of ['pokemon', 'pokemon-add']) {
    const file = path.join(import.meta.dirname, `../../mods/${mod}/mod.json`)
    for (const { title, group } of JSON.parse(fs.readFileSync(file, 'utf8')).palette) {
      assert.match(title, /^Pokemon(…|: [ -~]+)$/)
      assert.ok(isFound(title.replace('e', 'é'), `${group} ${title}`), title)
    }
  }
})
