// Builds the mod into mods/pokemon/: every file its entry imports, types stripped, the windows' icons, the agents' hook
// as one file, what Pi's extension runs, and the version of it all.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import path from 'node:path'

import { iconFiles } from './src/herdr/icons.ts'
// The mod's files import each other without an ending, which Node alone doesn't find.
import './tests/loader.mjs'

const { goodsFiles } = await import('./src/herdr/goods.ts')

const SRC = path.join(import.meta.dirname, 'src')
const ENGINE = path.join(SRC, 'engine/claude-code.ts')
const ENTRY = path.join(SRC, 'herdr/main.ts')
const MODS = path.join(import.meta.dirname, 'mods')
const BY_HAND = ['pokemon/mod.json', 'pokemon-add/main.js', 'pokemon-add/mod.json']
// Some versions of Node leave another blank where a type had an é or a ₽: the build is to be the same with all of them.
const stripped = file => stripTypeScriptTypes(fs.readFileSync(file, 'utf8')).replace(/[\u00a0\u2002]/g, ' ')
const read = f => stripped(path.join(SRC, f))
const IMPORT_LINE = /^import\b[^'"]*'[^']+'\n/gm
const IMPORT = /^((?:import|export)\b[^'";]*?\bfrom |import )'([^']+)'/gm

// A mod's main.js is at the top of its folder: src/herdr/ goes there, the other folders keep their names.
const builtPath = file =>
  path
    .relative(SRC, file)
    .replaceAll('\\', '/')
    .replace(/^herdr\//, '')
    .replace(/\.ts$/, '.js')

// One file, for an agent to run on its own: its parts one after another. Of the save's code it needs one line.
function hook() {
  const [xp] = /^export const XP = .*$/m.exec(read('game/save.ts'))
  const parts = [xp, read('game/reactions.ts'), read('hook/folder.ts'), read('hook/outcome.ts'), read('hook/main.ts')]
  const text = parts
    .join('\n')
    .replace(IMPORT_LINE, all => (all.includes("'node:") ? all : ''))
    .replace(/^export /gm, '')
  return `// Built from src/hook/: see build.mjs.\n${text}`
}

/** Which version the files of both mods are, by their names in mods/: by it the mod sees that GitHub has another. */
export function versionOf(files) {
  const hash = createHash('sha256')
  // Windows can have other line ends in a copy of the repo.
  for (const name of Object.keys(files).sort()) hash.update(`${name}\n${files[name].replaceAll('\r\n', '\n')}\n`)
  return `${hash.digest('hex').slice(0, 12)}\n`
}

/** `entry`: what is built, with all it imports: the mod, or for a test a part of it. */
export function build(out, entry = ENTRY) {
  const files = new Map()
  const add = file => {
    if (files.has(file)) return
    files.set(file, null)
    const text = stripped(file).replace(IMPORT, (all, head, name) => {
      if (name !== 'claude-code' && !name.startsWith('.')) return all
      const target = name === 'claude-code' ? ENGINE : path.resolve(path.dirname(file), `${name}.ts`)
      add(target)
      const to = path.relative(path.dirname(builtPath(file)), builtPath(target)).replaceAll('\\', '/')
      return `${head}'${to.startsWith('.') ? to : `./${to}`}'`
    })
    files.set(file, text)
  }
  add(entry)
  for (const f of fs.readdirSync(out, { recursive: true })) if (f.endsWith('.js')) fs.rmSync(path.join(out, f))
  const made = Object.fromEntries(BY_HAND.map(name => [name, fs.readFileSync(path.join(MODS, name), 'utf8')]))
  const put = (name, text) => {
    const to = path.join(out, name)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, text)
    made[`pokemon/${name}`] = text
  }
  for (const [file, text] of files) put(builtPath(file), text)
  const icons = iconFiles()
  for (const [folder, pictures] of Object.entries({ icons, goods: goodsFiles(icons) }))
    for (const [name, svg] of Object.entries(pictures)) put(`${folder}/${name}`, svg)
  put('hook.mjs', hook())
  put('pi.mjs', read('hook/pi.ts'))
  put('before.sh', fs.readFileSync(path.join(SRC, 'hook/before.sh'), 'utf8'))
  put('version.txt', versionOf(made))
}

if (import.meta.main) build(path.join(MODS, 'pokemon'))
