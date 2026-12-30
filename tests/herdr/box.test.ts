import assert from 'node:assert/strict'
import { test } from 'node:test'

import { insideBox, MAX_ROWS, outsideBox, PLAY, POKEMON, suggest } from '../../src/game/commands'
import { SPECIES } from '../../src/game/species-data'
import { fillIn, route, rowsFor } from '../../src/herdr/line'
import { member } from '../game/world'

const is = (line: string, command: string, args: string) => assert.deepEqual(route(line), { command, args }, line)

test('a line goes to the command that knows its first word, with the slash or without', () => {
  is('party', 'pokemon', 'party')
  is('  give  fire stone eevee ', 'pokemon', 'give  fire stone eevee')
  is('/pokemon party', 'pokemon', 'party')
  is('pokemon deposit eevee', 'pokemon', 'deposit eevee')
  is('/party', 'pokemon', 'party')
  is('evolve', 'pokemon', 'evolve')
  is('/pokemon-play evolve white', 'pokemon-play', 'evolve white')
  is('wild', 'pokemon-play', 'wild')
  is('moon', 'pokemon-play', 'moon')
  is('full moon lake', 'pokemon-play', 'full moon lake')
  is('dusk lake', 'pokemon-play', 'dusk lake')
  is('dex pikachu', 'pokedex', 'pikachu')
  is('dex', 'pokedex', '')
  is('/pokedex pikachu', 'pokedex', 'pikachu')
  is('help', 'pokemon-help', '')
  is('/pokemon-help', 'pokemon-help', '')
  is('/pokemon help', 'pokemon', 'help')
  is('Party', 'pokemon', 'Party')
  is('DEX Pikachu', 'pokedex', 'Pikachu')
  is('ｄｅｘ　ｅｅｖｅｅ', 'pokedex', 'eevee')
  is('／ｐｏｋｅｍｏｎ ｐａｒｔｙ', 'pokemon', 'party')
  is('pokemonx', 'pokemon', 'pokemonx')
})

test('a form that starts with a scene’s word (Dusk Lycanroc) is its Pokémon, for every species and form', () => {
  for (const [species, { forms }] of Object.entries(SPECIES))
    for (const form of Object.keys(forms)) {
      const line = `${form} ${species}`.replaceAll('-', ' ')
      // A form word that is no name of its own is still the scene’s.
      if (/^(dusk|dawn) /.test(line)) assert.equal(route(line).command, 'pokemon', line)
    }
  is('dusk lycanroc', 'pokemon', 'dusk lycanroc')
  // As the hint for one of two says it, and with what narrows a name.
  for (const line of ['dusk lycanroc 2', 'dusk shiny lycanroc', 'dusk lycanroc lv 30']) is(line, 'pokemon', line)
  is('wild dusk lycanroc', 'pokemon-play', 'wild dusk lycanroc')
  is('dusk lake', 'pokemon-play', 'dusk lake')
})

test('an empty line shows the party, and so does the command alone: only `random` takes a new lead', () => {
  for (const line of ['', ' / ', '/pokemon', 'pokemon', ' Pokemon ']) is(line, 'pokemon', 'party')
  is('random', 'pokemon', 'random')
})

test('a release is asked about first, however it is typed', () => {
  is('release eevee 2', 'pokemon', 'ask-release eevee 2')
  is('/pokemon Remove eevee yes', 'pokemon', 'ask-release eevee yes')
  is('release', 'pokemon', 'ask-release')
})

test("every word of the commands' own list reaches its command, and no Pokémon's name is taken for one", () => {
  for (const { word } of POKEMON)
    if (word) assert.equal(route(word).command, word === 'help' ? 'pokemon-help' : 'pokemon', word)
  for (const { word } of PLAY) if (word !== 'evolve') is(word, 'pokemon-play', word)
  for (const name of Object.keys(SPECIES)) assert.equal(route(name).command, 'pokemon', name)
})

const [a, b] = [member('pikachu'), member('eevee')]
const ask = async (text: string) => {
  const start = text.search(/\S*$/)
  return suggest(text, text.length, text.slice(start), start, {
    party: [a, b],
    box: [],
    bag: { 'fire-stone': 1 },
    levelOf: () => 5,
  })
}
const labels = async (line: string) => (await rowsFor(line, ask)).map(r => r.label ?? r.text)

test('what can be typed next is offered for a line as for the command it stands for', async () => {
  const first = ['party', 'evolve <name> [n]', 'bag', 'mart', 'box [name] [page]', 'add [name]', 'dex [name]', 'help']
  for (const line of ['', '/', '/pokemon', 'pokemon']) assert.deepEqual(await labels(line), first)
  assert.deepEqual(
    await labels('/pokemon '),
    first.filter(l => l !== 'dex [name]'),
  )
  assert.equal((await labels('/pokemon-play')).length, MAX_ROWS)
  assert.equal((await labels('ran'))[0], 'random')
  assert.ok((await labels('ho')).includes('hop'), 'though more than eight names start so')
  assert.deepEqual((await labels('par'))[0], 'party')
  assert.ok((await labels('wi')).includes('wild [name]'), 'though many species start so too')
  assert.deepEqual(await labels('de'), ['dex [name]', ...(await labels('/pokemon de')).slice(0, MAX_ROWS - 1)])
  assert.deepEqual(await labels('give fi'), ['fire-stone'])
  assert.deepEqual(await labels('/pokemon give fi'), ['fire-stone'])
  assert.deepEqual(await labels('pokemon give fire-stone p'), ['pikachu'])
  assert.deepEqual(await labels('dex pikac'), await labels('/pokedex pikac'))
  assert.ok((await labels('dex pikac')).length)
  assert.deepEqual(await labels('dusk la'), ['lake'])
  assert.deepEqual(await labels('zzz'), [])
})

test('a row taken takes the place of the word at the cursor, and the line then means what the row said', async () => {
  const take = async (line: string, label: string, cursor = line.length) => {
    const row = (await rowsFor(line.slice(0, cursor), ask)).find(r => (r.label ?? r.text) === label)
    assert.ok(row, `${label} is not offered for ${line}`)
    return fillIn(line, cursor, row)
  }
  assert.deepEqual(await take('par', 'party'), { text: 'party', cursor: 5 })
  assert.deepEqual(await take('give fi', 'fire-stone'), { text: 'give fire-stone ', cursor: 16 })
  assert.deepEqual(await take('/par', 'party'), { text: 'party', cursor: 5 })
  assert.deepEqual(await take('/pokemon', 'add [name]'), { text: 'add ', cursor: 4 })
  assert.deepEqual(await take('/pokemon ', 'party'), { text: '/pokemon party', cursor: 14 })
  assert.deepEqual(await take('give fi pikachu', 'fire-stone', 7), { text: 'give fire-stone  pikachu', cursor: 16 })
  // The one word both commands have: each row runs what it says.
  const { text } = await take('evo', 'evolve [style]')
  assert.equal(route(text).command, 'pokemon-play')
  assert.equal(route((await take('evo', 'evolve <name> [n]')).text).command, 'pokemon')
})

test('outside the box, a command is named by the palette entry that takes it', () => {
  for (const [said, told] of [
    ['Eevee is ready to evolve! /pokemon evolve eevee', 'Eevee is ready to evolve! Pokemon… › evolve eevee'],
    ['Make room with /pokemon release <name>.', 'Make room with Pokemon… › release <name>.'],
    ['Run /pokemon-play wild ditto or /pokedex ditto', 'Run Pokemon… › wild ditto or Pokemon… › dex ditto'],
    ['kept as /a/data/pokemon/store.json', 'kept as /a/data/pokemon/store.json'],
  ])
    assert.equal(outsideBox(said!), told)
})

test('inside the box, a command is what is typed there', () => {
  for (const [said, told] of [
    ['Which one? /pokemon release <name>', 'Which one? release <name>'],
    ['Run /pokemon-play wild ditto or /pokedex ditto', 'Run wild ditto or dex ditto'],
    // Bare, `evolve` is the real one.
    ['  /pokemon-play evolve [style]', '  /pokemon-play evolve [style]'],
    ['kept as /a/data/pokemon/store.json', 'kept as /a/data/pokemon/store.json'],
  ])
    assert.equal(insideBox(said!), told)
})
