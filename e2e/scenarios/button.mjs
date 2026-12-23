// The Poké Ball in the bar: hides the strip and shows it again, in step with the palette, and keeps the game going.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { crew } from '../crew.mjs'

export { store, vars } from '../crew.mjs'

export default async function (box) {
  const { home, app, run, shot, restart } = box
  const { w, now, till, earned, earns, agent, agents, total } = crew(box)
  await w.ready()
  const { key } = w
  const file = `${app}/layouts/e2e.json`
  const plain = `${home}/plain`
  fs.mkdirSync(plain)
  run('space.new', { name: 'e2e', folder: home })
  const a = await agent('a', plain, 'idle working done working done working done')
  a.look()
  const is = isShown => till(s => s.label === (isShown ? 'Hide Pokémon' : 'Show Pokémon') && s.isDrawn === isShown)
  const main = () => box.status().focused_pane
  const pane = main()

  // A strip that has just come into sight is told how wide it is by a capture, and drawn for the next.
  const drawn = async name => {
    shot(name)
    await sleep(1500)
    shot(name)
  }

  // By the button, and by the palette, whichever way round.
  await is(true)
  await sleep(300)
  await drawn('button-shown-dark')
  run('pokemon.ball')
  await is(false)
  await sleep(300)
  shot('button-hidden-dark')
  run('layout.toggle', { id: 'pokemon' })
  await is(true)
  run('layout.toggle', { id: 'pokemon' })
  await is(false)
  run('pokemon.ball')
  await is(true)
  assert.equal(main(), pane, 'the pane in use stays')

  // At rest it is not drawn again, shown or hidden, while the party walks and while it's away, but for what the game tells
  // this test: whatever a mod shares makes Herdr draw every mod in sight anew.
  const rests = async what => {
    await sleep(1000)
    const was = now()
    await sleep(10_000)
    const end = now()
    const [balls, told, asked] = ['balls', 'told', 'asked'].map(key => end[key] - was[key])
    console.log(`10 s ${what}: the button drawn ${balls} times, the state told ${told}, the strip drawn ${asked}`)
    assert.ok(balls <= told, what)
  }
  await rests('shown')
  run('pokemon.ball')
  await is(false)
  await rests('hidden')

  // The game goes on while hidden, and it is still hidden after a restart.
  a.next()
  await agents('working*')
  await sleep(1500)
  a.next()
  await earns('a turn while hidden', 2)
  const { startedAt } = now()
  await restart()
  await till(s => s.startedAt !== startedAt)
  run('pokemon.watched yes')
  await is(false)
  assert.equal(earned(), total())
  a.next()
  await agents('working*')
  await sleep(1500)
  a.next()
  await earns('a turn while hidden, after a restart', 2)
  run('pokemon.ball')
  await sleep(500)
  await drawn('button-shown-again')
  await is(true)

  // The strip in no layout at all: the button is a copy too, and the game goes on.
  const layout = fs.readFileSync(file, 'utf8')
  const without = JSON.parse(layout)
  const column = without.children[0].children.find(c => c.id === 'work')
  column.children = column.children.filter(c => c.id !== 'pokemon')
  fs.writeFileSync(file, JSON.stringify(without))
  await is(false)
  assert.throws(() => run('layout.show', { id: 'pokemon' }))
  a.next()
  await agents('working*')
  await sleep(1500)
  a.next()
  await earns('a turn with the strip in no layout', 2)
  await sleep(500)
  shot('button-no-strip')
  fs.writeFileSync(file, layout.replace('atom-one-dark', 'paper'))
  await till(s => s.label === 'Hide Pokémon')
  // Herdr's own toast about the missing block goes first.
  await sleep(8000)
  await drawn('button-shown-light')
  await is(true)
  await w.write('gi')
  key('down')
  await till(s => s.box.at === 0)
  await sleep(300)
  shot('box-light')
  key('escape')
  await w.isBoxShut()
  await w.ask('party')
  await sleep(300)
  shot('box-light-answer')
  key('escape')
  await w.isBoxShut()
  run('pokemon.ball')
  await is(false)
  await sleep(300)
  shot('button-hidden-light')
  for (let n = 0; n < 5; n++) run('app.zoom_in')
  await sleep(500)
  shot('button-hidden-zoomed')
  run('pokemon.ball')
  await is(true)
  await sleep(500)
  await drawn('button-shown-zoomed')
  fs.writeFileSync(file, JSON.stringify(without))
  await is(false)
  run('pokemon.ball')
  await sleep(500)
  shot('button-no-strip-told')
}
