// What must hold of a party whoever plays it, judged on each save that lands, and random games to judge it on.
import { isDeepStrictEqual } from 'node:util'

import type { Act, Answer, Desk } from '../../src/game/desk'
import { itemById, MAX_BAG } from '../../src/game/items'
import { lifted } from '../../src/game/levels'
import {
  callOf,
  emptySave,
  extraMoney,
  extraXp,
  foldLedger,
  level,
  loadLedger,
  loadSave,
  MAX_BOX,
  MAX_PARTY,
  SAVE_VERSION,
  STARTING_MONEY,
  versionOf,
  xpForLevel,
} from '../../src/game/save'
import type { Ledger, Member, Save } from '../../src/game/save'
import { speciesIn, TICKET_PRICE, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { createWorld, HOOKS, seeded, STORE } from './world'
import type { Mac } from './world'

type Store = Record<string, any>
type View = {
  save: Save
  where: Map<string, 'party' | 'box'>
  mons: Map<string, Member>
  xp: Map<string, number>
  items: Record<string, number>
  earned: number
  money: number
}

function viewOf(store: Store): View {
  const save = loadSave(store.save, store.journey)
  const ledgers: Record<string, Ledger> = {}
  for (const key of Object.keys(store)) if (key.startsWith('xp:')) ledgers[key] = loadLedger(store[key])
  const extra = extraXp(ledgers, save.folded, save.foldedXp)
  const earned = (save.earned ?? 0) + extraMoney(ledgers, save.folded, save.foldedMoney)
  const all = [...save.party, ...(save.box ?? [])]
  const items = { ...save.bag }
  for (const { heldItem } of all) if (heldItem && heldItem !== 'everstone') items[heldItem] = (items[heldItem] ?? 0) + 1
  return {
    save,
    where: new Map([
      ...save.party.map(m => [m.id, 'party'] as const),
      ...(save.box ?? []).map(m => [m.id, 'box'] as const),
    ]),
    mons: new Map(all.map(m => [m.id, m])),
    xp: new Map(all.map(m => [m.id, m.xp + (extra[m.id] ?? 0)])),
    items,
    earned,
    money: STARTING_MONEY + earned - (save.spent ?? 0),
  }
}

// What is asked of one computer and may be written now.
type Asked = {
  id: string
  act?: Act
  line?: string
  writes: number
  answer?: Answer | string | null
  on?: string
  by?: string
  isMade?: boolean
  claims?: { isFree: boolean }[]
}
type Party = { of: Mac; store: Store; view: View; ids: Set<string>; left: Set<string>; paid: number }

// Where two values differ, for a person to read.
function apart(a: any, b: any): string {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return `${JSON.stringify(a)} / ${JSON.stringify(b)}`
  const key = [...new Set([...Object.keys(a), ...Object.keys(b)])].find(k => !isDeepStrictEqual(a[k], b[k]))
  return key === undefined ? 'the order' : `${key}: ${apart(a[key], b[key])}`
}

// The XP `m` came with. Whoever has less is lifted to it, once, by any write.
const leastOf = (m: Member, save: Save) => lifted({ ...save, party: [{ ...m, xp: 0 }], box: [] }).party[0]!.xp

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)

/** Every way in which `next` can't come after `was`. `asked`: what the computer that wrote it was asked. */
function faults(was: View, next: View, raw: Store, asked: Asked[], isAuto: boolean): string[] {
  const wrong: string[] = []
  const { save } = next
  const all = [...save.party, ...(save.box ?? [])]
  const raws = [...(raw.save.party ?? []), ...(raw.save.box ?? [])]
  if (raws.length !== all.length) wrong.push(`${raws.length} stored, ${all.length} read`)
  if (new Set(raws.map(m => m.id)).size !== raws.length) wrong.push('someone is there twice')
  if (save.party.length > MAX_PARTY || raw.save.party.length > MAX_PARTY) wrong.push('more than 3 in the party')
  if ((save.box?.length ?? 0) > MAX_BOX) wrong.push('more than 960 in the box')
  if (!save.party.length && was.save.party.length && !asked.some(a => a.act?.do === 'fresh'))
    wrong.push('nobody in the party')
  if (next.money < 0) wrong.push(`₽ ${next.money}`)
  for (const [id, n] of Object.entries(raw.save.bag ?? {}))
    if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > MAX_BAG) wrong.push(`${n} of ${id}`)
  // Reading and writing it changes nothing.
  const { version, ...kept } = raw.save
  const again = JSON.parse(JSON.stringify(loadSave(raw.save, raw.journey)))
  if (!kept.box?.length) delete kept.box
  if (kept.acts) kept.acts = kept.acts.slice(0, 300)
  if (version !== SAVE_VERSION) wrong.push(`version ${version}`)
  for (const key of new Set([...Object.keys(kept), ...Object.keys(again)]))
    if (!['size', 'isOff'].includes(key) && !isDeepStrictEqual(kept[key], again[key]))
      wrong.push(`${key} is read as another: ${apart(kept[key], again[key])}`)

  const came = [...next.mons.keys()].filter(id => !was.mons.has(id))
  const gone = [...was.mons.keys()].filter(id => !next.mons.has(id))
  const isFresh = asked.some(a => a.act?.do === 'fresh') && !next.mons.size
  if (isFresh) return wrong
  for (const [species, entry] of Object.entries(was.save.dex)) {
    const now = save.dex[species]
    if (!now || now.seen < entry.seen || (now.caught ?? 0) < (entry.caught ?? 0) || now.shiny < entry.shiny)
      wrong.push(`the Pokédex forgot a ${species}`)
  }
  const paid = next.earned - was.earned
  // What each had as this was written, lifted or not; and it rises only by what was paid, half as much again with a Lucky
  // Egg, or by a Rare Candy.
  const had = new Map([...was.mons].map(([id, m]) => [id, Math.max(was.xp.get(id)!, leastOf(m, was.save))]))
  for (const [id, xp] of was.xp) {
    const now = next.xp.get(id)
    if (now === undefined) continue
    if (now < xp) wrong.push(`${id} lost XP: ${xp} to ${now}`)
    const candy = was.items['rare-candy'] === next.items['rare-candy'] ? 0 : 8 * level(now)
    if (now > had.get(id)! + (paid / 10) * 1.5 + candy) wrong.push(`${id} has ${now} XP, where it had ${xp}: ₽ ${paid}`)
  }
  if (paid < 0) wrong.push(`earned ₽ ${paid}`)
  const spent = (save.spent ?? 0) - (was.save.spent ?? 0)
  const changes = {
    came,
    gone,
    spent,
    moved: [...next.where].filter(([id, at]) => was.where.has(id) && was.where.get(id) !== at).map(([id]) => id),
    order: !isDeepStrictEqual(
      save.party.map(m => m.id),
      was.save.party.map(m => m.id),
    ),
    grown: [...next.mons.values()]
      .filter(
        m => was.mons.has(m.id) && (was.mons.get(m.id)!.species !== m.species || was.mons.get(m.id)!.form !== m.form),
      )
      .map(m => m.id),
    named: [...next.mons.values()]
      .filter(m => was.mons.has(m.id) && was.mons.get(m.id)!.nickname !== m.nickname)
      .map(m => m.id),
    held: [...next.mons.values()]
      .filter(m => was.mons.has(m.id) && was.mons.get(m.id)!.heldItem !== m.heldItem)
      .map(m => m.id),
    items: Object.fromEntries(
      [...new Set([...Object.keys(was.items), ...Object.keys(next.items)])]
        .map(id => [id, (next.items[id] ?? 0) - (was.items[id] ?? 0)])
        .filter(([, n]) => n),
    ) as Record<string, number>,
    tickets: save.journey.tickets.length - was.save.journey.tickets.length,
    region: save.journey.current !== was.save.journey.current,
  }
  // Shedinja has the XP of the one it comes from, and any other newcomer that of its level.
  const most = Math.max(0, ...changes.grown.map(id => next.xp.get(id)!))
  for (const id of came) {
    const m = next.mons.get(id)!
    const due = m.species === 'shedinja' ? most : leastOf(m, save)
    if (next.xp.get(id) !== due) wrong.push(`${id} came with ${next.xp.get(id)} XP, not ${due}`)
  }
  const used = sum(Object.fromEntries(Object.entries(changes.items).filter(([, n]) => n < 0)))
  const isQuiet =
    !came.length &&
    !gone.length &&
    !spent &&
    !changes.moved.length &&
    !changes.order &&
    !changes.grown.length &&
    !changes.named.length &&
    !changes.held.length &&
    !Object.keys(changes.items).length &&
    !changes.tickets &&
    !changes.region
  const newActs = (save.acts ?? []).filter(id => !(was.save.acts ?? []).slice(0, 300).includes(id))
  const act = asked.find(a => a.act && newActs.includes(a.id))
  if (act) act.writes++
  const isOf = (species: string, list: string[]) => list.some(id => next.mons.get(id)?.species === species)
  const fits = ([word, a, b, c]: string[]) => {
    if (word === 'add') return isOf(a!, came) || isOf(a!, changes.moved)
    if (word === 'lead')
      return (
        isOf(a!, came) || isOf(a!, changes.moved) || (changes.order && ![...came, ...gone, ...changes.moved].length)
      )
    if (word === 'buy') return (changes.items[a!] ?? 0) > 0
    if (word === 'ask-release') return gone.includes(b!)
    if (word === 'deposit') return changes.moved.includes(b!) && !came.length
    if (word === 'take') return changes.held.includes(b!)
    if (word === 'evolve') return changes.grown.includes(b!)
    return word === 'give' && (used !== 0 || changes.held.includes(c!) || changes.grown.includes(c!))
  }
  // Of several lines it fits, the one that says it made it.
  const lines = !act && !isQuiet ? asked.filter(it => it.line && !it.writes && fits(it.line.split(' '))) : []
  const line = lines[0]
  const claim = { isFree: true }
  for (const it of lines) it.claims = [...(it.claims ?? []), claim]
  const what = act?.act ?? (line ? { do: line.line!.split(' ')[0]! } : null)
  const told = JSON.stringify(changes)
  if (!what && !isQuiet && !(isAuto && changes.grown.length)) wrong.push(`changed by nobody: ${told}`)
  if (came.length && !['add', 'partner', 'evolve', 'give', 'lead'].includes(what?.do ?? '') && !isAuto)
    wrong.push(`${came} came by ${what?.do}`)
  if (gone.length && !what?.do.endsWith('release')) wrong.push(`${gone} is gone by ${what?.do}: ${told}`)
  if (came.length > 1 || gone.length > 1) wrong.push(`more than one came or went: ${told}`)
  // What is bought is paid for, and nothing else is.
  const bought = Object.entries(changes.items).filter(([, n]) => n > 0)
  const price = bought.reduce((all, [id, n]) => all + itemById(id)!.price * n, 0) + changes.tickets * TICKET_PRICE
  if (spent !== price) wrong.push(`₽ ${spent} paid for ₽ ${price}: ${told}`)
  if (spent && what?.do !== 'buy') wrong.push(`bought by ${what?.do}`)
  if (used < -1 || (used && !['candy', 'evolve', 'give'].includes(what?.do ?? '') && !changes.grown.length))
    wrong.push(`${told} used by ${what?.do}`)
  if (act) {
    const it = act.act!
    const fail = (why: string) => wrong.push(`${JSON.stringify(it)} ${why}: ${told}`)
    const only = (...keys: string[]) => {
      for (const [key, v] of Object.entries(changes))
        if (!keys.includes(key) && (Array.isArray(v) ? v.length : typeof v === 'object' ? Object.keys(v).length : v))
          fail(`changed ${key}`)
    }
    if (it.do === 'swap') {
      only('moved', 'order')
      if (next.where.get(it.in) !== 'party' || next.where.get(it.out) !== 'box') fail('did not swap')
    } else if (it.do === 'move') {
      only('moved', 'order')
      if (next.where.get(it.id) !== it.to) fail('did not move')
      if (it.to === 'party' && it.at === 0 && !it.near && save.party[0]!.id !== it.id) fail('does not lead')
    } else if (it.do === 'name') {
      only('named')
      if ((next.mons.get(it.id)?.nickname ?? '') !== it.name) fail('has another name')
    } else if (it.do === 'give') {
      only('held')
      if (next.mons.get(it.id)?.heldItem !== it.item) fail('does not hold it')
    } else if (it.do === 'take') {
      only('held')
      if (next.mons.get(it.id)?.heldItem) fail('still holds it')
    } else if (it.do === 'candy') {
      only('items')
      // What another computer earned for it in the same moment may count as earned after the candy.
      const [least, grew] = [xpForLevel(it.level), next.xp.get(it.id)! - had.get(it.id)!]
      if (
        changes.items['rare-candy'] !== -1 ||
        next.xp.get(it.id)! < least ||
        grew < 1 ||
        grew > least - xpForLevel(it.level - 1)
      )
        fail('is not one level')
    } else if (it.do === 'evolve') {
      only('grown', 'items', 'came', 'held', 'order')
      if (changes.grown.join() !== it.id) fail('did not evolve')
      if (it.item && changes.items[it.item] !== -1) fail('kept the item')
      if (was.mons.get(it.id)!.nickname !== next.mons.get(it.id)!.nickname) fail('lost its name')
    } else if (it.do === 'release') {
      only('gone', 'items', 'order')
      if (gone.join() !== it.id) fail('is not gone')
      if (used) fail('took its item along')
    } else if (it.do === 'buy') {
      only('spent', 'items', 'tickets')
      if (!it.id.startsWith('ticket-') && changes.items[it.id] !== it.qty) fail('is not bought')
    } else if (it.do === 'sail') {
      only('region')
      if (save.journey.current !== it.to) fail('is elsewhere')
    } else if (it.do === 'partner') {
      only('came', 'order')
      if (came.length !== 1) fail('is not here')
    }
  }
  return wrong
}

export type Step = { do: string; on: number; r: number[]; seed: number; wait: number }
const WEIGHTS: Record<string, number> = {
  swap: 6,
  move: 8,
  undo: 4,
  name: 3,
  give: 5,
  take: 4,
  candy: 4,
  evolve: 4,
  release: 3,
  buy: 6,
  sail: 1,
  ticket: 1,
  partner: 2,
  add: 5,
  lead: 2,
  'say-give': 2,
  'say-take': 2,
  'say-buy': 2,
  'say-release': 2,
  'say-deposit': 2,
  'say-evolve': 1,
  turn: 8,
  tests: 4,
  commit: 3,
  reply: 3,
  size: 1,
  rest: 1,
  wait: 5,
  long: 1,
  day: 0.5,
  kill: 4,
  open: 6,
  copy: 3,
  hold: 3,
  sleep: 1,
  wake: 2,
  silent: 1,
  spoken: 2,
  full: 1,
  flaky: 2,
  empty: 2,
  cut: 2,
  join: 3,
  slow: 2,
  quick: 2,
  drops: 2,
  steady: 2,
  clock: 1,
  share: 1.5,
  use: 3,
  stop: 1.5,
  twin: 1.5,
  damage: 1,
  older: 2,
}
const CALM = [
  'kill',
  'copy',
  'hold',
  'sleep',
  'silent',
  'full',
  'cut',
  'slow',
  'drops',
  'clock',
  'share',
  'use',
  'stop',
  'twin',
  'damage',
]
// In some games the agents do it all: more is paid, and more goes wrong meanwhile.
const EARNS = ['tests', 'commit', 'turn', 'reply']
const isOfAgents = (it: string) =>
  [...EARNS, 'copy', ...CALM].includes(it) || Object.keys(WEIGHTS).indexOf(it) >= Object.keys(WEIGHTS).indexOf('wait')
export function stepsOf(seed: number, count: number, macs: number): Step[] {
  const random = seeded(seed)
  const kind = random()
  const has =
    kind < 0.15
      ? (it: string) => !CALM.includes(it)
      : kind < 0.5
        ? // What the hooks told is all there is to pay, so each of it can be counted.
          (it: string) => isOfAgents(it) && (kind < 0.35 || !['turn', 'reply'].includes(it))
        : (it: string) => it !== 'twin'
  const all = Object.entries(WEIGHTS).filter(([it]) => has(it))
  const total = all.reduce((n, [, w]) => n + w, 0)
  const waits = [
    [0, 300],
    [0, 3000],
    [0, 15_000],
  ][Math.floor(random() * 3)]!
  return Array.from({ length: count }, () => {
    let n = random() * total
    const [what] = all.find(([, w]) => (n -= w) < 0)!
    return {
      do: what,
      on: Math.floor(random() * macs),
      r: [random(), random(), random()],
      seed: Math.floor(random() * 2 ** 31),
      wait: random() < 0.4 ? 0 : Math.floor(waits[0]! + random() * waits[1]!),
    }
  })
}

const eevee = (id: string, more = {}) => member('eevee', { id, ...more })
const HOLD = ['lucky-egg', 'soothe-bell', 'oval-stone', 'everstone']
const GOODS = ['water-stone', 'fire-stone', 'thunder-stone', 'rare-candy', 'lucky-egg', 'soothe-bell', 'linking-cord']
function startOf(name: string, random: () => number): Store {
  const box = random() < 0.1 ? MAX_BOX - Math.floor(random() * 2) : Math.floor(random() * 5)
  const isRich = random() < 0.7
  const some = ['pikachu', 'eevee', 'nincada', 'charmander', 'combee', 'kadabra', 'pichu', 'mewtwo']
  const any = (id: string) =>
    member(some[Math.floor(random() * some.length)]!, {
      id: `${name}${id}`,
      xp: Math.floor(random() ** 2 * 6000),
      ...(random() < 0.2 ? { heldItem: HOLD[Math.floor(random() * HOLD.length)]! } : {}),
    })
  const save = {
    ...emptySave(),
    version: SAVE_VERSION,
    party: Array.from({ length: 1 + Math.floor(random() * 3) }, (_, i) => any(`p${i}`)),
    ...(box ? { box: Array.from({ length: box }, (_, i) => any(`b${i}`)) } : {}),
    dex: Object.fromEntries(speciesIn(TRAVEL_REGIONS[0]!).map(n => [n, { seen: 1, shiny: 0, first: 1 }])),
    bag: {
      'water-stone': 2,
      'rare-candy': random() < 0.2 ? MAX_BAG : 3,
      'soothe-bell': 1,
      'lucky-egg': random() < 0.1 ? MAX_BAG : 1,
    },
    earned: isRich ? 800_000 : 12_000,
    ...(random() < 0.3 ? { evolution: 'auto' as const } : {}),
  }
  // As a real one holds them.
  const loaded = loadSave(JSON.parse(JSON.stringify(save)))
  // What a session of before earned, which nobody has added to the save yet.
  const xp = Object.fromEntries(loaded.party.map(m => [m.id, Math.floor(random() * 900)]))
  const old = random() < 0.4 ? { 'xp:old': { at: Date.UTC(2026, 11, 22, 20), xp, money: 500 } } : {}
  return { save: { ...loaded, version: SAVE_VERSION }, together: { at: 0, ms: {} }, imported: true, ...old }
}

// What the agents of a computer earned, in XP.
type Books = {
  // What their hooks wrote down: paid once, however late it is read.
  lines: { xp: number; at: number; end: number; readAt: number }[]
  turns: { end: number; isSure: boolean }[]
  // Turns, replies and commits that git alone knows: paid once at most.
  most: number
  // What can be lost, and is told of or is no more than the last seconds.
  lost: number
  brokeAt: number
  fullAt: number
  isDamaged: boolean
  // On its way as the save was damaged: it can land after that.
  late: number
  isOld: boolean
  // One party all along, wherever it is.
  isSettled: boolean
  ids: Set<string>
  kept: number
}
// Longer than it takes to pay for something, with everything slow.
const PAYS_MS = 60_000

export type Fault = { step: number; what: string }
/** Plays `steps` and answers with what was wrong. */
export async function play(seed: number, steps: Step[], macCount = 3, log?: (text: string) => void): Promise<Fault[]> {
  const setup = seeded(seed ^ 0x5bd1e995)
  const world = createWorld(['a', 'b', 'c'].slice(0, macCount), Date.UTC(2026, 11, 23, 4))
  const real = [Date.now, Math.random, console.error, console.warn] as const
  Date.now = () => world.date()
  Math.random = () => world.random()
  console.error = text => log?.(`  ! ${text}`)
  console.warn = () => {}
  world.random = seeded(seed ^ 0x1234)
  const { macs, macOf } = world
  const found: Fault[] = []
  let at = -1
  const wrong = (what: string) => {
    log?.(`  WRONG ${what}`)
    found.push({ step: at, what })
  }

  // ── The parties, wherever each is kept ──
  // Its store.json as it last could be read.
  const files = new Map<Mac, Store>()
  const fileOf = (m: Mac): Store => {
    try {
      files.set(m, JSON.parse(m.files.get(STORE) ?? '{}'))
    } catch {}
    return files.get(m)!
  }
  // For a party that isn't shared the pay is a write of its own, which a full disk can fail. After a stop it is played
  // already, though the disk was too full to say so in the file.
  const isAtRisk = (m: Mac) => Boolean(m.flaws) && (!fileOf(m).shared || fileOf(m).wish?.do === 'stop')
  const storeOf = (m: Mac): Store => (m.doc.value?.state === 'live' ? JSON.parse(m.doc.value.store) : fileOf(m))
  const parties = new Map<string, Party>()
  const asked = new Map<Mac, Asked[]>(macs.map(m => [m, []]))
  const ever: Asked[] = []
  // ₽ that what the agents did so far is worth.
  let worth = 0
  const doneAt = new Map<Mac, number>()
  // By the computer that keeps it, once.
  let isStopped = false
  const isShared = macCount > 1 && setup() < 0.8
  for (const m of macs) {
    const store = startOf(m.id, setup)
    m.files.set(STORE, JSON.stringify(store))
    m.skew = setup() < 0.3 ? Math.floor((setup() - 0.5) * 10 * 60_000) : 0
    if (isShared && m.id === 'a') {
      m.files.set(STORE, JSON.stringify({ ...store, shared: 'here', save: { ...store.save, version: 1000 } }))
      const { size: _, isOff: __, ...save } = store.save
      const { imported: ___, ...rest } = store
      m.doc = {
        value: {
          format: FORMAT,
          state: 'live',
          writers: {},
          store: JSON.stringify({ ...rest, save }),
        },
        version: 1,
      }
    } else if (isShared && setup() < 0.9)
      m.files.set(STORE, JSON.stringify({ ...store, shared: { id: 'a', name: 'mac-a' } }))
    const now = storeOf(m)
    const view = viewOf(now)
    parties.set(m.id, { of: m, store: now, view, ids: new Set(view.mons.keys()), left: new Set(), paid: 0 })
  }

  // ── What the agents earn: with a party, or still with the computer ──
  const books = new Map<Mac, Books>(
    macs.map(m => [
      m,
      {
        lines: [],
        turns: [],
        most: 0,
        lost: 0,
        brokeAt: -Infinity,
        fullAt: Infinity,
        isDamaged: false,
        late: 0,
        isOld: false,
        isSettled: Boolean(fileOf(m).shared),
        ids: new Set<string>(),
        kept: 0,
      },
    ]),
  )
  const ledgerOf = (m: Mac, id: string) => loadLedger(parties.get(m.id)!.store[`xp:${id}`])
  function owedBy(m: Mac) {
    const { owed } = fileOf(m)
    const { ids } = books.get(m)!
    if (owed?.by) ids.add(owed.by)
    const paid = macs.reduce((n, on) => n + [...ids].reduce((all, id) => all + ledgerOf(on, id).money / 10, 0), 0)
    // In doubt: nobody has told the computer that it landed. Only the party knows.
    const inDoubt = Object.entries<{ n: number; xp: number }>(owed?.sent ?? {}).filter(([id, { n }]) => {
      const on = id === 'here' ? m : macOf(id)!
      return n > (ledgerOf(on, owed.by).paid ?? 0)
    })
    const open = (owed?.xp ?? 0) + inDoubt.reduce((n, [, { xp }]) => n + xp, 0)
    return { paid, open, inDoubt: inDoubt.map(([id]) => id) }
  }
  // From the moment it is saved nothing of it goes, and more comes only where it is saved.
  function audit(on: Mac, by: Mac, path: string | null) {
    for (const [m, b] of books) {
      const { paid, open } = owedBy(m)
      const more = paid + open - b.kept
      const isOwn = m === on && m === by && path === STORE
      if (!isOwn && more > 0 && more <= b.late) b.late -= more
      else if (more > 0 && (!isOwn || b.isDamaged))
        wrong(`${m.id} has ${more} XP twice, by a write of ${by.id} on ${on.id}`)
      if (more < 0 && !(isOwn && b.isDamaged))
        wrong(`${m.id} lost ${-more} XP it had saved, by a write of ${by.id} on ${on.id}`)
      b.kept = paid + open
      if (isOwn) {
        b.isDamaged = false
        const { offset = 0, isOld = false } = fileOf(m).hooks ?? {}
        for (const line of b.lines)
          if (line.end <= offset && isUnread(line)) {
            line.readAt = world.now
            // The first reading on an earlier copy can't tell what was paid.
            if ((b.isOld && !isOld) || isAtRisk(m)) b.lost += line.xp
          }
        b.isOld = isOld
      }
    }
  }
  const isUnread = (it: Books['lines'][0]) => it.readAt === Infinity
  // Something on it stops, or starts, in the middle of whatever it does.
  function upset(m: Mac, isEnd = false) {
    const b = books.get(m)!
    b.brokeAt = world.now
    for (const it of b.turns) if (world.now - it.end < PAYS_MS || (isEnd && it.end >= b.fullAt)) it.isSure = false
    // For a party that isn't shared how far the hooks' file is read and the pay for it are two writes.
    if (!fileOf(m).shared)
      for (const it of b.lines)
        if (!isUnread(it) && world.now - it.readAt < PAYS_MS) ((b.lost += it.xp), (it.readAt = -Infinity))
  }

  world.landed = (on, by, path) => {
    if (path?.endsWith('request.json')) return
    judge(on, by)
    audit(on, by, path)
  }
  function judge(on: Mac, by: Mac) {
    const p = parties.get(on.id)!
    const store = storeOf(on)
    if (
      isDeepStrictEqual(store.save, p.store.save) &&
      isDeepStrictEqual(Object.keys(store), Object.keys(p.store)) &&
      JSON.stringify(store) === JSON.stringify(p.store)
    )
      return
    const view = viewOf(store)
    // `version` in store.json says that it is shared.
    const raw = store.save.version === 1000 ? { ...store, save: { ...store.save, version: SAVE_VERSION } } : store
    const isAuto = p.view.save.evolution === 'auto'
    for (const why of faults(p.view, view, raw, asked.get(by)!, isAuto)) wrong(`${by.id} on ${on.id}'s party: ${why}`)
    for (const id of view.mons.keys()) {
      if (p.left.has(id)) wrong(`${id} is back`)
      p.ids.add(id)
    }
    for (const id of p.view.mons.keys()) if (!view.mons.has(id)) p.left.add(id)
    if (view.earned !== p.view.earned) log?.(`    ${by.id} pays ₽ ${view.earned - p.view.earned} on ${on.id}'s party`)
    p.paid += Math.max(0, view.earned - p.view.earned)
    if (p.paid > worth)
      (wrong(`${by.id} on ${on.id}'s party: ₽ ${p.paid} paid for ₽ ${worth} of work`), (p.paid = worth))
    Object.assign(p, { store, view })
  }
  for (const m of macs) books.get(m)!.kept = owedBy(m).paid

  // ── What a person or an agent does ──
  let ids = 0
  const undos = new Map<Mac, Act>()
  const desk = (m: Mac): Desk | null => {
    try {
      return (m.run?.game && world.on(m, () => (m.run!.game.trouble() ? null : m.run!.game.desk()))) || null
    } catch (err) {
      wrong(`no desk: ${err}`)
      return null
    }
  }
  const homeOf = (m: Mac): string => fileOf(m).shared?.id ?? m.id
  // As a window does after an answer that nobody could give: again and again, till somebody can.
  function settle(m: Mac, it: Asked) {
    if (!m.run?.game || it.isMade !== undefined || homeOf(m) !== it.on) return
    const { game } = m.run
    world.on(m, () =>
      game.settle(it.id).then(
        isMade => {
          it.isMade = isMade
          asked.set(
            m,
            asked.get(m)!.filter(a => a !== it),
          )
          log?.(`  ${m.id} ${it.id} was ${isMade ? '' : 'not '}made`)
          if (isMade !== (it.writes === 1))
            wrong(`${it.id} is said to be ${isMade ? '' : 'not '}made, and was written ${it.writes} times`)
        },
        () => world.after(5000, () => settle(m, it)),
      ),
    )
  }
  function ask(m: Mac, act: Act) {
    const it: Asked = { id: `act${++ids}`, act, writes: 0, on: homeOf(m), by: m.id }
    asked.get(m)!.push(it)
    ever.push(it)
    log?.(`  ${m.id} ${it.id} ${JSON.stringify(act)}`)
    const { game } = m.run!
    void world
      .on(m, () => game.act(act, it.id))
      .then(answer => {
        it.answer = answer
        if (!answer?.isUnsure)
          asked.set(
            m,
            asked.get(m)!.filter(a => a !== it),
          )
        log?.(`  ${m.id} ${it.id}: ${JSON.stringify(answer)}`)
        if (answer?.isDone && it.writes !== 1) wrong(`${it.id} is done, and was written ${it.writes} times`)
        if (!answer?.isDone && !answer?.isUnsure && it.writes)
          wrong(`${it.id} was refused, and was written ${it.writes} times: ${answer?.text}`)
        if (answer?.isUnsure) settle(m, it)
        if (answer?.undo) undos.set(m, answer.undo)
      })
  }
  function say(m: Mac, line: string, isDone: RegExp) {
    const it: Asked = { id: `line${++ids}`, line, writes: 0 }
    asked.get(m)!.push(it)
    ever.push(it)
    log?.(`  ${m.id} ${it.id} ${line}`)
    const { game } = m.run!
    const typed = line.replace(/^(add|say|lead) /, (_, w) => (w === 'add' ? 'add ' : ''))
    return world
      .on(m, () => game.command('pokemon', typed))
      .then(answer => {
        it.answer = answer
        log?.(`  ${m.id} ${it.id}: ${answer}`)
        const claim = it.claims?.find(c => c.isFree)
        if (claim && isDone.test(answer)) (Object.assign(claim, { isFree: false }), it.writes++)
        if (
          /Still working|may have been saved|leads the party now|: what it does shows|: what it comes to/.test(answer)
        )
          return answer
        const is = isDone.test(answer)
        asked.set(
          m,
          asked.get(m)!.filter(a => a !== it),
        )
        if (is !== (it.writes === 1)) wrong(`"${line}" answered "${answer}", and was written ${it.writes} times`)
        return answer
      })
  }
  const pick = <T>(list: readonly T[], r: number): T | undefined => list[Math.floor(r * list.length)]
  function note(m: Mac, xp: number, more: object) {
    const line = JSON.stringify({ t: Math.floor(world.now) + m.skew, terminal: 't1', happenings: [], ...more })
    const text = `${m.files.get(HOOKS) ?? ''}${line}\n`
    m.files.set(HOOKS, text)
    if (xp) books.get(m)!.lines.push({ xp, at: world.now, end: text.length, readAt: Infinity })
  }
  const PLAYS: Record<string, (m: Mac, d: Desk, r: number[]) => unknown> = {
    swap(m, d, [r, q]) {
      const [out, into] = [pick(d.party, r!), pick(d.box, q!)]
      if (out && into) ask(m, { do: 'swap', out: out.id, in: into.id })
    },
    move(m, d, [r, q, s]) {
      const it = pick([...d.party, ...d.party, ...d.party, ...d.box.slice(-6)], r!)
      if (it)
        ask(m, { do: 'move', id: it.id, to: q! < 0.5 ? 'party' : 'box', ...(s! < 0.5 && q! < 0.5 ? { at: 0 } : {}) })
    },
    undo(m) {
      const act = undos.get(m)
      if (act) (undos.delete(m), ask(m, act))
    },
    name(m, d, [r, q]) {
      const it = pick([...d.party, ...d.box.slice(-4)], r!)
      if (it) ask(m, { do: 'name', id: it.id, name: q! < 0.2 ? '' : `Nick${Math.floor(q! * 6)}` })
    },
    give(m, d, [r, q]) {
      const [it, item] = [
        pick(d.party, r!),
        pick([...d.bag.filter(b => b.kind === 'hold').map(b => b.id), 'everstone'], q!),
      ]
      if (it && item) ask(m, { do: 'give', id: it.id, item })
    },
    take(m, d, [r]) {
      const it = pick(
        [...d.party, ...d.box].filter(b => b.held),
        r!,
      )
      if (it) ask(m, { do: 'take', id: it.id })
    },
    candy(m, d, [r]) {
      const it = pick(d.party, r!)
      const candy = it && d.detail(it.id)?.candy
      if (candy) ask(m, { do: 'candy', id: it.id, level: candy.level })
    },
    evolve(m, d, [r, q]) {
      const ways = [...d.party].flatMap(p =>
        (d.detail(p.id)?.growth ?? []).filter(g => !g.off && g.item?.count !== 0).map(g => [p, g] as const),
      )
      const [p, g] = pick(ways, r!) ?? []
      if (p && g)
        ask(m, {
          do: 'evolve',
          id: p.id,
          as: `${p.species}|${p.form}`,
          into: { number: g.into.number, form: g.into.form },
          ...(g.item ? { item: g.item.id } : {}),
        })
      void q
    },
    release(m, d, [r]) {
      const it = pick([...d.party, ...d.box.slice(-6)], r!)
      if (it) ask(m, { do: 'release', id: it.id, as: `${it.species}|${it.form}`, name: it.name, place: it.place })
    },
    buy: (m, _d, [r, q]) =>
      ask(m, { do: 'buy', id: pick(GOODS, r!)!, qty: q! < 0.1 ? MAX_BAG : 1 + Math.floor(q! * 4) }),
    ticket(m, d) {
      const next = d.next
      if (next) ask(m, { do: 'buy', id: `ticket-${next}`, qty: 1 })
    },
    sail(m, d, [r]) {
      const to = pick(
        d.regions.filter(g => g.ticket === 'owned' && !g.isHere),
        r!,
      )
      if (to) ask(m, { do: 'sail', to: to.id })
    },
    partner(m, d, [r]) {
      const it = d.partner && pick(d.partner.choices, r!)
      if (it) ask(m, { do: 'partner', region: d.partner!.region, species: it.species })
    },
    add: (m, _d, [r]) => say(m, `add ${pick(['caterpie', 'weedle', 'pidgey'], r!)}`, /joined your party/),
    lead: (m, _d, [r]) =>
      say(
        m,
        `lead ${pick(['caterpie', 'mew', 'eevee', 'pikachu'], r!)}`,
        /your new lead|came out of the PC Box|leads the party now/,
      ),
    'say-give': (m, d, [r, q]) => {
      const it = pick(d.party, r!)
      if (it)
        return say(
          m,
          `give ${pick(['soothe-bell', 'rare-candy', 'lucky-egg', 'water-stone'], q!)} id ${it.id}`,
          /is now holding|grew to|evolved into|is evolving/,
        )
    },
    'say-take': (m, d, [r]) => {
      const it = pick(d.party, r!)
      if (it) return say(m, `take id ${it.id}`, /went back|dropped/)
    },
    'say-buy': (m, _d, [r]) => say(m, `buy ${pick(GOODS, r!)}`, /^Bought/),
    'say-deposit': (m, d, [r]) => {
      const it = pick(d.party, r!)
      if (it) return say(m, `deposit id ${it.id}`, /went into the PC Box/)
    },
    'say-evolve': (m, d, [r]) => {
      const it = pick(d.party, r!)
      if (it) return say(m, `evolve id ${it.id}`, /evolved into|is evolving/)
    },
    'say-release': (m, d, [r]) => {
      const it = pick([...d.party, ...d.box.slice(-6)], r!)
      if (it)
        return say(m, `ask-release id ${it.id}`, /^never$/).then(said =>
          /^Release /.test(said) && m.run?.game ? say(m, `ask-release id ${it.id} yes`, /^Bye bye/) : said,
        )
    },
    size: (m, _d, [r]) => say(m, `size ${pick(['small', 'normal', 'auto'], r!)}`, /^never$/),
    rest: (m, _d, [r]) => say(m, r! < 0.3 ? 'off' : 'on', /^never$/),
  }
  const heal = (m: Mac) =>
    Object.assign(m, { isAsleep: false, isCoreSilent: false, isDiskFull: false, isCutOff: false, flaws: 0 })
  const HAPPENS: Record<string, (m: Mac, r: number[]) => unknown> = {
    turn(m, [r]) {
      const agent = m.agents[0]!
      // One that begins right after the last is the same turn.
      if (agent.status === 'working' || Math.abs(world.now - (doneAt.get(m) ?? -Infinity)) < 5000) return
      // Of two games each pays for it, as the guide says. And so may a computer that stopped sharing its party.
      const count = isStopped || macs.some(o => o.twin) ? 2 : 1
      worth += 20 * count
      const b = books.get(m)!
      // A computer that keeps the party pays for those of the others, too, that don't play it.
      for (const it of books.values()) it.most += 2 * count
      agent.status = 'working'
      const it = { end: Infinity, isSure: Boolean(m.run) && !m.isAsleep && world.now - b.brokeAt >= PAYS_MS }
      b.turns.push(it)
      world.on(m, () =>
        world.after(3000 + r! * 20_000, () => {
          doneAt.set(m, (it.end = world.now))
          // Nothing is earned with a save that couldn't be put right: the game says so, and waits for a press.
          const trouble = m.run?.game?.trouble()
          it.isSure &&= !isStopped && !isAtRisk(m) && (!trouble || Boolean(trouble.isAway))
          agent.status = 'done'
        }),
      )
    },
    tests: m => ((worth += 50), note(m, 5, { happenings: ['cheer'], tests: true })),
    commit(m, [r, q]) {
      worth += 100
      const id = Array.from({ length: 4 }, (_, i) =>
        Math.floor(((r! * 7 + q! * (i + 1)) % 1) * 2 ** 40)
          .toString(16)
          .padStart(10, '0'),
      ).join('')
      // Git's times are whole seconds. An agent that isn't connected has git alone.
      if (q! < 0.7) m.commits.push({ id, at: world.now + m.skew })
      if (q! >= 0.2) note(m, 10, { happenings: ['cheer'], commit: id.slice(0, 7) })
      else books.get(m)!.most += 10
    },
    reply: m => ((worth += 20), (books.get(m)!.most += 2), note(m, 0, { reply: true })),
    wait: () => world.advance(20_000),
    long: () => world.advance(6 * 60_000),
    async day() {
      const awake = macs.filter(m => !m.isAsleep)
      for (const m of awake) (upset(m), (m.isAsleep = true))
      await world.advance(25 * 60 * 60_000)
      for (const m of awake) (upset(m), (m.isAsleep = false))
      await world.advance(11 * 60_000)
    },
    kill: m => (
      upset(m, true),
      world.kill(m),
      asked.set(
        m,
        asked.get(m)!.filter(a => a.answer === undefined || /^Still working/.test(String(a.answer))),
      )
    ),
    open: m => (upset(m), world.open(m)),
    copy: m => (upset(m), world.closeCopy(m)),
    // Held up for so long that the game starts again.
    hold: m => (upset(m), (m.beatAt = world.now + 700)),
    sleep: m => (upset(m), (m.isAsleep = true)),
    wake: m => (upset(m), (m.isAsleep = false)),
    silent: m => (m.isCoreSilent = true),
    spoken: m => (m.isCoreSilent = false),
    full: m => (upset(m), (books.get(m)!.fullAt = Math.min(books.get(m)!.fullAt, world.now)), (m.isDiskFull = true)),
    empty: m => Object.assign(m, { isDiskFull: false, flaws: 0 }),
    flaky: m => (upset(m), (m.flaws = 0.3)),
    cut: m => (m.isCutOff = true),
    join: m => (m.isCutOff = false),
    slow: (_m, [r]) => Object.assign(world, { lineMs: r! * 6000, diskMs: r! < 0.3 ? 2000 : 50 }),
    quick: () => Object.assign(world, { lineMs: 100, diskMs: 5 }),
    drops: (_m, [r, q]) => Object.assign(world, { drops: r! * 0.5, twice: q! * 0.2 }),
    steady: () => Object.assign(world, { drops: 0, twice: 0 }),
    clock(m, [r, q]) {
      upset(m)
      // What is unread by then can be from a time to come.
      for (const it of books.get(m)!.lines) if (isUnread(it)) ((books.get(m)!.lost += it.xp), (it.readAt = -Infinity))
      m.skew = Math.floor((r! - 0.5) * (q! < 0.2 ? 3 * 24 : 0.3) * 60 * 60_000)
    },
    twin(m) {
      if (!m.run || m.twin) return
      const going = macs.filter(o => o.agents[0]!.status === 'working').length
      worth += 20 * going
      for (const b of books.values()) b.most += 2 * going
      return world.open(m, 'twin')
    },
    // The power goes, and leaves an empty file. The party itself is safe in the core.
    async damage(m, r) {
      const { shared } = fileOf(m)
      const copy = JSON.parse(m.files.get(`${STORE}.last`) ?? '{}')
      if (!shared || !isDeepStrictEqual(copy.shared, shared) || fileOf(m).wish) return
      HAPPENS.kill!(m, r)
      const b = books.get(m)!
      b.isDamaged = true
      b.lost += b.late = owedBy(m).open
      for (const it of b.lines) if (isUnread(it)) ((b.lost += it.xp), (it.readAt = -Infinity))
      for (const it of b.turns) it.isSure &&= it.end < world.now
      m.files.set(STORE, '')
      await world.open(m)
    },
    share: m => wish(m, { do: 'share' }),
    use(m, [r]) {
      const to = pick(
        macs.filter(o => o !== m && o.doc.value?.state === 'live'),
        r!,
      )
      if (to) return wish(m, { do: 'use', id: to.id, name: world.nameOf(to) })
    },
    stop: m => wish(m, { do: 'stop' }),
    // A computer with an older version, which knows no levels, puts one it caught into the shared party, or adds to the
    // save what a session earned.
    older(m, [r]) {
      const on = macOf(homeOf(m))!
      if (on.doc.value?.state !== 'live') return
      const store = storeOf(on)
      const ledger = Object.keys(store).find(key => key.startsWith('xp:') && !store.save.folded?.includes(key))
      if (r! < 0.5 && ledger)
        store.save = { ...foldLedger(loadSave(store.save), ledger, loadLedger(store[ledger])), version: SAVE_VERSION }
      else if ((store.save.box?.length ?? 0) < MAX_BOX)
        store.save.box = [
          ...(store.save.box ?? []),
          member(r! < 0.7 ? 'venusaur' : 'pidgey', { id: `old${++ids}`, xp: 0, isCaught: true }),
        ]
      on.doc = { value: { ...on.doc.value, store: JSON.stringify(store) }, version: on.doc.version + 1 }
      Object.assign(parties.get(on.id)!, { store, view: viewOf(store) })
    },
  }
  // As the pages of the palette's dialog allow it: their yes leaves a wish and starts Herdr again.
  async function wish(m: Mac, it: { do: 'share' | 'use' | 'stop'; id?: string; name?: string }) {
    if (!m.run?.game || m.isAsleep) return
    const { game } = m.run
    const own = fileOf(m)
    if (it.do === 'stop' ? !own.shared && !own.wish : own.shared || own.wish?.isOwn) return
    const isOwn = it.do === 'stop' && !own.shared ? { isOwn: true as const } : {}
    // A start that comes before it is seen to be there carries it out, too.
    books.get(m)!.isSettled = false
    if (it.do === 'stop' && own.shared === 'here') {
      if (!isStopped)
        for (const b of books.values()) worth += 20 * b.turns.filter(t => world.now - t.end < PAYS_MS).length
      isStopped = true
    }
    let isLeft = false
    void world
      .on(m, () => game.wish({ ...it, ...isOwn }))
      .then(
        () => (isLeft = true),
        err => log?.(`  no wish: ${err}`),
      )
    await world.advance(5000)
    if (!isLeft || !m.run) return
    log?.(`  ${m.id} starts again to ${it.do}`)
    upset(m, true)
    world.kill(m)
    await world.open(m)
  }

  for (const m of macs) {
    m.agents = [{ address: 't1', status: 'idle', focused: true, folder: null, isLocal: true }]
    await world.open(m)
  }
  await world.advance(15_000)
  for (const [i, step] of steps.entries()) {
    if (found.length) break
    at = i
    world.random = seeded(step.seed)
    const m = macs[step.on]!
    log?.(`${i} ${step.do} ${m.id} +${step.wait}`)
    const act = PLAYS[step.do]
    if (act) {
      const d = !m.isAsleep && desk(m)
      if (d) act(m, d, step.r)
    } else await HAPPENS[step.do]!(m, step.r)
    await world.advance(step.wait)
  }

  // ── In the end ──
  if (!found.length) {
    at = steps.length
    log?.('the end')
    macs.forEach(heal)
    Object.assign(world, { drops: 0, twice: 0, lineMs: 50, diskMs: 2 })
    // A start under way may still fail by what is healed now, and then waits for a press.
    await world.advance(15_000)
    for (const m of macs) {
      // What a start couldn't note on a full disk, the next one does.
      const trouble = m.run?.game?.trouble()
      if (fileOf(m).wish || (trouble && !trouble.isAway)) (upset(m, true), world.kill(m))
      upset(m)
      await world.open(m)
    }
    await world.advance(4 * 60_000)
    for (const m of macs) {
      const { game } = m.run!
      const own = fileOf(m)
      const home = own.shared?.id ? macOf(own.shared.id)! : m
      const trouble = game.trouble()
      if (home !== m && home.doc.value?.state !== 'live') {
        // Two games that woke in the same millisecond ask at once from then on, and one gets no answer.
        if (!m.twin && !/no longer shares a party/.test(trouble?.text ?? ''))
          wrong(`${m.id} doesn't say that ${home.id} shares nothing: ${trouble?.text}`)
        continue
      }
      if (trouble) {
        wrong(`${m.id} is away for good: ${trouble.text}`)
        continue
      }
      const d = desk(m)
      if (!d) {
        wrong(`${m.id} shows nothing`)
        continue
      }
      const { view } = parties.get(home.id)!
      for (const [id, xp] of view.xp) if (xp < leastOf(view.mons.get(id)!, view.save)) wrong(`${id} has ${xp} XP still`)
      const shown = {
        party: d.party.map(p => [p.id, p.species, p.level, p.held?.id]),
        box: d.box.map(p => [p.id, p.species, p.level, p.held?.id]),
        money: d.money,
        bag: Object.fromEntries(d.bag.map(b => [b.id, b.count])),
      }
      const of = (list: Member[]) => list.map(p => [p.id, p.species, level(view.xp.get(p.id)!), p.heldItem])
      const kept = {
        party: of(view.save.party),
        box: of(view.save.box ?? []),
        money: view.money,
        bag: view.save.bag ?? {},
      }
      if (!isDeepStrictEqual(JSON.parse(JSON.stringify(shown)), JSON.parse(JSON.stringify(kept))))
        wrong(`${m.id} shows another party than ${home.id} keeps:\n${JSON.stringify(shown)}\n${JSON.stringify(kept)}`)
    }
    for (const it of ever) if (it.act && it.writes > 1) wrong(`${it.id} was made ${it.writes} times`)
    // Those Herdr ended with, too: the note of them outlives it.
    const open = ever.filter(it => it.act && it.isMade === undefined && (!it.answer || (it.answer as Answer).isUnsure))
    for (const it of open) for (const m of macs) if (it.by === m.id) settle(m, it)
    await world.advance(60_000)
    for (const it of open)
      if (it.isMade === undefined && it.on === homeOf(macOf(it.by!)!) && !macOf(it.by!)!.run!.game.trouble())
        wrong(`nobody can tell what became of ${it.id}`)
    // Each party pays for all the agents its computer sees, and a reply told of late may be the turn's that was paid. A
    // party at rest earns nothing, and what is being written as a computer goes to sleep can be lost.
    // On the one that keeps the party, a write that fails can be the pay's own.
    const homes = new Set(macs.map(homeOf))
    // Nor does a commit earn anything that git alone knows of, outside a turn.
    const isInTheWay = (s: Step) =>
      [...CALM, 'reply', 'rest', 'day'].includes(s.do) ||
      (s.do === 'commit' && s.r[1]! < 0.2) ||
      (s.do === 'flaky' && homes.has(macs[s.on]!.id))
    const { paid } = parties.get([...homes][0]!)!
    if (homes.size === 1 && !steps.some(isInTheWay) && paid !== worth)
      wrong(`₽ ${paid} paid for ₽ ${worth} of work, with nothing in the way`)
    // A party at rest earns nothing.
    if (!steps.some(s => s.do === 'rest')) {
      let [got, least, isCounted] = [0, 0, true]
      for (const [m, b] of books) {
        const { paid: there, open, inDoubt } = owedBy(m)
        const told = b.lines.reduce((n, it) => n + it.xp, 0)
        const sure = told - b.lost + 2 * b.turns.filter(it => it.isSure).length
        got += parties.get(m.id)!.paid / 10 + open
        least += sure
        if (b.most) isCounted = false
        log?.(`  ${m.id}: ${there} XP paid, ${open} owed, of ${sure} to ${told + b.most}`)
        if (b.isSettled && (there + open < sure || there + open > told + b.most))
          wrong(`${m.id} earned ${sure} to ${told + b.most} XP, and ${there} are paid and ${open} owed`)
        const left = inDoubt.filter(id => id !== homeOf(m) && id !== 'here')
        if (left.length && !m.toasts.some(text => /may not have/.test(text)))
          wrong(`${m.id} doesn't say that nobody knows whether ${left} got what it earned`)
      }
      if (
        got < least ||
        (isCounted &&
          got !== least &&
          got > [...books.values()].reduce((n, b) => n + b.lines.reduce((all, it) => all + it.xp, 0), 0))
      )
        wrong(`${least} XP and more were earned, and ${got} are paid or owed`)
    }
  }
  for (const m of macs) world.kill(m)
  ;[Date.now, Math.random, console.error, console.warn] = real
  return found
}

/** The shortest of `steps` that still goes wrong. */
export async function shorten(steps: Step[], isWrong: (steps: Step[]) => Promise<boolean>) {
  let now = steps
  for (let size = Math.ceil(now.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2))
    for (let i = 0; i < now.length;) {
      const less = [...now.slice(0, i), ...now.slice(i + size)]
      if (await isWrong(less)) now = less
      else i += size
    }
  return now
}
