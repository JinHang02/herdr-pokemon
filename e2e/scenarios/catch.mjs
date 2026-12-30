// A wild Pokémon: it comes, a click throws a ball, it breaks free, runs away or is caught, and there is room or not.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { SPECIES } from '../../src/game/species-data.ts'
import { member } from '../party.mjs'
import { person } from '../person.mjs'

const MAX_BOX = 960
const stored = Array.from({ length: MAX_BOX - 1 }, (_, i) => member(`pc${i}`, 'eevee', 100))
// With every ticket, each region's starter long chosen.
const REGIONS = ['johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'kanto']
const starters = Object.fromEntries(REGIONS.map(id => [id, { species: 'charmander' }]))
const journey = { current: 'kanto', tickets: REGIONS.slice(0, -1), starters }
export const store = {
  save: { party: [member('a', 'pikachu', 400), member('b', 'charmander', 100)], box: stored, earned: 12_345, journey },
}

export default async function (box) {
  const { app, run, shot, start, quit, restart } = box
  const w = person(box)
  const { now, till, told, say, saved, isSaved, hit } = w
  const comes = async name => {
    await till(s => !s.ball && !s.wild)
    say(`pokemon-play wild ${name}`)
    await till(s => s.wild && s.toasts.at(-1)?.includes('! Click it'), 20_000)
  }
  const isBack = () => till(s => s.wild && !s.ball)
  await w.ready()

  // No one calls this one: ten minutes bring it, one of Kanto's, and it runs off when the party sails.
  // The same one in every run, so that its sprite is downloaded once. The party dozes off meanwhile: the scene wakes it.
  // The first tick sets when that is.
  await till(s => s.ticks > 0)
  run('pokemon.dice 0.5')
  run('pokemon.later 600000')
  await sleep(1500)
  say('pokemon-play day clear meadow')
  await till(s => s.wild && s.toasts.at(-1)?.includes('! Click it'), 20_000)
  run('pokemon.dice')
  const [met] = Object.keys(saved().dex)
  assert.ok(Object.keys(SPECIES).indexOf(met) < 151, `${met} is not from Kanto`)
  say('pokemon travel johto')
  await told("ran off: you're in Johto now.")
  for (const id of REGIONS) {
    say(`pokemon travel ${id}`)
    await till(s => s.region === id)
  }
  await till(s => !s.wild && s.screen === 'scene')
  await till(s => !s.screen, 20_000)

  say('pokemon box 2')
  await till(s => s.answer.includes('page 2 of 32'))
  assert.equal(now().answer.match(/^ +#\d+/gm).length, 30)

  // It closes an open menu.
  await w.menuOf('pikachu')
  await sleep(300)
  say('pokemon-play wild squirtle')
  await till(s => s.wild, 20_000)
  await w.isShut()
  shot('catch-menu-gone')
  await hit('0.6 0.05')
  await till(s => !s.wild, 20_000)

  // Refused while it is out: the Mart. A ball beside it catches no one.
  await comes('eevee')
  shot('catch-visitor')
  await isSaved(s => s.dex.eevee.seen === 2) // In the box, and now.
  say('pokemon mart')
  await till(s => s.answer.includes('catch it or let it go first'))
  assert.equal(now().screen, null)
  for (let tries = 0; tries < 20 && !now().ball; tries++) {
    run('pokemon.click 100 1')
    await sleep(400)
  }
  await till(s => s.ball === 'miss')
  shot('catch-missed')
  await isBack()

  // It breaks free, stays, and runs away from the next one.
  await hit('0.6')
  await till(s => s.ball === 'burst')
  shot('catch-broke-free')
  await isBack()
  assert.equal(now().wild.name, 'Eevee')
  await hit('0.6 0.05')
  await till(s => !s.wild, 20_000)
  shot('catch-fled')
  assert.equal(saved().party.length, 2)
  assert.equal(saved().box.length, MAX_BOX - 1)

  // Caught: into the party while it has room, then into the last place of the box.
  await comes('pidgey')
  const { level } = now().wild
  await hit('0.1')
  // At the level it was seen at.
  await told(`Pidgey (Lv ${level}) joined your party.`)
  shot('catch-party')
  await isSaved(s => s.party[2]?.xp === 4 * (level - 1) ** 2)
  await isSaved(s => s.party[2]?.species === 'pidgey' && s.party[2].isCaught && s.dex.pidgey.caught === 1)
  await till(s => s.party.length === 3 && !s.wild)
  await comes('shiny squirtle')
  await hit('0.1')
  await told(/Squirtle \(Lv \d+\) went to the PC Box\./)
  await isSaved(s => s.box.length === MAX_BOX && s.box.at(-1).species === 'squirtle' && s.box.at(-1).isShiny)
  shot('catch-box')

  // Full: no ball flies, and it can be aimed at again once there is room.
  await comes('bulbasaur')
  for (let tries = 0; tries < 20 && !now().toasts.at(-1).includes('No room: '); tries++) {
    run('pokemon.click 100 1')
    await sleep(400)
  }
  await told('No room: your party and PC Box are full. Release one.')
  assert.equal(now().ball, null)
  shot('catch-full')
  // The window where they make room takes that message down, and the visitor waits under it.
  const { overlays } = box.status()
  run('pokemon.box')
  await till(s => s.desk)
  shot('catch-window')
  const { x } = now().wild
  await sleep(2000)
  assert.equal(now().wild.x, x)
  console.log(`over the app: ${overlays}; then ${box.status().overlays}`)
  run('pokemon.box')
  await till(s => !s.desk)
  say('pokemon deposit pidgey')
  await till(s => s.answer.includes('stays in your party'))
  say('pokemon release pidgey')
  await isSaved(s => s.party.length === 2)
  await hit('0.1')
  await told(/Bulbasaur \(Lv \d+\) joined your party\./)
  await isSaved(s => s.party[2]?.species === 'bulbasaur' && s.party[2].next)

  const was = saved()
  await w.again(restart)
  assert.deepEqual([saved().party, saved().box, saved().dex], [was.party, was.box, was.dex])
  await till(s => s.party[2]?.species === 'bulbasaur')
  shot('catch-restarted')

  // With no one in the party it has its own size: a ball reaches it where it reaches any other.
  await quit()
  fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ save: { ...store.save, party: [], box: [] } }))
  await w.again(start)
  await comes('pidgey')
  await sleep(2000)
  shot('catch-empty-party')
  await hit('0.1')
  await told(/Pidgey \(Lv \d+\) joined your party\./)
  await isSaved(s => s.party.length === 1 && s.party[0].species === 'pidgey')
}
