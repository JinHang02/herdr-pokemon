// The balls on the strip while a wild Pokémon is out: the one that flies in the money's place, the others beside it with
// their chances, choosing one, the last one thrown, in any weather, behind a window, and what is left on a narrow strip.
// Part of it: BALLS=choose, few, shared or narrow; the last two are `strip-balls-narrow`.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { crew, store as plain } from '../crew.mjs'

export { vars } from '../crew.mjs'
export const cap = 290_000
const ALL = { 'great-ball': 5, 'ultra-ball': 99, 'net-ball': 999, 'dusk-ball': 1, 'timer-ball': 2 }
const withBag = bag => ({ save: { ...plain.save, bag } })
export const store = withBag(ALL)

export const balls = parts => async box => {
  const { app, run, shot, quit, start } = box
  const { w, now, till } = crew(box)
  const { say, told, hit, isSaved } = w
  // Behind other windows Herdr draws for a capture alone, and goes on sliding for the next.
  const drawn = (check, ms) => {
    const nudge = setInterval(() => shot('now'), 300)
    return till(check, ms).finally(() => clearInterval(nudge))
  }
  const look = async name => {
    for (let n = 0; n < 3; n++) (shot(name), await sleep(250))
  }
  const said = s => s.said?.filter(text => / Ball/.test(text)) ?? []
  const first = (text, ms) => drawn(s => said(s)[0] === text, ms)
  const comes = async name => {
    await till(s => !s.ball && !s.wild)
    say(`pokemon-play wild ${name}`)
    await drawn(s => s.wild && s.toasts.at(-1)?.includes('appeared!') && !s.money.length)
  }
  const opens = () => (run('pokemon.point over balls'), drawn(s => s.out === 'balls' && s.signs.length > 2))
  const shuts = () => (run('pokemon.click 199 1'), drawn(s => s.out === null))
  // It walks by and is gone, in up to a minute on a busy Mac.
  const isGone = s => !s.wild && s.money.length > 0
  const goes = () => drawn(isGone, 30_000).catch(() => drawn(isGone, 30_000))
  const zooms = async n => {
    for (; n; n--) run('app.zoom_in')
    await sleep(1500)
  }
  const anew = async (bag, more) => {
    await w.again(async () => {
      await quit()
      fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ ...withBag(bag), ...more }))
      await start()
    })
  }
  await w.ready()
  if (parts.includes('choose')) {
    await drawn(s => s.signs.includes('shop'))
    assert.deepEqual(now().signs.toSorted(), ['menu', 'shop'], 'nobody to throw at')
    await look('balls-nobody')

    // Shut it says what flies, open what each would do.
    await comes('squirtle')
    await first('Poké Ball flies next, free. Change the ball')
    await look('balls-shut')
    await opens()
    assert.deepEqual(said(now()), [
      'Poké Ball flies next, free, 18% chance. Change the ball',
      'Great Ball, 5 left, 26% chance',
      'Ultra Ball, 99 left, 35% chance',
      'Net Ball, 999 left, 62% chance, your best',
      'Dusk Ball, 1 left, it waits for 5 pm',
      'Timer Ball, 2 left, it waits until the Pokémon breaks free once',
    ])
    await look('balls-open')
    // One that would do no better stays where it is and says why.
    run('pokemon.sign ball-dusk-ball')
    await told('Dusk Ball: it waits for 5 pm.')
    assert.equal(now().out, 'balls')
    run('pokemon.sign ball-net-ball')
    await first('Net Ball flies next, 999 left. Change the ball')
    assert.equal(now().toasts.at(-1), 'Dusk Ball: it waits for 5 pm.', 'the sign alone says it')
    assert.equal(now().out, null)
    await look('balls-chosen')

    // One row at a time.
    run('pokemon.sign balls')
    await drawn(s => s.out === 'balls')
    run('pokemon.point over')
    await drawn(s => s.out === 'menu' && s.signs.includes('menu-region'))
    await look('balls-menu')
    await shuts()

    // Small, and in rain and snow, at dusk and at night, when the Dusk Ball helps.
    say('pokemon size small')
    await till(s => s.size === 'small')
    await look('balls-small-shut')
    await opens()
    await look('balls-small')
    for (const [sky, dusk] of [
      ['rain', 'Dusk Ball, 1 left, it waits for 5 pm'],
      ['dusk', 'Dusk Ball, 1 left, 53% chance'],
      ['night', 'Dusk Ball, 1 left, 53% chance'],
    ]) {
      say(`pokemon-play ${sky}`)
      await drawn(
        s =>
          said(s).includes(dusk) && s.sky.includes(sky) && (sky !== 'rain' || (s.late[1] && s.late[0] === s.late[1])),
      )
      await look(`balls-small-${sky}`)
    }
    say('pokemon size normal')
    await till(s => s.size === 'normal')
    say('pokemon-play snow')
    await drawn(s => s.sky.includes('snow') && s.late[1] && s.late[0] === s.late[1])
    await look('balls-snow')

    // Under a window it waits. Hidden with the pointer on them, they come back shut.
    run('pokemon.mart')
    await till(s => s.desk?.tab === 'mart')
    await sleep(700)
    await look('balls-window')
    run('pokemon.mart')
    await till(s => !s.desk)
    run('pokemon.ball')
    await till(s => s.label === 'Show Pokémon' && s.out === null)
    run('pokemon.ball')
    await drawn(s => s.label === 'Hide Pokémon' && s.signs.includes('balls'))
    assert.equal(now().out, null)

    // They go with it, though pressed to stay, and the next one finds them shut.
    // It looks where it stands four times a second.
    await sleep(700)
    run('pokemon.sign balls')
    await drawn(s => s.out === 'balls')
    await goes()
    assert.equal(now().out, null)
    await look('balls-gone')
  }

  if (parts.includes('few')) {
    // In a light theme: one kind, a single one. The last one thrown, the free ball takes over, and is told once.
    await anew({ 'ultra-ball': 1 })
    const layout = `${app}/layouts/e2e.json`
    fs.writeFileSync(layout, fs.readFileSync(layout, 'utf8').replace('atom-one-dark', 'paper'))
    await comes('squirtle')
    await opens()
    assert.equal(said(now())[1], 'Ultra Ball, 1 left, 35% chance, your best')
    await look('balls-one')
    run('pokemon.sign ball-ultra-ball')
    await first('Ultra Ball flies next, 1 left. Change the ball')
    await look('balls-one-chosen')
    await hit('0.9')
    await isSaved(s => !s.bag)
    const last = 'That was your last Ultra Ball. The free Poké Ball flies next.'
    await told(last)
    await first('Poké Ball flies next, free')
    await look('balls-last')
    run('pokemon.point over balls')
    await first('Poké Ball flies next, free, 18% chance')
    assert.equal(said(now()).length, 1)
    await look('balls-last-open')
    await hit('0.9')
    await told('broke free!')
    assert.equal(now().toasts.filter(text => text.includes(last)).length, 1, 'told once')
    await anew({ 'fire-stone': 1 })
    await comes('squirtle')
    await sleep(1000)
    assert.deepEqual(now().signs, ['menu'], 'nothing to choose from')
    await look('balls-none')
  }

  if (parts.includes('shared')) {
    // The balls are those of the computer that keeps the party; which of them flies is this one's own.
    const den = box.second()
    const has = bag => ({ format: 1, state: 'live', writers: {}, store: JSON.stringify(withBag(bag)) })
    den.put(has({ 'net-ball': 3, 'ultra-ball': 2 }))
    await anew({ 'great-ball': 7 }, { shared: { id: den.id, name: 'den' } })
    await comes('squirtle')
    await opens()
    assert.deepEqual(said(now()).slice(1), [
      'Ultra Ball, 2 left, 35% chance',
      'Net Ball, 3 left, 62% chance, your best',
    ])
    run('pokemon.sign ball-net-ball')
    await first('Net Ball flies next, 3 left. Change the ball')
    await look('balls-shared')
    assert.equal(JSON.parse(den.get().store).ball, undefined, 'the choice stays here')
    // Used there meanwhile, one and then the last.
    const there = async bag => {
      const store = JSON.parse(den.get().store)
      den.put({ ...den.get(), store: JSON.stringify({ ...store, save: { ...store.save, bag } }) })
    }
    await there({ 'net-ball': 1, 'ultra-ball': 2 })
    // It reads there every 10 s.
    await first('Net Ball flies next, 1 left. Change the ball', 20_000)
    // Cut off, a notice stands there; back, the same one is still out and the row is shut.
    run('pokemon.sign balls')
    await drawn(s => s.out === 'balls')
    den.cut()
    await drawn(s => s.trouble, 30_000)
    await look('balls-shared-away')
    den.mend()
    await drawn(s => !s.trouble && s.wild && s.out === null, 30_000)
    await first('Net Ball flies next, 1 left. Change the ball')
    await there({ 'ultra-ball': 2 })
    await first('Poké Ball flies next, free. Change the ball', 20_000)
    await look('balls-shared-last')
  }

  if (parts.includes('narrow')) {
    await anew(ALL)
    // Always caught by the free one: the others are not needed. And narrower and narrower.
    await zooms(3)
    await comes('caterpie')
    assert.equal(now().out, null)
    await first('Poké Ball flies next, free. Change the ball')
    await opens()
    assert.deepEqual(said(now()).slice(0, 2), [
      'Poké Ball flies next, free, a sure catch, your best. Change the ball',
      'Great Ball, 5 left, not needed: a Poké Ball always catches Caterpie',
    ])
    await look('balls-sure')
    await goes()
    await zooms(6)
    await comes('squirtle')
    await look('balls-narrow-shut')
    await opens()
    await look('balls-narrow')
    assert.ok(!now().signs.includes('menu'), 'Menu makes way')
    await shuts()
    run('pokemon.point over')
    await drawn(s => s.signs.includes('menu-region'))
    await look('balls-narrow-menu')
    run('pokemon.point off')
    await drawn(s => s.out === null)
    await goes()
    // As far as Herdr goes, 300%, normal and small.
    await zooms(20)
    for (const size of ['normal', 'small']) {
      say(`pokemon size ${size}`)
      await till(s => s.size === size)
      await comes('squirtle')
      await first('Poké Ball flies next, free. Change the ball')
      await look(`balls-300-${size}-shut`)
      await opens()
      await look(`balls-300-${size}`)
      console.log('300%', size, now().width, now().signs.join())
      await goes()
    }
  }
}

export default balls(process.env.BALLS?.split(',') ?? ['choose', 'few'])
