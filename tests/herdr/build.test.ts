import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

import { build } from '../../build.mjs'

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
  const scripts = (files: Record<string, string>) => Object.entries(files).filter(([name]) => /\.(m?js|sh)$/.test(name))
  assert.ok(isDeepStrictEqual(scripts(committed), scripts(first)), 'mods/pokemon is out of date: npm run build')
  const game = await import(pathToFileURL(path.join(out, 'game/register.js')).href)
  assert.equal(typeof game.register, 'function')
})

test("the palette's names have no é: Herdr finds none in what is typed, and lists them in any order", () => {
  for (const mod of ['pokemon', 'pokemon-add']) {
    const file = path.join(import.meta.dirname, `../../mods/${mod}/mod.json`)
    for (const { title } of JSON.parse(fs.readFileSync(file, 'utf8')).palette)
      assert.match(title, /^Pokemon(…|: [ -~]+)$/)
  }
})
