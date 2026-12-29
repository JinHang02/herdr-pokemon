import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

const DOCS = new URL('../docs/', import.meta.url)
const blocks = (language: string) =>
  fs
    .readdirSync(DOCS)
    .filter(file => file.endsWith('.md'))
    .flatMap(file =>
      [...fs.readFileSync(new URL(file, DOCS), 'utf8').matchAll(/^ *```(\w+)\n([^]*?)^ *```/gm)]
        .filter(m => m[1] === language)
        .map(m => ({ file, text: m[2]! })),
    )

test("the guides' PowerShell looks on after a file that isn't there: Select-String itself stops at the first", () => {
  for (const { file, text } of blocks('powershell'))
    assert.doesNotMatch(text, /Select-String[^|]* -Path/, `${file}: give it the files Get-Item finds`)
})

test("the guides' PowerShell waits for Herdr's answer: herdr-app has a window, so only a pipe makes it wait", () => {
  for (const { file, text } of blocks('powershell'))
    assert.doesNotMatch(text, /(?:^|[{;]) *herdr-app [^|;}\n]*(?:[;}]|$)/m, `${file}: end it with | Out-Null`)
})

test("the guides find Herdr's folder where Herdr itself does, in XDG_CONFIG_HOME too", () => {
  for (const { file, text } of ['sh', 'python', 'powershell'].flatMap(blocks))
    for (const line of text.split('\n').filter(l => l.includes('HERDR_APP_HOME')))
      assert.match(line, /XDG_CONFIG_HOME/, file)
  // A command in the middle of a sentence as well.
  for (const file of fs.readdirSync(DOCS).filter(f => f.endsWith('.md')))
    assert.doesNotMatch(
      fs.readFileSync(new URL(file, DOCS), 'utf8'),
      /\$\{HERDR_APP_HOME:-(?!\$\{XDG_CONFIG_HOME)/,
      file,
    )
})

test('with XDG_CONFIG_HOME set, one line leads to the folder of a Herdr that was opened from the Dock', t => {
  const line = blocks('sh').find(b => b.file === 'INSTALL.md' && b.text.includes('export HERDR_APP_HOME='))!.text
  const look = blocks('sh').find(b => b.file === 'UPDATE.md' && b.text.includes('version.txt'))!.text
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon docs-'))
  t.after(() => fs.rmSync(root, { recursive: true }))
  const homes: Record<string, string> = {}
  for (const [name, folders] of Object.entries({ dock: ['.config'], xdg: ['xdg'], both: ['.config', 'xdg'] })) {
    homes[name] = path.join(root, name)
    for (const folder of [...folders, 'own']) {
      const mod = path.join(homes[name], folder, 'herdr-app/mods/pokemon')
      fs.mkdirSync(mod, { recursive: true })
      fs.writeFileSync(path.join(mod, 'version.txt'), folder)
    }
  }
  const found = (shell: string, home: string, vars: object) =>
    execFileSync(shell, ['-c', line + look], { env: { PATH: '/usr/bin:/bin', HOME: home, ...vars }, encoding: 'utf8' })
  for (const shell of ['/bin/sh', '/bin/dash', '/bin/bash', '/bin/zsh'].filter(s => fs.existsSync(s))) {
    for (const [name, wanted] of Object.entries({ dock: '.config', xdg: 'xdg', both: 'xdg' })) {
      const home = homes[name]!
      const XDG_CONFIG_HOME = path.join(home, 'xdg')
      assert.equal(found(shell, home, { XDG_CONFIG_HOME }), wanted, `${shell}, ${name}`)
      const HERDR_APP_HOME = path.join(home, 'own/herdr-app')
      assert.equal(found(shell, home, { XDG_CONFIG_HOME, HERDR_APP_HOME }), 'own', `${shell}, ${name}`)
    }
    for (const vars of [{}, { XDG_CONFIG_HOME: '', HERDR_APP_HOME: '' }])
      assert.equal(found(shell, homes.dock!, vars), '.config', shell)
  }
})

test('every guide whose commands look for the folder leads to that line', () => {
  const install = fs.readFileSync(new URL('INSTALL.md', DOCS), 'utf8')
  assert.match(install, /^## If `XDG_CONFIG_HOME` is set$/m)
  for (const file of new Set(
    ['sh', 'python'].flatMap(blocks).flatMap(b => (/HERDR_APP_HOME/.test(b.text) ? b.file : [])),
  ))
    if (file !== 'INSTALL.md')
      assert.match(fs.readFileSync(new URL(file, DOCS), 'utf8'), /\(INSTALL\.md#if-xdg_config_home-is-set\)/, file)
})

test('after going back to a version from before the numbers, none is told', t => {
  const guide = blocks('sh').filter(b => b.file === 'UPDATE.md')
  const back = guide.slice(guide.findIndex(b => b.text.includes('git switch --detach')) + 1).map(b => b.text)
  const copy = guide.find(b => /^cp -R mods\/pokemon/.test(b.text))!.text
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon docs-'))
  t.after(() => fs.rmSync(root, { recursive: true }))
  const mod = path.join(root, 'app/mods/pokemon')
  for (const folder of [mod, path.join(root, 'repo/mods/pokemon'), path.join(root, 'repo/mods/pokemon-add')])
    fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(mod, 'version.txt'), '6\n')
  const env = { PATH: '/usr/bin:/bin', HOME: root, HERDR_APP_HOME: path.join(root, 'app') }
  execFileSync('/bin/sh', ['-c', [...back, copy].join('\n')], { cwd: path.join(root, 'repo'), env })
  assert.equal(fs.existsSync(path.join(mod, 'version.txt')), false)
})

// A person types what they read into the palette, and it has the entries without the accent. A message that begins with
// "Pokémon:" is the mod speaking, not an entry; the mark of Pi's file is what people have on their computers.
test('what names an entry of the palette reads as its title', () => {
  const root = new URL('../', import.meta.url)
  const titles = ['pokemon', 'pokemon-add'].flatMap(mod =>
    JSON.parse(fs.readFileSync(new URL(`mods/${mod}/mod.json`, root), 'utf8')).palette.map(
      (entry: { title: string }) => entry.title,
    ),
  )
  for (const dir of ['src/game/', 'src/herdr/'])
    for (const file of fs.readdirSync(new URL(dir, root)))
      for (const line of fs.readFileSync(new URL(dir + file, root), 'utf8').split('\n')) {
        if (/^\s*\/\/(?! “)|^const MARK/.test(line)) continue
        for (const m of line.matchAll(/(?<!['"`])Pok[eé]mon(?:…|: [a-z])/g))
          assert.ok(
            titles.some(title => line.startsWith(title, m.index)),
            `${dir}${file}: ${line.trim()}`,
          )
      }
})
