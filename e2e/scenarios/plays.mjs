// Every word of /pokemon-play that the strip shows, in both sizes on a large window, and what the game then shows: the harness fails a run when Herdr stops a render.
// The larger size last: by then a Herdr on a locked screen renders slower.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { claudeStore, follow } from '../party.mjs'

export const claude = claudeStore
export const cap = 240_000

const sky = (i, words) => words.map(word => [word, s => s.sky[i] === word])
const moon = (word, phase) => [`${word} moon`, s => s.sky[0] === 'night' && s.sky[3] === phase]
const mood = (word, kind = word) => [word, s => s.mood === kind]
const shows = (word, what = word) => [word, s => s.shows.includes(what)]
// The last of each kind of sky comes first too: the first one may be how it is right now, and would show nothing.
const PLAYS = [
  ...sky(0, ['dawn', 'day', 'dusk', 'night', 'dawn']),
  ...sky(1, ['forest', 'meadow', 'hills', 'mountains', 'lake', 'forest']),
  ...sky(2, ['clear', 'rain', 'snow', 'fog', 'clear']),
  moon('gibbous', 3),
  moon('full', 4),
  moon('new', 0),
  moon('crescent', 1),
  moon('half', 2),
  moon('gibbous', 3),
  ['dusk lake', s => s.sky[0] === 'dusk' && s.sky[1] === 'lake'],
  mood('hop'),
  mood('cheer'),
  mood('faint'),
  ['sleep', s => s.isAsleep],
  ['squash', s => s.isCompacting],
  ['work', s => s.isWorking],
  ['clones', s => s.clones === 2],
  shows('push', 'flight'),
  shows('boulder', 'strength'),
  shows('boxes'),
  mood('confused'),
  shows('stash'),
  shows('rebase', 'warp'),
  ['camp', s => s.isCamping],
  shows('sparkle'),
  mood('eyes', 'cringe'),
]
// Last of all: it stays for a minute, and no one dozes meanwhile.
const VISITOR = ['wild pidgey', s => s.wild?.name === 'Pidgey']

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
    for (const [word, isShown] of size === 'small' ? PLAYS : [...PLAYS, VISITOR]) {
      run(`pokemon.run pokemon-play ${word}`)
      await till(isShown)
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
