// The command box itself: suggestions, Escape, lines that mean nothing, and what the palette does with the strip hidden.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { person } from '../person.mjs'
import { store, vars } from './commands.mjs'

export { store, vars }

export default async function (box) {
  const { app, run, shot } = box
  const w = person(box)
  const { now, till, says, saved, isSaved, isShut, told, ask, write, enter, openBox, isBoxShut, key, windows } = w
  const { palette } = JSON.parse(fs.readFileSync(`${app}/mods/pokemon/mod.json`, 'utf8'))
  const pick = title => {
    const { command, args } = palette.find(p => p.title === title)
    run(command, args)
  }
  const file = `${app}/data/pokemon/store.json`
  const isAt = (line, at) => till(s => s.box?.line === line && s.box.at === at)
  // Over a terminal that shows whatever reaches it.
  await w.ready()
  run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  await sleep(1000)
  const pane = box.status().focused_pane
  assert.ok(pane)

  // From the palette, and the same again closes it.
  pick('Pokemon…')
  await till(s => s.box?.rows.length === 8)
  assert.equal(
    now()
      .box.rows.map(row => row.split(' ')[0])
      .join(),
    'party,evolve,bag,mart,box,add,dex,help',
  )
  await sleep(300)
  shot('box-open')
  await write('/pokemon')
  await till(s => s.box.rows.length === 8)
  await sleep(300)
  shot('box-slash-pokemon')
  key('escape')
  await isBoxShut()
  await openBox()
  pick('Pokemon…')
  await isBoxShut()
  assert.equal(box.status().focused_pane, pane)

  // ↑ ↓ show each row in the line and come round to what was typed; Tab takes one and offers what follows.
  await write('gi')
  await till(s => s.box.rows[0]?.startsWith('give'))
  const { rows } = now().box
  shot('box-typing')
  key('down')
  await isAt('give ', 0)
  shot('box-chosen')
  key('up')
  await isAt('gi', -1)
  key('up')
  await till(s => s.box.at === rows.length - 1)
  key('down')
  await isAt('gi', -1)
  key('tab')
  await till(s => s.box.line === 'give ' && s.box.rows.length > 1 && s.box.at === -1)
  const item = now().box.rows.findIndex(row => row.includes('fire-stone') || row.includes('Fire Stone'))
  assert.notEqual(item, -1, now().box.rows.join())
  run(`pokemon.row ${item}`)
  await till(s => s.box.line === 'give fire-stone ' && s.box.rows.some(row => row.includes('eevee')))
  shot('box-members')
  run('pokemon.type char')
  await till(s => s.box.rows.join() === 'charmander')
  for (let n = 0; n < 4; n++) key('backspace')
  await till(s => s.box.line === 'give fire-stone ')
  key('escape')
  await isBoxShut()
  assert.equal(saved().bag['fire-stone'], 1, 'Escape runs nothing')

  // Escape with an answer, and an empty line, which is the party and not `/pokemon`.
  await openBox()
  key('enter')
  await sleep(700)
  assert.equal(now().box.asked, null, "the palette's Enter, still held, runs nothing")
  await enter()
  await till(s => s.box.asked === '' && s.box.answer.startsWith('Your party:'))
  await sleep(700)
  assert.equal(saved().party[0].species, 'pikachu')
  // Enter again, to be rid of an answer, does nothing more; the same typed again does.
  const bought = n => s => s.bag['water-stone'] === n
  assert.match(await ask('buy water-stone'), /Water Stone/)
  await isSaved(bought(1))
  for (let n = 0; n < 3; n++) await enter()
  await sleep(1000)
  assert.ok(bought(1)(saved()), 'bought once')
  await ask('buy water-stone')
  await isSaved(bought(2))
  key('escape')
  await isBoxShut()

  // Lines that mean nothing, and what must stay text.
  const before = fs.readFileSync(file, 'utf8')
  assert.equal(await ask('zzz'), 'No Pokémon called "zzz".\nhelp lists every command.')
  assert.equal(await ask(`"quotes" 'and' \\`), `No Pokémon called ""quotes" 'and' \\".\nhelp lists every command.`)
  for (const line of ['🎉', '$(touch pwned); `touch pwned` | sh', '; rm -rf x', '--help', '{"a":1}']) {
    const answer = await ask(line)
    assert.ok(answer, line)
    console.log(`${line}: ${answer.split('\n')[0]}`)
  }
  assert.match(await ask('ｄｅｘ　ｅｅｖｅｅ'), /^#133 Eevee/)
  const long = 'pikachu '.repeat(250).trim()
  assert.ok((await ask(long)).length > 0)
  await sleep(300)
  shot('box-long-line')
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).save.party, JSON.parse(before).save.party)
  assert.ok(
    !fs.existsSync(`${box.home}/pwned`) &&
      !fs.existsSync(`${app}/pwned`) &&
      !fs.existsSync(`${app}/mods/pokemon/pwned`),
  )

  // About, in the box there is; a long answer keeps to the window, and its rows scroll.
  pick('Pokemon: about')
  await till(s => s.box?.answer.includes('PokeAPI') && s.box.answer.includes('not affiliated'))
  await sleep(300)
  shot('box-about')
  await ask('help')
  await sleep(300)
  // Drawn for a capture only, it knows how tall it is after one.
  shot('box-help')
  for (let n = 0; n < 2; n++) {
    key('pagedown')
    await sleep(300)
    shot('box-help-scrolled')
  }
  const { scrolled } = await till(s => s.box.scrolled > 600).then(s => s.box)
  key('pageup')
  await sleep(300)
  shot('box-help-back')
  await till(s => s.box.scrolled < 200)
  console.log(`the answer scrolled ${scrolled} down, and back to ${now().box.scrolled}`)

  // What the person types on while an answer is there stays, when a screen comes up.
  await ask('party')
  run('pokemon.type par')
  await till(s => s.box.line === 'par')
  run('pokemon.press shop')
  await says('POKé MART')
  await sleep(700)
  assert.equal(now().box.line, 'par')
  assert.equal(now().hasKeys, false)
  key('escape')
  await isBoxShut()
  run('overlay.close', { id: now().overlay })
  await isShut()

  // An answer that comes once the box is shut is told.
  fs.rmSync(`${app}/data/pokemon/claude-code-pokemon/sprites`, { recursive: true })
  await write('shiny mewtwo')
  await enter()
  key('escape')
  await isBoxShut()
  await isSaved(s => s.party[0].species === 'mewtwo')
  await told("Mewtwo appeared! It's your new lead.")
  await ask('size small')
  await isSaved(s => s.size === 'small')
  key('escape')
  await isBoxShut()

  // The palette's other entries, the strip hidden: they reach the button's copy.
  pick('Pokemon: hide / show')
  await till(s => s.label === 'Show Pokémon' && !s.isDrawn)
  pick('Pokemon: switch size')
  await isSaved(s => s.size === 'normal')
  pick('Pokemon: about')
  await till(s => s.box?.answer.includes('PokeAPI'))
  assert.match(await ask('party'), /^Your party:/)
  assert.match(
    await ask('mart'),
    /^The PokéMart needs the Pokémon strip, and it isn't showing here\. Show it with the Poké Ball in the bar, .*\. buy <item>/,
  )
  assert.match(await ask('restart'), /isn't showing here\. Show it with the Poké Ball/)
  shot('box-strip-hidden')
  key('escape')
  await isBoxShut()
  pick('Pokemon: hide / show')
  await till(s => s.label === 'Hide Pokémon' && s.isDrawn)
  pick('Pokemon: switch size')
  await isSaved(s => s.size === 'small')
  assert.equal(windows(), 0)
  assert.equal(box.status().focused_pane, pane)
  shot('box-shut')
}
