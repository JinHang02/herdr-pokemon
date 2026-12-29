// Bought balls: each in its own colours, used up when it hits, back when it misses, and what is told of them.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { member } from '../party.mjs'
import { person } from '../person.mjs'

const journey = { current: 'kanto', tickets: [], starters: { kanto: { species: 'charmander' } } }
export const store = {
  save: { party: [member('a', 'pikachu', 400)], box: [], earned: 20_000, journey },
  fought: true,
}

export default async function (box) {
  const { run, shot, restart } = box
  const w = person(box)
  const { now, till, told, say, saved, isSaved, hit } = w
  let visits = 0
  const comes = async (name, text) => {
    await till(s => !s.ball && !s.wild, 20_000)
    // It comes from the left: on the right the messages would hide the ball. Never the same dice twice: its id is drawn
    // with them too, and one with the id of the last was caught already.
    run(`pokemon.dice ${0.1 + ++visits / 100}`)
    say(`pokemon-play wild ${name}`)
    await till(s => s.wild, 20_000)
    run('pokemon.dice')
    await told(text)
  }
  const buys = async (what, text) => {
    say(`pokemon buy ${what}`)
    await till(s => s.answer.includes(text))
  }
  await w.ready()
  say('pokemon-play day clear meadow')

  await buys('great ball 2', 'You bought 2 Great Balls. They are in use now. ₽22,400 left.')
  await comes('eevee', /A wild Eevee \(Lv \d+\) appeared! Click it to throw a Great Ball\./)
  shot('balls-welcome')
  for (let tries = 0; tries < 20 && !now().ball; tries++) {
    run('pokemon.click 100 4')
    await sleep(400)
  }
  await till(s => s.thrown === 'great-ball')
  await told('Missed. Your Great Ball came back.')
  shot('balls-missed')
  assert.equal(saved().bag['great-ball'], 2)
  await till(s => !s.ball)

  await hit('0.9')
  await till(s => s.ball === 'burst')
  shot('balls-great-opens')
  await isSaved(s => s.bag?.['great-ball'] === 1)
  await hit('0.9')
  await told('Eevee broke free! That was your last Great Ball. The free Poké Ball flies next. Click it to try again.')
  shot('balls-last')
  await isSaved(s => !s.bag)
  await hit('0.1')
  await till(s => s.thrown === 'poke-ball')
  await told(/Eevee \(Lv \d+\) was caught! It joined your party\./)

  // The others, each on one that it is for, as they lie there.
  for (const [ball, name, welcome] of [
    ['ultra', 'bulbasaur', 'an Ultra Ball.'],
    ['net', 'squirtle', 'a Net Ball.'],
    ['dusk', 'gastly', 'a Dusk Ball.'],
  ]) {
    say(`pokemon-play ${ball === 'dusk' ? 'night' : 'day'} clear meadow`)
    await buys(
      `${ball} ball`,
      `You bought a${ball === 'ultra' ? 'n' : ''} ${ball[0].toUpperCase()}${ball.slice(1)} Ball.`,
    )
    await comes(name, `Click it to throw ${welcome}`)
    await hit('0.1')
    await till(s => s.ball === 'wobble')
    shot(`balls-${ball}`)
    await told('The free Poké Ball flies next.')
    await isSaved(s => !s.bag)
  }

  say('pokemon-play day clear meadow')
  await buys('timer ball 2', 'You bought 2 Timer Balls. They wait until the Pokémon breaks free once.')
  await comes('eevee', 'a Poké Ball. Your Timer Ball waits until the Pokémon breaks free once.')
  await hit('0.9')
  await told('Eevee broke free! Your Timer Ball flies next: 2 times the chance. Click it to try again.')
  shot('balls-timer-next')
  await till(s => !s.ball)
  await hit('0.1')
  await till(s => s.ball === 'wobble')
  shot('balls-timer')
  await told(/Eevee \(Lv \d+\) was caught!/)
  await isSaved(s => s.bag?.['timer-ball'] === 1)

  // The choice stays with the computer.
  await w.again(restart)
  await comes('eevee', 'Your Timer Ball waits until the Pokémon breaks free once.')
}
