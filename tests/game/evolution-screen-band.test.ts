// Evolutions on their own screen over the band: when it shows, what it shows, and what waits for it.
import { expect, test } from 'claude-code/testing'

import type { Act } from '../../src/game/desk'
import { BOX, SCREEN_MS, TEXT_COLUMN } from '../../src/game/evolution-screen'
import { FERRY_MS } from '../../src/game/ferry-screen'
import { emptySave, xpForLevel } from '../../src/game/save'
import type { Save } from '../../src/game/save'
import { begin, cmd, commit, decode, findNode, hourAt, LIST, lv, member, mount, mountBand, solid, until } from './world'
import type { Net, TextBand } from './world'

// Ten seconds and more of frames, each drawn afresh: slow on a busy machine.
const SLOW = { timeoutMs: 60_000 }
const COLUMNS = 80
const DEFAULT = 0x01000000
const EEVEE = 0x010203
const VAPOREON = 0x070809
const CHARMANDER = EEVEE
const CHARMELEON = VAPOREON
const CATERPIE = 0x00ffff
const RAYS = [0x0d0e1c, 0x161834, 0x1d2047, 0x2a2e5a, 0xffffff, 0x9fb3ff]
const OFF_WHITE = 0xf8f8f0
const GRADIENT_TOP = 0x4e78d6

const net = (size = 6, extra: Partial<Net> = {}): Net => ({
  isOnline: true,
  list: JSON.stringify(LIST),
  now: hourAt(12),
  sprites: {
    eevee: solid('1;2;3', size),
    vaporeon: solid('7;8;9', size),
    espeon: solid('7;8;9', size),
    umbreon: solid('7;8;9', size),
    charmander: solid('1;2;3', size),
    charmeleon: solid('7;8;9', size),
    charizard: solid('7;8;9', size),
    caterpie: solid('0;255;255', 4),
  },
  ...extra,
})
const withEevee = (extra: Partial<Save> = {}): Save => ({
  ...emptySave(),
  party: [member('eevee', { id: 'e', gender: 'male' })],
  bag: { 'water-stone': 2 },
  ...extra,
})

// The band as drawn afresh: its one picture, what kind of band it is, and the screen's message if it is one.
type Look = {
  kind: 'screen' | 'band' | 'mart' | 'none'
  words: number[]
  rows: number
  text: string
  colors: Set<number>
  hasShop: boolean
}
async function look(band: TextBand): Promise<Look> {
  await band.redraw()
  const tree = await band.drawn()
  const hasShop = Boolean(findNode(tree, n => n.type === 'Client' && n.props?.key === 'shop'))
  const isMart = Boolean(findNode(tree, n => n.type === 'Client' && n.props?.key === 'mart'))
  const raster = findNode(tree, n => n.type === 'Raster' && n.props?.key === 'scene')
  const none = { words: [], rows: 0, text: '', colors: new Set<number>(), hasShop }
  if (isMart) return { kind: 'mart', ...none }
  if (!raster) return { kind: 'none', ...none }
  return { ...parse(String(raster.props?.cells ?? '')), hasShop }
}
// A picture of the band's cells, as drawn or as blitted.
function parse(cells: string): Omit<Look, 'hasShop'> {
  const words = decode(cells)
  const rows = words.length / 3 / COLUMNS
  const colors = new Set<number>()
  for (let i = 0; i < words.length; i += 3) colors.add(words[i + 1] ?? 0).add(words[i + 2] ?? 0)
  const cell = (x: number, y: number) => words.slice((y * COLUMNS + x) * 3, (y * COLUMNS + x) * 3 + 3)
  // The text box's middle row: the margin, then the box's fill, under the message.
  const isScreen = rows >= 3 && cell(0, rows - 2)[2] === BOX.margin && cell(TEXT_COLUMN - 1, rows - 2)[2] === BOX.fill
  const text = isScreen
    ? String.fromCodePoint(...Array.from({ length: COLUMNS }, (_, x) => cell(x, rows - 2)[0] ?? 0x20)).trim()
    : ''
  return { kind: isScreen ? 'screen' : 'band', words, rows, text, colors }
}
const evolvedToasts = (toasts: string[]) => toasts.filter(t => t.includes(' evolved into '))
const mountText = ($: Parameters<typeof mountBand>[0], maxRows = 30) => mountBand($, maxRows, COLUMNS)
type Clock = { advance: (ms: number) => Promise<void> }
// What the band shows every `step` ms for `ms`.
async function watch(clock: Clock, band: TextBand, ms: number, step = 100): Promise<Look[]> {
  const seen: Look[] = []
  for (let t = 0; t < ms; t += step) {
    await clock.advance(step)
    seen.push(await look(band))
  }
  return seen
}
// Where each screen starts in what was watched: after a band, or after another screen's last words.
const starts = (seen: Look[]) =>
  seen.flatMap((l, i) => {
    const was = seen[i - 1]
    const isNew = !was || was.kind !== 'screen' || (was.text.startsWith('Congratulations') && !l.text.startsWith('C'))
    return l.kind === 'screen' && isNew ? [i] : []
  })
// The walker's leftmost column in a band frame.
const leftOf = (l: Look, color: number) => {
  for (let x = 0; x < COLUMNS; x++)
    for (let y = 0; y < l.rows; y++) {
      const i = (y * COLUMNS + x) * 3
      if (l.words[i + 1] === color || l.words[i + 2] === color) return x
    }
  return -1
}

// Until Eevee is drawn. The band's timer counts only once the party is, and its sprite arrives in real time: on a busy
// machine, after the fake clock has moved on, so a visitor due "in ten minutes" would come later.
async function untilDrawn($: never, band: TextBand) {
  for (let i = 0; i < 50 && !(await look(band)).colors.has(EEVEE); i++) await cmd($, 'pokemon', 'party')
  expect((await look(band)).colors.has(EEVEE)).toBe(true)
}

async function stoneWorld($: never, on: never, saved = withEevee(), size = 6, extra: Partial<Net> = {}) {
  const w = await begin($, on, saved, undefined, undefined, net(size, extra))
  await until($, () => w.saveNow().party.every(m => m.next !== undefined))
  return w
}

test(
  'a stone evolution replaces the band with its screen for the whole sequence, then the new form walks on',
  SLOW,
  async ($, on) => {
    const w = await stoneWorld($ as never, on as never)
    const band = await mountText($)
    await w.clock.advance(500)
    expect((await look(band)).kind).toBe('band')
    // Saved before the screen plays; what it became is told only once the screen has shown it.
    expect(await cmd($, 'pokemon', 'give water stone eevee')).toBe('What? Eevee is evolving!')
    expect(w.saveNow().party[0]?.species).toBe('vaporeon')
    expect(evolvedToasts(w.toasts)).toEqual([])
    const told: boolean[] = []
    const seen: Look[] = []
    for (let t = 0; t < SCREEN_MS + 1500; t += 100) {
      await w.clock.advance(100)
      seen.push(await look(band))
      told.push(evolvedToasts(w.toasts).length > 0)
    }
    const last = seen.map(l => l.kind).lastIndexOf('screen')
    expect(told.slice(0, last).some(Boolean)).toBe(false)
    expect(evolvedToasts(w.toasts)).toEqual(['Eevee evolved into Vaporeon!'])
    const screens = seen.filter(l => l.kind === 'screen')
    // About ten seconds of screen, one of them, from the first frame on.
    expect(seen[0]?.kind).toBe('screen')
    expect(starts(seen)).toEqual([0])
    expect(screens.length).toBeGreaterThanOrEqual(SCREEN_MS / 100 - 4)
    expect(screens.length).toBeLessThanOrEqual(SCREEN_MS / 100 + 4)
    // The screen's own colours, none of the meadow's: the rays stage, the box, and Eevee.
    const intro = seen[14]!
    const allowed = new Set([...RAYS, BOX.fill, BOX.border, BOX.margin, BOX.text, EEVEE, DEFAULT])
    expect([...intro.colors].filter(c => !allowed.has(c))).toEqual([])
    expect(intro.text).toBe('What? EEVEE is evolving!')
    expect(seen.some(l => l.text === 'Congratulations! Your EEVEE evolved into VAPOREON!')).toBe(true)
    const after = seen[seen.length - 1]!
    expect(after.kind).toBe('band')
    expect(after.hasShop).toBe(true)
    expect(after.colors.has(VAPOREON)).toBe(true)
    expect(after.colors.has(EEVEE)).toBe(false)
    // And it walks.
    const places = new Set<number>()
    for (let i = 0; i < 60 && places.size < 2; i++) {
      await w.clock.advance(500)
      places.add(leftOf(await look(band), VAPOREON))
    }
    expect(places.size).toBeGreaterThan(1)
  },
)

test('one with a nickname evolves under it', SLOW, async ($, on) => {
  const party = [member('eevee', { id: 'e', gender: 'male', nickname: 'Mochi' })]
  const w = await stoneWorld($ as never, on as never, withEevee({ party }))
  const band = await mountText($)
  await cmd($, 'pokemon', 'give water stone eevee')
  await w.clock.advance(1500)
  expect((await look(band)).text).toBe('What? MOCHI is evolving!')
})

test('the white style shows the off-white stage', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  const band = await mountText($)
  await cmd($, 'pokemon', 'evolution white')
  await cmd($, 'pokemon', 'give water stone eevee')
  await w.clock.advance(800)
  const l = await look(band)
  expect(l.kind).toBe('screen')
  expect(l.colors.has(OFF_WHITE)).toBe(true)
  expect(RAYS.slice(0, 4).some(c => l.colors.has(c))).toBe(false)
})

test('/pokemon-play evolve gradient previews that style once, saving nothing', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  const band = await mountText($)
  await w.clock.advance(500)
  const before = JSON.stringify(w.saveNow())
  // The lead doesn't change on the screen: the reply says what plays, nothing about changing back.
  expect(await cmd($, 'pokemon-play', 'evolve gradient')).toMatch(
    /^Previewing Eevee evolving into \w+ in the gradient style\.$/,
  )
  await w.clock.advance(800)
  const l = await look(band)
  expect(l.kind).toBe('screen')
  expect(l.colors.has(GRADIENT_TOP)).toBe(true)
  await watch(w.clock, band, SCREEN_MS, 500)
  const after = await look(band)
  expect(after.kind).toBe('band')
  expect(after.colors.has(EEVEE)).toBe(true)
  expect(JSON.stringify(w.saveNow())).toBe(before)
  // The next preview is in the saved style again.
  expect(await cmd($, 'pokemon-play', 'evolve')).toMatch(/ in the rays style\.$/)
  await w.clock.advance(800)
  const next = await look(band)
  expect(next.kind).toBe('screen')
  expect(next.colors.has(GRADIENT_TOP)).toBe(false)
  expect(next.colors.has(0x0d0e1c)).toBe(true)
})

test(
  'a stone given while a screen plays, its sprite still to come, says it shows after that one',
  SLOW,
  async ($, on) => {
    let isHeld = false
    let release = () => {}
    const held = new Promise<void>(resolve => (release = resolve))
    const saved = withEevee({ party: [member('charmander', { gender: 'male' }), member('eevee', { gender: 'male' })] })
    const w = await stoneWorld($ as never, on as never, saved, 6, {
      artStall: file => (isHeld && file === 'vaporeon' ? held : undefined),
    })
    const band = await mountText($)
    await w.clock.advance(500)
    await cmd($, 'pokemon-play', 'evolve')
    await w.clock.advance(500)
    expect((await look(band)).kind).toBe('screen')
    isHeld = true
    const answer = cmd($, 'pokemon', 'give water stone eevee')
    let said = ''
    void answer.then(text => (said = text))
    for (let i = 0; i < 40 && !said; i++) await w.clock.advance(100)
    expect(said).toBe('Giving the Water Stone to Eevee: what it does shows after the one on screen.')
    release()
    const seen = await watch(w.clock, band, 2 * SCREEN_MS + 2000, 250)
    expect(starts(seen)).toHaveLength(2)
    expect(evolvedToasts(w.toasts)).toEqual(['Eevee evolved into Vaporeon!'])
  },
)

test(
  'with a wild Pokémon out, the evolution is saved at once and its screen waits until the visitor leaves',
  SLOW,
  async ($, on) => {
    const w = await stoneWorld($ as never, on as never)
    const band = await mountText($)
    await w.clock.advance(500)
    expect(await cmd($, 'pokemon-play', 'wild caterpie')).toBe('A wild Caterpie wanders by.')
    expect(await cmd($, 'pokemon', 'give water stone eevee')).toBe('What? Eevee is evolving!')
    expect(w.saveNow().party[0]?.species).toBe('vaporeon')
    const seen: Look[] = []
    for (let i = 0; i < 1200 && !seen.some(l => l.kind === 'screen'); i++) {
      await w.clock.advance(100)
      seen.push(await look(band))
    }
    const first = seen.findIndex(l => l.kind === 'screen')
    expect(first).toBeGreaterThan(20)
    // The visitor was out (in the grass, aimable, or walking) up to the screen, and gone when it began; Eevee kept
    // its old form all that time.
    const out = seen.map(l => l.kind === 'aim' || l.colors.has(CATERPIE))
    expect(out.some(Boolean)).toBe(true)
    expect(out.lastIndexOf(true)).toBeLessThan(first)
    expect('What?'.startsWith(seen[first]?.text.slice(0, 5) ?? '-')).toBe(true)
    expect(seen.slice(0, first).some(l => l.colors.has(VAPOREON))).toBe(false)
    expect(seen.slice(0, first).some(l => l.colors.has(EEVEE))).toBe(true)
    // Told once the screen has shown it.
    expect(evolvedToasts(w.toasts)).toEqual([])
    await watch(w.clock, band, SCREEN_MS + 500, 500)
    expect(evolvedToasts(w.toasts)).toEqual(['Eevee evolved into Vaporeon!'])
  },
)

test('/pokemon-play evolve with a wild Pokémon out says the preview plays once it has gone', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  const band = await mountText($)
  await w.clock.advance(500)
  expect(await cmd($, 'pokemon-play', 'wild caterpie')).toBe('A wild Caterpie wanders by.')
  expect(await cmd($, 'pokemon-play', 'evolve')).toMatch(
    /^A wild Caterpie is out: Eevee evolving into \w+ in the rays style plays once it has gone\.$/,
  )
  const seen: Look[] = []
  for (let i = 0; i < 1200 && !seen.some(l => l.kind === 'screen'); i++) {
    await w.clock.advance(100)
    seen.push(await look(band))
  }
  const first = seen.findIndex(l => l.kind === 'screen')
  expect(first).toBeGreaterThan(20)
  expect(seen.slice(0, first).some(l => l.kind === 'aim' || l.colors.has(CATERPIE))).toBe(true)
})

test("the timer's visitor due while a screen plays comes as soon as it has ended", SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  const band = await mountText($)
  await untilDrawn($ as never, band)
  // The first visitor is due ten minutes after the band is first drawn: here, four seconds into the screen.
  for (let i = 0; i < 9; i++) await w.clock.advance(60_000)
  await w.clock.advance(60_000 - 4000)
  const appeared = () => w.toasts.some(t => /Wild .+! Click it to throw a ball\.$/.test(t))
  expect(appeared()).toBe(false)
  await cmd($, 'pokemon', 'give water stone eevee')
  const seen: { kind: string; isOut: boolean }[] = []
  for (let t = 0; t < SCREEN_MS + 3000; t += 100) {
    await w.clock.advance(100)
    seen.push({ kind: (await look(band)).kind, isOut: appeared() })
  }
  const end = seen.map(l => l.kind).lastIndexOf('screen')
  expect(end).toBeGreaterThan(SCREEN_MS / 100 - 6)
  expect(seen.slice(0, end + 1).some(l => l.isOut)).toBe(false)
  expect(seen[end + 10]?.isOut).toBe(true)
})

test(
  "the timer's visitor still downloading as a screen starts comes, the same one, once it has ended",
  SLOW,
  async ($, on) => {
    const w = await stoneWorld($ as never, on as never)
    const band = await mountText($)
    await untilDrawn($ as never, band)
    for (let i = 0; i < 9; i++) await w.clock.advance(60_000)
    await w.clock.advance(60_000 - 2000)
    // Awake, so the timer brings its visitor on time.
    await cmd($, 'pokemon-play', 'hop')
    // The visitor's sprite, the first one asked for from here on, takes until the screen has begun.
    let release = () => {}
    const stall = new Promise<void>(r => (release = r))
    let stalled = ''
    w.net.artStall = file => {
      if (stalled) return undefined
      stalled = file
      return stall
    }
    await watch(w.clock, band, 3000)
    // The visitor's draw runs on real time: a busy machine may ask for its sprite only after the fake clock moved on.
    await until($, () => stalled !== '')
    const appeared = () => w.toasts.filter(t => /Wild .+! Click it to throw a ball\.$/.test(t))
    expect(await cmd($, 'pokemon', 'give water stone eevee')).toBe('What? Eevee is evolving!')
    await w.clock.advance(300)
    expect((await look(band)).kind).toBe('screen')
    release()
    const sprites = () => w.fetched.filter(u => u.includes('/colorscripts/')).length
    const before = sprites()
    const seen: { kind: string; isOut: boolean }[] = []
    for (let t = 0; t < SCREEN_MS + 3000; t += 100) {
      await w.clock.advance(100)
      seen.push({ kind: (await look(band)).kind, isOut: appeared().length > 0 })
    }
    const end = seen.map(l => l.kind).lastIndexOf('screen')
    expect(end).toBeGreaterThan(SCREEN_MS / 100 - 10)
    expect(seen.slice(0, end + 1).some(l => l.isOut)).toBe(false)
    expect(seen[end + 10]?.isOut).toBe(true)
    // The one already downloaded, not a new draw.
    expect(appeared().length).toBe(1)
    expect(sprites()).toBe(before)
  },
)

test('the Mart closes when a screen starts, and opens again only once it ends', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  const band = await mountText($)
  await w.clock.advance(500)
  expect(await cmd($, 'pokemon', 'mart')).toContain('The PokéMart is open')
  expect((await look(band)).kind).toBe('mart')
  await cmd($, 'pokemon', 'give water stone eevee')
  await w.clock.advance(300)
  expect((await look(band)).kind).toBe('screen')
  expect(await cmd($, 'pokemon', 'mart')).toContain('An evolution is on screen')
  await watch(w.clock, band, SCREEN_MS + 500, 500)
  expect((await look(band)).kind).toBe('band')
  expect(await cmd($, 'pokemon', 'mart')).toContain('The PokéMart is open')
})

test('twins due at once evolve one screen after the other, never two at once', SLOW, async ($, on) => {
  const ready = { xp: xpForLevel(16) - 5, next: [lv('charmeleon', 16)], gender: 'male' as const }
  const w = await begin(
    $,
    on,
    {
      ...emptySave(),
      evolution: 'auto',
      party: [member('charmander', { id: 'a', ...ready }), member('charmander', { id: 'b', ...ready })],
    },
    undefined,
    undefined,
    net(),
  )
  await cmd($, 'pokemon', 'party')
  const band = await mount($, { screenColumns: COLUMNS })
  await w.clock.advance(500)
  await commit($)
  const seen = await watch(w.clock, band, 2 * SCREEN_MS + 4000)
  expect(w.saveNow().party.map(m => m.species)).toEqual(['charmeleon', 'charmeleon'])
  const at = starts(seen)
  expect(at.length).toBe(2)
  // The second starts once the first has played whole.
  expect((at[1] ?? 0) - (at[0] ?? 0)).toBeGreaterThanOrEqual(SCREEN_MS / 100 - 2)
  expect(seen.filter(l => l.text === 'What? CHARMANDER is evolving!').length).toBeGreaterThan(10)
})

test('a second evolution asked while the first screen waits shows from the first new form', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never, {
    ...emptySave(),
    party: [member('charmander', { gender: 'male', xp: xpForLevel(40) })],
  })
  await cmd($, 'pokemon', 'party')
  const band = await mountText($)
  await w.clock.advance(500)
  await cmd($, 'pokemon-play', 'wild caterpie')
  await cmd($, 'pokemon', 'evolve charmander')
  await cmd($, 'pokemon', 'evolve charmeleon')
  expect(w.saveNow().party[0]?.species).toBe('charizard')
  // Until the visitor has left and both have played.
  const seen: Look[] = []
  const second = () => seen.some(l => l.text === 'What? CHARMELEON is evolving!')
  for (let i = 0; i < 150 && !second(); i++) seen.push(...(await watch(w.clock, band, 1000, 1000)))
  expect(second()).toBe(true)
})

test('with the party off, an evolution shows no screen, then or later', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  const band = await mountText($)
  await w.clock.advance(500)
  await cmd($, 'pokemon', 'off')
  expect(await cmd($, 'pokemon', 'give water stone eevee')).toBe('Eevee evolved into Vaporeon!')
  await cmd($, 'pokemon', 'on')
  const seen = await watch(w.clock, band, SCREEN_MS, 250)
  expect(seen.some(l => l.kind === 'screen')).toBe(false)
  expect(seen[seen.length - 1]?.colors.has(VAPOREON)).toBe(true)
})

test(
  'gone from the party mid-screen, here or elsewhere: its screen stops, and the evolution is told once',
  SLOW,
  async ($, on) => {
    const x = member('charmander', { id: 'x', next: [] })
    const w = await stoneWorld(
      $ as never,
      on as never,
      withEevee({ party: [member('eevee', { id: 'e', gender: 'male' }), member('pikachu')], box: [x] }),
    )
    const band = await mountText($)
    await w.clock.advance(500)
    const start = w.saveNow()
    const act = async (it: Act) => expect((await $.desk.do({ act: it })).isDone).toBe(true)
    const ways: [string, () => Promise<unknown>, string, string][] = [
      [
        'released',
        () => act({ do: 'release', id: 'e', as: 'vaporeon|regular', name: 'Vaporeon', place: 'party' }),
        'pikachu',
        'charmander',
      ],
      ['to the box', () => act({ do: 'move', id: 'e', to: 'box' }), 'pikachu', 'charmander,vaporeon'],
      ['swapped', () => act({ do: 'swap', out: 'e', in: 'x' }), 'charmander,pikachu', 'vaporeon'],
      [
        'released elsewhere',
        async () => {
          const s = w.saveNow()
          w.store.set('save', { ...s, party: s.party.filter(m => m.id !== 'e') })
          await cmd($, 'pokemon', 'party')
        },
        'pikachu',
        'charmander',
      ],
    ]
    for (const [how, leave, party, box] of ways) {
      w.store.set('save', start)
      await cmd($, 'pokemon', 'party')
      await w.clock.advance(1000)
      w.toasts.length = 0
      expect(await cmd($, 'pokemon', 'give water stone eevee')).toBe('What? Eevee is evolving!')
      await w.clock.advance(2000)
      expect((await look(band)).kind).toBe('screen')
      await leave()
      const seen = await watch(w.clock, band, SCREEN_MS, 250)
      expect([how, seen.filter(l => l.kind === 'screen').length]).toEqual([how, 0])
      expect([how, evolvedToasts(w.toasts)]).toEqual([how, ['Eevee evolved into Vaporeon!']])
      expect(seen.at(-1)?.colors.has(VAPOREON)).toBe(false)
      const now = w.saveNow()
      expect([now.party, now.box ?? []].map(list => list.map(m => m.species).join())).toEqual([party, box])
    }
  },
)

test(
  "asked for in one of Herdr's windows, it plays beside a wild one that waits, and is answered once it is over",
  SLOW,
  async ($, on) => {
    const w = await stoneWorld($ as never, on as never)
    const band = await mountText($)
    await w.clock.advance(500)
    await cmd($, 'pokemon-play', 'wild caterpie')
    await w.clock.advance(3000)
    await $.desk.open({ isOpen: true })
    let said = ''
    const into = { number: 134, form: 'regular' }
    void $.desk
      .do({ act: { do: 'evolve', id: 'e', as: 'eevee|regular', into, item: 'water-stone' } })
      .then(answer => (said = answer.text))
    await until($, () => w.saveNow().party[0]!.species === 'vaporeon')
    const seen = []
    for (let t = 0; t < SCREEN_MS + 1500; t += 250) {
      await w.clock.advance(250)
      const { kind: shows } = await look(band)
      seen.push(shows)
      if (shows === 'screen') expect(said).toBe('')
    }
    expect(seen.filter(shows => shows === 'screen').length).toBeGreaterThan(SCREEN_MS / 250 - 6)
    expect(said).toBe('Eevee evolved into Vaporeon!')
    expect((await look(band)).colors.has(CATERPIE)).toBe(true)
  },
)

test('while a window is open one that nobody asked for waits, and one that plays is over', SLOW, async ($, on) => {
  const saved = withEevee({ party: ['e', 'f'].map(id => member('eevee', { id, gender: 'male' })) })
  const w = await stoneWorld($ as never, on as never, saved)
  const band = await mountText($)
  await w.clock.advance(500)
  await cmd($, 'pokemon', 'give water stone eevee 1')
  await w.clock.advance(1000)
  expect((await look(band)).kind).toBe('screen')
  await $.desk.open({ isOpen: true })
  await w.clock.advance(500)
  expect((await look(band)).kind).toBe('band')
  // On another computer that shares the party.
  const [first, second] = w.saveNow().party
  w.store.set('save', {
    ...w.saveNow(),
    party: [first!, { ...second!, species: 'vaporeon', evolutions: 1, next: [], evolvedAt: w.clock.now() }],
  })
  const seen = await watch(w.clock, band, 12_000, 500)
  expect(seen.some(l => l.kind === 'screen')).toBe(false)
  await $.desk.open({ isOpen: false })
  await w.clock.advance(1000)
  expect((await look(band)).kind).toBe('screen')
})

test('one asked for during a crossing plays after it, and is told once it is over', SLOW, async ($, on) => {
  const starters = { kanto: { species: 'eevee' }, johto: { species: 'eevee' } }
  const saved = withEevee({ journey: { current: 'kanto', tickets: ['johto'], starters } as never })
  const w = await stoneWorld($ as never, on as never, saved)
  await mountText($)
  await w.clock.advance(500)
  await $.desk.open({ isOpen: true })
  await $.desk.do({ act: { do: 'sail', to: 'johto' } })
  await w.clock.advance(500)
  let said = ''
  const into = { number: 134, form: 'regular' }
  void $.desk
    .do({ act: { do: 'evolve', id: 'e', as: 'eevee|regular', into, item: 'water-stone' } })
    .then(answer => (said = answer.text))
  await until($, () => w.saveNow().party[0]!.species === 'vaporeon')
  await w.clock.advance(FERRY_MS + SCREEN_MS - 3000)
  expect(said).toBe('')
  await w.clock.advance(4000)
  expect(said).toBe('Eevee evolved into Vaporeon!')
})

test(
  'one asked for behind a crossing brings the one of before it that still waits, and is told after both',
  SLOW,
  async ($, on) => {
    const starters = { kanto: { species: 'charmander' }, johto: { species: 'eevee' } }
    const saved = withEevee({
      party: [member('charmander', { id: 'c', gender: 'male', xp: xpForLevel(40) })],
      journey: { current: 'kanto', tickets: ['johto'], starters } as never,
    })
    const w = await stoneWorld($ as never, on as never, saved)
    const band = await mountText($)
    await w.clock.advance(500)
    await $.desk.open({ isOpen: true })
    // On another computer that shares the party.
    const [c] = w.saveNow().party
    const evolved = { species: 'charmeleon', evolutions: 1, evolvedAt: w.clock.now() }
    w.store.set('save', { ...w.saveNow(), party: [{ ...c!, ...evolved, next: undefined }] })
    expect((await watch(w.clock, band, 12_000, 500)).some(l => l.kind === 'screen')).toBe(false)
    await $.desk.do({ act: { do: 'sail', to: 'johto' } })
    await w.clock.advance(500)
    let said = ''
    void $.desk
      .do({ act: { do: 'evolve', id: 'c', as: 'charmeleon|regular', into: { number: 6, form: 'regular' } } })
      .then(answer => (said = answer.text))
    let films = 0
    for (let t = 0; t < FERRY_MS + 2 * SCREEN_MS + 2000; t += 250) {
      await w.clock.advance(250)
      if ((await look(band)).kind !== 'screen') continue
      films++
      expect(said).toBe('')
    }
    expect(films).toBeGreaterThan((2 * SCREEN_MS) / 250 - 8)
    expect(said).toBe('Charmeleon evolved into Charizard!')
  },
)

test('one gone mid-screen lets the next evolution start at once, and play whole', SLOW, async ($, on) => {
  const eevee = (id: string) => member('eevee', { id, gender: 'male' })
  const w = await stoneWorld($ as never, on as never, withEevee({ party: [eevee('e'), eevee('f')] }))
  const band = await mountText($)
  await w.clock.advance(500)
  await cmd($, 'pokemon', 'give water stone eevee 1')
  await cmd($, 'pokemon', 'give water stone eevee')
  await w.clock.advance(2000)
  expect(w.saveNow().party.map(m => m.species)).toEqual(['vaporeon', 'vaporeon'])
  await $.desk.do({ act: { do: 'move', id: 'e', to: 'box' } })
  await w.clock.advance(300)
  const seen = await watch(w.clock, band, SCREEN_MS + 1000)
  expect(seen[0]?.kind).toBe('screen')
  const screens = seen.filter(l => l.kind === 'screen').length
  expect(screens).toBeGreaterThan(SCREEN_MS / 100 - 6)
  expect(screens).toBeLessThan(SCREEN_MS / 100 + 1)
})

test('the frames sent as a screen ends go straight to the new form, never back to the old one', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  await mountText($)
  await w.clock.advance(500)
  await cmd($, 'pokemon', 'give water stone eevee')
  // Every frame the band is sent, tick by tick, as the terminal gets them.
  const sent: Omit<Look, 'hasShop'>[] = []
  for (let t = 0; t < SCREEN_MS + 1500; t += 50) {
    await w.clock.advance(50)
    if (w.band.cells) sent.push(parse(w.band.cells))
  }
  const last = sent.map(l => l.kind).lastIndexOf('screen')
  expect(last).toBeGreaterThan(SCREEN_MS / 50 - 10)
  const after = sent.slice(last + 1)
  expect(after.length).toBeGreaterThan(5)
  expect(after.filter(l => l.colors.has(EEVEE)).length).toBe(0)
  expect(after.every(l => l.kind === 'band' && l.colors.has(VAPOREON))).toBe(true)
})

test('the party put away mid-screen: the screen stops, and the evolution is told then, once', SLOW, async ($, on) => {
  const w = await stoneWorld($ as never, on as never)
  const band = await mountText($)
  await w.clock.advance(500)
  expect(await cmd($, 'pokemon', 'give water stone eevee')).toBe('What? Eevee is evolving!')
  await w.clock.advance(2000)
  expect(evolvedToasts(w.toasts)).toEqual([])
  await cmd($, 'pokemon', 'off')
  expect(evolvedToasts(w.toasts)).toEqual(['Eevee evolved into Vaporeon!'])
  await cmd($, 'pokemon', 'on')
  const seen = await watch(w.clock, band, SCREEN_MS, 250)
  expect(seen.some(l => l.kind === 'screen')).toBe(false)
  expect(seen[seen.length - 1]?.colors.has(VAPOREON)).toBe(true)
  expect(evolvedToasts(w.toasts)).toHaveLength(1)
})

test(
  'released while its screen waits for a visitor: no screen, and the evolution is told once',
  SLOW,
  async ($, on) => {
    const w = await stoneWorld(
      $ as never,
      on as never,
      withEevee({ party: [member('eevee', { id: 'e', gender: 'male' }), member('charmander', { next: [] })] }),
    )
    // A band still tall enough for a screen once Vaporeon has gone.
    const band = await mountText($)
    await w.clock.advance(500)
    expect(await cmd($, 'pokemon-play', 'wild caterpie')).toBe('A wild Caterpie wanders by.')
    expect(await cmd($, 'pokemon', 'give water stone eevee')).toBe('What? Eevee is evolving!')
    expect(await cmd($, 'pokemon', 'release vaporeon')).toContain('Vaporeon')
    const seen: Look[] = []
    for (let i = 0; i < 600 && !evolvedToasts(w.toasts).length; i++) {
      await w.clock.advance(100)
      seen.push(await look(band))
    }
    seen.push(...(await watch(w.clock, band, SCREEN_MS, 250)))
    expect(seen.some(l => l.kind === 'screen')).toBe(false)
    expect(evolvedToasts(w.toasts)).toEqual(['Eevee evolved into Vaporeon!'])
    expect(w.saveNow().party.map(m => m.species)).toEqual(['charmander'])
  },
)

test(
  "another session's evolution noticed while a visitor is out: the old form walks until its screen",
  SLOW,
  async ($, on) => {
    const w = await begin(
      $,
      on,
      { ...emptySave(), party: [member('charmander', { id: 'a', gender: 'male', next: [lv('charmeleon', 16)] })] },
      undefined,
      undefined,
      net(),
    )
    await cmd($, 'pokemon', 'party')
    const band = await mountText($)
    await w.clock.advance(500)
    expect(await cmd($, 'pokemon-play', 'wild caterpie')).toBe('A wild Caterpie wanders by.')
    const [was] = w.saveNow().party
    w.store.set('save', {
      ...w.saveNow(),
      party: [{ ...was!, species: 'charmeleon', evolutions: 1, next: [lv('charizard', 36)], evolvedAt: w.clock.now() }],
    })
    // Noticed now, by a command's sync.
    await cmd($, 'pokemon', 'party')
    const seen: Look[] = []
    for (let i = 0; i < 1200 && !seen.some(l => l.kind === 'screen'); i++) {
      await w.clock.advance(100)
      seen.push(await look(band))
    }
    const first = seen.findIndex(l => l.kind === 'screen')
    expect(first).toBeGreaterThan(20)
    expect('What?'.startsWith(seen[first]?.text.slice(0, 5) ?? '-')).toBe(true)
    expect(seen.slice(0, first).some(l => l.colors.has(CHARMELEON))).toBe(false)
    expect(seen.slice(0, first).some(l => l.colors.has(CHARMANDER))).toBe(true)
  },
)

test(
  'the band gone mid-screen with another evolution due: the screen still plays whole when it is back',
  SLOW,
  async ($, on) => {
    const ready = { xp: xpForLevel(16) - 5, next: [lv('charmeleon', 16)], gender: 'male' as const }
    const w = await begin(
      $,
      on,
      {
        ...emptySave(),
        evolution: 'auto',
        party: [member('charmander', { id: 'a', ...ready }), member('charmander', { id: 'b', ...ready })],
      },
      undefined,
      undefined,
      net(),
    )
    await cmd($, 'pokemon', 'party')
    const band = await mountText($)
    await w.clock.advance(500)
    await commit($)
    const early = await watch(w.clock, band, 1500)
    expect(early.some(l => l.kind === 'screen')).toBe(true)
    // The strip is out of sight for a while: the second twin evolves meanwhile, with no band to play on.
    await band.strip.redraw({ maxRows: 14, bodyColumns: 0 })
    for (let i = 0; i < 40 && w.saveNow().party.some(m => m.species === 'charmander'); i++) await w.clock.advance(250)
    expect(w.saveNow().party.map(m => m.species)).toEqual(['charmeleon', 'charmeleon'])
    const back = await mountText($)
    const seen = await watch(w.clock, back, SCREEN_MS)
    // The first screen goes on from where it was: through its flash, on to the end.
    const screens = seen.filter(l => l.kind === 'screen')
    expect(screens.length).toBeGreaterThan(SCREEN_MS / 100 - 30)
    expect(screens.some(l => l.text === 'What? CHARMANDER is evolving!')).toBe(true)
    expect(screens.some(l => l.text === 'Congratulations! Your CHARMANDER evolved into CHARMELEON!')).toBe(true)
    // Each twin's evolution told once.
    for (let i = 0; i < 20; i++) await w.clock.advance(500)
    expect(evolvedToasts(w.toasts)).toEqual([
      'Charmander evolved into Charmeleon!',
      'Charmander evolved into Charmeleon!',
    ])
  },
)

test(
  "Nincada's screen is Nincada's alone; Shedinja's arrival is told with it, once the screen ends",
  SLOW,
  async ($, on) => {
    const w = await begin(
      $,
      on,
      {
        ...emptySave(),
        evolution: 'auto',
        party: [member('nincada', { id: 'n', xp: xpForLevel(20) - 5, gender: 'male' })],
      },
      undefined,
      undefined,
      net(6, { sprites: { nincada: solid('1;2;3', 6), ninjask: solid('7;8;9', 6), shedinja: solid('9;9;9', 6) } }),
    )
    await until($, () => w.saveNow().party.every(m => m.next !== undefined))
    const band = await mountText($)
    await w.clock.advance(500)
    await commit($)
    const seen: Look[] = []
    const told: boolean[] = []
    for (let t = 0; t < SCREEN_MS + 1500; t += 100) {
      await w.clock.advance(100)
      seen.push(await look(band))
      told.push(evolvedToasts(w.toasts).length > 0)
    }
    expect(starts(seen)).toHaveLength(1)
    expect(seen.some(l => l.text === 'What? NINCADA is evolving!')).toBe(true)
    expect(told.slice(0, seen.map(l => l.kind).lastIndexOf('screen')).some(Boolean)).toBe(false)
    expect(evolvedToasts(w.toasts)).toEqual(['Nincada evolved into Ninjask! Shedinja joined your party!'])
    expect(w.saveNow().party.map(m => m.species)).toEqual(['ninjask', 'shedinja'])
  },
)

// Another session evolves Charmander `ago` ms before this one's next sync notices.
async function evolvedElsewhere($: never, on: never, ago: number) {
  const w = await begin(
    $,
    on,
    { ...emptySave(), party: [member('charmander', { id: 'a', gender: 'male', next: [lv('charmeleon', 16)] })] },
    undefined,
    undefined,
    net(),
  )
  await cmd($, 'pokemon', 'party')
  const band = await mountText($)
  await w.clock.advance(500)
  const [was] = w.saveNow().party
  w.store.set('save', {
    ...w.saveNow(),
    party: [
      { ...was!, species: 'charmeleon', evolutions: 1, next: [lv('charizard', 36)], evolvedAt: w.clock.now() - ago },
    ],
  })
  return { w, seen: await watch(w.clock, band, 12_000, 200) }
}

test("another session's evolution plays its screen here too when sync notices it within 30 s", SLOW, async ($, on) => {
  const { seen } = await evolvedElsewhere($ as never, on as never, 5000)
  expect(seen.some(l => l.text === 'What? CHARMANDER is evolving!')).toBe(true)
})

test("another session's evolution older than 30 s is just drawn", SLOW, async ($, on) => {
  const { seen } = await evolvedElsewhere($ as never, on as never, 60_000)
  expect(seen.some(l => l.kind === 'screen')).toBe(false)
  expect(seen[seen.length - 1]?.colors.has(VAPOREON)).toBe(true)
})

// The band reads the hour from the engine's clock, not the machine's: these run at any hour of the day.
const BRIGHT = '200;160;120'
async function eeveeAt($: never, on: never, hour: number) {
  const w = await stoneWorld($, on, withEevee(), 6, { now: hourAt(hour), sprites: { eevee: solid(BRIGHT, 6) } })
  const band = await mountText($ as never)
  await w.clock.advance(500)
  return (await look(band)).colors
}

test('at noon on the engine clock Eevee is drawn as it is', SLOW, async ($, on) => {
  const colors = await eeveeAt($ as never, on as never, 12)
  expect([colors.has(0xc8a078), colors.has(0xaa8866)]).toEqual([true, false])
})

test('at midnight on the engine clock Eevee is dimmed for the night', SLOW, async ($, on) => {
  const colors = await eeveeAt($ as never, on as never, 0)
  expect([colors.has(0xc8a078), colors.has(0xaa8866)]).toEqual([false, true])
})
