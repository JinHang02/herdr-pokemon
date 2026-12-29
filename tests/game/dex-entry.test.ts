import { expect, test } from 'claude-code/testing'

import { ALL_HELP, suggest } from '../../src/game/commands'
import type { Owned } from '../../src/game/commands'
import type { EvoStep } from '../../src/game/desk'
import { familyOf } from '../../src/game/desk-read'
import { formatDexEntry } from '../../src/game/dex-entry'
import { RARITIES, rarityOf } from '../../src/game/rarity'
import { emptySave, formatDex, level, xpForLevel } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { deskFor } from '../desk-sample'
import { LIST as ALL } from './fixtures/evolutions'
import type { Save } from '../../src/game/save'
import { begin, cmd, KIT, member } from './world'

// Two Eevee (the lead and one in the PC box), a Pikachu, and a Pokédex that has caught Eevee.
const saved = (): Save => ({
  ...emptySave(),
  party: [member('eevee', { xp: xpForLevel(32) }), member('pikachu')],
  box: [member('eevee', { xp: xpForLevel(23) })],
  dex: { eevee: { seen: 2, shiny: 0, first: 0, caught: 1 }, pikachu: { seen: 1, shiny: 0, first: 0 } },
})

// A command's answer for a terminal `columns` wide.
const sized = async ($: Parameters<typeof cmd>[0], args: string, columns: number) =>
  (await $.command.run({ command: 'pokedex', args, presentation: { columns } } as never)).text ?? ''

test('/pokedex <name>: its number, types, Pokédex counts, evolutions, forms and yours', KIT, async ($, on) => {
  await begin($, on, saved())
  expect(await cmd($, 'pokedex', 'eevee')).toBe(
    [
      '#3 Eevee · Normal · rare · caught ✓ (2 seen, 1 caught, 0 shiny)',
      'Evolves into: Vaporeon (Water Stone) · Jolteon (Thunder Stone) · Flareon (Fire Stone) · Espeon (friendship, by day) · Umbreon (friendship, at night) · Leafeon (Leaf Stone) · Glaceon (Ice Stone) · Sylveon (Lv 30)',
      'Forms: none',
      'You have: Eevee Lv 32 (lead) · Eevee Lv 23 (PC Box #1)',
    ].join('\n'),
  )
  // Seen, not caught; what it evolves from; a final stage.
  expect(await cmd($, 'pokedex', 'raichu')).toBe(
    [
      '#2 Raichu · Electric · uncommon · not seen yet',
      'Evolves from: Pikachu (Thunder Stone)',
      'Evolves into: none',
      'Forms: none',
      'You have: none',
    ].join('\n'),
  )
  const pikachu = await cmd($, 'pokedex', 'PIKACHU')
  expect(pikachu).toContain('#1 Pikachu · Electric · common · not caught yet (1 seen, 0 caught, 0 shiny)')
  expect(pikachu).toContain('Evolves into: Raichu (Thunder Stone) · Raichu (Alola) (Thunder Stone)')
  expect(pikachu).toContain('You have: Pikachu Lv 20 (party)')
  // An unseen legendary that doesn't evolve.
  const mewtwo = await cmd($, 'pokedex', 'mewtwo')
  expect(mewtwo).toContain('#32 Mewtwo · Psychic · legendary · not seen yet')
  expect(mewtwo).toContain('Evolves into: none\n')
})

// The entry of any species and form there is, for one who has none.
const entry = (species: string, form = 'regular') =>
  formatDexEntry({
    pick: { dex: ALL.findIndex(s => s.name === species), species, form },
    list: ALL,
    save: emptySave(),
    levelOf: () => 1,
  })
const line = (label: string, species: string, form?: string) =>
  new RegExp(`^${label}: (.*)$`, 'm').exec(entry(species, form))?.[1]

test("/pokedex <name> says the word of the window's badge, for every species and form", KIT, () => {
  const wrong = Object.entries(SPECIES).flatMap(([name, { forms }]) =>
    ['regular', ...Object.keys(forms)].filter(
      form => !entry(name, form).includes(` · ${RARITIES[rarityOf(name)!].name.toLowerCase()} · not seen yet`),
    ),
  )
  expect(wrong).toEqual([])
})

test(
  "/pokedex <name> says what the Pokédex window's page says: what evolves into what, how, and which gender",
  KIT,
  () => {
    const names = Object.keys(SPECIES)
    const dex = Object.fromEntries(names.map(name => [name, { seen: 1, shiny: 0, first: 0 }]))
    const desk = deskFor({ ...emptySave(), dex })
    // The two say it in their own small words, and the page also which region a form is of.
    const bare = (text: string) =>
      text.replace(/ after Pokémon… › region \w+|,|\b(?:an?|at|with) |\bonly (?=under)/g, '').replace(/ +/g, ' ')
    const told = (step: EvoStep, by = step) => `${step.name} (${by.ways.map(w => bare(w.text)).join(' or ')})`
    // A form that evolves as the plain one does has no line on the page: there only the species count.
    const plain = (text: string) => text.replace(/ \([^()]*\)(?= \()/g, '')
    const wrong: unknown[] = []
    names.forEach((name, i) => {
      const steps: [EvoStep | undefined, EvoStep][] = []
      const walk = (step: EvoStep, from?: EvoStep) => {
        steps.push([from, step])
        step.next.forEach(to => walk(to, step))
      }
      familyOf(desk, i + 1).forEach(step => walk(step))
      for (const form of ['regular', ...Object.keys(SPECIES[name]!.forms)]) {
        const isDrawn = steps.some(([, it]) => it.number === i + 1 && it.form === form)
        const isIt = (it?: EvoStep) => it?.number === i + 1 && it.form === (isDrawn ? form : 'regular')
        const all = (texts: string[]) => [...new Set(isDrawn ? texts : texts.map(plain))].sort()
        const typed = (label: string) =>
          all(
            (line(label, name, form) ?? 'none')
              .split(' · ')
              .filter(text => text !== 'none')
              .map(bare),
          )
        const page = {
          from: all(steps.flatMap(([from, it]) => (from && isIt(it) ? [told(from, it)] : []))),
          into: all(steps.flatMap(([from, it]) => (isIt(from) ? [told(it)] : []))),
        }
        const says = { from: typed('Evolves from'), into: typed('Evolves into') }
        if (JSON.stringify(says) !== JSON.stringify(page)) wrong.push([name, form, says, page])
      }
    })
    // Eternal Floette never evolves; its page draws the plain one's family.
    expect(wrong).toEqual([
      [
        'floette',
        'eternal',
        { from: ['Flabébé (Lv 19)'], into: [] },
        { from: ['Flabébé (Lv 19)'], into: ['Florges (Shiny Stone)'] },
      ],
    ])
  },
)

test('/pokedex names the form it evolves from, and the way that leads to this form', () => {
  const from = (species: string, form?: string) => line('Evolves from', species, form)
  expect(from('sandslash', 'alola')).toBe('Sandshrew (Alola) (Ice Stone)')
  expect(from('sandslash')).toBe('Sandshrew (Lv 22)')
  expect(from('raticate', 'alola')).toBe('Rattata (Alola) (Lv 20, at night)')
  expect(from('slowking', 'galar')).toBe('Slowpoke (Galar) (Galarica Wreath)')
  expect(from('perrserker')).toBe('Meowth (Galar) (Lv 28)')
  expect(from('basculegion')).toBe('Basculin (White-Striped) (Lv 30)')
  expect(from('lycanroc', 'dusk')).toBe('Rockruff (Lv 25, at dusk)')
  expect(from('raichu', 'alola')).toBe('Pikachu (Thunder Stone)')
  expect(from('wormadam', 'sandy')).toBe('Burmy (Sandy) (Lv 20, female only)')
  expect(from('wormadam')).toBe('Burmy (Lv 20, female only)')
  // One nothing evolves into: as the plain one does.
  expect(from('charizard', 'mega-x')).toBe('Charmeleon (Lv 36)')
})

test('/pokedex reads names as /pokemon does: misspelt, a form, shiny', KIT, async ($, on) => {
  await begin($, on, saved())
  expect(await cmd($, 'pokedex', 'pikachuu')).toBe('Did you mean Pikachu? Run /pokedex pikachu')
  expect(await cmd($, 'pokedex', 'xyzzyq')).toBe('No Pokémon called "xyzzyq".')
  // A form shows its own types, and the species' forms.
  const rattata = await cmd($, 'pokedex', 'alolan rattata')
  expect(rattata).toMatch(/^#31 Rattata \(Alola\) · Dark\/Normal · common · not seen yet\n/)
  expect(rattata).toContain('Forms: Alola')
  expect(await cmd($, 'pokedex', 'mr mime galarian')).toMatch(/^#5 Mr\. Mime \(Galar\) · Ice\/Psychic · /)
  expect(await cmd($, 'pokedex', 'shiny eevee')).toMatch(/^#3 Eevee · /)
  // Full-width letters, as from a Japanese keyboard.
  expect(await cmd($, 'pokedex', 'ｅｅｖｅｅ')).toMatch(/^#3 Eevee · /)
})

test('/pokedex <name> asks PokeAPI nothing: all it tells is there without a connection', KIT, async ($, on) => {
  const w = await begin($, on, saved())
  // The list of species is there; nothing of Charmander was ever downloaded.
  await cmd($, 'pokedex')
  w.net.isOnline = false
  const asked = w.fetched.length
  expect(await cmd($, 'pokedex', 'charmander')).toBe(
    [
      '#7 Charmander · Fire · rare · not seen yet',
      'Evolves into: Charmeleon (Lv 16)',
      'Forms: none',
      'You have: none',
    ].join('\n'),
  )
  expect(w.fetched.slice(asked)).toEqual([])
})

test('/pokedex <name> names six of yours, counts the rest, and fits a narrow terminal', KIT, async ($, on) => {
  await begin($, on, {
    ...saved(),
    box: Array.from({ length: 8 }, (_, i) => member('eevee', { xp: xpForLevel(i + 22) })),
  })
  const wide = await cmd($, 'pokedex', 'eevee')
  expect(wide).toContain(
    'You have: Eevee Lv 32 (lead) · Eevee Lv 22 (PC Box #1) · Eevee Lv 23 (PC Box #2) · Eevee Lv 24 (PC Box #3) · ' +
      'Eevee Lv 25 (PC Box #4) · Eevee Lv 26 (PC Box #5) · … and 3 more',
  )
  for (const columns of [40, 60, 80]) {
    const text = await sized($, 'eevee', columns)
    // Claude Code indents a reply 5 columns.
    expect([columns, text.split('\n').filter(l => [...l].length > columns - 5)]).toEqual([columns, []])
    // No line Markdown would read as a heading or a numbered list.
    expect(text.split('\n').filter(l => /^\s*(#+ |\d+\. )/.test(l))).toEqual([])
    expect(text).toContain('… and 3 more')
    expect(text).toContain('Umbreon (friendship, at night)')
  }
  expect((await sized($, 'eevee', 40)).split('\n').slice(0, 5)).toEqual([
    '#3 Eevee · Normal · rare',
    'caught ✓ (2 seen, 1 caught, 0',
    'shiny)',
    'Evolves into:',
    '  Vaporeon (Water Stone)',
  ])
})

test('bare /pokedex keeps the whole Pokédex and the party', KIT, async ($, on) => {
  const w = await begin($, on, saved())
  const all = await cmd($, 'pokedex')
  const [dex, party] = all.split('\n\n')
  expect(dex).toBe(formatDex(w.saveNow()))
  expect(party).toMatch(/^Your party:\n {2}Lead {2}Eevee {4}Lv 32 /)
  expect(await cmd($, 'pokedex', '   ')).toBe(all)
  expect(await cmd($, 'pokedex', 'shiny')).toBe(all)
})

const owned = (dex: Save['dex'] = {}): Owned => ({
  party: [member('pikachu')],
  bag: {},
  dex,
  levelOf: m => level(m.xp),
})
const rows = (text: string, o = owned()) => {
  const start = /\S*$/.exec(text)?.index ?? text.length
  return suggest(text, text.length, text.slice(start), start, o)
}

test('/pokedex previews species names from two letters, with what your Pokédex has', () => {
  expect(rows('/pokedex c')).toEqual([])
  expect(rows('/pokedex')).toEqual([])
  expect(rows('/pokedex ch', owned({ charmander: { seen: 3, shiny: 0, first: 0, caught: 1 } })).slice(0, 3)).toEqual([
    { text: 'charmander', description: '#4 Charmander · Fire · caught ✓' },
    { text: 'charmeleon', description: '#5 Charmeleon · Fire · not seen yet' },
    { text: 'charizard', description: '#6 Charizard · Fire/Flying · not seen yet' },
  ])
  // Yours too: a Pokédex entry is for any species.
  expect(rows('/pokedex pika', owned({ pikachu: { seen: 1, shiny: 0, first: 0 } }))).toEqual([
    { text: 'pikachu', description: '#25 Pikachu · Electric · seen' },
  ])
  // A name in several words: the row writes the rest of it.
  expect(rows('/pokedex tapu k')).toEqual([
    { text: 'koko', label: 'tapu-koko', description: '#785 Tapu Koko · Electric/Fairy · not seen yet' },
  ])
  expect(rows('/pokedex mr').map(r => r.text)).toEqual(['mr mime', 'mr rime'])
  expect(rows('/pokemon-play wild ch').length).toBeGreaterThan(0)
})

test("/pokedex's help says it takes a name", () => {
  expect(ALL_HELP).toContain('dex <name>')
})
