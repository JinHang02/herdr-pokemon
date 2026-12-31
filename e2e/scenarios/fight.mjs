// Fighting a wild Pokémon before a ball is thrown, by clicks as a person makes them: whose moves open, a hit and the hit
// back, all while it walks on; a ball that breaks open in it; XP once for defeating one that came by itself, none for a catch or one
// that was called; and the question before a shiny one faints. Part of it: FIGHT=first or paid; the rest is `fight-rest` and
// `fight-share`.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'

export { vars } from '../crew.mjs'
export const cap = 290_000
const xpFor = level => 4 * (level - 1) ** 2
const at = (id, species, level) => member(id, species, 0, { xp: xpFor(level) })
const saveOf = (party, more) => ({ save: { party, box: [], earned: 12_345, journey }, ...more })
const TRIO = [at('a', 'charmander', 12), at('b', 'pikachu', 25), at('c', 'eevee', 25)]
export const store = saveOf(TRIO)

export const fight = parts => async box => {
  const { app, run, shot, until, quit, start } = box
  const w = person(box)
  const { now, till, told, say, saved, isSaved, hit } = w
  // Behind other windows Herdr draws for a capture alone.
  const drawn = (check, ms = 20_000) => {
    const nudge = setInterval(() => shot('now'), 300)
    return till(check, ms).finally(() => clearInterval(nudge))
  }
  // By the game's own time: it may lag.
  const past = async n => {
    const { ticks } = now()
    await drawn(s => s.ticks > ticks + n)
  }
  const look = async name => {
    for (let n = 0; n < 3; n++) (shot(name), await sleep(200))
  }
  // One after the other for so long, to see it move.
  const film = async (name, check, ms = 12_000) => {
    const end = Date.now() + ms
    let n = 0
    for (; Date.now() < end && !check(now()); n++) (shot(`${name}-${String(n).padStart(2, '0')}`), await sleep(60))
    console.log(`${name}: ${n} pictures`)
  }
  let visits = 0
  const comes = async name => {
    await drawn(s => !s.ball && !s.wild && !s.plays)
    // One in 32 would be shiny by luck, and the game asks before that one faints.
    run(`pokemon.dice ${0.5 + ++visits / 100}`)
    say(`pokemon-play wild ${name}`)
    await drawn(s => s.wild?.isOut)
    run('pokemon.dice')
  }
  // Nobody calls this one: minutes pass, and it is the same in every run. Never the same dice twice, as its id is drawn
  // with them too, and the one before has been paid for.
  const comesAlone = async () => {
    // The first tick sets when the next one comes: minutes that pass before it bring nobody.
    await drawn(s => s.ticks > 0 && !s.ball && !s.wild && !s.plays)
    run(`pokemon.dice ${0.5 + ++visits / 100}`)
    say('pokemon-play day clear meadow')
    run('pokemon.later 1200000')
    await sleep(1500)
    say('pokemon-play day clear meadow')
    await drawn(s => s.wild?.isOut)
    run('pokemon.dice')
  }
  const movesOf = s => s.signs.filter(id => id.startsWith('move-'))
  const isOpen = species => s => movesOf(s).length > 0 && s.said.some(t => t === `More: ${species}'s menu`)
  // A real click: the wild one may walk in front, and then it would be on that one.
  const click = async (species, check) => {
    for (let tries = 0; tries < 40; tries++) {
      const s = now()
      if (check(s)) return
      const one = s.party.find(m => m.species === species)
      const [x, wild] = [Math.round(one.x) + 6 + (tries % 3) * 3, s.wild?.x ?? -99]
      if (x < wild - 4 || x > wild + 28) run(`pokemon.click ${x} ${Math.round(s.height / 7) - 4 - (tries % 3)}`)
      shot('now')
      await sleep(700)
    }
    throw new Error(`no click reached ${species}: ${JSON.stringify(now())}`)
  }
  // By the sign over its head, which nobody ever stands before; at an edge the sign stays in sight.
  const clickWild = () => {
    const { wild, width } = now()
    run(`pokemon.click ${Math.min(Math.max(Math.round(wild.x) + 13, 11), Math.floor(width / 7) - 11)} 6`)
  }
  const opens = async (species, name) => {
    await drawn(s => !s.plays)
    await click(species, isOpen(name))
  }
  const presses = async (id, isAsked) => {
    await drawn(s => s.signs.includes(id) && !s.words)
    // A double click's second comes sooner.
    await past(8)
    // Behind another window Herdr draws for a capture alone, and a press counts for what is drawn: words, a moment ago.
    shot('now')
    run(`pokemon.sign ${id}`)
    if (!isAsked) await till(s => s.plays)
  }
  const anew = async (party, more) => {
    await w.again(async () => {
      await quit()
      fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify(saveOf(party, more)))
      await start()
    })
    say('pokemon-play day clear meadow')
    // Or the next command takes the place of this one.
    await drawn(s => s.answer?.startsWith('Showing day'))
  }
  const fells = async (species, name) => {
    await opens(species, name)
    for (let n = 0; n < 8 && now().wild && now().plays !== 'wild-faint'; n++) {
      await drawn(s => !s.plays && (!s.wild || movesOf(s).length))
      if (!now().wild) break
      const [id] = movesOf(now())
      await presses(id, true)
      await sleep(800)
      if (now().said.some(text => text.includes('Press again'))) run(`pokemon.sign ${id}`)
      await till(s => !s.plays || s.plays === 'wild-faint')
    }
  }
  const isOver = s => !s.wild && !s.fight && !s.plays
  const xps = () => saved().party.map(m => m.xp)
  const noNumbers = () =>
    assert.deepEqual(
      now().said.filter(text => /%|chance|damage/.test(text)),
      [],
    )
  await w.ready()
  say('pokemon-play day clear meadow')

  if (parts.includes('first')) {
    // The first time ever, a sign and the message say that one can fight.
    await comes('squirtle')
    await told(/Wild Squirtle, Lv \d+! Click it to throw a ball, or Charmander to weaken it\./)
    await drawn(s => s.signs.includes('hint'))
    assert.ok(now().said.includes('Fight with Charmander'))
    await look('fight-hint')
    run('pokemon.sign hint')
    await drawn(isOpen('Charmander'))
    await look('fight-moves')
    noNumbers()
    assert.equal(now().fight.party.length, 3)
    // It never stands still for that.
    const xs = []
    for (let n = 0; n < 6; n++) (xs.push(now().wild.x), await past(8))
    assert.equal(new Set(xs).size, xs.length, `it walks on: ${xs}`)

    // By a click on another one its moves come up instead.
    await opens('pikachu', 'Pikachu')
    assert.deepEqual(movesOf(now()), ['move-thunderbolt', 'move-quick-attack'])
    assert.ok(now().said.includes('Thunderbolt, Electric type, super effective'))
    await look('fight-super-effective')
    const news = now().toasts.length
    await presses('move-quick-attack')
    await film('fight-hit', s => !s.plays)
    const { fight: after, wild, stays } = now()
    assert.ok(after.wild < 100 && after.party[1].hp < 100, 'a hit, and one back')
    assert.deepEqual([after.party[0].hp, after.party[2].hp], [100, 100])
    assert.ok(stays > 0 && wild)
    await drawn(s => s.words === 'Squirtle is easier to catch now: click it to throw!')
    assert.equal(now().toasts.length, news, 'no message over the fight')
    await look('fight-easier')
    await drawn(isOpen('Pikachu'))
    assert.ok(!now().signs.includes('hint'))
    noNumbers()

    // Its menu is behind the dots, and the fight goes on beside it.
    run('pokemon.sign more')
    await drawn(s => s.menu === 'b')
    await look('fight-menu')
    w.key('escape')
    await w.isShut()

    // It breaks free and stays as hurt as it was; the next time it flees, and nobody is paid.
    const before = xps()
    await hit('0.6')
    await drawn(s => !s.ball)
    assert.deepEqual([now().fight.wild, now().fight.party], [after.wild, after.party])
    await look('fight-broke-free')
    await hit('0.6 0.05')
    await drawn(isOver)
    await look('fight-fled')
    await drawn(s => s.signs.toSorted().join() === 'menu,shop')
    assert.deepEqual([xps(), saved().box ?? []], [before, []])
  }

  if (parts.includes('paid')) {
    // Eevee is one XP short of its next level.
    const strong = [at('a', 'charizard', 60), at('b', 'pikachu', 25), member('c', 'eevee', 0, { xp: xpFor(40) - 1 })]
    await anew(strong, { fought: true })
    const before = xps()
    const { balance } = now()
    const paid = n => before.map(xp => xp + n)
    await comesAlone()
    const first = now().wild
    await fells('charizard', 'Charizard')
    const { toasts } = now()
    await film('fight-defeat', s => !s.wild && !s.plays)
    // Not before all has been seen, the level-up too.
    await told(`Wild ${first.name} fainted: +${first.level} XP.`)
    assert.equal(now().toasts.length, toasts.length + 1)
    await drawn(isOver)
    await isSaved(() => String(xps()) === String(paid(first.level)))
    await look('fight-defeated')

    // One caught in a fight pays nothing, and no word of it.
    await comesAlone()
    await opens('eevee', 'Eevee')
    await presses(movesOf(now()).at(-1), true)
    await drawn(s => !s.plays)
    await hit('0.1')
    await told(/went to the PC Box\.$/)
    await drawn(isOver)
    await isSaved(s => s.box.length === 1)
    assert.deepEqual(xps(), paid(first.level))
    await look('fight-caught')

    // One that was called pays nothing.
    await comes('caterpie')
    await opens('charizard', 'Charizard')
    await presses(movesOf(now())[0])
    await told('The wild Caterpie fainted. No XP: a command called it.')
    await drawn(isOver)

    // A shiny one that would faint: the button asks, and two quick clicks are one.
    await comes('shiny caterpie')
    await opens('charizard', 'Charizard')
    const [id] = movesOf(now())
    await presses(id, true)
    run(`pokemon.sign ${id}`)
    const asks = s => s.said.some(text => text.endsWith('It would make Caterpie faint. Press again to do it'))
    await drawn(asks, 4000)
    assert.equal(now().plays, null)
    await look('fight-asks')
    noNumbers()
    await past(14)
    run(`pokemon.sign ${id}`)
    await drawn(isOver)

    await sleep(1500)
    assert.deepEqual([xps(), now().balance], [paid(first.level), balance], 'paid once, and no money')
  }

  if (parts.includes('faint')) {
    // In a light theme, from here to the end. Three weak ones against a strong one: one rests and says why, then all do,
    // and it takes fright and runs.
    const layout = `${app}/layouts/e2e.json`
    fs.writeFileSync(layout, fs.readFileSync(layout, 'utf8').replace('atom-one-dark', 'paper'))
    await anew([at('a', 'bulbasaur', 6), at('b', 'caterpie', 5), at('c', 'abra', 14)], { fought: true })
    const before = xps()
    await comes('charizard')
    const news = now().toasts.length
    for (const [i, species, name] of [
      [0, 'bulbasaur', 'Bulbasaur'],
      [1, 'caterpie', 'Caterpie'],
      [2, 'abra', 'Abra'],
    ]) {
      await opens(species, name)
      while (!now().fight?.party[i].isDown && now().plays !== 'escape') {
        await drawn(s => !s.plays && isOpen(name)(s))
        // Each hit back takes over a third of Abra: this one is the last it can take, and a ball for it comes too late.
        // Clicked right behind the move, without a look between them: however slow it is here, the hit plays by then.
        const isLast = i === 2 && now().fight.party[2].hp < 36
        await presses(movesOf(now()).at(-1), isLast)
        if (isLast) (clickWild(), await till(s => s.plays))
        while (isLast && now().plays === 'hit') (clickWild(), await sleep(300))
        await till(s => !s.plays || s.fight?.party[i].isDown || s.plays === 'faint' || s.plays === 'escape')
        if (now().plays === 'faint') await film(`fight-faints-${i}`, s => s.plays !== 'faint', 4000)
      }
      if (i) continue
      await drawn(s => s.words === "Bulbasaur fainted. It's only resting.")
      await look('fight-rests')
      await click('bulbasaur', s => s.words === 'Bulbasaur rests until Charizard is gone.')
      await look('fight-says-why')
      assert.deepEqual(movesOf(now()), [])
    }
    await drawn(s => s.words === 'Too late for your Poké Ball! Charizard runs away.')
    await film('fight-escape', isOver, 16_000)
    await drawn(isOver)
    assert.equal(now().toasts.length, news, 'the strip says it all')
    assert.deepEqual(xps(), before)
    await look('fight-all-up')
  }

  if (parts.includes('cut')) {
    await anew(TRIO, { fought: true })
    // A window opened in the middle of a hit, then the strip hidden in one: both hits count, and nothing stays.
    let last = 100
    for (const [name, off, on] of [
      ['window', 'pokemon.party', 'pokemon.party'],
      ['hidden', 'pokemon.ball', 'pokemon.ball'],
    ]) {
      if (!now().wild) await comes('snorlax')
      await opens('pikachu', 'Pikachu')
      await presses(movesOf(now()).at(-1))
      run(off)
      await till(s => (name === 'window' ? s.desk : s.label === 'Show Pokémon') && !s.plays)
      await sleep(1000)
      if (name === 'window') await look('fight-window')
      run(on)
      await drawn(s => !s.desk && s.label === 'Hide Pokémon')
      const { wild } = now().fight
      assert.ok(wild < last, `${name}: ${wild} after ${last}`)
      last = wild
      assert.equal(now().plays, null)
      await look(`fight-after-${name}`)
      await sleep(700)
    }
    // Small, then narrow.
    say('pokemon size small')
    await drawn(s => s.size === 'small')
    await opens('charmander', 'Charmander')
    await look('fight-small')
    for (let n = 0; n < 6; n++) run('app.zoom_in')
    await sleep(1500)
    await opens('charmander', 'Charmander')
    await look('fight-small-narrow')
    say('pokemon size normal')
    await drawn(s => s.size === 'normal')
    say('pokemon-play night')
    await opens('charmander', 'Charmander')
    await look('fight-narrow')
    await presses(movesOf(now()).at(-1))
    await film('fight-narrow-hit', s => !s.plays, 6000)
    // The party sails: it runs off, and the signs of the fight go.
    say('pokemon size normal')
    await hit('0.6 0.05')
    await drawn(isOver)
    await drawn(s => !s.signs.some(id => /^(move-|more|hint)/.test(id)))
    await look('fight-after')
  }

  if (parts.includes('shared')) {
    // The party is on den, and all that is paid is held against the save there.
    const den = box.second()
    const strong = [at('a', 'mewtwo', 100), at('b', 'pikachu', 45), at('c', 'eevee', 45)]
    const { save } = saveOf(strong)
    save.box = [at('d', 'snorlax', 45)]
    den.put({ format: 1, state: 'live', writers: {}, store: JSON.stringify({ save }) })
    await anew(TRIO, { fought: true, shared: { id: den.id, name: 'den' } })
    const theirs = () => den.store().save
    const xpThere = () => theirs().party.map(m => m.xp)
    const start = xpThere()
    const paid = n => start.map(xp => xp + n)
    // Past the next look at the save there: nothing more comes.
    const isPaid = async n => {
      await until(() => String(xpThere()) === String(paid(n)), 20_000)
      await sleep(11_000)
      assert.deepEqual(xpThere(), paid(n), 'once')
    }
    const gone = () => now().toasts.filter(text => text.includes('fainted'))
    // Someone plays on den too.
    const there = change => {
      const all = den.get()
      const store = JSON.parse(all.store)
      change(store.save)
      den.put({ ...all, store: JSON.stringify(store) })
    }
    // The game looks there every 10 s: right after such a look, there is time till the next.
    let names = 0
    const looked = async () => {
      const nickname = `Pip${++names}`
      there(s => (s.party[1].nickname = nickname))
      await drawn(s => s.party[1].name.includes(nickname))
      return { nickname, at: Date.now() }
    }

    await comesAlone()
    const first = now().wild
    await fells('mewtwo', 'Mewtwo')
    await told(`Wild ${first.name} fainted: +${first.level} XP.`)
    await drawn(isOver)
    await isPaid(first.level)
    assert.equal(gone().length, 1, 'told once')
    await look('share-defeated')

    await comesAlone()
    await opens('eevee', 'Eevee')
    await presses(movesOf(now()).at(-1))
    await drawn(s => !s.plays)
    assert.ok(now().fight.wild < 100, 'hurt')
    await hit('0.1')
    await told(/went to the PC Box\.$/)
    await drawn(isOver)
    await isPaid(first.level)
    assert.equal(theirs().box.length, 2)
    await look('share-caught')

    // The line is cut in the middle of a hit, and the fight goes on; then it is down for so long before the hit that
    // defeats that the save has to be read anew for the payment.
    let all = first.level
    for (const [nth, name] of ['share', 'share-down'].entries()) {
      await comesAlone()
      const { name: foe, level } = now().wild
      all += level
      if (nth) {
        await opens('mewtwo', 'Mewtwo')
        const { at: from } = await looked()
        den.cut()
        await sleep(Math.max(0, from + 5600 - Date.now()))
      } else {
        assert.notEqual(level, first.level, 'each its own')
        await opens('eevee', 'Eevee')
        await looked()
        await presses(movesOf(now()).at(-1))
        den.cut()
        await drawn(s => !s.plays)
        assert.ok(now().fight.wild < 100, 'the hit counts')
      }
      assert.equal(now().trouble, null, 'not known yet')
      // Eevee's moves are open still: the wild one may stand before Mewtwo till the notice comes.
      await (nth ? fells('mewtwo', 'Mewtwo') : fells('eevee', 'Eevee'))
      await film(`${name}-cut`, s => s.trouble && s.toasts.at(-1).includes('is gone'), 8000)
      await told(`The wild ${foe} fainted. The XP follow as soon as your party can be reached.`)
      await drawn(s => s.trouble, 30_000)
      await look(`${name}-waiting`)
      assert.equal(now().plays, null, 'nothing plays behind the notice')
      den.mend()
      // Written before the notice goes, a message tells of them, else the signs over their heads.
      const late = `The XP for the wild ${foe} are here: +${level}.`
      const before = now().toasts.length
      const isTold = s => s.toasts.slice(before).includes(late)
      let signs = 0
      await film(
        `${name}-xp`,
        s => {
          assert.ok(!s.trouble || !s.plays, 'nothing plays behind the notice')
          if (s.plays === 'xp') signs = 1
          return !s.trouble && !s.plays && (signs || isTold(s))
        },
        25_000,
      )
      await look(`${name}-paid`)
      await isPaid(all)
      assert.equal(signs + Number(isTold(now())), 1, 'seen once')
      assert.equal(gone().length, 2 + nth, 'told once')
      await drawn(isOver)
      await look(`${name}-back`)
    }

    // Cut and back with it still out: it is as hurt as it was.
    await comes('snorlax')
    await opens('eevee', 'Eevee')
    await presses(movesOf(now()).at(-1))
    await drawn(s => !s.plays)
    const { wild: left, party: health } = now().fight
    den.cut()
    await drawn(s => s.trouble, 30_000)
    den.mend()
    run('pokemon.again')
    await drawn(s => !s.trouble && s.wild && s.party?.length === 3, 30_000)
    assert.deepEqual([now().fight.wild, now().fight.party], [left, health])
    await look('share-goes-on')

    // Another one takes Eevee's place on den in the middle of Pikachu's hit. A look there can come early or late, and
    // the hit is over then: all is put back for another try.
    const change = there.bind(null, s => ([s.party[2], s.box[0]] = [s.box[0], s.party[2]]))
    let during
    for (let tries = 0; during?.plays !== 'hit'; tries++) {
      assert.ok(tries < 4, 'in the middle of it')
      if (tries) {
        change()
        await drawn(s => !s.plays && s.party[2].species === 'eevee')
      }
      const { nickname, at: from } = await looked()
      await opens('pikachu', nickname)
      change()
      await sleep(Math.max(0, from + 8600 - Date.now()))
      // A hit that is over before it is seen here is one more try.
      await presses(movesOf(now()).at(-1), true)
      during = now()
      await film(`share-swap${tries || ''}`, s => (s.party[2].species === 'snorlax' ? true : void (during = s)))
      await drawn(s => s.party[2].species === 'snorlax')
    }
    await drawn(s => !s.plays)
    assert.ok(now().fight.wild < left, 'the hit counts')
    assert.deepEqual(now().fight.party[2], { hp: 100, isDown: false })
    await look('share-swapped')
    // The fight goes on with those there now, and it was called: no XP.
    await opens('snorlax', 'Snorlax')
    await look('share-swapped-moves')
    await fells('mewtwo', 'Mewtwo')
    await told('The wild Snorlax fainted. No XP: a command called it.')
    await drawn(isOver)
    await sleep(11_000)
    assert.deepEqual([xpThere().slice(0, 2), theirs().party[2].xp], [paid(all).slice(0, 2), save.box[0].xp])
    await look('share-over')
  }
}
const all = ['first', 'paid']
export default fight(process.env.FIGHT ? process.env.FIGHT.split(',') : all)
