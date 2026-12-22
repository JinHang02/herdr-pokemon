// Builds the mod: every file its two entries import, types stripped, into mods/pokemon/.
import fs from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import path from 'node:path'

const SRC = path.join(import.meta.dirname, 'src')
const ENGINE = path.join(SRC, 'engine/claude-code.ts')
const ENTRIES = ['herdr/main.ts', 'hook/outcome.ts'].map(f => path.join(SRC, f)).filter(f => fs.existsSync(f))
const IMPORT = /^((?:import|export)\b[^'";]*?\bfrom |import )'([^']+)'/gm

// A mod's main.js is at the top of its folder: src/herdr/ goes there, the other folders keep their names.
const builtPath = file => path.relative(SRC, file).replace(/^herdr\//, '').replace(/\.ts$/, '.js')

export function build(out) {
  const files = new Map()
  const add = file => {
    if (files.has(file)) return
    files.set(file, null)
    const text = stripTypeScriptTypes(fs.readFileSync(file, 'utf8')).replace(IMPORT, (all, head, name) => {
      if (name !== 'claude-code' && !name.startsWith('.')) return all
      const target = name === 'claude-code' ? ENGINE : path.resolve(path.dirname(file), `${name}.ts`)
      add(target)
      const to = path.relative(path.dirname(builtPath(file)), builtPath(target))
      return `${head}'${to.startsWith('.') ? to : `./${to}`}'`
    })
    files.set(file, text)
  }
  ENTRIES.forEach(add)
  for (const f of fs.readdirSync(out, { recursive: true })) if (f.endsWith('.js')) fs.rmSync(path.join(out, f))
  for (const [file, text] of files) {
    const to = path.join(out, builtPath(file))
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, text)
  }
}

if (import.meta.main) build(path.join(import.meta.dirname, 'mods/pokemon'))
