// Evolutions one at a time, each animation whole, and evolutions while another session changes the party.
import { expect, test } from 'claude-code/testing'

import { emptySave, xpForLevel } from '../../src/game/save'
import { begin, cmd, hourAt, KIT, LIST, member, mountBand, nodeIn, solid, until } from './world'
import type { Net, TextBand } from './world'

// The colours in a frame: every cell's foreground and background.
const colorsIn = (cells: string) => {
  const words = new Uint32Array(Uint8Array.from(atob(cells), c => c.charCodeAt(0)).buffer)
  const colors = new Set<number>()
  for (let i = 0; i < words.length; i += 3) {
    colors.add(words[i + 1] ?? 0)
    colors.add(words[i + 2] ?? 0)
  }
  return colors
}
// The band's scene as drawn afresh.
const sceneOf = async (band: TextBand) =>
  colorsIn(String((await nodeIn(band, n => n.type === 'Raster' && n.props?.key === 'scene'))?.props?.cells ?? ''))

test(
  "another session's release while a sprite downloads: one walker per Pokémon, and the evolution starts from its own picture",
  { timeoutMs: 30_000 },
  async ($, on) => {
    // The party lists as published for drawing.
    const published: string[][] = []
    const held = new Map<string, { value: unknown; version: number }>()
    on('state.get', async (_$, e) => ({ value: held.get(e.key) ?? { value: undefined, version: 0 } }))
    on('state.set', async (_$, e) => {
      const version = (held.get(e.key)?.version ?? 0) + 1
      held.set(e.key, { value: e.value, version })
      if (Array.isArray(e.value)) published.push((e.value as { key: string }[]).map(m => m.key))
      return { value: { isSet: true, version } }
    })
    const CHARMANDER = 0x010203
    const CHARMELEON = 0x070809
    let go = () => {}
    const net: Net = {
      isOnline: true,
      list: JSON.stringify(LIST),
      now: hourAt(12),
      sprites: {
        charmander: solid('1;2;3', 6),
        charmeleon: solid('7;8;9', 6),
        eevee: solid('10;11;12', 6),
        caterpie: solid('0;255;255', 6),
        pikachu: solid('4;5;6', 6),
      },
    }
    const plain = { next: [], gender: 'male' as const }
    const w = await begin(
      $,
      on,
      {
        ...emptySave(),
        evolution: 'auto',
        party: [
          member('pikachu', { id: 'm', ...plain }),
          member('charmander', { id: 'c', xp: xpForLevel(16), gender: 'male', heldItem: 'everstone' }),
          member('eevee', { id: 'e', ...plain }),
        ],
      },
      undefined,
      // Charmeleon's sprite already in the download cache: only the Caterpie's waits.
      new Map([['/home/ash/.cache/claude-code-pokemon/sprites/regular/charmeleon', solid('7;8;9', 6)]]),
      net,
    )
    await until($, () => w.saveNow().party[1]?.next !== undefined)
    const band = await mountBand($, 30, 512)
    await w.clock.advance(500)
    // Another session releases Pikachu and catches a Caterpie, whose sprite this session must still download.
    net.stall = new Promise<void>(r => (go = r))
    const s = w.saveNow()
    w.store.set('save', { ...s, party: [s.party[1], s.party[2], member('caterpie', { id: 'k', ...plain })] })
    const from = published.length
    expect(await cmd($, 'pokemon', 'take charmander')).toBe('Charmander dropped its everstone and can evolve again.')
    // The animation's first frames show the old form in colour: Charmander's, not the released Pikachu's.
    let isOwn = false
    for (let i = 0; i < 6 && !isOwn; i++) {
      await w.clock.advance(50)
      isOwn = (await sceneOf(band)).has(CHARMANDER)
    }
    expect(isOwn).toBe(true)
    for (let i = 0; i < 10; i++) await w.clock.advance(100)
    expect(w.saveNow().party[0]?.species).toBe('charmeleon')
    delete net.stall
    go()
    for (let i = 0; i < 20; i++) await w.clock.advance(100)
    expect(published.length).toBeGreaterThan(from)
    for (const list of published.slice(from)) expect(new Set(list).size).toBe(list.length)
    expect(published.at(-1)).toEqual(['c', 'e', 'k'])
    for (let i = 0; i < 10; i++) await w.clock.advance(500)
    expect((await sceneOf(band)).has(CHARMELEON)).toBe(true)
  },
)

test(
  "a stone given to a Pokémon another session just released says it's gone, and keeps the stone",
  KIT,
  async ($, on) => {
    let go = () => {}
    const net: Net = { isOnline: true, list: JSON.stringify(LIST) }
    const plain = { next: [], gender: 'male' as const }
    const w = await begin(
      $,
      on,
      {
        ...emptySave(),
        party: [member('pikachu', { id: 'p', ...plain }), member('eevee', { id: 'e', ...plain })],
        bag: { 'water-stone': 1 },
      },
      undefined,
      undefined,
      net,
    )
    // A name command loads the species list first, so it is in before the stall starts.
    await cmd($, 'pokemon', 'take eevee')
    net.stall = new Promise<void>(r => (go = r))
    const pending = cmd($, 'pokemon', 'give water stone eevee')
    for (let i = 0; i < 20; i++) await w.clock.advance(10)
    const s = w.saveNow()
    w.store.set('save', { ...s, party: s.party.filter(m => m.id !== 'e') })
    delete net.stall
    go()
    expect(await pending).toBe('Eevee is no longer in your party. Your Water Stone is still in your Bag.')
    expect(w.saveNow().party.map(m => m.id)).toEqual(['p'])
    expect(w.saveNow().bag).toEqual({ 'water-stone': 1 })
    expect(w.toasts).toEqual([])
  },
)
