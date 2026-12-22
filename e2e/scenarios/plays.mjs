// Every word of /pokemon-play that the strip shows, in both sizes on a large window: the harness fails a run when Herdr stops a render.
// The larger size last: by then a Herdr on a locked screen renders slower.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { claudeStore, follow } from '../party.mjs'

export const claude = claudeStore
export const cap = 240_000

const SKIES = [
  'day',
  'dusk',
  'night',
  'dawn',
  'meadow',
  'hills',
  'mountains',
  'lake',
  'forest',
  'rain',
  'snow',
  'fog',
  'clear',
  'full moon',
  'new moon',
  'crescent moon',
  'half moon',
  'gibbous moon',
]
const MOODS = [
  'hop',
  'cheer',
  'faint',
  'sleep',
  'squash',
  'work',
  'clones',
  'push',
  'boulder',
  'boxes',
  'confused',
  'stash',
  'rebase',
  'camp',
  'sparkle',
  'eyes',
  'wild pidgey',
]

const arrived = ({ sky, late: [seen, all] }, word) => sky[2] === word && all > 0 && seen === all

export default async function (box) {
  const { run, shot } = box
  const { till, now } = follow(box)
  await till(s => s.startedAt)
  run('pokemon.watched yes')
  run('window.maximize')
  await till(s => s.isDrawn && s.party.every(m => Number.isFinite(m.x)), 30_000)
  for (const size of ['small', 'normal']) {
    run(`pokemon.run pokemon size ${size}`)
    await till(s => s.size === size)
    for (const word of [...SKIES, ...MOODS]) {
      run(`pokemon.run pokemon-play ${word}`)
      // While no one can see the window, it renders for a capture alone.
      for (let n = 0; n < 3; n++) {
        await sleep(150)
        shot(`plays-${size}-${word.replace(' ', '-')}-${n}`)
      }
      if (!['rain', 'snow', 'fog'].includes(word)) continue
      // It comes with its pictures, which take ten renders and 2 s.
      for (let n = 3; n < 40 && !arrived(now(), word); n++) {
        await sleep(150)
        shot(`plays-${size}-${word}-${n}`)
      }
      assert.ok(arrived(now(), word), `no ${word} yet: ${now().late}`)
    }
  }
}
