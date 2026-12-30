// The save as the five windows read it (desk.ts). What no window has asked for isn't built: Herdr cuts off work over 50 ms.
import { LANDSCAPES, PHASES } from './backdrop'
import { ballsNow } from './catch'
import type { Moment } from './catch'
import type { Desk, DexRow, EvoStep, Growth, Into, Mon, MonDetail, Next, RegionRow, ShelfItem, Thing } from './desk'
import { isWildForm, typesOf, weightOf } from './encounter'
import { dueStages, evolvedForm, FRIENDSHIP_MS, timeMatches } from './evolution'
import type { Stage } from './evolution'
import { comesFrom, evolvers, growsByItself, onlyFor, stagesOf } from './evolutions'
import type { Only } from './evolutions'
import { forSale, FREE_BALL, itemById, itemName, ITEMS, MAX_BAG } from './items'
import { namedKind, slug } from './lookup'
import { DUSK_VISITORS } from './moon'
import { isRegional, regionPool, REGIONS } from './region'
import type { Region } from './region'
import {
  ALWAYS,
  bagFull,
  balanceOf,
  displayName,
  evolvesText,
  formatMoney,
  formatSpan,
  friendship,
  isBoxFull,
  level,
  MAX_BOX,
  MAX_LEVEL,
  MAX_PARTY,
  orList,
  speciesName,
  TIME_TEXT,
  titleCase,
  untimed,
  xpToNext,
} from './save'
import type { DexEntry, Member, Save } from './save'
import { SPECIES } from './species-data'
import {
  DEX_INDEX,
  dueStarter,
  nextOf,
  regionById,
  regionOf,
  requiredSeen,
  speciesIn,
  TICKET_PRICE,
  ticketState,
  TRAVEL_REGIONS,
} from './travel-regions'

// `save`: as the party stands, with the XP and the time together of every session. `cash`: the ledgers' unfolded ₽.
// `ball`: the one chosen on this computer. `moment`: for the balls' chances; without it nobody is out.
export type Standing = {
  save: Save
  cash: number
  now: Desk['now']
  isFullMoon: boolean
  ball?: string
  moment?: Moment
}

export const NAMES = Object.keys(SPECIES)
export const sentence = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}.`
const numberOf = (species: string) => (DEX_INDEX.get(species) ?? -1) + 1
const formsOf = (species: string) => Object.keys(SPECIES[species]?.forms ?? {})
// More forms of one species than this to evolve into are only looks, which the game picks (Vivillon's patterns).
export const MAX_FORM_PICKS = 3
const RESTING = 'Your Pokémon are resting.'
/** Stones work on it all the same. */
export const HELD_BACK = "It holds an Everstone, so it won't evolve by itself."

const thing = (id: string): Thing => ({ id, name: itemName(id), color: itemById(id)?.color ?? '' })
const isSame = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
const unique = <T>(list: T[]) =>
  list.length < 2 ? list : [...new Map(list.map(it => [JSON.stringify(it), it])).values()]
const once = <T>(make: () => T) => {
  let made: { it: T } | undefined
  return () => (made ??= { it: make() }).it
}

// ── What it evolves into ──

const formAfter = (s: Stage, form: string) => evolvedForm(s, form, formsOf(s.species))

type Evolver = Pick<Member, 'species' | 'form' | 'gender'>
/** Whether the forms of `species` that `all` its stages lead one of `form` to are only looks. */
export const isLooks = (all: Stage[], species: string, form: string) =>
  all.length > MAX_FORM_PICKS &&
  new Set(all.flatMap(s => (s.species === species ? [formAfter(s, form)] : []))).size > MAX_FORM_PICKS
// The species and forms `some` of its stages lead to, those that are only looks as one.
function targets(some: Stage[], { species: from, form, gender }: Evolver) {
  const all = stagesOf(from, form, gender)
  return unique(
    some.map(s => {
      const only = gender === undefined ? onlyFor(from, form, s) : undefined
      return {
        species: s.species,
        form: isLooks(all, s.species, form) ? 'regular' : formAfter(s, form),
        ...(only ? { only } : {}),
      }
    }),
  )
}

// The one time some stages happen at, in words: none for a Sweet, which has a way for every time.
function onlyTimeOf(some: Stage[]) {
  const [time, ...others] = new Set(some.map(timeOf))
  return time && !others.length ? { when: TIME_TEXT[time] } : {}
}
const timeOf = ({ way }: Stage) => ('time' in way ? way.time : undefined)
const itemOf = ({ way }: Stage) => (way.kind === 'item' || way.kind === 'hold' ? way.item : undefined)

// ── Did anything shown change ──

const SHOWN = [
  'id',
  'species',
  'form',
  'isShiny',
  'xp',
  'heldItem',
  'gender',
  'isCaught',
  'evolvedAt',
  'nickname',
] as const satisfies (keyof Member)[]
// Time together goes on by itself: only when it is enough to evolve does it count as a change.
const isFriend = (m: Member) => (m.togetherMs ?? 0) >= FRIENDSHIP_MS
const isSameMons = (a: Member[] = [], b: Member[] = []) =>
  a === b ||
  (a.length === b.length &&
    a.every((m, i) => {
      const o = b[i]!
      return m === o || (SHOWN.every(k => m[k] === o[k]) && isFriend(m) === isFriend(o))
    }))
function isSameDex(a: Save['dex'], b: Save['dex']) {
  if (a === b) return true
  const names = Object.keys(a)
  return (
    names.length === Object.keys(b).length &&
    names.every(n => {
      const [x, y] = [a[n]!, b[n]]
      return x === y || (y && x.seen === y.seen && x.caught === y.caught && x.shiny === y.shiny && x.first === y.first)
    })
  )
}
const isSameDesk = (a: Standing, b: Standing) =>
  balanceOf(a.save, a.cash) === balanceOf(b.save, b.cash) &&
  isSame(a.now, b.now) &&
  a.isFullMoon === b.isFullMoon &&
  a.ball === b.ball &&
  isSame(a.moment, b.moment) &&
  a.save.isOff === b.save.isOff &&
  a.save.evolution === b.save.evolution &&
  a.save.region === b.save.region &&
  isSame(a.save.bag, b.save.bag) &&
  isSame(a.save.journey, b.save.journey) &&
  isSameMons(a.save.party, b.save.party) &&
  isSameMons(a.save.box, b.save.box) &&
  isSameDex(a.save.dex, b.save.dex)

let last: { at: Standing; desk: Desk } | undefined

/** The desk for what stands now: the one before, for as long as nothing it shows is different. */
export function deskOf(standing: Standing): Desk {
  if (last && isSameDesk(last.at, standing)) {
    // The time together that `detail` tells is the latest.
    Object.assign(last.at, standing)
    return last.desk
  }
  const at = { ...standing }
  last = { at, desk: build(at, (last?.desk.rev ?? 0) + 1) }
  return last.desk
}

/** The stages `m` is ready for: one in the box as if it stood in the party. */
export function dueOf(
  { save: { party }, now, isFullMoon }: Standing,
  m: Member,
  lv = level(m.xp),
  stages = stagesOf(m.species, m.form, m.gender),
): Stage[] {
  if (!stages.length) return stages
  return dueStages(stages, {
    level: lv,
    phase: now.phase,
    isFullMoon,
    ...(m.heldItem ? { heldItem: m.heldItem } : {}),
    togetherMs: m.togetherMs ?? 0,
    party: party.map(p => p.species),
    partyTypes: party.flatMap(p => typesOf(p.species, p.form)),
  })
}

/** `growth` for a change being made on a save that no window shows yet. */
export const growthOf = (at: Standing, id: string): Growth[] | null => build(at, 0).detail(id)?.growth ?? null

// ── The regions, as the species table has them ──

const regionFacts = once(() =>
  TRAVEL_REGIONS.map((r, i) => {
    const species = speciesIn(r)
    const types = new Map<string, number>()
    for (const n of species) for (const t of SPECIES[n]!.types) types.set(t, (types.get(t) ?? 0) + 1)
    return {
      first: numberOf(species[0]!),
      total: species.length,
      needed: TRAVEL_REGIONS[i + 1] ? requiredSeen(r) : null,
      types: [...types]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([t]) => t),
    }
  }),
)
// What a typed name is looked for in: without its hyphens, as `slug` drops some ("mr mime", "hooh").
const joined = (name: string) => name.replaceAll('-', '')
const searched = once(() => NAMES.map(joined))
/** What is looked for, without what a number is written with: "#25", "No. 025". */
export const soughtIn = (text: string) => text.trim().replace(/^(#|no\.?(?=\s*\d))\s*/i, '')
/** A species' number as the games write it. */
export const no = (n: number) => `${n}`.padStart(3, '0')
/** Whether digits that were typed are, or begin, a species' number. */
export const isNo = (typed: string, n: number) => /^\d{1,4}$/.test(typed) && (+typed === n || no(n).startsWith(typed))
export const regionIn = (desk: Desk, id: string | null | undefined) => desk.regions.find(r => r.id === id)

function build(at: Standing, rev: number): Desk {
  const { save, now, isFullMoon } = at
  const { journey, dex, party, box = [], bag = {} } = save
  const money = balanceOf(save, at.cash)
  const isSeen = (species: string) => Object.hasOwn(dex, species)
  const hush = (text: string) => hushed(text, isSeen)

  // ── Pokémon ──

  const intoOf = ({ species, form, only }: { species: string; form: string; only?: Only }): Into => ({
    number: numberOf(species),
    form,
    name: isSeen(species) ? displayName(species, form) : null,
    ...(only ? { only } : {}),
  })
  // Of a regional form and the Pokémon's own, the one the game takes: a Thunder Stone has one result.
  const intosOf = (some: Stage[], m: Evolver): Into[] =>
    some.length
      ? targets(
          regionPool(some, s => formAfter(s, m.form), m.form, save.region),
          m,
        ).map(intoOf)
      : []

  const due = (m: Member, lv?: number) => dueOf(at, m, lv)
  const mon = (m: Member, place: Mon['place'], i: number): Mon => {
    const kind = displayName(m.species, m.form)
    return {
      id: m.id,
      place,
      at: i,
      species: m.species,
      form: m.form,
      number: numberOf(m.species) || null,
      region: regionOf(m.species)?.id ?? null,
      name: m.nickname ?? kind,
      kind,
      level: level(m.xp),
      isShiny: m.isShiny,
      ...(m.gender === undefined ? {} : { gender: m.gender }),
      types: typesOf(m.species, m.form),
      ...(m.heldItem ? { held: thing(m.heldItem) } : {}),
      // Asked of a few at most: worked out for 960 it is half the time the box takes.
      get ready() {
        return !numberOf(m.species) ? 'unknown' : due(m).length ? 'yes' : 'no'
      },
    }
  }
  const partyMons = party.map((m, i) => mon(m, 'party', i))
  const boxMons = once(() => box.map((m, i) => mon(m, 'box', i)))
  const yoursThat = (isIt: (m: Member) => boolean) => [
    ...partyMons.filter((_, i) => isIt(party[i]!)),
    ...box.flatMap((m, i) => (isIt(m) ? [boxMons()[i]!] : [])),
  ]

  function growth(m: Member, isInParty: boolean): Growth[] {
    const isStopped = m.heldItem === 'everstone'
    const stop = !isInParty ? 'Only a Pokémon in your party can evolve.' : save.isOff ? RESTING : undefined
    const stages = stagesOf(m.species, m.form, m.gender)
    const { heldItem: _, ...freed } = m
    const ready = due(isStopped ? freed : m)
    const items = new Set(stages.flatMap(({ way }) => (way.kind === 'item' ? [way.item] : [])))
    const isNow = ({ way }: Stage) => way.kind === 'item' && timeMatches(way.time, now.phase, isFullMoon)
    // It holds back no stone, as in the game.
    const wait = stop ?? (isStopped ? HELD_BACK : undefined)
    return [
      ...intosOf(ready, m).map(into => ({ into, ...(wait ? { off: wait } : {}) })),
      ...[...items].flatMap(id => {
        const by = stages.filter(({ way }) => way.kind === 'item' && way.item === id)
        const usable = by.filter(isNow)
        const time = by.flatMap(({ way }) => ('time' in way && way.time ? [TIME_TEXT[way.time]] : []))[0]
        const off = stop ?? (usable.length ? undefined : `Only ${time}.`)
        const item = { ...thing(id), count: bag[id] ?? 0 }
        const how = { item, ...(time ? { when: time } : {}), ...(off ? { off } : {}) }
        return intosOf(usable.length ? usable : by, m).map(into => ({ into, ...how }))
      }),
    ]
  }

  function nextFor(m: Member): Next[] {
    // A Shedinja comes along.
    const stages = stagesOf(m.species, m.form, m.gender).filter(({ way }) => way.kind !== 'shed')
    // Of a regional form and the Pokémon's own, the one the game takes, as in `growth`.
    const isTaken = (s: Stage) => {
      const same = stages.filter(o => isSame(o.way, s.way))
      return regionPool(same, o => formAfter(o, m.form), m.form, save.region).includes(s)
    }
    return unique(
      untimed(stages.filter(isTaken)).map(({ way, ...to }) => {
        const text = [
          way.kind === 'level' && `Lv\u00a0${way.level}`,
          way.kind === 'level' && way.partyType && `with a\u00a0${titleCase(way.partyType)} type`,
          way.kind === 'friendship' && `♥\u00a0${friendship(m.togetherMs ?? 0)}%`,
          way.kind === 'party' && hush(`With ${speciesName(way.species)}`),
          way.kind === 'hold' && 'Held',
          'time' in way && way.time && TIME_TEXT[way.time],
        ].filter(Boolean)
        return {
          into: intosOf([{ way, ...to }], m)[0]!,
          how: hush(evolvesText({ ...m, next: [{ way, ...to }] })),
          ...(text.length ? { text: text.join(' ') } : {}),
          ...('item' in way ? { item: thing(way.item) } : {}),
          ...(way.kind === 'hold' ? { isHeld: true as const } : {}),
        }
      }),
    )
  }

  function offOf(m: Member, isInParty: boolean, isLead: boolean): MonDetail['off'] {
    const needsOne = isInParty && party.length === 1 && 'Your party needs at least one.'
    const isBagFull = m.heldItem !== undefined && (bag[m.heldItem] ?? 0) >= MAX_BAG
    const noRoom = isBagFull && bagFull(itemName(m.heldItem!))
    const why: Record<keyof MonDetail['off'], string | false> = {
      swap: isInParty ? !box.length && 'Your box is empty.' : !party.length && 'Your party is empty.',
      toParty: isInParty ? 'It is in your party.' : party.length >= MAX_PARTY && 'Your party is full. Swap instead.',
      toBox: !isInParty
        ? 'It is in your box.'
        : needsOne || (isBoxFull(save) && `Your box is full (${MAX_BOX}). Release one first, or swap.`),
      lead: isLead && 'It leads now.',
      give: !isInParty && 'Only a Pokémon in your party can be given an item.',
      take: !m.heldItem ? 'It holds nothing.' : noRoom,
      release: needsOne || noRoom,
    }
    return Object.fromEntries(Object.entries(why).filter(([, text]) => text))
  }

  function candyOf(m: Member): MonDetail['candy'] {
    const lv = level(m.xp)
    const next = Math.min(MAX_LEVEL, lv + 1)
    const off =
      lv === MAX_LEVEL
        ? `Already at the top level, ${MAX_LEVEL}.`
        : save.isOff
          ? RESTING
          : bag['rare-candy']
            ? undefined
            : 'You have no Rare Candy.'
    return { level: next, into: lv === next ? [] : intosOf(due(m, next), m), ...(off ? { off } : {}) }
  }

  function evolvesOf(whole: Member, isInParty: boolean): string {
    const { heldItem, ...m } = whole
    const mine = stagesOf(m.species, m.form, m.gender)
    if (heldItem === 'everstone' && growsByItself(m)) return "won't evolve by itself while it holds the Everstone"
    // Of a male Combee: how a female does.
    const stages = mine.length ? mine : stagesOf(m.species, m.form)
    if (!stages.length) return "doesn't evolve"
    const isOwn = m.gender !== undefined && mine.length > 0
    // The times of one way are told together: "at Lv 25 by day or at night". A Burmy evolves at Lv 20 whatever its gender:
    // a way both share names none.
    const ways = new Map<string, { text: string; times: Set<string>; only: Only | undefined }>()
    for (const s of stages) {
      const only = isOwn ? undefined : onlyFor(m.species, m.form, s)
      const isTold =
        s.way.kind === 'item' ? isInParty && !only : mine.length > 0 && dueOf(at, whole, undefined, [s]).length > 0
      if (isTold || s.way.kind === 'shed') continue
      const { time, ...way } = { time: undefined, ...s.way }
      const isSplit = time && time !== 'full-moon'
      const text = evolvesText({ ...m, next: [isSplit ? { ...s, way } : s] }).replace('evolves ', '')
      const key = `${text} ${Boolean(isSplit)}`
      const known = ways.get(key) ?? { text, times: new Set(), only }
      if (isSplit) known.times.add(TIME_TEXT[time])
      ways.set(key, { ...known, only: known.only === only ? only : undefined })
    }
    const texts = [...ways.values()].map(({ text, times, only }) => {
      const when = times.size && times.size < ALWAYS.length ? ` ${orList([...times])}` : ''
      // Before how far a friendship is.
      return text.replace(/( \(.*)?$/, `${when}$1`) + (only ? `, ${only} only` : '')
    })
    return texts.length ? hush(`evolves ${orList(texts)}`) : ''
  }

  function detail(id: string): MonDetail | null {
    // From `at`, not `save`: with the latest time together.
    const place = at.save.party.some(m => m.id === id) ? 'party' : 'box'
    const list = at.save[place] ?? []
    const i = list.findIndex(m => m.id === id)
    const m = list[i]
    if (!m) return null
    const isInParty = place === 'party'
    const isKnown = numberOf(m.species) > 0
    const together = m.togetherMs ?? 0
    return {
      ...mon(m, place, i),
      xp: m.xp,
      toNext: xpToNext(m.xp),
      together: formatSpan(together),
      friendship: friendship(together),
      evolves: isKnown ? evolvesOf(m, isInParty) : '',
      growth: isKnown ? growth(m, isInParty) : null,
      next: nextFor(m),
      ...(isInParty ? { candy: candyOf(m) } : {}),
      off: offOf(m, isInParty, isInParty && i === 0),
    }
  }

  // ── Pokédex ──

  const row = (species: string): DexRow => {
    const seen = isSeen(species) ? dex[species] : undefined
    return {
      number: numberOf(species),
      region: regionOf(species)!.id,
      state: !seen ? 'unseen' : seen.caught ? 'caught' : 'seen',
      species: seen ? species : null,
      name: seen ? speciesName(species) : null,
      types: seen ? SPECIES[species]!.types : [],
      firstSeen: seen?.first || null,
    }
  }
  const rows = once(() => NAMES.map(row))
  const rowsIn = once(() => TRAVEL_REGIONS.map((r, i) => rows().slice(regionFacts()[i]!.first - 1, r.last)))

  function page(number: number, asked = 'regular') {
    const species = NAMES[number - 1]
    if (!species) return null
    const seen: DexEntry | undefined = isSeen(species) ? dex[species] : undefined
    const form = formsOf(species).includes(asked) ? asked : 'regular'
    // Of one not seen not even the type of its form is told.
    const known = seen ? { name: displayName(species, form), types: typesOf(species, form) } : {}
    const region = regionOf(species)!.id
    // Where the game's own odds are at their highest; nowhere, where they are the same everywhere.
    const best = <T>(list: T[], weight: (it: T) => number) => {
      const odds = list.map(weight)
      const [least, most] = [Math.min(...odds), Math.max(...odds)]
      return list.filter((_, i) => odds[i]! > least && odds[i] === most)
    }
    const shown = seen ? form : 'regular'
    const odds = (where: Partial<Desk['now']>) => weightOf(species, shown, { ...now, dex: {}, region, ...where })
    // Drawn before the usual odds count (moon.ts).
    const isOutAtDusk = shown === 'regular' && DUSK_VISITORS.includes(species)
    return {
      ...row(species),
      ...known,
      form,
      seen: seen?.seen ?? 0,
      caught: seen?.caught ?? 0,
      shiny: seen?.shiny ?? 0,
      forms: seen ? formsOf(species) : [],
      isWild: !seen || isWildForm(species, form),
      places: best(LANDSCAPES, landscape => odds({ landscape })),
      times: best(PHASES, phase => (isOutAtDusk && phase === 'dusk' ? Infinity : odds({ phase }))),
      yours: yoursThat(m => m.species === species),
    }
  }

  // One drawing asks for it several times.
  let last: { want: string; found: ReturnType<typeof find> } | undefined
  function search(text: string) {
    const want = slug(soughtIn(text))
    if (last?.want !== want) last = { want, found: find(joined(want), want) }
    return last.found
  }
  function find(want: string, text: string) {
    if (!want) return { rows: [], yours: [] }
    const yours = yoursThat(m => m.nickname !== undefined && joined(slug(m.nickname)).includes(want))
    const nicked = new Set(yours.map(m => m.number))
    const isNumber = /^\d+$/.test(want)
    // A form by its own name (`Raichu (Alola)`) is on its species' page.
    const spelled = namedKind(text)
    const formOf = spelled && spelled.form !== 'regular' ? spelled.dex : -1
    const isFound = (name: string, i: number) =>
      nicked.has(i + 1) ||
      i === formOf ||
      (isNumber
        ? isNo(want, i + 1)
        : name === want ||
          // The two Nidoran have one name.
          joined(NAMES[i]!.replace(/-[fm]$/, '')) === want ||
          (name.includes(want) && isSeen(NAMES[i]!)))
    return { rows: searched().flatMap((name, i) => (isFound(name, i) ? [row(NAMES[i]!)] : [])), yours }
  }

  // ── Mart and Region ──

  // By item: what each stage it is for leads to.
  const usesOf = (m: Evolver) => {
    const stages = stagesOf(m.species, m.form, m.gender)
    return [...new Set(stages.map(itemOf))].flatMap(item => {
      const by = stages.filter(s => itemOf(s) === item)
      return item ? intosOf(by, m).map(into => ({ item, into, ...onlyTimeOf(by) })) : []
    })
  }
  const shelf = once((): ShelfItem[] => {
    const uses = new Map<string, ShelfItem['uses']>()
    const add = <T>(to: Map<string, T[]>, key: string, it: T) => {
      const list = to.get(key)
      if (list) list.push(it)
      else to.set(key, [it])
    }
    for (const it of evolvers())
      if (isSeen(it.species) && it.stages.some(itemOf))
        for (const { item, ...use } of usesOf(it))
          add(uses, item, { from: intoOf({ species: it.species, form: it.form }), ...use })
    const fits = new Map<string, ShelfItem['fits']>()
    // Twins fit the same items.
    const known = new Map<string, ReturnType<typeof usesOf>>()
    for (const m of [...party, ...box]) {
      const key = `${m.species}|${m.form}|${m.gender}`
      const mine = known.get(key) ?? usesOf(m)
      known.set(key, mine)
      for (const { item, ...use } of mine) add(fits, item, { id: m.id, ...use })
    }
    const isPartial = [...party, ...box].some(m => !numberOf(m.species))
    const goods = forSale().map((i): ShelfItem => {
      const owned = bag[i.id] ?? 0
      const most = Math.max(0, Math.min(MAX_BAG - owned, Math.floor(money / i.price)))
      const off = owned >= MAX_BAG ? bagFull(i.name) : `You need ${formatMoney(i.price - money)} more.`
      return {
        ...thing(i.id),
        tab: i.tab,
        kind: i.kind,
        price: i.price,
        text: hush(i.text),
        owned,
        most,
        ...(most ? {} : { off }),
        fits: fits.get(i.id) ?? [],
        uses: uses.get(i.id) ?? [],
        isPartial: isPartial && i.kind !== 'candy',
      }
    })
    return [...goods, ...TRAVEL_REGIONS.map(ticket)]
  })

  const next = nextOf(journey)
  const regions = once(() =>
    TRAVEL_REGIONS.map((r, i): RegionRow => {
      const { first, total, needed, types } = regionFacts()[i]!
      const met = NAMES.slice(first - 1, r.last).filter(isSeen)
      const seen = met.length
      return {
        id: r.id,
        name: r.name,
        color: r.color,
        first,
        last: r.last,
        isHere: journey.current === r.id,
        ticket: ticketState(journey, dex, r),
        seen,
        caught: met.filter(n => dex[n]?.caught).length,
        total,
        needed,
        toSee: Math.max(0, (needed ?? 0) - seen),
        types,
        starters: r.starters.map(row),
      }
    }),
  )
  function ticket(r: (typeof TRAVEL_REGIONS)[number], i: number): ShelfItem {
    const { ticket: state } = regions()[i]!
    const before = regions()[i - 1]
    const off = journey.isUndecided
      ? 'Choose first: keep your save, or start fresh.'
      : state === 'owned'
        ? 'You own this ticket.'
        : state === 'unavailable'
          ? r === next
            ? `See ${before?.toSee} more Pokémon in ${before?.name} first.`
            : next
              ? `${next.name} comes first.`
              : 'See more Pokémon first.'
          : money < TICKET_PRICE && `You need ${formatMoney(TICKET_PRICE - money)} more.`
    return {
      id: `ticket-${r.id}`,
      name: `${r.name} ferry ticket`,
      color: r.color,
      tab: 'Tickets',
      kind: 'ticket',
      price: TICKET_PRICE,
      text: `Sails you to ${r.name} and back, as often as you like.`,
      owned: state === 'owned' ? 1 : 0,
      most: off ? 0 : 1,
      ...(off ? { off } : {}),
      fits: [],
      uses: [],
      isPartial: false,
      ticket: { region: r.id, state },
    }
  }

  const partnerOf = dueStarter(journey)
  return {
    rev,
    party: partyMons,
    get box() {
      return boxMons()
    },
    money,
    bag: ITEMS.flatMap(i => (bag[i.id] ? [{ ...thing(i.id), kind: i.kind, count: bag[i.id]! }] : [])),
    get regions() {
      return regions()
    },
    next: next?.id ?? null,
    partner: partnerOf
      ? {
          region: partnerOf,
          choices: regionById(partnerOf).starters.map(species => ({
            species,
            number: numberOf(species),
            name: speciesName(species),
            types: SPECIES[species]!.types,
          })),
        }
      : null,
    now,
    isResting: save.isOff === true,
    isAuto: save.evolution === 'auto',
    isUndecided: journey.isUndecided === true,
    ...(save.region ? { region: save.region } : {}),
    detail,
    dex: region => (region ? rowsIn()[TRAVEL_REGIONS.findIndex(r => r.id === region)]! : rows()),
    page,
    search,
    shelf,
    balls: ballsNow(bag, at.ball ?? FREE_BALL, at.moment ?? { phase: now.phase, wild: null }),
  }
}

// Some of the game's sentences name a species ("An item to be held by Clamperl"): one not seen yet is, in the games' own
// words, a certain Pokémon.
const hushed = (text: string, isSeen: (species: string) => boolean) =>
  text.replace(/(?:\ban? )?(?:Galarian )?\b([A-Z][a-z]+)/g, (all, name: string) => {
    const species = name.toLowerCase()
    return DEX_INDEX.has(species) && !isSeen(species) ? 'a certain Pokémon' : all
  })

// ── Families ──

/**
 * The family of a species, for `desk`: one tree from its first stage, and one for each form of that which evolves its own
 * way. Empty for a number there is no species of.
 */
export function familyOf(desk: Desk, number: number): EvoStep[] {
  const rows = desk.dex()
  let first = NAMES[number - 1]
  if (!first) return []
  for (let before = comesFrom(first); before; before = comesFrom(before)) first = before
  const isSeen = (species: string) => rows[numberOf(species) - 1]?.state !== 'unseen'
  const wayTo = (s: Stage, only: Only | undefined, rest: string): EvoStep['ways'][number] => {
    // Without how far one of yours is.
    const text = hushed(evolvesText({ ...BLANK, next: [s] }), isSeen).replace(/^evolves | \(.*/g, '')
    return {
      text: s.way.kind === 'shed' ? 'comes along' : `${text}${only ? `, ${only} only` : ''}${rest}`,
      ...(itemOf(s) ? { item: itemOf(s)! } : {}),
      ...(only ? { only } : {}),
    }
  }
  const step = (species: string, form: string, ways: EvoStep['ways']): EvoStep => {
    const known = rows[numberOf(species) - 1]!
    const stages = stagesOf(species, form)
    // What decides between `s` and another way into its species: the other's time, or in the same way the region whose
    // forms are chosen.
    const restOf = (s: Stage) => {
      const time = stages.flatMap(o => (o.species === s.species && timeOf(o)) || [])[0]
      if (time && !timeOf(s)) return `, not ${TIME_TEXT[time]}`
      const same = stages.filter(o => isSame(o.way, s.way))
      const isIn = (r?: Region) => regionPool(same, o => formAfter(o, form), form, r).includes(s)
      if (isIn(desk.region) || !isSeen(s.species)) return ''
      return ` after Pokemon… › region ${isIn() ? 'kanto' : REGIONS.find(isIn)}`
    }
    return {
      ...known,
      name: known.name && displayName(species, form),
      form,
      ways,
      next: targets(stages, { species, form })
        .map(to => {
          const by = stages.filter(s => isSame(targets([s], { species, form })[0], to))
          return step(to.species, to.form, unique(untimed(by).map(s => wayTo(s, to.only, restOf(by[0]!)))))
        })
        .sort((a, b) => a.number - b.number),
    }
  }
  const own = [...evolvers()].flatMap(it => (it.species === first && it.form !== 'regular' ? [it.form] : []))
  const plain = step(first, 'regular', [])
  // A Flabébé of another colour evolves as the plain one does.
  const isOwnWay = (it: EvoStep) => isRegional(it.form) || waysIn(it) !== waysIn(plain)
  return [plain, ...own.map(form => step(first, form, [])).filter(isOwnWay)]
}
const waysIn = ({ number, ways, next }: EvoStep): string => JSON.stringify([number, ways, next.map(waysIn)])
const BLANK: Member = { id: '', species: '', form: 'regular', isShiny: false, xp: 0, evolutions: 0 }
