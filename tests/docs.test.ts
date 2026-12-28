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
