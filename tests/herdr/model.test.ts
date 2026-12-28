// Random games of three computers, with whatever can go wrong, held against what must always be so (model.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { play, shorten, stepsOf } from './model'

// More of them, or one again: SEEDS=1-500 or SEEDS=42.
const [from = 1, to = from] = (process.env.SEEDS ?? '1-8').split('-').map(Number)
test('whatever three computers do at once, nobody and nothing is lost or counted twice', async () => {
  for (let seed = from; seed <= to; seed++) {
    const steps = stepsOf(seed, 40, 3)
    const [wrong] = await play(seed, steps)
    if (!wrong) continue
    const least = await shorten(steps.slice(0, wrong.step + 1), async less => (await play(seed, less)).length > 0)
    const log: string[] = []
    await play(seed, least, 3, text => log.push(text))
    assert.fail(`seed ${seed}: ${wrong.what}\n${log.join('\n')}`)
  }
})
