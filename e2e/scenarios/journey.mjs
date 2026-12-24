// What changes a journey for good, typed into the command box: each answered no first where it asks, then held against the save.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { LV16, member } from '../party.mjs'
import { person } from '../person.mjs'
import { store as old } from './screens.mjs'

export { vars } from './commands.mjs'
// From before the regions, so the choice to keep it is still open.
export const store = {
  save: {
    ...old.save,
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', LV16)],
    box: [member('e', 'eevee', 100), member('d', 'squirtle', LV16)],
    bag: { 'fire-stone': 1 },
  },
}
export const cap = 290_000

export default async function (box) {
  const { app, run, shot, start, quit, restart } = box
  const w = person(box)
  const { now, till, says, key, saved, isSaved, isShut, ask, write, enter, isBoxShut } = w
  const all = () => [...saved().party, ...(saved().box ?? [])]
  const is = (id, species) => isSaved(s => [...s.party, ...s.box].some(m => m.id === id && m.species === species))
  // A line answered by a screen: the box makes way.
  const opens = async (line, ...words) => {
    await write(line)
    await enter()
    await isBoxShut()
    await says(...words)
  }
  // Said over a dialog that only changes its words: the box stays with its answer, the dialog behind it.
  const answers = async (line, answer, ...words) => {
    assert.match(await ask(line), answer)
    key('escape')
    await isBoxShut()
    await says(...words)
  }
  const evolves = async line => {
    await write(line)
    await enter()
    await isBoxShut()
    await till(s => s.screen === 'scene' && s.overlay, 30_000)
    await sleep(1200)
    shot(`journey-${line.replace(/\W+/g, '-').replace(/^-/, '')}`)
    key('escape')
    await isShut()
    await till(s => s.mood !== 'evolve', 25_000)
  }
  // Not what each evolves into, which is looked up when there is time.
  const kept = ({ party, box = [], bag, journey, evolution, evolutionStyle, region }) => ({
    party: party.map(m => [m.id, m.species, m.xp]),
    box: box.map(m => [m.id, m.species, m.xp]),
    bag,
    journey,
    evolution,
    evolutionStyle,
    region,
  })
  const again = async () => {
    const was = kept(saved())
    await w.again(restart)
    assert.deepEqual(kept(saved()), was, 'after a restart')
  }
  await w.ready()

  await says('Regions are here.')
  key('escape')
  await isShut()
  const before = saved()
  await opens('fresh', 'This wipes your party')
  await answers('fresh no', /^Nothing changed: keep your save or start fresh\.$/, 'Regions are here.', 'Keep my save')
  assert.deepEqual(saved().party, before.party)
  await write('keep')
  await enter()
  await isSaved(s => s.journey && !s.journey.isUndecided && s.party.length === 3)
  key('escape')
  await isShut()
  if (now().box) key('escape')
  await isBoxShut()

  // The second Eevee, not the first.
  const eevees = () =>
    all()
      .filter(m => m.species === 'eevee')
      .map(m => m.id)
      .join()
  assert.match(
    await ask('release eevee 2'),
    /^Release Eevee.* \(Lv \d+, PC box\) back to the wild\? This can't be undone\./,
  )
  await sleep(300)
  shot('journey-release-asked')
  assert.match(await ask('release eevee 2 no'), /^Nothing changed: Eevee.* stays with you\.$/)
  assert.match(await ask('release eevee 2 yes'), /^Release Eevee/, 'a yes to nothing asks')
  assert.equal(eevees(), 'b,e')
  assert.match(await ask('release eevee 2 yes'), /^Bye bye, Eevee/)
  await isSaved(s => ![...s.party, ...s.box].some(m => m.id === 'e'))
  for (let n = 0; n < 2; n++) await enter()
  await sleep(1000)
  assert.equal(eevees(), 'b', 'let go once')

  await evolves('give fire-stone eevee')
  await is('b', 'flareon')
  assert.ok(!saved().bag?.['fire-stone'])
  await evolves('evolve charmander')
  await is('c', 'charmeleon')
  const { party } = saved()
  await evolves('/pokemon-play evolve white')
  assert.deepEqual(saved().party, party, 'only shown')

  // One that evolves by itself right after an answer leaves it to be read.
  await ask('deposit charmeleon')
  await ask('add squirtle')
  await isSaved(s => s.party.some(m => m.id === 'd'))
  assert.match(await ask('evolve auto'), /^Evolution: auto\./)
  await till(s => s.screen === 'scene', 20_000)
  await sleep(1000)
  assert.match(now().box?.answer ?? '', /^Evolution: auto\./)
  shot('journey-by-itself')
  await is('d', 'wartortle')
  key('escape')
  await isBoxShut()
  await till(s => s.screen !== 'scene' && s.mood !== 'evolve', 25_000)
  await isShut()

  assert.match(await ask('random'), /new lead/)
  await isSaved(s => s.party[0].id !== 'a' && s.box.some(m => m.id === 'a'))
  assert.match(await ask('buy johto ticket'), /Johto ferry ticket/)
  await isSaved(s => s.journey.tickets.join() === 'johto')
  await write('travel johto')
  await enter()
  await isBoxShut()
  await till(s => s.screen === 'scene')
  await says('JOHTO · NEW PARTNER')
  await isSaved(s => s.journey.current === 'johto' && s.journey.starters.johto === 'due')
  key('x')
  await isShut()
  await again()
  await says('JOHTO · NEW PARTNER')
  key('x')
  await isShut()

  // Restart: asked, no, asked, yes, then a starter by its name.
  const { party: travelled } = saved()
  await opens('restart', 'Restart your journey')
  assert.equal(await ask('restart no'), 'Nothing changed: your journey goes on.')
  assert.equal(saved().party.length, travelled.length)
  key('escape')
  await isBoxShut()
  await opens('restart', 'Restart your journey')
  await opens('restart yes', 'KANTO · NEW PARTNER')
  await isSaved(s => !s.party.length && !s.box?.length && s.journey.starters.kanto === 'due')
  // Put off: no one of the old party walks on in the strip.
  key('x')
  await isShut()
  await till(s => !s.party.length && !s.walkers)
  await sleep(500)
  shot('journey-restarted-empty')
  await write('choose bulbasaur')
  await enter()
  await isSaved(
    s => s.party.length === 1 && s.party[0].species === 'bulbasaur' && s.journey.starters.kanto.species === 'bulbasaur',
  )
  await again()

  await quit()
  fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify(store))
  await w.again(start)
  await says('Keep my save')
  key('escape')
  await isShut()
  await opens('fresh', 'This wipes your party')
  await opens('fresh yes', 'KANTO · NEW PARTNER')
  await isSaved(s => !s.party.length && s.journey.starters.kanto === 'due' && !Object.keys(s.dex).length)
  await w.again(restart)
  await isSaved(s => !s.party.length && s.journey.starters.kanto === 'due')
}
