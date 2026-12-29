// The test world: a fake engine, network and store around the plugin, with made-up PokeAPI data, for any test file.
import type { EngineInterface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Stage } from '../../src/game/evolution'
import { levelsOf } from '../../src/game/levels'
import { XP, xpForLevel } from '../../src/game/save'
import type { Member, Save, Together } from '../../src/game/save'
import type { Layers } from '../../src/game/scene'
import { CLEAR, textRows } from '../../src/game/sprite'
import { SPECIES } from '../../src/game/species-data'
import type { Pixels, TextRun } from '../../src/game/sprite'
import { flatten } from '../herdr/flat'
import { pictureOf } from '../herdr/scenes'

const NAMES = Object.keys(SPECIES)

// A test that starts a session: its first in a file pays for the bundle and the session's start, and on a busy machine
// any of them can take seconds, past the default 5.
export const KIT = { timeoutMs: 30_000 }
export const ART = '\x1b[38;2;255;0;0m\x1b[48;2;0;0;255m▀\x1b[0m\x1b[38;2;0;255;0m▄\n\x1b[38;2;255;0;0m█\x1b[0m '
export const LIST = [
  { name: 'pikachu', forms: ['regular'] },
  { name: 'raichu', forms: ['regular'] },
  { name: 'eevee', forms: ['regular'] },
  { name: 'vaporeon', forms: ['regular'] },
  { name: 'mr-mime', forms: ['regular', 'galar'] },
  { name: 'charizard', forms: ['regular', 'mega-x'] },
  { name: 'charmander', forms: ['regular'] },
  { name: 'charmeleon', forms: ['regular'] },
  { name: 'combee', forms: ['regular'] },
  { name: 'vespiquen', forms: ['regular'] },
  { name: 'burmy', forms: ['regular', 'sandy'] },
  { name: 'wormadam', forms: ['regular', 'sandy'] },
  { name: 'mothim', forms: ['regular'] },
  { name: 'caterpie', forms: ['regular'] },
  { name: 'pichu', forms: ['regular'] },
  { name: 'espeon', forms: ['regular'] },
  { name: 'umbreon', forms: ['regular'] },
  { name: 'rockruff', forms: ['regular'] },
  { name: 'lycanroc', forms: ['regular', 'dusk', 'midnight'] },
  { name: 'pancham', forms: ['regular'] },
  { name: 'pangoro', forms: ['regular'] },
  { name: 'nincada', forms: ['regular'] },
  { name: 'ninjask', forms: ['regular'] },
  { name: 'shedinja', forms: ['regular'] },
  { name: 'duskull', forms: ['regular'] },
  { name: 'dusclops', forms: ['regular'] },
  { name: 'dusknoir', forms: ['regular'] },
  { name: 'mantyke', forms: ['regular'] },
  { name: 'mantine', forms: ['regular'] },
  { name: 'remoraid', forms: ['regular'] },
  { name: 'rattata', forms: ['regular', 'alola'] },
  { name: 'mewtwo', forms: ['regular'] },
]
export const fire = {
  species: { name: 'charmander' },
  evolves_to: [
    {
      species: { name: 'charmeleon' },
      evolution_details: [{ min_level: 16 }],
      evolves_to: [{ species: { name: 'charizard' }, evolution_details: [{ min_level: 36 }], evolves_to: [] }],
    },
  ],
}
// Made up for plumbing: here Pikachu evolves by level, so a second species can evolve beside Charmander.
export const electric = {
  species: { name: 'pikachu' },
  evolves_to: [{ species: { name: 'raichu' }, evolution_details: [{ min_level: 30 }], evolves_to: [] }],
}
export const bees = {
  species: { name: 'combee' },
  evolves_to: [{ species: { name: 'vespiquen' }, evolution_details: [{ min_level: 21, gender: 1 }], evolves_to: [] }],
}
export const cloaks = {
  species: { name: 'burmy' },
  evolves_to: [
    {
      species: { name: 'wormadam' },
      evolution_details: [
        {
          min_level: 20,
          gender: 1,
          required_pokemon_form: { name: 'burmy-plant' },
          evolved_pokemon_form: { name: 'wormadam-plant' },
        },
        {
          min_level: 20,
          gender: 1,
          required_pokemon_form: { name: 'burmy-sandy' },
          evolved_pokemon_form: { name: 'wormadam-sandy' },
        },
      ],
      evolves_to: [],
    },
    { species: { name: 'mothim' }, evolution_details: [{ min_level: 20, gender: 2 }], evolves_to: [] },
  ],
}
export const named = (name: string) => ({ name })
export const end = (species: string, details: object[]) => ({
  species: named(species),
  evolution_details: details,
  evolves_to: [],
})
export const babies = {
  species: named('pichu'),
  evolves_to: [end('pikachu', [{ trigger: named('level-up'), min_happiness: 220 }])],
}
export const fox = {
  species: named('eevee'),
  evolves_to: [
    end('vaporeon', [{ trigger: named('use-item'), item: named('water-stone') }]),
    end('espeon', [{ trigger: named('level-up'), min_happiness: 160, time_of_day: 'day' }]),
    end('umbreon', [{ trigger: named('level-up'), min_happiness: 160, time_of_day: 'night' }]),
  ],
}
export const dog = {
  species: named('rockruff'),
  evolves_to: [
    end('lycanroc', [
      { trigger: named('level-up'), min_level: 25, time_of_day: 'day', required_pokemon_form: named('rockruff') },
      { trigger: named('level-up'), min_level: 25, time_of_day: 'night', required_pokemon_form: named('rockruff') },
    ]),
  ],
}
export const panda = {
  species: named('pancham'),
  evolves_to: [end('pangoro', [{ trigger: named('level-up'), min_level: 32, party_type: named('dark') }])],
}
export const bug = {
  species: named('nincada'),
  evolves_to: [
    end('ninjask', [{ trigger: named('level-up'), min_level: 20 }]),
    end('shedinja', [{ trigger: named('shed') }]),
  ],
}
export const ghost = {
  species: named('duskull'),
  evolves_to: [
    {
      species: named('dusclops'),
      evolution_details: [{ trigger: named('level-up'), min_level: 37 }],
      evolves_to: [end('dusknoir', [{ trigger: named('trade'), held_item: named('reaper-cloth') }])],
    },
  ],
}
export const kite = {
  species: named('mantyke'),
  evolves_to: [end('mantine', [{ trigger: named('level-up'), party_species: named('remoraid') }])],
}
// Each species' gender ratio in eighths female, where a test fixes it: these always come out one way.
export const GENDER_RATES: Record<string, number> = { combee: 8, vespiquen: 8, burmy: 0, mothim: 0 }
// Capture rates PokeAPI answers, where a test fixes them. A species in the table goes by the table's rate instead.
export const CAPTURE_RATES: Record<string, number> = { caterpie: 255, mewtwo: 0 }
// Each species' evolution chain, as PokeAPI links it.
export const CHAINS: Record<string, unknown> = {
  charmander: fire,
  charmeleon: fire,
  charizard: fire,
  pikachu: electric,
  raichu: electric,
  pichu: babies,
  eevee: fox,
  vaporeon: fox,
  espeon: fox,
  umbreon: fox,
  rockruff: dog,
  lycanroc: dog,
  pancham: panda,
  pangoro: panda,
  nincada: bug,
  ninjask: bug,
  shedinja: bug,
  duskull: ghost,
  dusclops: ghost,
  dusknoir: ghost,
  mantyke: kite,
  mantine: kite,
  combee: bees,
  vespiquen: bees,
  burmy: cloaks,
  mothim: cloaks,
}
export const ok = (text: string) => ({ value: { status: 200, ok: true, headers: {}, text } })
let ids = 0
// At the highest level its kind comes with (an Eevee at Lv 20), where a test names none: no one is lifted then.
export const member = (species: string, extra: Partial<Member> = {}): Member => ({
  id: `m${++ids}`,
  species,
  form: 'regular',
  isShiny: false,
  xp: xpForLevel(levelsOf(species, extra.form ?? 'regular')[1]),
  evolutions: 0,
  ...extra,
})
export const lv = (species: string, level: number): Stage => ({ species, way: { kind: 'level', level } })
export type PreFeatureSave = Omit<Save, 'journey'>
export const preFeature = (save: Save): PreFeatureSave => {
  const { journey: _, ...rest } = save
  return rest
}
// The plugin's hour at clock 0 is its own UTC offset, or the +0800 the fake `date` answers when it claims UTC.
const offsetHours = (-new Date().getTimezoneOffset() || 480) / 60
// The clock time (from 0) at which the plugin's local hour is `hour`.
export const hourAt = (hour: number) => ((((hour - offsetHours) % 24) + 24) % 24) * 3_600_000

// What the fake network and store do: go offline, stall every download, serve another species list, refuse reads.
// `sprites`: art by sprite file, where a test gives one its own. `chains`, `genderRates`, `captureRates`:
// PokeAPI as a test wants it, over the made-up defaults. `now`: where the clock starts. `keys`: other store keys, as
// earlier sessions left them (`together`). `beforeSet`: told each key the plugin is about to store, before it lands.
export type Net = {
  isOnline: boolean
  list: string
  stall?: Promise<void>
  // Holds back the PokeAPI species entries alone (where catch rates come from).
  speciesStall?: Promise<void>
  // Holds back a sprite download, by its file, while it returns a promise.
  artStall?: (file: string) => Promise<void> | undefined
  isStoreBroken?: boolean
  cacheAgeMs?: number
  // The files whose age was asked for: on a Mac that starts a program.
  aged?: string[]
  sprites?: Record<string, string>
  chains?: Record<string, unknown>
  genderRates?: Record<string, number>
  captureRates?: Record<string, number>
  now?: number
  keys?: Record<string, unknown>
  beforeSet?: (key: string) => void
  // Runs as a store key is read: another window's write landing just before this one reads.
  beforeGet?: (key: string) => void
  // Holds back a store read, by its key, while it returns a promise.
  getStall?: (key: string) => Promise<void> | undefined
  // The status a host answers an address with in the place of 200: 404, or 429 and 503 for one that is busy.
  statusOf?: (url: string) => number | undefined
  // Species PokeAPI answers 404 for: the sprite list ahead of it.
  missing?: string[]
}

/** A throw with this much luck: it catches one as easy as a Caterpie at full health, and none of the others. */
export async function lucky(work: () => unknown) {
  const { random } = Math
  Math.random = () => 0.6
  await Promise.resolve(work()).finally(() => (Math.random = random))
}

// The cells of the bands mounted in this test, as last drawn.
let cellsNow: (() => Promise<string>) | null = null

// The engine around the plugin: a fake network, store, clock zone and UI calls; resolves the store and toasts.
export function world(
  on: On,
  saved?: Save | PreFeatureSave,
  art = ART,
  files = new Map<string, string>(),
  net: Net = { isOnline: true, list: JSON.stringify(LIST) },
) {
  const clock = mock.clock(on, { now: net.now ?? 0 })
  cellsNow = null
  // `cells`: the evolution or crossing on the screen, else the strip, as the last advance of the clock left it.
  const band = { cells: '', invalidated: 0 }
  const { advance } = clock
  clock.advance = async ms => {
    await advance(ms)
    if (cellsNow) band.cells = await cellsNow()
  }
  on('env.get', async () => ({ value: '/home/ash/.cache' }))
  on('fs.stat', async (_$, e) => {
    net.aged?.push(e.path)
    return { value: { mtimeMs: Date.now() - (net.cacheAgeMs ?? 0) } }
  })
  on('fs.read', async (_$, e) => {
    if (!files.has(e.path)) throw new Error(`no ${e.path}`)
    return { value: files.get(e.path) }
  })
  on('fs.write', async (_$, e) => {
    files.set(e.path, e.text)
    return { value: undefined }
  })
  const store = new Map<string, unknown>([
    // Somebody has fought here before: the first time is tests/herdr/fight.test's.
    ['fought', true],
    ...(saved ? [['save', saved] as const] : []),
    ...Object.entries(net.keys ?? {}),
  ])
  const toasts: string[] = []
  const fetched: string[] = []
  on('http.fetch', async (_$, e) => {
    fetched.push(e.url)
    if (net.stall) await net.stall
    if (!net.isOnline) throw new Error('getaddrinfo ENOTFOUND gitlab.com')
    const status = net.statusOf?.(e.url)
    if (status) return { value: { status, ok: false, headers: {}, text: 'no' } }
    if (e.url.endsWith('/pokemon.json')) return ok(net.list)
    const rates = net.genderRates ?? GENDER_RATES
    const captures = net.captureRates ?? CAPTURE_RATES
    const species = /pokemon-species\/([a-z0-9-]+)/.exec(e.url)?.[1]
    if (species && net.speciesStall) await net.speciesStall
    if (species && net.missing?.includes(species))
      return { value: { status: 404, ok: false, headers: {}, text: '{"detail":"Not found."}' } }
    if (species)
      return ok(
        JSON.stringify({
          // Of another host: only its number may be used.
          evolution_chain: { url: `https://elsewhere.example/evolution-chain/${NAMES.indexOf(species) + 1}/` },
          ...(species in rates ? { gender_rate: rates[species] } : {}),
          ...(species in captures ? { capture_rate: captures[species] } : {}),
        }),
      )
    const chain = NAMES[Number(/evolution-chain\/(\d+)/.exec(e.url)?.[1]) - 1]
    if (chain)
      return ok(
        JSON.stringify({ chain: (net.chains ?? CHAINS)[chain] ?? { species: { name: chain }, evolves_to: [] } }),
      )
    const file = /\/colorscripts\/small\/(?:regular|shiny)\/([a-z0-9-]+)$/.exec(e.url)?.[1]
    if (file) await net.artStall?.(file)
    return ok((file && net.sprites?.[file]) || art)
  })
  on('store.get', async (_$, e) => {
    net.beforeGet?.(e.key)
    await net.getStall?.(e.key)
    if (net.isStoreBroken) throw new Error('store unreadable')
    return { value: store.get(e.key) }
  })
  on('store.set', async (_$, e) => {
    net.beforeSet?.(e.key)
    store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  on('store.keys', async () => ({ value: [...store.keys()] }))
  on('store.delete', async (_$, e) => {
    store.delete(e.key)
    return { value: undefined }
  })
  on('process.run', async () => ({
    value: { exitCode: 0, stdout: '+0800\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  on('ui.toast', async (_$, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.invalidate', async () => {
    band.invalidated++
    return { value: undefined }
  })
  on('ui.message', async () => ({}))
  on('session.start', async (_$, e) => ({ cwd: e.cwd }))
  const saveNow = () => store.get('save') as Save
  // The party as it stands: each member's saved XP plus every session ledger not yet folded into the save.
  const partyNow = () => {
    const save = saveNow()
    const ledgers = [...store].filter(([k]) => k.startsWith('xp:') && !save.folded?.includes(k))
    return save.party.map(m => ({
      ...m,
      xp: m.xp + ledgers.reduce((sum, [, l]) => sum + ((l as { xp: Record<string, number> }).xp[m.id] ?? 0), 0),
    }))
  }
  // Time together by member id, as stored under its own key.
  const togetherNow = () => (store.get('together') as Together | undefined)?.ms ?? {}
  return { saveNow, partyNow, togetherNow, toasts, fetched, files, clock, band, store, net }
}

// The world, then a session starting in it, as a person opening Claude Code.
export async function begin(
  $: { session: { start: (e: never) => Promise<unknown> } },
  on: On,
  saved?: Save | PreFeatureSave,
  art = ART,
  files?: Map<string, string>,
  net?: Net,
) {
  const w = world(on, saved, art, files, net)
  await $.session.start({ cwd: '/tmp', surface: 'terminal', isInteractive: true } as never)
  return w
}

export const cmd = async (
  $: { command: { run: (e: never) => Promise<{ text?: string }> } },
  command: string,
  args = '',
) => (await $.command.run({ command, args } as never)).text ?? ''

// Waits, a command at a time, for background work (an evolution's fetches) to land.
export async function until($: Parameters<typeof cmd>[0], done: () => boolean) {
  for (let i = 0; i < 50 && !done(); i++) await cmd($, 'pokemon', 'party')
  expect(done()).toBe(true)
}

// An agent's commit, as Herdr's agents earn (src/herdr/feed.ts); its own `cheer` comes apart.
export const commit = ($: any) => $.agent.earn({ xp: XP.commit, isWork: true })

// And its passing test run.
export const testsPassed = ($: any) => $.agent.earn({ xp: XP.tests, isWork: true })

type Size = { columns?: number; screenColumns?: number; maxRows?: number }
// The strip and the screen beside it as Herdr draws them, in one: a key, a click or a post goes to the place that
// draws the client it is `in`, and one on the scene (`aim`) or beside a panel (`edge`) straight to the game.
export async function mount($: any, { columns = 200, screenColumns = 100, maxRows = 24 }: Size = {}) {
  const at = (place: string, props: object) =>
    $.ui.mount({ surface: 'terminal', component: 'AbovePrompt', place, props: { ...props } })
  const strip = await at('strip', { maxRows: 14, bodyColumns: columns })
  const screen = await at('screen', { maxRows, bodyColumns: screenColumns })
  const placeOf = (key?: string) => (key === 'shop' || key === 'region' ? strip : screen)
  const redraw = async () => {
    await strip.redraw()
    await screen.redraw()
  }
  return {
    strip,
    screen,
    redraw,
    // What covers the screen first, its picture in packed cells.
    drawn: async () => {
      const tree = await screen.drawn()
      return [packed(tree), tree, await strip.drawn()]
    },
    key: (e: any) => placeOf(e.in).key(e),
    pointer: (e: any) => placeOf(e.in).pointer(e),
    post: (data: unknown, scope: { in?: string } = {}) =>
      /^(aim|edge)/.test(scope.in ?? '')
        ? $.ui.message({ element: scope.in, data })
        : placeOf(scope.in).post(data, scope),
    // The strip drawn anew, as a person sees it.
    picture: async (): Promise<Pixels> => {
      await strip.redraw()
      return pictureOf((await strip.find({ type: 'Raster' })).props.scene)
    },
    // What is drawn anew under `key`, or null.
    node: async (key: string) => {
      await redraw()
      const all = [...(await strip.findAll({})), ...(await screen.findAll({}))]
      return all.find(n => n.props.key === key) ?? null
    },
  }
}
export type Band = Awaited<ReturnType<typeof mount>>

export type Node = { type?: string; props?: Record<string, unknown> }
export type TextBand = {
  pointer: (e: object) => Promise<void>
  key: (e: object) => Promise<void>
  post: (data: unknown, scope?: { in?: string }) => Promise<void>
  drawn: () => Promise<unknown>
  redraw: () => Promise<void>
}
// A scene whole, with the rain and glints that the strip shows only once their pictures are loaded.
const pixelsOf = (scene: Layers) =>
  flatten(scene, { ...scene, pixels: Array<number>(scene.width * scene.height).fill(CLEAR) })
// Both places as one tree to look things up in, what covers the screen first, and the strip's scene in packed cells too.
export async function mountBand($: any, maxRows = 24, columns = 80) {
  const band = await mount($, { columns, screenColumns: columns, maxRows })
  const drawn = async () => {
    const [cover, screen, strip] = await band.drawn()
    return [cover, screen, packed(strip), strip]
  }
  cellsNow = async () => {
    await band.redraw()
    return String(findNode(await drawn(), n => n.type === 'Raster')?.props?.cells ?? '')
  }
  const pointer = ({ x, y, ...e }: any) =>
    e.in ? band.pointer({ x, y, ...e }) : band.post({ x, y, fine: e.fine }, { in: 'aim' })
  return { ...band, drawn, pointer }
}

export function findNode(node: unknown, is: (n: Node) => boolean): Node | null {
  if (typeof node !== 'object' || node === null) return null
  if (is(node as Node)) return node as Node
  for (const child of Object.values(node)) {
    const found = findNode(child, is)
    if (found) return found
  }
  return null
}
type Drawn = Pick<TextBand, 'drawn' | 'redraw'>
// Of what is drawn afresh: the first node that `is`, and the props of the `Client` keyed `key`; null with none.
export async function nodeIn(band: Drawn, is: (n: Node) => boolean) {
  await band.redraw()
  return findNode(await band.drawn(), is)
}
export const clientOf = async <T>(band: Drawn, key: string) =>
  ((await nodeIn(band, n => n.type === 'Client' && n.props?.key === key))?.props?.props as T | undefined) ?? null
// Coloured text as packed cells, to compare and to look colours up in.
const word = (colour: string) => (colour ? parseInt(colour.slice(1), 16) : 0x01000000)
const pack = (lines: TextRun[][]) =>
  btoa(
    Array.from(
      new Uint8Array(
        Uint32Array.from(
          lines.flat().flatMap(([t, fg, bg]) => [...t].flatMap(ch => [ch.codePointAt(0)!, word(fg), word(bg)])),
        ).buffer,
      ),
      b => String.fromCharCode(b),
    ).join(''),
  )
function packed(tree: unknown): Node | null {
  const raster = findNode(tree, n => n.type === 'Raster')
  if (!raster) return null
  const { scene, lines = textRows(pixelsOf(scene as Layers)), ...props } = raster.props as any
  return { ...raster, props: { ...props, cells: pack(lines) } }
}
// The words of a Raster's packed cells, three a cell: its character, its colour, its background.
export const decode = (cells: string) => [...new Uint32Array(Uint8Array.from(atob(cells), c => c.charCodeAt(0)).buffer)]
// The first cell of the strip, drawn afresh, that is wholly of one colour, as a click on it counts cells; or null.
export async function cellIn(band: Pick<Band, 'picture'>, colour: number) {
  const { pixels, width } = await band.picture()
  const at = pixels.findIndex((c, i) => (Math.floor(i / width) & 1) === 0 && c === colour && pixels[i + width] === c)
  return at < 0 ? null : { x: at % width, y: Math.floor(at / width) >> 1 }
}
// Moves the clock on until the strip shows one.
export async function seenIn(w: Pick<ReturnType<typeof world>, 'clock'>, band: Pick<Band, 'picture'>, colour: number) {
  for (let i = 0; i < 200; i++) {
    const cell = await cellIn(band, colour)
    if (cell) return cell
    await w.clock.advance(50)
  }
  throw new Error('never showed up')
}
// A sprite of one colour, `rgb` as '1;2;3' or a number: `size` rows of `width` columns.
export const solid = (rgb: string | number, size: number, width = size) => {
  const c = typeof rgb === 'string' ? rgb : `${rgb >> 16};${(rgb >> 8) & 255};${rgb & 255}`
  return Array.from({ length: size }, () => `\x1b[38;2;${c}m\x1b[48;2;${c}m▀\x1b[0m`.repeat(width)).join('\n')
}

// An engine over a plain map, for the exported actions: the store works, the clock reads zero, the rest does nothing.
export const engineOver = (store: Map<string, unknown>) => {
  const part = (known: object) =>
    new Proxy(known, { get: (t, k) => (k in t ? t[k as keyof typeof t] : async () => undefined) })
  return new Proxy(
    {
      store: part({
        keys: async () => [],
        get: async (k: string) => store.get(k),
        set: async (k: string, v: unknown) => void store.set(k, v),
      }),
      state: part({
        get: async () => ({ value: undefined, version: 0 }),
        set: async () => ({ isSet: true, version: 1 }),
      }),
      clock: part({ now: async () => 0 }),
    },
    { get: (t, k) => (k in t ? t[k as keyof typeof t] : part({})) },
  ) as unknown as EngineInterface
}
