// From an empty Herdr home to a running game to a clean removal, as the guides in docs/ have it, on Herdr's own layout and on a
// personal one; and every layout it must leave alone.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { claudeStore, CLAUDE_FILE } from '../party.mjs'
import { person } from '../person.mjs'

export { vars } from '../crew.mjs'
export const isEmpty = true
export const cap = 240_000

const REPO = path.join(import.meta.dirname, '../..')
const find = (node, id) => (node.id === id ? node : (node.children ?? []).map(c => find(c, id)).find(Boolean))
const without = (node, id) => ({
  ...node,
  ...(node.children && { children: node.children.filter(c => c.id !== id).map(c => without(c, id)) }),
})

export default async function (box) {
  const { app, home, run, shot, status, until, restart } = box
  const w = person(box)
  const { now, till, key } = w
  const file = name => `${app}/layouts/${name}.json`
  const read = name => fs.readFileSync(file(name), 'utf8')
  const shown = () => status().layout
  const paletteOf = mod => JSON.parse(fs.readFileSync(`${app}/mods/${mod}/mod.json`, 'utf8')).palette
  // The palette's entry itself, as Herdr runs it.
  const choose = async (mod, title) => {
    const { command, args } = paletteOf(mod).find(p => p.title === title)
    // With no copy of the mod left, what the last dialog shared stays.
    const last = now().connect?.openedAt
    run(command, args)
    return (await till(s => s.connect?.buttons.length && s.connect.openedAt !== last)).connect
  }
  const add = () => choose('pokemon-add', 'Pokemon: add to my layout')
  const remove = () => choose('pokemon', 'Pokemon: remove from my layout')
  const shut = async () => {
    key('escape')
    await until(() => !w.windows())
  }
  const yes = async () => {
    await sleep(700)
    key('right')
    await till(s => s.connect.at === 1)
    key('enter')
    const { text } = (await till(s => s.connect.text && s.connect.buttons.length)).connect
    await sleep(700)
    return text
  }
  const close = async () => {
    key('enter')
    await until(() => !w.windows())
  }
  // Drawn for a capture only, it needs one to know its size.
  const drawn = async name => {
    shot(name)
    await sleep(1500)
    shot(name)
  }
  const walks = async name => {
    shot(name)
    await w.ready()
    await drawn(name)
  }
  // Shows the layout, and waits until Herdr has it.
  const show = async (name, tree) => {
    if (tree) fs.writeFileSync(file(name), typeof tree === 'string' ? tree : `${JSON.stringify(tree, null, 2)}\n`)
    await sleep(300)
    run('layout.switch', { name })
    await until(() => shown() === name)
    await sleep(500)
    assert.deepEqual(status().errors, [])
  }

  // 1. The command of docs/INSTALL.md, in an empty home.
  run('space.new', { name: 'e2e', folder: home, argv: ['/bin/cat'] })
  // A command of a guide, on this home in place of the person's.
  const follow = (guide, start) => {
    const command = fs
      .readFileSync(`${REPO}/docs/${guide}`, 'utf8')
      .split('\n')
      .find(line => line.startsWith(start))
    assert.ok(command.includes('${HERDR_APP_HOME:-'), command)
    execFileSync('/bin/sh', ['-c', command], { cwd: REPO, env: { ...process.env, HOME: home, HERDR_APP_HOME: app } })
  }
  follow('INSTALL.md', 'cp -R ')
  fs.mkdirSync(`${home}/.claude/plugins/store`, { recursive: true })
  const theirs = `${home}/.claude/plugins/store/${CLAUDE_FILE}`
  fs.writeFileSync(theirs, JSON.stringify(claudeStore))
  await sleep(2500)
  const main = read('main')
  assert.deepEqual([shown(), status().errors], ['main', []])
  assert.throws(() => run('pokemon.remove'), 'no copy of the mod is there to hear a command of its own')

  // 2. No is chosen first; nothing is written, not even a save.
  const untouched = () => {
    assert.equal(read('main'), main)
    assert.deepEqual(
      fs.readdirSync(`${app}/layouts`).filter(f => /copy/.test(f)),
      [],
    )
    assert.equal(fs.existsSync(`${app}/data/pokemon/store.json`), false)
  }
  let asks = await add()
  assert.deepEqual([asks.buttons, asks.at, asks.text], [['No', 'Yes, add'], 0, ''])
  assert.match(asks.notes.join(' '), /Herdr's own.*makes a copy/)
  await sleep(300)
  shot('install-main-asks')
  await sleep(700)
  await close()
  untouched()
  await add()
  key('right')
  await shut()
  untouched()
  console.log('main: no, and Escape: nothing written, no save yet')

  // 3. Yes: a copy with the strip in it, and the party of Claude Code in the strip.
  await add()
  assert.match(await yes(), /^Added to “main-copy”/)
  shot('install-main-added')
  await close()
  assert.equal(shown(), 'main-copy')
  assert.equal(read('main'), main, "Herdr's own layout")
  const copy = JSON.parse(read('main-copy'))
  assert.equal(copy.cloned_from?.name, 'main', 'by which a copy of it is told from another layout')
  assert.deepEqual(
    find(copy, 'pokemon-column').children.map(c => c.id),
    ['main', 'pokemon'],
  )
  assert.equal(find(copy, 'pokemon-ball'), undefined, 'main has no status row')
  await w.ready()
  assert.deepEqual(
    now().party.map(m => m.species),
    ['pikachu', 'eevee', 'charmander'],
  )
  assert.equal(fs.readFileSync(theirs, 'utf8'), JSON.stringify(claudeStore), "Claude Code's save")
  await drawn('install-main-running')
  console.log(`main: added to a copy, the party walks, ${now().width} points wide, ${now().height} high`)
  asks = await add()
  assert.match(asks.text, /already in this layout/)
  shot('install-twice')
  await sleep(700)
  await close()
  assert.deepEqual(JSON.parse(read('main-copy')), copy)

  // 4. It is all there after a restart, and Herdr has not put its own layout back over it.
  await w.again(restart)
  assert.equal(shown(), 'main-copy')
  assert.deepEqual(JSON.parse(read('main-copy')), copy)
  // Drawn often enough, the strip makes pictures; behind another window it is drawn for a capture alone.
  for (let n = 0; n < 16; n++) {
    shot('install-restarted')
    await sleep(250)
  }
  await until(() => fs.existsSync(`${app}/data/pokemon-pictures`))
  await sleep(1500)
  const seen = JSON.parse(fs.readFileSync(`${app}/seen.json`, 'utf8'))
  console.log(
    `Herdr takes the pictures' folder for a mod: ${JSON.stringify(seen).includes('pokemon-pictures')}; ${JSON.stringify(status().errors)}`,
  )
  assert.deepEqual(JSON.parse(read('main-copy')), copy, 'the folder of pictures is docked nowhere')

  // 5. Out again, to No first.
  asks = await remove()
  assert.deepEqual([asks.buttons, asks.at], [['No', 'Yes, remove'], 0])
  await sleep(300)
  shot('install-main-remove-asks')
  await shut()
  assert.deepEqual(JSON.parse(read('main-copy')), copy)
  await remove()
  assert.match(await yes(), /^Removed from “main-copy”/)
  shot('install-main-removed')
  await close()
  // Herdr's copy differs from the original by itself, in a rounded number.
  run('layout.clone', { name: 'main', as: 'control' })
  await until(() => shown() === 'control')
  assert.equal(read('main-copy'), read('control'), 'the copy as Herdr makes one, to the letter')
  await until(() => !fs.existsSync(`${app}/data/pokemon-pictures`))
  const save = JSON.parse(fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8')).save
  assert.equal(save.party.length, 3)
  assert.throws(() => run('pokemon.remove'), 'a second time there is no copy left to ask')
  console.log('main: removed; the copy is the original again, the pictures are gone, the save stays')

  // 6. A personal layout with a status row, the shape of a real one.
  const zed = JSON.parse(fs.readFileSync(`${REPO}/e2e/zed.json`, 'utf8'))
  await show('zed', zed)
  const zedText = read('zed')
  shot('install-zed-before')
  asks = await add()
  assert.ok(!asks.notes.join(' ').includes('copy'))
  assert.match(asks.entries, /pokemon-ball/)
  await sleep(300)
  shot('install-zed-asks')
  assert.match(await yes(), /^Added to “zed”/)
  await close()
  assert.equal(shown(), 'zed')
  await walks('install-zed-running')
  const added = JSON.parse(read('zed'))
  assert.deepEqual(
    find(added, 'work').children.map(c => c.id),
    ['tabs', 'main', 'pokemon'],
  )
  assert.deepEqual(
    find(added, 'status').children.map(c => c.id),
    ['status-main', 'pokemon-ball'],
  )
  // The ball, the palette's own entry, the sizes and the box, in a layout made this way.
  const is = isShown => till(s => s.label === (isShown ? 'Hide Pokémon' : 'Show Pokémon') && s.isDrawn === isShown)
  run('pokemon.ball')
  await is(false)
  await sleep(300)
  shot('install-zed-hidden')
  run('layout.toggle', { id: 'pokemon' })
  await is(true)
  run('pokemon.size')
  await till(s => s.height === 127)
  run('pokemon.size')
  await till(s => s.height === 197)
  assert.match(await w.ask('party'), /Pikachu/)
  key('escape')
  await w.isBoxShut()
  console.log('zed: strip and ball added; ball, palette, sizes and box work')

  // 7. Hidden, taken out and added again: in sight.
  run('pokemon.ball')
  await is(false)
  await remove()
  assert.match(await yes(), /^Removed/)
  await close()
  assert.equal(read('zed'), zedText, 'the file, to the letter')
  await add()
  assert.match(await yes(), /^Added/)
  await close()
  shot('install-zed-again')
  await is(true)
  console.log('zed: removed to the letter while hidden, added again in sight')

  // 8. Edited by hand meanwhile: their edits stay, and what of ours is left goes.
  const edited = JSON.parse(read('zed'))
  edited['their own'] = { note: 1 }
  find(edited, 'pokemon').size = { px: 127 }
  find(edited, 'status').children.unshift({
    id: 'mine',
    type: 'block',
    size: { px: 200 },
    content: { mod: 'workspace-status' },
  })
  fs.writeFileSync(file('zed'), JSON.stringify(edited))
  await sleep(1000)
  asks = await remove()
  assert.match(await yes(), /^Removed/)
  await close()
  assert.deepEqual(JSON.parse(read('zed')), without(without(edited, 'pokemon'), 'pokemon-ball'))
  // Changed while the dialog asks.
  await show('zed', zed)
  await add()
  fs.writeFileSync(file('zed'), JSON.stringify({ ...zed, 'their own': 2 }))
  assert.match(await yes(), /changed while this was open/)
  shot('install-changed')
  await shut()
  assert.equal(read('zed'), JSON.stringify({ ...zed, 'their own': 2 }))
  console.log('edited by hand: kept, before and while it asks')

  // 9. No status row: the strip alone. The strip hidden there can still be shown and taken out.
  const bare = without(zed, 'status')
  await show('bare', bare)
  asks = await add()
  assert.match(asks.notes.join(' '), /no status row/)
  assert.match(await yes(), /^Added/)
  await close()
  await walks('install-bare-running')
  run('layout.toggle', { id: 'pokemon' })
  await sleep(1000)
  assert.throws(() => run('pokemon.remove'), 'hidden, and no ball: no copy hears it')
  run('layout.toggle', { id: 'pokemon' })
  await sleep(1000)
  await remove()
  assert.match(await yes(), /^Removed/)
  await close()
  assert.deepEqual(JSON.parse(read('bare')), bare)
  console.log('no status row: the strip alone, in and out')

  // 10. What it leaves alone, and says why.
  const refused = async (what, tree, why, after = () => {}) => {
    await show(what, tree)
    after()
    const before = read(what)
    asks = await add()
    assert.match(asks.text, why, what)
    assert.equal(asks.buttons.length, 1)
    await sleep(300)
    shot(`install-refused-${what}`)
    await shut()
    assert.equal(read(what), before)
    console.log(`refused: ${what}`)
  }
  const other = JSON.parse(JSON.stringify(zed))
  find(other, 'work').children.push({
    id: 'pokemon',
    type: 'block',
    size: { px: 60 },
    content: { mod: 'workspace-status' },
  })
  await refused('taken', other, /another block called “pokemon”/)
  await refused(
    'no-chat',
    { ...zed, children: [{ id: 'spaces', type: 'block', content: { mod: 'spaces' } }] },
    /doesn't show terminals/,
  )
  await refused('read-only', zed, /can't be changed/, () => fs.chmodSync(file('read-only'), 0o444))
  await refused('a-link', zed, /is a link/, () => {
    fs.renameSync(file('a-link'), `${app}/real.json`)
    fs.symlinkSync(`${app}/real.json`, file('a-link'))
  })

  // 11. A new player, with no party anywhere: the first Pokémon is asked for once the dialog is closed, and is there
  // after a restart.
  await show('zed', zed)
  await box.quit()
  fs.rmSync(theirs)
  fs.rmSync(`${app}/data/pokemon/store.json`)
  await box.start()
  await add()
  run('pokemon.watched yes')
  assert.match(await yes(), /^Added/)
  await drawn('install-fresh-added')
  await sleep(1000)
  assert.deepEqual([now().overlay, now().connect.buttons], [null, ['Close']], 'nothing lies over what the dialog says')
  await close()
  await w.says('KANTO · NEW PARTNER', 'BULBASAUR')
  await sleep(500)
  shot('install-fresh')
  // Put off by a stray Escape, the first choice is one word away.
  key('escape')
  await w.isShut()
  // What it says to that is on the capture alone: the toasts followed here are those of the dialog's own copy.
  await sleep(500)
  shot('install-fresh-later')
  await w.write('choose')
  await w.enter()
  await w.isBoxShut()
  await w.says('KANTO · NEW PARTNER')
  key('right')
  await w.says('CHARMANDER')
  key('enter')
  await w.says('Yes, take it')
  await w.click('Yes, take it')
  await w.isSaved(save => save?.party.length === 1 && save.party[0].species === 'charmander')
  await walks('install-fresh-running')
  await w.again(restart)
  assert.deepEqual(
    now().party.map(m => m.species),
    ['charmander'],
  )
  await remove()
  assert.match(await yes(), /^Removed/)
  await close()
  assert.equal(read('zed'), zedText)
  console.log('no party anywhere: a first one chosen')

  // 12. The folders deleted, as docs/UNINSTALL.md says: Herdr goes on, the save stays.
  follow('UNINSTALL.md', '(cd ')
  assert.deepEqual(
    fs.readdirSync(`${app}/mods`).filter(name => name.startsWith('pokemon')),
    [],
  )
  await sleep(1500)
  assert.ok(fs.existsSync(`${app}/data/pokemon/store.json`))
  await restart()
  await sleep(1000)
  assert.deepEqual([shown(), status().errors], ['zed', []])
  shot('install-gone')
}
