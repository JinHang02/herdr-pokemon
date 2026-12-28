import assert from 'node:assert/strict'
import fs from 'node:fs'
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
