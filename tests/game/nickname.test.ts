// A nickname: its rules, where it shows, and how commands find it.
import { expect, test } from 'claude-code/testing'

import { rename } from '../../src/game/desk-do'
import { isNicknamed } from '../../src/game/members'
import { nicknameError } from '../../src/game/nickname'
import { setNickname, swapMember } from '../../src/game/register'
import { emptySave, loadSave, xpForLevel } from '../../src/game/save'
import type { Save } from '../../src/game/save'
import { begin, cmd, engineOver, KIT, member, until } from './world'

test('with the species list not loaded, a nickname is given all the same, but never a species', KIT, async () => {
  const store = new Map<string, unknown>([['save', { ...emptySave(), party: [member('pikachu', { id: 'x' })] }]])
  expect(await setNickname(engineOver(store), 'x', 'Mewtwo')).toBe('"Mewtwo" is a species name.')
  expect(await setNickname(engineOver(store), 'x', 'Bolt')).toBe('Pikachu is now called Bolt.')
})

test(
  'a nickname shows in /pokemon party as Sparky (Pikachu) and survives evolving, deposit and swap',
  KIT,
  async ($, on) => {
    const sparky = member('charmander', { nickname: 'Sparky', xp: xpForLevel(16) })
    const boxed = member('mew')
    const w = await begin($, on, {
      ...emptySave(),
      evolution: 'manual',
      party: [member('pikachu'), sparky],
      box: [boxed],
    } as Save)
    expect(await cmd($, 'pokemon', 'party')).toContain('Sparky (Charmander)')
    expect(await cmd($, 'pokemon', 'evolve sparky')).toBe('Sparky evolved into Charmeleon!')
    expect(await cmd($, 'pokemon', 'party')).toContain('Sparky (Charmeleon)')
    expect(await cmd($, 'pokemon', 'deposit sparky')).toBe('Sparky (Lv 16) went into the PC Box.')
    expect(await cmd($, 'pokemon', 'box')).toContain('Sparky (Charmeleon)')
    expect(await swapMember(engineOver(w.store), w.saveNow().party[0]?.id ?? '', sparky.id)).toContain('Sparky joined')
    expect(w.saveNow().party[0]?.nickname).toBe('Sparky')
  },
)

test('/pokemon sparky leads the nicknamed one, and its species name still finds it', KIT, async ($, on) => {
  const [a, sparky] = [member('eevee'), member('pikachu', { nickname: 'Sparky' })]
  const w = await begin($, on, { ...emptySave(), party: [a, sparky] } as Save)
  await cmd($, 'pokemon', 'sparky')
  expect(w.saveNow().party[0]?.id).toBe(sparky.id)
  await cmd($, 'pokemon', 'eevee')
  await cmd($, 'pokemon', 'pikachu')
  expect(w.saveNow().party.map(m => m.id)).toEqual([sparky.id, a.id])
})

test('a save keeps each nickname the game takes, and drops any other but not its Pokémon', () => {
  const one = member('eevee')
  const ascii = Array.from({ length: 128 }, (_, i) => String.fromCharCode(i))
  const names = [
    'Twelveletter',
    'Thirteenchars',
    '.',
    '42',
    'É',
    ...ascii.flatMap(c => [c, `Zz${c}`]),
    "Mr.O'Neil2",
    'Mr-Mime2',
  ]
  for (const nickname of names) {
    const { party } = loadSave({ party: [{ ...one, nickname }] })
    // An older save may have a hyphen, which the game took once.
    const error = nicknameError(emptySave(), one, nickname.replaceAll('-', '.'), [])
    expect(party.map(m => m.nickname)).toEqual([error ? undefined : nickname])
  }
  expect(loadSave({ party: [{ ...one, nickname: ['Bo'] }] }).party[0]?.nickname).toBeUndefined()
  // Taken as a word since: still a nickname.
  expect(loadSave({ party: [{ ...one, nickname: 'dex' }] }).party[0]?.nickname).toBe('dex')
})

test('/pokemon nickname sets, refuses with a reason, and clears', KIT, async ($, on) => {
  const [a, b] = [member('eevee'), member('pikachu', { nickname: 'Taken' })]
  const w = await begin($, on, { ...emptySave(), party: [a, b] } as Save)
  const nick = (args: string) => cmd($, 'pokemon', `nickname ${args}`)
  expect(await nick('eevee Abcdefghijklm')).toBe('A nickname is at most 12 characters.')
  expect(nicknameError(w.saveNow(), a, 'a b', [])).toContain('one word')
  expect(await nick('eevee pikachu')).toBe('"pikachu" is a species name.')
  expect(await nick('eevee box')).toBe('"box" is a command word. Pick another name.')
  // A command leaves out the dot and the ' of a name.
  for (const word of [
    'Wild',
    'dex',
    'about',
    'Full',
    'Auto',
    'MANUAL',
    'Yes',
    'no',
    'Into',
    'to',
    'Shiny.',
    "'shiny",
    'Lv.5.',
  ])
    expect(await nick(`eevee ${word}`)).toBe(`"${word}" is a command word. Pick another name.`)
  expect(await nick('eevee id')).toBe('"id" is a command word. Pick another name.')
  expect(await nick('eevee TAKEN')).toBe('Another of your Pokémon is already called TAKEN.')
  expect(w.saveNow().party[0]?.nickname).toBeUndefined()
  expect(await nick('eevee Bolt')).toBe('Eevee is now called Bolt.')
  expect(w.saveNow().party[0]?.nickname).toBe('Bolt')
  // A last word that names no one by itself is a name, refused, never a clear.
  expect(await nick('bolt .')).toBe('A nickname needs a letter.')
  expect(await nick('bolt')).toBe('Eevee has no nickname now.')
  expect(w.saveNow().party[0]?.nickname).toBeUndefined()
})

test(
  '/pokemon nickname on a shiny one with shiny last refuses the word, and keeps the nickname',
  KIT,
  async ($, on) => {
    const w = await begin($, on, {
      ...emptySave(),
      party: [member('eevee', { isShiny: true, nickname: 'Bolt' })],
    } as Save)
    expect(await cmd($, 'pokemon', 'nickname bolt shiny')).toBe('"shiny" is a command word. Pick another name.')
    expect(w.saveNow().party[0]?.nickname).toBe('Bolt')
  },
)

test('a nickname is one lookup word, so a command reads it back as that one', KIT, async ($, on) => {
  const a = member('eevee')
  const w = await begin($, on, { ...emptySave(), party: [a] } as Save)
  for (const bad of ['Id-Card', 'Shiny-Bolt', 'Eevee-2', '-'])
    expect(nicknameError(w.saveNow(), a, bad, ['eevee'])).toBe(
      "A nickname is one word: letters and digits (A-Z, 0-9), with ' or . if you like.",
    )
})

test('an old save with no nicknames loads and reads unchanged', KIT, async ($, on) => {
  const w = await begin($, on, { ...emptySave(), party: [member('pikachu')] } as Save)
  expect(await cmd($, 'pokemon', 'party')).toContain('Pikachu')
  expect(await cmd($, 'pokemon', 'party')).not.toContain('(Pikachu)')
  expect(w.saveNow().party[0]).not.toHaveProperty('nickname')
})

test('a nickname needs a letter, and cannot spell another name once punctuation is dropped', KIT, async ($, on) => {
  const [a, b] = [member('eevee'), member('pikachu')]
  const w = await begin($, on, { ...emptySave(), party: [a, b] } as Save)
  const nick = (who: string, name: string) => cmd($, 'pokemon', `nickname ${who} ${name}`)
  for (const bad of ['.', "'", '2', 'Protector'])
    expect(nicknameError(w.saveNow(), a, bad, ['eevee'])).toMatch(/needs a letter|item name/)
  expect(await nick('eevee', 'A.B')).toBe('Eevee is now called A.B.')
  expect(await nick('pikachu', 'AB')).toBe('Another of your Pokémon is already called AB.')
  expect(isNicknamed({ ...a, nickname: '.' }, [])).toBe(false)
})

test('one that was called Auto before that was refused can still be evolved and renamed', KIT, async ($, on) => {
  const party = [member('charmander', { id: 'c', nickname: 'Auto', xp: xpForLevel(16) }), member('pikachu')]
  const w = await begin($, on, { ...emptySave(), party } as Save)
  expect(w.saveNow().party[0]?.nickname).toBe('Auto')
  await cmd($, 'pokemon', 'evolve id c')
  await until($, () => w.saveNow().party[0]?.species === 'charmeleon')
  expect(w.saveNow().evolution).not.toBe('auto')
  expect(await cmd($, 'pokemon', 'nickname auto Bolt')).toContain('is now called Bolt.')
})

// What a keyboard, an emoji picker or a paste brings; and what it is as a name, if it is one.
const REFUSED = [
  ...['😀', 'Bo😀', '❤️', '👨‍👩‍👧', '🇸🇬', '5️⃣', 'مرحبا', 'שלום', '\u202eBolt', 'Bólt', 'Bo\u0301lt', 'Zo\u0308e\u0300'],
  ...['皮卡丘', 'ピカ', 'Bo\u200blt', '\u200b', 'B\u200dolt', 'Bo\tlt', 'Bo\nlt', 'Bo lt', ' ', '   ', '\t', '\u3000'],
  ...['WWWWWWWWWWWWW', '😀😀😀😀😀😀😀', 'O’Neil', 'Bo-lt', '⁂'],
]
const TYPED: [string, string?][] = [
  ...REFUSED.map((typed): [string] => [typed]),
  ['WWWWWWWWWWWW', 'WWWWWWWWWWWW'],
  ['Ｂｏｌｔ２', 'Bolt2'],
  [' Bolt ', 'Bolt'],
  ['Bolt\n', 'Bolt'],
  ["O'Neil", "O'Neil"],
]

test('whatever is typed or pasted is either kept as it was told, also after a restart, or refused with why', () => {
  const m = member('eevee', { id: 'e', nickname: 'Old' })
  const save = { ...emptySave(), party: [m] }
  for (const [typed, name] of TYPED) {
    const { save: after, text } = rename(save, 'e', typed)
    const kept = loadSave(JSON.parse(JSON.stringify(after))).party[0]!.nickname
    expect([typed, kept]).toEqual([typed, name ?? 'Old'])
    if (name) expect(text).toBe(`Eevee is now called ${name}.`)
    else expect(text).toMatch(/^A nickname is (one word: letters and digits \(A-Z, 0-9\)|at most 12)/)
  }
})

test('and so does the command: it never clears or cuts one by the way', KIT, async ($, on) => {
  const w = await begin($, on, {
    ...emptySave(),
    party: [member('eevee', { nickname: 'Old' }), member('pikachu')],
  } as Save)
  for (const who of ['old', 'eevee'])
    for (const [typed, name] of TYPED) {
      if (name || !typed.trim()) continue
      const said = await cmd($, 'pokemon', `nickname ${who} ${typed}`)
      expect([typed, w.saveNow().party[0]?.nickname]).toEqual([typed, 'Old'])
      expect(said).toMatch(/^A nickname is /)
    }
})
