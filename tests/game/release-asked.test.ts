// What the command box types for `release`: a question first, as a restart has.
import { expect, test } from 'claude-code/testing'

import { emptySave } from '../../src/game/save'
import type { Save } from '../../src/game/save'
import { begin, cmd, KIT, member } from './world'

const twins = (): Save => ({
  ...emptySave(),
  party: [member('pikachu', { id: 'p' }), member('eevee', { id: 'a' }), member('eevee', { id: 'b' })],
  box: [member('charmander', { id: 'c' })],
})
const ASKED = "Release Eevee (Lv 1, party) back to the wild? This can't be undone. /pokemon release eevee 2 yes lets it go, /pokemon release eevee 2 no keeps it."

test('a release asks about the one it names, and only its yes lets that one go', KIT, async ($, on) => {
  const w = await begin($, on, twins())
  const ids = () => [...w.saveNow().party, ...(w.saveNow().box ?? [])].map(m => m.id).join('')
  const ask = (line: string) => cmd($, 'pokemon', `ask-release ${line}`)
  expect(await ask('eevee 2 yes')).toBe(ASKED)
  expect(await ask('eevee 2 no')).toBe('Nothing changed: Eevee stays with you.')
  expect(await ask('eevee 2 yes')).toBe(ASKED)
  // Another one's yes asks about that one.
  expect(await ask('charmander yes')).toContain('Release Charmander (Lv 1, PC box) back to the wild?')
  expect(await ask('eevee 2')).toBe(ASKED)
  expect(ids()).toBe('pabc')
  expect(await ask('eevee 2 YES')).toBe('Bye bye, Eevee (Lv 1, party)! It went back to the wild.')
  expect(ids()).toBe('pac')
  // Its twin has taken the name since: the old yes is not for it.
  expect(await ask('eevee yes')).toContain('Release Eevee')
  expect(ids()).toBe('pac')
})

test('a release that names no one, several, or the last one says so and asks nothing', KIT, async ($, on) => {
  const w = await begin($, on, twins())
  expect(await cmd($, 'pokemon', 'ask-release')).toBe('Which one? /pokemon release <name>')
  expect(await cmd($, 'pokemon', 'ask-release eevee')).toMatch(/^Which Eevee\?[^]*release eevee 2/)
  expect(await cmd($, 'pokemon', 'ask-release zzz')).toContain('No zzz in your party or PC box.')
  await cmd($, 'pokemon', 'deposit eevee 1')
  await cmd($, 'pokemon', 'deposit eevee 1')
  expect(await cmd($, 'pokemon', 'ask-release pikachu')).toBe('Pick a new lead first.')
  expect(w.saveNow().party.length).toBe(1)
})

test('`random` takes a new lead, as the command alone does', KIT, async ($, on) => {
  const w = await begin($, on, twins())
  expect(await cmd($, 'pokemon', 'random')).toContain("It's your new lead. Pikachu (Lv 1) went into the PC box.")
  expect(w.saveNow().party.length).toBe(3)
})
