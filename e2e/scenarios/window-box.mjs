// The PC Box window on the sample saves: every action by keys alone, held against the save, and pictures of it empty,
// full, in the first minute, in light and dark and at three sizes. Part of it: BOX=keys, BOX=light or BOX=saves.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'

import '../../tests/loader.mjs'
import { person } from '../person.mjs'
import { deskOf, stands } from '../windows.mjs'

const { SAVES } = await import('../../tests/desk-sample.ts')
const parts = process.env.BOX?.split(',') ?? ['keys', 'light', 'saves']
export const cap = 300_000
export const store = { save: SAVES.kanto }
// As in windows.mjs: only what is so in two pictures or more is slow.
const mostOf = what => (['a beat', 'a look at the save'].includes(what) ? 100 : 30)
// Then macOS gives a Herdr nobody sees so little of the computer that everything takes 2 to 3 times as long. From there on
// it stands for a slow PC: slower is fine, but `quit` throws when Herdr has stopped a drawing, which it does after 50 ms.
const EARLY_MS = 25_000

export default async function (box) {
  const { app, run, shot, quit, start, until } = box
  const w = person(box)
  const { now, till, saved, isSaved, windows } = w
  const desk = deskOf(box, till)
  // Behind a locked screen Herdr draws only for a capture, and a key goes by what was drawn last.
  const slow = {}
  const look = async name => {
    shot(name)
    await sleep(300)
    shot(name)
    if (name === 'window-box-now') return
    // By the clock: on a busy Mac it takes longer.
    const { longest, startedAt } = now()
    const age = Date.now() - startedAt
    console.log(
      `${name}: ${JSON.stringify(longest)}, ${Math.round(age / 1000)} s old, load ${os.loadavg()[0].toFixed(1)}`,
    )
    for (const [what, ms] of Object.entries(longest))
      if (age < EARLY_MS && ms > mostOf(what)) (slow[what.replace(/ at [\d.]+$/, '')] ??= []).push(`${ms} ms, ${name}`)
    run('pokemon.timed')
  }
  // The kit takes a second press within half a second for the first.
  const ask = async (...how) => {
    await sleep(520)
    run(`pokemon.desk ${how.join(' ')}`)
    for (let n = 0; n < 2; n++) (await sleep(200), shot('window-box-now'))
    await sleep(200)
  }
  const key = (...keys) =>
    keys.reduce((before, k) => before.then(() => ask('key', k, k.length === 1 ? k : '')), Promise.resolve())
  const type = text => key(...text)
  // Tab until a part has the keyboard: what a person without a mouse does.
  const goTo = async part => {
    for (let n = 0; n < 40 && now().desk.at !== part; n++) {
      run('pokemon.desk key tab')
      await sleep(150)
      shot('window-box-now')
      await sleep(200)
    }
    assert.equal(now().desk.at, part)
  }
  const pressIt = async part => (await goTo(part), await key('enter'))
  const party = () =>
    saved()
      .party.map(m => m.id)
      .join()
  const boxed = () => saved().box.map(m => m.id)
  const of = id => [...saved().party, ...saved().box].find(m => m.id === id)
  const open = async before => {
    await till(s => s.startedAt && s.startedAt !== before, 30_000)
    run('pokemon.watched yes')
    run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
    await sleep(1000)
    run('pokemon.box')
    await look('window-box-now')
    // The keyboard is with the list, if there is one: with an empty box it is with no part until Tab.
    await desk(d => d.renders > 1 && d.at === (d.parts.includes('list') ? 'list' : ''))
  }
  const load = async (save = saved()) => {
    if (now().desk) {
      // Opened and shut at once would be a double press.
      await sleep(700)
      run('pokemon.box')
      await sleep(500)
      shot('window-box-now')
      await till(s => !s.desk)
    }
    const { startedAt } = now()
    await quit()
    fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ save }))
    await start()
    await open(startedAt)
  }
  const light = async isLight => {
    const file = `${app}/settings.json`
    const was = JSON.parse(fs.readFileSync(file, 'utf8'))
    fs.writeFileSync(file, JSON.stringify({ ...was, appearance: isLight ? 'light' : 'dark' }))
    if (isLight) run('app.theme', { name: 'paper' })
    await sleep(1000)
  }
  const zoom = async by => {
    for (let n = 0; n < Math.abs(by); n++) run(by > 0 ? 'app.zoom_in' : 'app.zoom_out')
    await sleep(700)
    await look('window-box-now')
    await sleep(700)
  }
  await w.ready()

  if (parts.includes('keys')) {
    await load(SAVES.kanto)
    await look('window-box-kanto-dark')
    // Found by name, swapped, and taken back.
    await type('mochi')
    await desk(d => d.s.q === 'mochi' && d.s.at === 'b93')
    await key('enter')
    await desk(d => d.at === 'list' && d.s.at === 'b93')
    await key('enter')
    await desk(d => d.at === 'swap-p2')
    await look('window-box-preview')
    await key('escape')
    await desk(d => d.at === 'list' && d.s.q === 'mochi')
    await key('enter', 'enter')
    await isSaved(() => party() === 'p0,p1,b93' && boxed()[93] === 'p2')
    await desk(d => d.at === 'b93' && d.line.canUndo)
    await look('window-box-swapped')
    await pressIt('undo')
    await isSaved(() => party() === 'p0,p1,p2' && boxed()[93] === 'b93')
    await key('escape')
    await desk(d => d.s.q === '')
    await ask('choose', 'p2')

    // Of the party: its place given away, the lead, the box and back.
    await pressIt('aim')
    await desk(d => d.s.aim === 'p2' && d.at === 'list')
    await look('window-box-aim')
    await ask('choose', 'b7')
    await look('window-box-aimed')
    await key('enter')
    await isSaved(() => party() === 'p0,p1,b7')
    await pressIt('lead')
    await isSaved(() => party() === 'b7,p0,p1')
    await pressIt('tobox')
    await isSaved(() => party() === 'p0,p1')
    await desk(d => !d.isWaiting)
    await look('window-box-room')
    await ask('choose', 'p2')
    await pressIt('swap-free-2')
    await isSaved(() => party() === 'p0,p1,p2')

    // Its name.
    await load()
    // From the menu: the letters go to the name, in the old one's place, and not into the search.
    await ask('choose', 'b7')
    await ask('menu', 'nickname')
    await desk(d => d.at === 'name' && d.s.name === '')
    await type('boo')
    await desk(d => d.s.name === 'boo' && d.s.q === '')
    await key('escape')
    await ask('choose', 'p2')
    await ask('menu', 'nickname')
    await desk(d => d.s.name === 'Volt' && d.at === 'name')
    await type('boo')
    await desk(d => d.s.name === 'boo' && d.s.q === '')
    await key('escape')
    await desk(d => d.at === 'more')
    // Its menu opens on the nickname.
    await key('enter')
    await look('window-box-more')
    await key('enter')
    await desk(d => d.s.name === 'Volt' && d.at === 'name')
    await look('window-box-name')
    await type('abcdefghijklm')
    await key('enter')
    await desk(d => d.s.name === 'abcdefghijklm')
    await look('window-box-name-bad')
    await key('escape')
    await desk(d => d.s.name === null && d.at === 'more' && d.hasKeys)
    await key('enter', 'enter')
    await type('Zap')
    // Another change of the same one leaves it open.
    await ask('press', 'lead')
    await isSaved(() => party() === 'p2,p0,p1')
    await desk(d => !d.isWaiting && d.s.name === 'Zap' && d.at === 'name')
    await key('enter')
    await isSaved(() => of('p2').nickname === 'Zap')
    await desk(d => d.s.name === null && d.at === 'more' && d.hasKeys)
    // Another one chosen while it is typed: saved for the one it was typed for.
    await key('enter', 'enter')
    await type('Bolt')
    await desk(d => d.s.name === 'Bolt')
    await ask('choose', 'b7')
    await isSaved(() => of('p2').nickname === 'Bolt' && !of('b7').nickname)
    await desk(d => d.s.at === 'b7' && d.at !== 'name' && (d.s.name ?? null) === null)
    await look('window-box-name-left')
    await ask('choose', 'p2')

    // What it holds.
    await pressIt('item')
    await look('window-box-item')
    await key('escape')
    await ask('choose', 'p0')
    await pressIt('item')
    await isSaved(s => !of('p0').heldItem && s.bag['lucky-egg'] === 2)
    await ask('choose', 'p2')
    await pressIt('item')
    await pressIt('gift-lucky-egg')
    await isSaved(() => of('p2').heldItem === 'lucky-egg')
    await ask('choose', 'p0')
    await pressIt('more')
    await key('down', 'enter')
    await isSaved(() => of('p0').heldItem === 'everstone')
    await look('window-box-everstone')
    await pressIt('still')
    await isSaved(() => !of('p0').heldItem)

    // A Rare Candy, a stone, a release.
    await load()
    const { xp } = of('p1')
    await ask('choose', 'p1')
    await pressIt('candy')
    await isSaved(s => of('p1').xp > xp && s.bag['rare-candy'] === 2)
    await look('window-box-candy')
    await ask('choose', 'b3')
    if (now().desk.parts.includes('alike')) {
      await pressIt('alike')
      await look('window-box-alike')
      await key('escape')
    }
    await pressIt('more')
    await key('end', 'enter')
    await desk(d => d.question)
    await look('window-box-release')
    await key('enter')
    await desk(d => !d.question)
    assert.ok(of('b3'), 'Enter keeps it')
    // The keyboard is back at the ⋯.
    await key('enter', 'end', 'enter')
    await desk(d => d.question)
    await key('tab', 'enter')
    await isSaved(() => !of('b3'))
    await desk(d => d.s.at && d.s.at !== 'b3')
    await look('window-box-released')
    await ask('choose', 'p2')
    await pressIt(now().desk.parts.find(p => p.startsWith('grow-')))
    await desk(d => d.question)
    await look('window-box-evolve')
    await key('tab', 'enter')
    await isSaved(s => of('p2').species === 'raichu' && !s.bag['thunder-stone'])
    await w.evolves()
    await look('window-box-evolved')

    // Filters, nothing found, and the way out.
    await ask('press', 'only-shiny')
    await look('window-box-shiny')
    await type('zzz')
    await desk(d => d.keys === 0)
    await look('window-box-nothing')
    await ask('press', 'empty')
    await desk(d => d.keys === boxed().length)
    await stands(box, desk, 'window-box')
  }

  if (parts.includes('light')) {
    // Two whose females look nothing like the males.
    const her = species => ({ ...SAVES.kanto.box[0], id: species, species, gender: 'female', isShiny: false })
    // A lead with a white picture and all that a card and the words over it can have, and one of as long a name as there is.
    const [lead, second, third] = SAVES.kanto.party
    const galar = { species: 'darmanitan', form: 'galar', gender: 'female', isShiny: true, xp: 2e6 }
    await load({
      ...SAVES.kanto,
      party: [{ ...lead, ...galar }, { ...second, species: 'eevee', nickname: 'W'.repeat(12) }, third],
      box: [...SAVES.kanto.box, her('pyroar'), her('unfezant')],
    })
    await ask('choose', 'unfezant')
    await sleep(3000)
    await look('window-box-female')
    await ask('choose', 'b5')
    await look('window-box-shiny-two')
    for (const theme of ['dark', 'light']) {
      await light(theme === 'light')
      await ask('choose', 'b93')
      await look(`window-box-normal-${theme}`)
      await ask('choose', 'p2')
      await look(`window-box-party-${theme}`)
      await ask('choose', 'p0')
      await look(`window-box-lead-${theme}`)
      await ask('choose', 'p1')
      await look(`window-box-long-${theme}`)
      await zoom(9)
      await look(`window-box-small-long-${theme}`)
      await ask('choose', 'p2')
      await look(`window-box-small-party-${theme}`)
      await ask('choose', 'p0')
      await look(`window-box-small-lead-${theme}`)
      await ask('choose', 'p2')
      // All of the side is in sight at once: there is nothing to scroll, and no stop for it.
      await goTo('more')
      await key('tab')
      assert.notEqual(now().desk.at, 'side')
      await ask('choose', 'b93')
      await look(`window-box-small-${theme}`)
      // Below what is in sight when it opens.
      await ask('menu', 'nickname')
      await desk(d => d.at === 'name')
      await look(`window-box-small-name-${theme}`)
      await key('escape')
      console.log('small', now().desk.size)
      await zoom(-12)
      await look(`window-box-large-${theme}`)
      console.log('large', now().desk.size)
      await zoom(3)
    }
    await light(false)
  }

  if (parts.includes('saves'))
    for (const [name, at] of [['newPlayer'], ['onePokemon'], ['roomInParty'], ['sinnoh'], ['allRegions', 'b600']]) {
      await load(SAVES[name])
      if (at) await ask('choose', at)
      await look(`window-box-${name}`)
      if (name === 'newPlayer') {
        await pressIt('partner-squirtle')
        await look('window-box-partner')
        await key('tab')
        await pressIt('partner')
        await desk(d => d.question === 'Choose Squirtle?')
        await look('window-box-sure')
        await key('tab', 'enter')
        await isSaved(s => s.party[0]?.species === 'squirtle')
        await look('window-box-first')
      }
      if (name === 'sinnoh' || name === 'allRegions') {
        await type('e')
        await key('escape')
        await ask('choose', 'b2')
        await key('end', 'home', 'pagedown')
        await look(`window-box-${name}-end`)
      }
    }
  console.log('slow', JSON.stringify(slow))
  assert.deepEqual(
    Object.entries(slow).filter(([, times]) => times.length > 1),
    [],
  )
  assert.equal(windows(), 1)
}
