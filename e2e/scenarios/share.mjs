// One party on two machines: another one's used, changed on both, cut off and back, let go of; then this one's shared.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'
import { vars } from './commands.mjs'

export { vars }
export const cap = 480_000
export const store = {
  save: { party: [member('a', 'eevee', 100), member('b', 'pidgey', 400)], earned: 5000, journey },
}
const THEIRS = {
  save: {
    party: [member('s', 'squirtle', 400), member('p', 'persian', 5000), member('g', 'geodude', 200)],
    box: Array.from({ length: 8 }, (_, i) => member(`r${i}`, 'rattata', 50)),
    earned: 20_000,
    journey: { ...journey, starters: { kanto: { species: 'squirtle' } } },
  },
}

export default async function (box) {
  const { app, run, shot, until, restart } = box
  const w = person(box)
  const { now, till, key } = w
  const { palette } = JSON.parse(fs.readFileSync(`${app}/mods/pokemon/mod.json`, 'utf8'))
  const file = () => JSON.parse(fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8'))
  const names = () =>
    now()
      .party?.map(m => m.species)
      .join()
  // An entry of the palette, and what its page says.
  const open = async title => {
    run(palette.find(p => p.title === `Pokemon: ${title}`).command)
    await till(s => s.connect?.buttons.length)
    await sleep(700)
    return now().connect
  }
  const shut = async () => {
    key('escape')
    await till(s => !s.connect)
  }
  // The yes: nothing but Close is left. And the restart it asks Herdr for, which the harness does: Herdr itself would leave the test's folders.
  const yes = async name => {
    assert.deepEqual([now().connect.at, now().connect.buttons[0]], [0, 'No'])
    key('right')
    await till(s => s.connect.at === 1)
    key('enter')
    await till(s => s.restarts === 1 && /^Herdr restarts now/.test(s.connect.text))
    assert.deepEqual(now().connect.buttons, ['Close'])
    if (name) shot(name)
    await w.again(restart)
  }

  const earnedIn = store => {
    const [{ id, xp }] = store.save.party
    return Object.values(store).reduce((sum, ledger) => sum + (ledger.xp?.[id] ?? 0), xp)
  }
  const agentOn = (machine, turns) =>
    run('space.new', {
      name: 'agent',
      machine,
      folder: box.root,
      focus: false,
      argv: ['/bin/sh', `${box.root}/agent.sh`, ...Array(turns).fill(['working', 'done']).flat()],
    }).terminal
  const press = terminal => run('terminal.send_key', { keys: 'enter', terminal })
  // One agent on den and one here, which end a turn at once: what the first of the party earns by it.
  let agents
  const turnEarns = async (store, xp, what) => {
    const earned = () => earnedIn(store())
    const next = () => agents.forEach(press)
    if (agents) next()
    agents ??= ['attic', undefined].map(machine => agentOn(machine, 9))
    await till(s => s.agents.replaceAll('*', '') === 'working working')
    // Seen at work by the game too, which looks once a second.
    await sleep(1500)
    const before = earned()
    next()
    await till(s => !s.agents.includes('working'))
    await sleep(6000)
    assert.equal(earned() - before, xp, what)
    console.log(`${what}: +${xp}`)
  }

  await w.ready()
  const den = box.second()
  let page = await open('use a shared party')
  // It may not be connected yet.
  for (let i = 0; i < 10 && page.text.startsWith("Can't reach den just now"); i++) {
    await shut()
    await sleep(1000)
    page = await open('use a shared party')
  }
  assert.match(
    page.text,
    /^No connected computer shares a party\. On the computer that has the party, choose “Pokémon: share this party”\. Then add/,
  )
  shot('share-none')
  await shut()

  den.put({ format: 1, state: 'live', writers: {}, store: JSON.stringify(THEIRS) })
  page = await open('use a shared party')
  assert.deepEqual(
    [page.agent, page.entries, page.text],
    [den.id, 'den · Squirtle, Persian, Geodude · 8 in the box', ''],
  )
  shot('share-use')
  await shut()
  const own = file()
  assert.equal(own.wish, undefined, 'Escape is a no')
  // Another one shares too: out of reach first, then not.
  const bee = box.second('bee')
  bee.put({ format: 1, state: 'live', writers: {}, store: JSON.stringify(store) })
  bee.cut()
  // The page asks as it opens, and Herdr takes a while to notice.
  await until(async () => {
    page = await open('use a shared party')
    return page.notes.some(note => note.startsWith("Can't reach")) || void (await shut())
  }, 30_000)
  assert.equal(
    page.notes.at(-1),
    "Can't reach bee just now. Check that it is on and connected (Settings → Machines), then try again.",
  )
  assert.equal(page.agent, den.id)
  shot('share-use-one-away')
  await shut()
  bee.mend()
  await until(async () => {
    await sleep(3000)
    page = await open('use a shared party')
    if (page.notes.some(note => note.startsWith("Can't reach"))) return void (await shut())
    return true
  }, 60_000)
  if (page.agent !== den.id) {
    key('enter')
    await till(s => s.connect.agent === den.id && s.connect.buttons.length)
    await sleep(700)
  }
  await yes('share-use-yes')
  assert.deepEqual(now().toasts, ['This computer now plays with the party on den.'])
  assert.equal(names(), 'squirtle,persian,geodude')
  assert.equal(Object.keys(den.get().writers).length, 1, 'there before it has anything to save')
  await sleep(500)
  shot('share-used')
  assert.deepEqual(file().save.party, own.save.party)
  assert.deepEqual([file().shared, file().wish], [{ id: den.id, name: 'den' }, undefined])
  page = await open('share this party')
  assert.match(page.text, /plays with the party on den/)
  shot('share-refused')
  await shut()

  // Changed here, there; and both stand.
  assert.match(await w.ask('/pokemon nickname squirtle Shelly'), /Shelly/)
  assert.equal(den.store().save.party[0].nickname, 'Shelly')
  key('escape')
  await w.isBoxShut()
  const theirs = den.store()
  theirs.save.party[1].nickname = 'Tom'
  den.put({ ...den.get(), store: JSON.stringify(theirs) })
  const from = Date.now()
  await till(s => s.party[1].name.includes('Tom'), 15_000)
  console.log(`a change on den showed here after ${Date.now() - from} ms`)
  await sleep(500)
  shot('share-both')

  den.rename('attic')
  den.cut()
  await till(s => s.trouble, 30_000)
  await till(s => /^Waiting for attic\. .* “Pokémon: stop sharing”\.$/.test(s.trouble.text))
  console.log(`cut off: the notice was there after ${Date.now() - from} ms in all`)
  await sleep(500)
  shot('share-waiting')
  run('pokemon.run pokemon nickname squirtle Lost')
  await till(s => s.answer === s.trouble.text)
  // Past the next try.
  await sleep(11_000)
  assert.ok(now().trouble)
  den.mend()
  await till(s => !s.trouble && s.party.length === 3 && s.isDrawn, 30_000)
  assert.equal(den.store().save.party[0].nickname, 'Shelly')
  await sleep(500)
  shot('share-back')
  assert.deepEqual(now().toasts, ['This computer now plays with the party on den.'])

  // Lost in the middle of a catch: nothing is said while no one knows, and it is kept once den is back. Or it was known
  // that nothing was written: the visitor is back.
  w.say('pokemon-play wild eevee')
  await till(s => s.wild, 20_000)
  await w.hit('0.1')
  den.cut()
  const told = s => s.toasts.find(t => /couldn't be kept|Gotcha! (✨ Shiny )?Eevee/.test(t))
  await till(s => s.trouble, 60_000)
  assert.ok(!told(now())?.startsWith('Gotcha'))
  shot('share-catch-lost')
  den.mend()
  await till(s => !s.trouble && s.party.length === 3 && s.isDrawn, 30_000)
  const toast = told(await till(told))
  console.log(`a catch while den is gone: ${toast}`)
  const isKept = toast.startsWith('Gotcha')
  if (!isKept) assert.equal(now().wild?.name, 'Eevee')
  assert.equal(den.store().save.box.length, isKept ? 9 : 8)

  // The longest notice, on the small strip; and a press on its button.
  // As long as Herdr lets a name be.
  const long = 'macbook-pro-in-the-living-room-2'
  den.rename(long)
  const kept = den.get()
  den.put({ ...kept, store: '{"sav' })
  run('layout.resize', { id: 'pokemon', px: 100 })
  await till(s => s.trouble?.text.startsWith(`The party on ${long} can't be read.`), 30_000)
  await sleep(1200)
  shot('share-notice-long')
  run('pokemon.again')
  await till(s => s.trouble.isTrying)
  shot('share-notice-trying')
  await till(s => !s.trouble.isTrying)
  den.put(kept)
  await till(s => !s.trouble && s.party.length === 3, 30_000)
  run('layout.resize', { id: 'pokemon', px: 197 })
  den.rename('attic')

  // Started while it can't be reached. Then an agent here ends a turn.
  const agent = agentOn(undefined, 1)
  await till(s => s.agents.includes('working'))
  const before = earnedIn(den.store())
  den.cut()
  const { startedAt } = now()
  await restart()
  await till(s => s.startedAt !== startedAt && s.trouble)
  run('pokemon.watched yes')
  assert.equal(now().party, undefined)
  await sleep(500)
  shot('share-start-waiting')
  await till(s => s.agents.includes('working'))
  await sleep(1500)
  press(agent)
  await until(() => file().owed?.xp === 2)
  den.mend()
  await till(s => !s.trouble && s.party?.length === 3 && s.isDrawn, 30_000)
  await until(() => earnedIn(den.store()) > before, 20_000)
  await sleep(5000)
  assert.equal(earnedIn(den.store()) - before, 2, 'a turn that ended while den was away')
  assert.deepEqual([file().owed.xp, file().owed.sent], [0, {}])
  console.log('a turn that ended while den was away: +2, once')
  // Its last word: its terminal goes with it.
  press(agent)
  await till(s => !s.agents)

  await turnEarns(den.store, 2, "den's party: the agent here alone")
  shot('share-agents')

  page = await open('stop sharing')
  assert.equal(page.entries, 'This computer · Eevee, Pidgey')
  shot('share-stop')
  assert.equal(Object.keys(den.get().writers).length, 1)
  await yes()
  assert.equal(names(), 'eevee,pidgey')
  assert.deepEqual(now().toasts, ["This computer's own party is back."])
  await sleep(500)
  shot('share-own')
  const untouched = ({ save: { party, earned } }) => ({ party, earned })
  assert.deepEqual(untouched(file()), untouched(own))
  assert.equal(file().shared, undefined)
  assert.deepEqual([den.get().state, den.get().writers], ['live', {}])
  assert.equal(den.store().save.party.length, 3)

  // And this Mac's own.
  page = await open('share this party')
  assert.equal(page.entries, 'This computer · Eevee, Pidgey')
  shot('share-this')
  await yes()
  assert.equal(names(), 'eevee,pidgey')
  assert.equal(box.doc.get().state, 'live')
  assert.deepEqual([file().shared, file().save.version], ['here', 1000])
  await sleep(500)
  shot('share-shared')
  assert.match(now().toasts.join(), /^Your party is shared\./)
  await w.ask('/pokemon nickname eevee Kept')
  key('escape')
  await w.isBoxShut()
  assert.equal(box.doc.store().save.party[0].nickname, 'Kept')
  const play = writers => box.doc.put({ ...box.doc.get(), writers })
  play({ [den.id]: 'theirs' })
  await turnEarns(box.doc.store, 2, 'this party, den plays it too: the agent here alone')
  play({})
  await turnEarns(box.doc.store, 4, "this party, den doesn't play it: both agents")
  shot('share-agents-both')
  page = await open('stop sharing')
  assert.equal(page.entries, 'This computer · Kept, Pidgey')
  shot('share-stop-here')
  await yes()
  await till(s => s.party[0].name.includes('Kept'))
  assert.equal(box.doc.get().state, 'stopped')
  assert.deepEqual([file().shared, file().save.party[0].nickname], [undefined, 'Kept'])
  await until(() => file().save.version < 1000)
  await sleep(500)
  shot('share-stopped')

  // A new Mac that played with den's party from its first day still gets its own first starter after it.
  await box.quit()
  fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ shared: { id: den.id, name: 'attic' } }))
  await w.again(box.start)
  await till(s => s.party.length === 3)
  // What stays with this Mac is written to its own file.
  w.say('pokemon size small')
  await until(() => file().save?.size === 'small')
  await open('stop sharing')
  await yes()
  await w.says('KANTO · NEW PARTNER')
  shot('share-new-mac')
}
