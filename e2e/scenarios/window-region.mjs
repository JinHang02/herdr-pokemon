// The Region window on sample saves: the map by keys and by its parts, the first partner, the road to the next region,
// sailing, and an old save's choice; at three sizes, light and dark.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { sights } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { SAVES } = await import('../../tests/desk-sample.ts')

export const cap = 290_000
export const store = { save: SAVES.newPlayer }

export default async function (box) {
  const w = sights(box, 'region')
  const { ask, look, desk, saved, isSaved, anew, resize, light, open, crosses } = w
  await open()

  // The first minute: one is picked, asked for by name, and only then chosen.
  await desk(d => d.s.at === 'kanto')
  await look('first')
  await ask('press', 'main')
  await desk(d => !d.question)
  await ask('press', 'partner-charmander')
  await desk(d => d.s.pick === 'charmander')
  await look('picked')
  await ask('press', 'main')
  await desk(d => d.question === 'Choose Charmander?')
  await look('question')
  await ask('key', 'escape')
  await desk(d => !d.question && d.s.pick === 'charmander')
  assert.equal(saved().journey.starters.kanto, 'due')
  await ask('press', 'main')
  await ask('press', 'yes')
  await isSaved(() => saved().journey.starters.kanto?.species === 'charmander')
  await desk(d => !d.isWaiting && d.s.at === 'kanto')
  await look('chosen')

  // The map by keys, there and back.
  await anew(SAVES.kanto)
  await desk(d => d.s.at === 'johto' && d.at === 'list')
  await look('next')
  await ask('key', 'home')
  await ask('key', 'enter')
  await desk(d => d.s.at === 'kanto' && d.at === 'main')
  await look('keys')
  await ask('choose', 'hoenn')
  await look('far')
  await ask('press', 'main')
  await desk(d => d.s.at === 'johto')
  await ask('press', 'main')
  await desk(d => d.tab === 'dex')
  await ask('press', 'back')
  await desk(d => d.tab === 'region' && d.s.at === 'johto')
  await ask('press', 'partner-totodile')
  await desk(d => d.tab === 'dex' && d.s.at === '158')
  await ask('press', 'back')

  // A ticket to buy, and a crossing, which closes the window.
  await anew(SAVES.sinnoh)
  await desk(d => d.s.at === 'unova')
  await look('buyable')
  await ask('press', 'main')
  await desk(d => d.tab === 'mart' && d.s.at === 'ticket-unova')
  await ask('press', 'back')
  await ask('choose', 'kanto')
  await look('sail')
  await ask('press', 'main')
  await isSaved(() => saved().journey.current === 'kanto')
  await crosses()
  await sleep(9000)
  await open()
  await desk(d => d.tab === 'region')
  await look('after')

  // A partner is due and there is no room for one: the way leads to PC Box.
  const { journey } = SAVES.sinnoh
  await anew({ ...SAVES.sinnoh, journey: { ...journey, starters: { ...journey.starters, sinnoh: 'due' } } })
  await desk(d => d.s.at === 'sinnoh')
  await ask('press', 'partner-piplup')
  await look('no-room')
  await ask('press', 'main')
  await desk(d => d.tab === 'box')
  await ask('press', 'back')
  await desk(d => d.tab === 'region')

  // Smaller, in light, and larger.
  await resize('small')
  await look('small-no-room')
  await ask('choose', 'unova')
  await look('small')
  await light()
  await look('small-light')
  await ask('choose', 'galar')
  await resize('normal')
  await look('light-far')
  await ask('choose', 'unova')
  await look('light')

  // Everything open, some of it complete; and a save from before the regions.
  await anew(SAVES.allRegions)
  await ask('choose', 'kanto')
  await look('complete')
  await anew(SAVES.undecided)
  await look('old')
  await ask('press', 'more')
  await desk(d => d.question === 'Start fresh?')
  await look('old-question')
  await ask('key', 'escape')
  await desk(d => !d.question)
  assert.equal(saved().party.length, 3)
  await ask('press', 'main')
  await isSaved(() => !saved().journey.isUndecided && saved().party.length === 3)
  await desk(d => !d.isWaiting && d.s.at)
  await look('kept')

  // Fresh: all is gone, and a first partner is to be chosen.
  await anew(SAVES.undecided)
  await ask('press', 'more')
  await desk(d => d.question === 'Start fresh?')
  await ask('press', 'yes')
  await isSaved(() => !saved().party.length && saved().journey.starters.kanto === 'due')
  await look('fresh')
  await desk(d => !d.isWaiting && d.parts.includes('partner-squirtle'))
  await ask('press', 'partner-squirtle')
  await ask('press', 'main')
  await ask('press', 'yes')
  await isSaved(
    () =>
      saved()
        .party.map(m => m.species)
        .join() === 'squirtle',
  )
  await w.rests()
}
