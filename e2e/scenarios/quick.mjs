// Two quick presses, and quick everyday use: the second of a double press does no harm, and no press that a quick
// person means is dropped without a word. A `press` has the pointer on that part; `press main@tab-mart` presses the button
// that lies there now with the pointer left where the tab was. The real time between the presses is printed and held under half a second.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, LV16, member } from '../party.mjs'
import { sights } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { SAVES } = await import('../../tests/desk-sample.ts')

export const cap = 240_000
export const store = {
  save: {
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', LV16)],
    box: Array.from({ length: 4 }, (_, i) => member(`pc${i}`, 'eevee', 100 + i * 60)),
    bag: { 'fire-stone': 1 },
    earned: 12_345,
    journey,
  },
}

export default async function (box) {
  const { run, shot } = box
  const w = sights(box, 'party')
  const { now, till, desk, anew, saved, isSaved, says, key, hover, menuOf, windows } = w
  const faults = []

  // The commands one after the other, `gap` ms apart, with the screen drawn between as a person's is. 0: at once.
  // Answers the ms between each two, and what the window showed as the last one was pressed.
  const burst = async (name, gap, ...commands) => {
    const gaps = []
    let last, before
    for (const command of commands) {
      if (last) {
        if (gap) (shot('now'), await sleep(Math.max(0, gap - (Date.now() - last))))
        const d = now().desk
        before = d && `${d.tab}/${d.at}`
        gaps.push(Date.now() - last)
      }
      last = Date.now()
      run(command)
    }
    console.log(`${name}: ${gaps.join(', ')} ms apart${before ? `, then on ${before}` : ''}`)
    return gaps
  }
  const double = async (name, gap, command) => {
    const [ms] = await burst(name, gap, command, command)
    assert.ok(ms < 500, `${name}: ${ms} ms is no double press`)
  }
  const settle = async () => {
    for (let n = 0; n < 4; n++) (shot('now'), await sleep(250))
  }
  // A press that a quick person means: it has acted, or it's a fault, with a picture and what the window said.
  const acted = async (name, isDone, again) => {
    await settle()
    shot(`quick-${name}`)
    const d = now().desk
    if (isDone()) return console.log(`${name}: acted`)
    faults.push(`${name}: dropped; on ${d?.tab}/${d?.at}, line ${JSON.stringify(d?.line.text)}, toast ${d?.toast}`)
    console.log(`FAULT ${faults.at(-1)}`)
    // The same press, not hurried, does it: it is the hurry that loses it.
    await one(again)
    assert.ok(isDone(), `${name}: nor does it act later`)
  }
  const tap = how => `pokemon.desk ${how}`
  const press = id => tap(`press ${id}`)
  const k = (name, char = '') => tap(`key ${name} ${char}`.trim())
  // Alone, long after the press before.
  const one = async command => {
    await sleep(600)
    run(command)
    await settle()
  }
  const goTo = async part => {
    let was
    for (let n = 0; n < 40 && now().desk.at !== part; n++) {
      was = now().desk.at
      run(k('tab'))
      await sleep(120)
      shot('now')
      await sleep(120)
    }
    assert.equal(now().desk.at, part)
    return was
  }
  const party = () =>
    saved()
      .party.map(m => m.id)
      .join()
  const monOf = id => [...saved().party, ...saved().box].find(m => m.id === id)

  // The strip's menu: Enter twice.
  await w.ready()
  run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  await sleep(800)
  await menuOf('charmander')
  await hover('EVOLVE')
  await says('▸ EVOLVE')
  await double('menu-evolve', 0, 'pokemon.key enter')
  await says('EVOLVE INTO CHARMELEON NOW')
  await settle()
  shot('quick-menu-evolve')
  assert.equal(monOf('c').species, 'charmander')
  assert.equal(now().screen === 'scene', false)
  key('escape')
  await w.isShut()
  await menuOf('pikachu')
  await hover('SWAP')
  await says('▸ SWAP')
  const was = party()
  await double('menu-swap', 0, 'pokemon.key enter')
  await says('SWAP PIKACHU WITH')
  await settle()
  shot('quick-menu-swap')
  assert.equal(party(), was)
  key('escape')
  await w.isShut()

  // The map: Enter twice on a region, and on a save that has to be decided on.
  await anew(SAVES.sinnoh)
  run('pokemon.region')
  await desk(d => d.tab === 'region' && d.at === 'list' && d.hasKeys)
  await one(tap('choose johto'))
  await double('map-enter', 150, k('enter'))
  await settle()
  shot('quick-map-enter')
  assert.equal(saved().journey.current, 'sinnoh')
  assert.equal(now().desk?.at, 'main')

  // A tab: Enter twice, and a double click.
  await goTo('tab-region')
  await one(k('up'))
  assert.equal(now().desk.at, 'tab-mart')
  const { earned, spent, bag } = saved()
  await double('tab-enter', 150, k('enter'))
  await settle()
  shot('quick-tab-enter')
  await desk(d => d.tab === 'mart')
  await sleep(600)
  await double('tab-click', 150, press('tab-box'))
  await desk(d => d.tab === 'box')
  assert.deepEqual([saved().earned, saved().spent, saved().bag], [earned, spent, bag])

  await anew(SAVES.undecided)
  run('pokemon.region')
  await desk(d => d.tab === 'region' && d.at === 'list' && d.hasKeys)
  await sleep(600)
  await double('map-undecided', 150, k('enter'))
  await settle()
  shot('quick-map-undecided')
  assert.equal(saved().journey.isUndecided, true)
  assert.equal(now().desk?.at, 'main')

  // A link into the PC Box: Enter twice. With a full party a second Enter in the Box would go on to swap.
  await anew(SAVES.kanto)
  run('pokemon.mart')
  await desk(d => d.tab === 'mart' && d.hasKeys)
  await one(press('shelves-stones'))
  await one(tap('choose leaf-stone'))
  await goTo(now().desk.parts.find(p => p.startsWith('works-')))
  const before = [
    party(),
    saved()
      .box.map(m => m.id)
      .join(),
  ]
  await double('link-enter', 150, k('enter'))
  await settle()
  shot('quick-link-enter')
  await desk(d => d.tab === 'box' && d.at === 'list')
  assert.deepEqual(
    [
      party(),
      saved()
        .box.map(m => m.id)
        .join(),
    ],
    before,
  )

  // The nickname: two Enters open the field once, and save once.
  await anew(SAVES.kanto)
  run('pokemon.box')
  await desk(d => d.tab === 'box' && d.at === 'list' && d.hasKeys)
  // By its menu, under the ⋯: it opens on the nickname.
  const openMenu = async () => {
    await goTo('more')
    await one(k('enter'))
  }
  await one(tap('choose p2'))
  await openMenu()
  await double('name-open', 150, k('enter'))
  await desk(d => d.s.name === 'Volt' && d.at === 'name')
  for (const c of 'Zap') await one(k(c, c))
  shot('quick-name-open')
  assert.equal(now().desk.s.name, 'Zap')
  await sleep(600)
  await double('name-save', 150, k('enter'))
  await isSaved(() => monOf('p2').nickname === 'Zap')
  await settle()
  shot('quick-name-save')
  await desk(d => d.s.name === null && d.at === 'more')

  // Quick use. The nickname typed fast, and Enter.
  await openMenu()
  await burst('name-fast', 80, k('enter'), k('B', 'B'), k('o', 'o'), k('b', 'b'), k('enter'), k('enter'))
  await acted('name-fast', () => monOf('p2').nickname === 'Bob', k('enter'))
  assert.equal(now().desk.s.name, null, 'the second of the last two Enters opens the field again')

  // In the PC Box: arrow, Enter, arrow, Enter.
  await one(tap('choose b7'))
  await goTo('list')
  const had = party()
  await sleep(600)
  await burst('box-keys', 150, k('right'), k('enter'), k('left'), k('enter'))
  await acted('box-keys', () => party() !== had, k('enter'))

  // Undo at once after a swap, by click and by Cmd+Z.
  for (const [name, how] of [
    ['undo-click', press('undo')],
    ['undo-keys', k('cmd-z')],
  ]) {
    await one(tap('choose b9'))
    const were = party()
    await sleep(600)
    run(press('swap-1'))
    const at = Date.now()
    await till(s => (shot('now'), s.desk?.line.canUndo && s.desk.parts.includes('undo') && !s.desk.isWaiting))
    // No person is quicker to see it and press.
    await sleep(Math.max(0, 250 - (Date.now() - at)))
    console.log(`${name}: ${Date.now() - at} ms after the swap`)
    // Twice: the second one doesn't undo that again.
    await double(name, 150, how)
    await acted(name, () => party() === were, how)
  }

  // Three candies, 0.6 s between.
  await one(tap('choose p0'))
  const { xp } = monOf('p0')
  for (let n = 3; n--;) {
    const from = Date.now()
    run(press('candy'))
    shot('now')
    await sleep(Math.max(0, 600 - (Date.now() - from)))
    shot('now')
  }
  await acted('candy', () => !saved().bag['rare-candy'] && monOf('p0').xp > xp)

  // Tabs by click, one after the other.
  await sleep(600)
  await burst('tabs', 150, press('tab-mart'), press('tab-dex'), press('tab-region'), press('tab-mart'))
  await acted('tabs', () => now().desk.tab === 'mart')

  // Two different things bought, one right after the other.
  await one(press('shelves-stones'))
  await one(tap('choose fire-stone'))
  await burst('mart-two', 150, press('main'), tap('choose water-stone'), press('main'), press('main'))
  await acted('mart-two', () => saved().bag['fire-stone'] === 1 && saved().bag['water-stone'] === 1, press('main'))

  // Another button under the pointer after the first press: a double click on a tab buys nothing.
  await one(press('tab-dex'))
  const { spent: paid } = saved()
  await sleep(600)
  await burst('other-button', 150, press('tab-mart'), press('main@tab-mart'))
  await settle()
  assert.deepEqual([now().desk.tab, saved().spent], ['mart', paid])

  // Tab, and Enter at once.
  await one(tap('choose leaf-stone'))
  const last = await goTo('main')
  await one(tap('choose leaf-stone'))
  await goTo(last)
  await sleep(600)
  await burst('tab-enter-at-once', 0, k('tab'), k('enter'))
  await acted('tab-enter-at-once', () => saved().bag['leaf-stone'] === 1)

  // A double click on the sign of an open window closes it, and it opens again at once.
  await one(press('shut'))
  await w.isShut()
  run('pokemon.sign shop')
  await desk(d => d.tab === 'mart' && d.renders)
  await sleep(700)
  await double('sign-twice', 0, 'pokemon.sign shop')
  await settle()
  shot('quick-sign-twice')
  assert.equal(windows(), 0)
  await burst('sign-open-shut-open', 150, 'pokemon.sign shop', press('shut'), 'pokemon.sign shop')
  await acted('sign-open-shut-open', () => windows() === 1)

  assert.deepEqual(faults, [])
}
