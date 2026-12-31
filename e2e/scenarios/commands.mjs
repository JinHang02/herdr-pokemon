// Every word the game knows, typed into the command box: its answer, what the save then holds, and holds after a restart.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { PLAY, POKEMON } from '../../mods/pokemon/game/commands.js'
import { SPECIES } from '../../mods/pokemon/game/species-data.js'
import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'

export const vars = { POKEMON_E2E: String(new Date().setHours(12, 0, 0, 0) - Date.now()) }
export const store = {
  save: {
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', 100)],
    box: [member('p', 'pidgey', 100)],
    // A tenth of Kanto caught: the first cell of its bar.
    dex: Object.fromEntries(
      Object.keys(SPECIES)
        .slice(0, 16)
        .map(name => [name, { seen: 1, shiny: 0, first: 1, caught: 1 }]),
    ),
    earned: 20_000,
    bag: { 'fire-stone': 1, 'rare-candy': 2 },
    journey,
  },
}
export const cap = 290_000

const has = species => s => s.party.some(m => m.species === species)
// What is typed, what it answers, and what the save holds then.
const LINES = [
  ['party', /^Your party:\n  Lead  Pikachu.*Lv 20/],
  ['box pidgey', /^Pidgey in your PC Box \(1 of 1\)/],
  ['find eevee', /^1 Eevee in your party and PC Box:/],
  ['bag', /Fire Stone ×1\n.*Rare Candy ×2/],
  ['give rare-candy eevee', /Eevee/, s => s.bag['rare-candy'] === 1 && s.party[1].xp > 1444],
  ['everstone charmander', /^Charmander holds an Everstone/, s => JSON.stringify(s.party[2]).includes('verstone')],
  ['take charmander', /Charmander/, s => !JSON.stringify(s.party[2]).includes('verstone')],
  ['take pikachu', /^Pikachu isn't holding anything\.$/],
  ['nickname pikachu Bolt', /^Pikachu is now called Bolt\.$/, s => s.party[0].nickname === 'Bolt'],
  ['nickname pikachu', /^Pikachu has no nickname now\.$/, s => !s.party[0].nickname],
  ['deposit eevee', /Eevee/, s => !has('eevee')(s) && s.box.length === 2],
  // One that joins is a shiny now and then: ✨ comes before its name.
  ['add squirtle', /Squirtle/, has('squirtle')],
  [
    'release squirtle',
    /^Release (✨ )?Squirtle.* \(Lv \d+, party\) back to the wild\? This can't be undone\./,
    has('squirtle'),
  ],
  ['release squirtle no', /^Nothing changed: (✨ )?Squirtle.* stays with you\.$/, has('squirtle')],
  ['release squirtle', /^Release (✨ )?Squirtle/, has('squirtle')],
  ['release squirtle yes', /^Bye bye, (✨ )?Squirtle/, s => !has('squirtle')(s)],
  ['add ditto', /Ditto/, has('ditto')],
  ['remove ditto', /^Release (✨ )?Ditto /, has('ditto')],
  ['remove ditto yes', /^Bye bye, (✨ )?Ditto/, s => !has('ditto')(s)],
  ['shiny ditto', /Ditto/, s => s.party[0].species === 'ditto' && s.party[0].isShiny],
  ['/pokemon', /^Your party:\n  Lead .*Ditto/, s => s.party[0].species === 'ditto'],
  ['random', /new lead/, s => s.box.some(m => m.species === 'ditto')],
  ['evolve', /^Evolution is manual\./],
  ['evolve charmander', /Lv 16/],
  ['evolve auto', /^Evolution: auto\./, s => s.evolution === 'auto'],
  ['evolve manual', /^Evolution: manual\./, s => s.evolution === 'manual'],
  ['buy', /Rare Candy/],
  ['buy water-stone 2', /Water Stone/, s => s.bag['water-stone'] === 2],
  ['buy johto ticket', /^See more Pokémon first\.$/],
  ['size small', /^Pokémon size: small\.$/, s => s.size === 'small'],
  ['size auto', /^Pokémon size: auto\.$/, s => s.size === 'auto'],
  ['size normal', /^Pokémon size: normal\.$/, s => s.size === 'normal'],
  ['size huge', /^Sizes: small, normal, auto \(the same as normal\)\.$/],
  ['evolution white', /^Evolution screen: white/, s => s.evolutionStyle === 'white'],
  ['region alola', /^Region: alola\./, s => s.region === 'alola'],
  ['travel johto', /^You have no Johto ferry ticket\.$/],
  ['choose totodile', /^There's no first partner to choose right now\.$/],
  ['keep', /^Your save was already chosen\.$/],
  ['fresh', /^Your save was already chosen\.$/],
  ['off', /^Your Pokémon are resting in their Poké Balls\./, s => s.isOff],
  ['on', /^Your Pokémon are back in the meadow!$/, s => !s.isOff],
  ['help', /every command\n\nYour Pokémon\n[^]*To try things out\n[^]*it previews each\ncommand/],
  ['/pokemon help', /^Pokémon Journey\n/],
  ['dex pikachu', /^#25 Pikachu · Electric/],
  ['/pokedex eevee', /^#133 Eevee · Normal/],
  ...['hop', 'cheer', 'faint', 'sleep', 'squash', 'work', 'clones', 'push', 'boulder', 'boxes', 'confused'].map(
    word => [word, `Playing ${word}.`],
  ),
  ['dusk lake', 'Showing dusk lake for 15 seconds.'],
  ['moon', /^Showing tonight's .* for 15 seconds\.$/],
]
const MOONS = {
  'full moon': 'a full moon',
  'new moon': 'a new moon',
  'crescent moon': 'a waxing crescent',
  'half moon': 'a first quarter',
  'gibbous moon': 'a waxing gibbous',
}
// The rest of /pokemon-play's words are all answered alike.
const SHOWN = PLAY.map(s => s.word).filter(
  word => !['evolve', 'wild'].includes(word) && !LINES.some(([line]) => `${line} `.startsWith(`${word} `)),
)

// These open one of the five windows.
const WINDOWS = ['dex', 'box', 'mart']

export default async function (box) {
  const { run, shot, restart } = box
  const w = person(box)
  const { now, till, says, saved, isSaved, ask, write, enter, isBoxShut, isShut, key } = w
  const known = new Set([...LINES.map(([line]) => line.split(' ')[0]), ...SHOWN, ...WINDOWS, 'restart', 'wild', ''])
  for (const { word } of [...POKEMON, ...PLAY]) assert.ok(known.has(word), `${word} is not tried`)
  await w.ready()
  for (const [line, answer, check] of LINES) {
    const said = await ask(line)
    if (typeof answer === 'string') assert.equal(said, answer, line)
    else assert.match(said, answer, `${line}: ${said}`)
    if (check) await isSaved(check)
    console.log(`${line}: ${said.split('\n')[0]}`)
    if (line === 'help') shot('commands-help')
    if (line === 'party') shot('commands-party')
    if (line === 'dex pikachu') shot('commands-dex')
    if (line === 'off') {
      key('escape')
      await isBoxShut()
      await sleep(300)
      shot('commands-off')
    }
  }
  for (const word of SHOWN) {
    const said = await ask(word)
    assert.ok([`Playing ${word}.`, `Showing ${MOONS[word] ?? word} for 15 seconds.`].includes(said), said)
  }
  console.log(`and ${SHOWN.join(', ')}`)

  // Those a screen answers: the box makes way for it, and the screen has the keys.
  const opens = async (line, ...words) => {
    await write(line)
    await enter()
    await isBoxShut()
    await says(...words)
    await till(s => s.hasKeys)
    await sleep(700)
    assert.equal(now().hasKeys, true, `${line} keeps the keys`)
  }
  for (const tab of WINDOWS) {
    await write(tab)
    await enter()
    await isBoxShut()
    shot(`commands-${tab}-window`)
    await till(s => s.desk?.tab === tab)
    await sleep(600)
    run(`pokemon.${tab}`)
    await till(s => !s.desk)
  }
  const party = saved().party.length
  await opens('restart', 'Restart your journey')
  key('escape')
  await isShut()
  assert.equal(saved().party.length, party)
  assert.match(await ask('restart no'), /^No restart is waiting/)
  assert.equal(await ask('wild pidgey'), 'A wild Pidgey wanders by.')
  await till(s => s.wild)
  // A name the box would read as a command of its own.
  // `random` can have drawn a second Pikachu.
  const who = /^Which/.test(await ask('nickname pikachu Wild')) ? 'pikachu 1' : 'pikachu'
  for (const word of ['Wild', 'Dex', 'About'])
    assert.equal(await ask(`nickname ${who} ${word}`), `"${word}" is a command word. Pick another name.`)
  const was = saved()
  await w.again(restart)
  for (const of of ['party', 'box', 'bag', 'size', 'earned', 'evolution', 'evolutionStyle', 'region'])
    assert.deepEqual(saved()[of], was[of], `${of} after a restart`)
  assert.match(await ask('party'), /^Your party:/)
}
