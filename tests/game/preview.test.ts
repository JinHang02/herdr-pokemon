import { expect, test } from 'claude-code/testing'

import { LANDSCAPES } from '../../src/game/backdrop'
import { ALL_HELP, MAX_ROWS, PLAY, POKEMON, suggest } from '../../src/game/commands'
import type { Owned } from '../../src/game/commands'
import { findMembers } from '../../src/game/members'
import { emptySave, level, MAX_BOX } from '../../src/game/save'
import type { Member } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { begin, cmd, KIT, member } from './world'

const owned = (extra: Partial<Owned> = {}): Owned => ({
  party: [member('pikachu', { id: 'p', xp: 400 }), member('eevee', { id: 'e', heldItem: 'lucky-egg' })],
  box: [member('charmander', { id: 'c' })],
  bag: { 'fire-stone': 2, 'thunder-stone': 1 },
  levelOf: m => level(m.xp),
  ...extra,
})
// The rows for a draft typed up to its end, the token being its last word.
const rows = (text: string, o = owned()) => {
  const start = /\S*$/.exec(text)?.index ?? text.length
  return suggest(text, text.length, text.slice(start), start, o)
}
const texts = (text: string, o?: Owned) => rows(text, o).map(r => r.text)

test(
  '/pokemon-help lists every command and every word they take, narrow enough for a small terminal',
  KIT,
  async ($, on) => {
    await begin($, on, { ...emptySave(), party: [member('pikachu', { id: 'p' })] })
    const help = await cmd($, 'pokemon-help')
    expect(help).toBe(ALL_HELP)
    for (const s of POKEMON.filter(s => s.word && s.word !== 'off' && s.word !== 'remove'))
      expect([s.usage, help.includes(s.usage)]).toEqual([s.usage, true])
    for (const word of [...PLAY.map(s => s.word), ...LANDSCAPES])
      expect([word, help.includes(word)]).toEqual([word, true])
    for (const c of ['Your Pokémon', 'To try things out', 'dex <name>', '/pokemon-play evolve'])
      expect([c, help.includes(c)]).toEqual([c, true])
    expect(help.split('\n').filter(l => [...l].length > 60)).toEqual([])
  },
)

test('on the command itself, every word it takes, written after it', () => {
  const all = rows('/pokemon')
  // Each row shows how it's used, narrow enough for the typeahead's column, and writes the command with its word.
  expect(all.find(r => r.label === 'give <item> <name>')?.text).toBe('/pokemon give ')
  expect(all.find(r => r.label === 'party')?.text).toBe('/pokemon party')
  expect(all.map(r => r.label)).toEqual(
    expect.arrayContaining(['evolve <name> [n]', 'evolve manual, auto', 'on', 'off']),
  )
  expect(all.map(r => r.label)).not.toContain('on, off')
  expect(rows('/pokemon-play').map(r => r.text)).toContain('/pokemon-play dusk ')
  // A prefix of a command is the engine's own list.
  expect(rows('/poke')).toEqual([])
})

test('the first word previews the sub-commands it starts, and the Pokémon it could make lead', () => {
  expect(rows('/pokemon g')).toEqual([
    { text: 'give ', label: 'give <item> <name>', description: 'evolve, level up or hold' },
  ])
  expect(rows('/pokemon e').map(r => r.label)).toEqual([
    'everstone <name>',
    'evolve <name> [n]',
    'evolve manual, auto',
    'evolution <style>',
    'eevee',
  ])
  const eevee = rows('/pokemon ee').find(r => r.text === 'eevee')
  expect(eevee?.description).toBe('Eevee · Lv 20 · party · holds Lucky Egg · make it lead')
  // A species you don't have yet, once two letters say which.
  expect(rows('/pokemon bulb')).toContainEqual({ text: 'bulbasaur', description: 'catch Bulbasaur as your lead' })
  expect(rows('/pokemon add bulb')).toContainEqual({ text: 'bulbasaur', description: 'catch Bulbasaur' })
  expect(rows('/pokemon-play wild bulb')).toContainEqual({
    text: 'bulbasaur',
    description: 'a wild Bulbasaur wanders by',
  })
  expect(texts('/pokemon b')).not.toContain('bulbasaur')
})

test('give previews the Bag first, then the Mart, then the party', () => {
  const items = rows('/pokemon give ')
  expect(items.length).toBeLessThanOrEqual(MAX_ROWS)
  expect(rows('/pokemon give fi')[0]).toEqual({
    text: 'fire-stone ',
    label: 'fire-stone',
    description: 'Fire Stone ×2 in your Bag · then <name>',
  })
  expect(rows('/pokemon give wa')[0]?.description).toBe('Water Stone · none in your Bag: buy water-stone')
  // An item typed in words: the row finishes the name.
  expect(texts('/pokemon give thunder st')).toEqual(['stone '])
  expect(texts('/pokemon give fire-stone ')).toEqual(['pikachu', 'eevee'])
  expect(texts('/pokemon give thunder stone p')).toEqual(['pikachu'])
})

test('each word that names one of yours previews the right ones', () => {
  expect(texts('/pokemon deposit ')).toEqual(['pikachu', 'eevee'])
  expect(texts('/pokemon release ')).toEqual(['pikachu', 'eevee', 'charmander'])
  expect(texts('/pokemon box ')).toEqual(['charmander'])
  expect(rows('/pokemon box c')[0]?.description).toBe('Charmander · Lv 15 · PC Box')
  expect(texts('/pokemon evolve ')).toEqual(['pikachu', 'eevee', 'manual', 'auto'])
  expect(texts('/pokemon size ')).toEqual(['small', 'normal', 'auto'])
  expect(texts('/pokemon evolution g')).toEqual(['gradient'])
  expect(texts('/pokemon buy rare')).toEqual(['rare-candy '])
  // A form is written as the commands read it.
  expect(texts('/pokemon add ', owned({ party: [member('typhlosion', { form: 'hisui' })], box: [] }))).toEqual([])
  expect(texts('/pokemon take ', owned({ party: [member('typhlosion', { form: 'hisui' })], box: [] }))).toEqual([
    'typhlosion hisui',
  ])
})

test('/pokemon-play previews its scenes, then the other half of a scene', () => {
  expect(texts('/pokemon-play d')).toEqual(['day ', 'dusk ', 'dawn '])
  expect(texts('/pokemon-play dusk ')).toEqual(LANDSCAPES)
  expect(texts('/pokemon-play lake n')).toEqual(['night'])
  expect(texts('/pokemon-play evolve ')).toEqual(['rays', 'white', 'gradient'])
  expect(texts('/pokemon-play hop ')).toEqual([])
  expect(texts('/pokemon-play dusk lake ')).toEqual([])
})

test('nothing for other prompts, other commands, or a command not at the start', () => {
  expect(rows('/pokedex')).toEqual([])
  expect(rows('/pokemonx g')).toEqual([])
  expect(rows('tell me about /pokemon g')).toEqual([])
  expect(rows('give ')).toEqual([])
})

test('a full PC Box is looked through a few times for its rows, not once more for each Pokémon in it', () => {
  // Herdr ends what takes too long, and with it whatever the game was doing.
  let reads = 0
  const counted = (i: number): Member => {
    const m = member(['eevee', 'pikachu', 'ditto'][i % 3]!)
    return {
      ...m,
      id: `m${i}`,
      get species() {
        reads++
        return m.species
      },
    }
  }
  const box = Array.from({ length: MAX_BOX }, (_, i) => counted(i))
  expect(texts('/pokemon release ', owned({ party: [], box })).slice(0, 4)).toEqual([
    'eevee 1',
    'pikachu 1',
    'ditto 1',
    'eevee 2',
  ])
  expect(reads / MAX_BOX).toBeLessThan(20)
})

test('of every species and form the row says its form as the game does, and names that one when typed', () => {
  const wrong: string[] = []
  for (const [species, { forms }] of Object.entries(SPECIES)) {
    const box = ['regular', ...Object.keys(forms)].map(form => member(species, { id: form, form }))
    const labels = rows(`/pokemon release ${species}`, owned({ party: [], box })).map(r => r.label)
    // Not those that fall off the end of a long list.
    for (const label of labels) {
      const found = findMembers({ ...emptySave(), box }, label, ['box'], 'release', m => level(m.xp))
      if (/starter|gmax$/.test(label.replace(/ gmax$/, '')) || !('spot' in found)) wrong.push(label)
    }
  }
  expect(wrong).toEqual([])
})
