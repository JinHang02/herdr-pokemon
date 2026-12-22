import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import path from 'node:path'
import { describe, test } from 'node:test'
import { promisify } from 'node:util'

// Each in a Node of its own: the test runner follows every promise, and ends when one is cut off.
const run = ['--import', path.join(import.meta.dirname, '../loader.mjs'), path.join(import.meta.dirname, 'cut.ts')]
const cases = execFileSync(process.execPath, run, { encoding: 'utf8', timeout: 20_000 }).trim().split('\n')

describe(
  'a new start leaves nothing undone and does nothing twice, when what was cut off is',
  { concurrency: 4 },
  () => {
    for (const name of cases)
      test(name, async () => {
        const { stdout } = await promisify(execFile)(process.execPath, [...run, name], { timeout: 60_000 })
        assert.match(stdout, /all is done/)
      })
  },
)
