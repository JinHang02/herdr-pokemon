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
const ASKED =
  "Release Eevee (Lv 20, party) back to the wild? This can't be undone. release eevee 2 yes lets it go, release eevee 2 no keeps it."

test('a release asks about the one it names, and only its yes lets that one go', KIT, async ($, on) => {
  const w = await begin($, on, twins())
  const ids = () => [...w.saveNow().party, ...(w.saveNow().box ?? [])].map(m => m.id).join('')
  const ask = (line: string) => cmd($, 'pokemon', `ask-release ${line}`)
  expect(await ask('eevee 2 yes')).toBe(ASKED)
  expect(await ask('eevee 2 no')).toBe('Nothing changed: Eevee stays with you.')
  expect(await ask('eevee 2 yes')).toBe(ASKED)
  // Another one's yes asks about that one.
  expect(await ask('charmander yes')).toContain('Release Charmander (Lv 15, PC Box) back to the wild?')
  expect(await ask('eevee 2')).toBe(ASKED)
  expect(ids()).toBe('pabc')
  expect(await ask('eevee 2 YES')).toBe('Bye bye, Eevee (Lv 20, party)! It went back to the wild.')
  expect(ids()).toBe('pac')
  // Its twin has taken the name since: the old yes is not for it.
  expect(await ask('eevee yes')).toContain('Release Eevee')
  expect(ids()).toBe('pac')
})

test('the yes goes by id: a twin that has the name by then stays', KIT, async ($, on) => {
  const w = await begin($, on, twins())
  await cmd($, 'pokemon', 'ask-release eevee 2')
  // Another session changes the two around between the look and the release.
  let reads = 0
  w.net.beforeGet = key => {
    if (key !== 'save' || ++reads !== 2) return
    const {
      party: [p, a, b],
      ...rest
    } = w.saveNow()
    w.store.set('save', { ...rest, party: [p, b, a] })
  }
  expect(await cmd($, 'pokemon', 'ask-release eevee 2 yes')).toContain('Bye bye')
  expect(
    w
      .saveNow()
      .party.map(m => m.id)
      .join(''),
  ).toBe('pa')
})

test('a release that names no one, several, or the last one says so and asks nothing', KIT, async ($, on) => {
  const w = await begin($, on, twins())
  expect(await cmd($, 'pokemon', 'ask-release')).toBe('Which one? /pokemon release <name>')
  expect(await cmd($, 'pokemon', 'ask-release eevee')).toMatch(/^Which Eevee\?[^]*release eevee 2/)
  expect(await cmd($, 'pokemon', 'ask-release zzz')).toContain('No zzz in your party or PC Box.')
  await cmd($, 'pokemon', 'deposit eevee 1')
  await cmd($, 'pokemon', 'deposit eevee 1')
  expect(await cmd($, 'pokemon', 'ask-release pikachu')).toBe('Pick a new lead first.')
  expect(w.saveNow().party.length).toBe(1)
})

test('`random` takes a new lead, as the command alone does', KIT, async ($, on) => {
  const w = await begin($, on, twins())
  expect(await cmd($, 'pokemon', 'random')).toContain("It's your new lead. Pikachu (Lv 20) went into the PC Box.")
  expect(w.saveNow().party.length).toBe(3)
})
