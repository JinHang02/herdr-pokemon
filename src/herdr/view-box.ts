// The PC Box: every boxed Pokémon in one list, and beside the chosen one the party of three, each with its own Swap. The
// Party (view-party.ts) is the same place without the list, and shares what can be done with one.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
import type { Context, Element } from 'gpui-kit'

import type { Act, Desk, Growth, Mon, MonDetail } from '../game/desk'
import { isNo, NAMES, no, regionIn, soughtIn } from '../game/desk-read'
import { growsByItself } from '../game/evolutions'
import { namedKind } from '../game/lookup'
import { nicknameError, readNickname } from '../game/nickname'
import { formName, MAX_BOX, MAX_PARTY, orList, speciesName, titleCase } from '../game/save'
import type { Save } from '../game/save'
import {
  artwork,
  button,
  card,
  cardFace,
  chips,
  count,
  dropPlace,
  empty,
  field,
  header,
  icon,
  markOf,
  message,
  note,
  paintOf,
  section,
  select,
  side,
  top,
  typeIcon,
} from './kit'
import { widthOf } from './look'
import type { ButtonProps, CardProps, Dragging, Mark, Picture, Spot, Ui } from './kit'
import { candyTold, gifts, nameRow, placeRow, tiles, twinsSheet, waysSheet } from './own-tiles'
import { evolveQuestion, formAt, intoName, longName, named, partnerQuestion, placeOf } from './window'
import type { Choice, Group, Hands, Place, Question, View } from './window'

export type BoxPlace = Place & {
  sort: 'box' | 'level' | 'number' | 'name'
  type: string
  region: string
  only: '' | 'shiny' | 'item'
  /** Those of one kind, whatever else is set. */
  species?: string | undefined
  /** The party member whose place somebody from the box is to take. */
  aim?: string | undefined
  /** The nickname being typed. */
  name?: string | undefined
  /** As it was when its field was opened. */
  was?: string | undefined
  /** As it was when it was last sent to be saved. */
  sent?: string | undefined
  /** What is open in the place of the tiles: what there is to give, or all the ways to evolve. */
  edit?: 'item' | 'evo' | undefined
  /** The species whose own are compared, for as long as one of it is chosen. */
  alike?: string | undefined
  /** Which Swap or `candy` is pointed at, and for whom: `1 b7`. `done`: a candy was just used by it. */
  over?: string | undefined
  /** Enter went from the list to the Swaps: Escape goes back there. */
  isAtParty?: boolean | undefined
  /** The first partner looked at. */
  partner?: string | undefined
  /** Said once: boxed ones earn no XP. */
  isTold?: true
}
export type Offer = Choice<BoxPlace>

const [LIST, PARTY] = ['list', 'party']
export const CLEAN = { sort: 'box', type: '', region: '', only: '' } as const

// ── Who is there ──

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9♀♂]/g, '')
// All that can be seen of one on its card.
const looksOf = (m: Mon) => [m.name, m.level, m.gender, m.isShiny, m.held?.id].join()
type Known = {
  byId: Map<string, Mon>
  words: Map<Mon, string>
  looks: Map<string, number>
  kinds: Map<string, Mon[]>
  // What there is to choose by, in the box.
  types: Set<Mon['types'][number]>
  regions: Set<string | null>
}
const known = new WeakMap<Desk, Known>()
function read(desk: Desk): Known {
  const was = known.get(desk)
  if (was) return was
  const now: Known = {
    byId: new Map(),
    words: new Map(),
    looks: new Map(),
    kinds: new Map(),
    types: new Set(desk.box.flatMap(m => m.types)),
    regions: new Set(desk.box.map(m => m.region)),
  }
  for (const m of [...desk.party, ...desk.box]) {
    now.byId.set(m.id, m)
    now.words.set(m, plain(m.name) + (m.name === m.kind ? '' : ` ${plain(m.kind)}`))
    if (m.place === 'box') now.looks.set(looksOf(m), (now.looks.get(looksOf(m)) ?? 0) + 1)
    const kind = now.kinds.get(m.species)
    if (kind) kind.push(m)
    else now.kinds.set(m.species, [m])
  }
  for (const kind of now.kinds.values()) kind.sort(byLevel)
  known.set(desk, now)
  return now
}
export const monOf = (desk: Desk, id: string) => read(desk).byId.get(id)
/** Party and box, the highest level first. */
export const twinsOf = (desk: Desk, m: Mon) => read(desk).kinds.get(m.species) ?? []
/** Its place in the box, when another there looks just the same. */
export const placeIfAlike = (desk: Desk, m: Mon) =>
  m.place === 'box' && read(desk).looks.get(looksOf(m))! > 1 ? `place ${m.at + 1}` : undefined

const called = (m: Mon) => `${named(m)} Lv ${m.level}`
/** In one sentence, for a screen reader. */
export const speechOf = (m: Mon) =>
  [
    m.name,
    m.name !== m.kind && m.kind,
    `level ${m.level}`,
    m.gender,
    m.isShiny && 'shiny',
    m.held && `holding ${m.held.name}`,
    m.place === 'box' ? `in the box, number ${m.at + 1}` : m.at ? 'in your party' : 'leads your party',
  ]
    .filter(Boolean)
    .join(', ')

// ── The list ──

const lower = new Map<string, string>()
const sortKey = (name: string) => lower.get(name) ?? (lower.set(name, name.toLowerCase()), lower.get(name)!)
const byLevel = (a: Mon, b: Mon) => b.level - a.level
const SORTS: Record<Exclude<BoxPlace['sort'], 'box'>, (a: Mon, b: Mon) => number> = {
  level: byLevel,
  number: (a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || byLevel(a, b),
  name: (a, b) => {
    const [x, y] = [sortKey(a.name), sortKey(b.name)]
    return x < y ? -1 : x > y ? 1 : byLevel(a, b)
  },
}

// What is typed looks through all of them again.
const kindOf = (s: BoxPlace) => (s.q.trim() ? undefined : s.species)

let last: { desk: Desk; want: string; groups: Group[] } | undefined
// Every drawing asks for it, and to sort a full box takes half of one.
function list(s: BoxPlace, desk: Desk): Group[] {
  const want = JSON.stringify([s.q, s.species, s.type, s.region, s.only, s.sort, s.aim])
  if (last?.desk !== desk || last.want !== want) last = { desk, want, groups: listed(s, desk) }
  return last.groups
}
function listed(s: BoxPlace, desk: Desk): Group[] {
  const { words } = read(desk)
  const typed = s.q.trim()
  const species = kindOf(s)
  const want = plain(soughtIn(typed)) || typed
  // As the commands read it too: `alolan raichu` where the card says `Raichu (Alola)`, `nidoran f` for Nidoran♀.
  const spelled = namedKind(typed)
  const isSpelled = (m: Mon) => m.species === spelled?.species && ['regular', m.form].includes(spelled.form)
  const fits = (m: Mon) =>
    species
      ? m.species === species
      : (!want || words.get(m)!.includes(want) || isSpelled(m) || isNo(want, m.number ?? 0)) &&
        (!s.type || m.types.includes(s.type)) &&
        (!s.region || m.region === s.region) &&
        (!s.only || (s.only === 'shiny' ? m.isShiny : m.held !== undefined))
  const box = desk.box.filter(fits)
  if (s.sort === 'box') box.reverse()
  else box.sort(SORTS[s.sort])
  const keys = box.map(m => m.id)
  // Found by name though it isn't in the box: nobody has to wonder where it went.
  const party = want && !s.aim ? desk.party.filter(fits).map(m => m.id) : []
  if (!party.length) return [{ keys }]
  return [
    { title: 'In your party', keys: party },
    { title: 'In your box', keys },
  ]
}

/** What stands in the list's place while it is empty. `isAll`: no filter is to blame. */
export function nothing(s: BoxPlace, desk: Desk): { title: string; text?: string; isAll: boolean } {
  const species = kindOf(s)
  if (species) return { title: `No ${speciesName(species)} in your box`, isAll: false }
  const on = [
    s.q.trim() && `“${s.q.trim()}”`,
    s.type && titleCase(s.type),
    s.region && regionIn(desk, s.region)?.name,
    s.only && (s.only === 'shiny' ? 'Shiny' : 'Has item'),
  ].filter(Boolean) as string[]
  if (desk.box.length && on.length) {
    const last = on.pop()
    return { title: `Nothing for ${on.length ? `${on.join(', ')} and ` : ''}${last}`, isAll: false }
  }
  return { title: 'Your box is empty', text: 'When your party has three, new catches come here.', isAll: true }
}

// ── What can be done ──

/** What a swap or a move will do, before it is done. `out`: who leaves; nobody without. */
export function joins(m: Mon, out: Mon | undefined, desk: Desk, isTold: boolean): string {
  return [
    `${called(m)} joins${out?.at === 0 ? ' and leads' : ''}.`,
    out ? `${called(out)} goes to the box${out.held ? ` with its ${out.held.name}` : ''}.` : 'Nobody leaves.',
    out && !isTold && 'Boxed ones earn no XP.',
    desk.isAuto && !desk.isResting && m.ready === 'yes' && 'It may evolve as soon as it joins.',
  ]
    .filter(Boolean)
    .join(' ')
}

export type Slot = { mon?: Mon; choice?: Offer; isAimed: boolean }
/** The party's three places, each with what a press there does with the chosen one of the box. */
export function slotsOf(s: BoxPlace, desk: Desk): Slot[] {
  const m = monOf(desk, s.at)
  const { party } = desk
  return Array.from({ length: Math.max(MAX_PARTY, party.length) }, (_, i): Slot => {
    const mon = party[i]
    const isAimed = mon !== undefined && mon.id === s.aim
    if (m?.place !== 'box') return { ...(mon ? { mon } : {}), isAimed }
    if (!mon) return { choice: { label: 'Move to party', act: { do: 'move', id: m.id, to: 'party' } }, isAimed }
    const label = `Swap with ${longName(mon, desk)}`
    return { mon, choice: { label, act: { do: 'swap', out: mon.id, in: m.id } }, isAimed }
  })
}

const askOf = ({ into, item }: Growth) => ['evolve', into.number, into.form, item?.id].filter(Boolean).join(' ')

// It is held against every species' name, too slow for more than once a letter.
let checked: { name: string; id: string; desk: Desk; why: string | null } | undefined
/** Why what is typed can't be its nickname; null when it can. */
export function badName(name: string, m: Mon, desk: Desk): string | null {
  if (checked?.name === name && checked.id === m.id && checked.desk === desk) return checked.why
  // Of a save it looks at the nicknames alone.
  const nicked = (list: Mon[]) => list.map(o => ({ id: o.id, ...(o.name === o.kind ? {} : { nickname: o.name }) }))
  const save = { party: nicked(desk.party), box: nicked(desk.box) } as unknown as Save
  const why = nicknameError(save, { id: m.id } as Save['party'][number], name, NAMES)
  checked = { name, id: m.id, desk, why }
  return why
}
/** What becomes of the nickname being typed: nothing when it is as it was. */
export function namedBy(s: BoxPlace, desk: Desk): { act?: Extract<Offer, { act: unknown }>['act']; off?: string } {
  const m = monOf(desk, s.at)
  // A field nobody typed in changes nothing, whoever has given a name meanwhile.
  const name = s.name === s.was ? undefined : s.name && readNickname(s.name)
  if (!m || name === undefined || name === (m.name === m.kind ? '' : m.name)) return {}
  const off = badName(name, m, desk)
  return off ? { off } : { act: { do: 'name', id: m.id, name } }
}

export type Actions = {
  // Of a party member.
  swap?: Offer
  lead?: Offer
  toBox?: Offer
  grow: Offer[]
  /** Items that would make it evolve and that you haven't got: links to the Mart. */
  lacks: Offer[]
  candy?: { choice: Offer; text: string }
  /** The Everstone. */
  still?: Offer
  item?: Offer
  gifts: Offer[]
  /** What each of those gives. */
  givable: Desk['bag']
  name: Offer
  release: Offer
  dex?: Offer
}
/** Every button for the chosen one but those of the three places. Only with somebody chosen. */
export function actionsOf(s: BoxPlace, desk: Desk): Actions {
  const m = desk.detail(s.at)!
  const { id, off } = m
  const isIn = m.place === 'party'
  const nick = m.name === m.kind ? '' : m.name
  const givable = isIn ? desk.bag.filter(b => b.kind === 'hold' && b.count > 0) : []
  const isStill = m.held?.id === 'everstone'
  const all = m.growth ?? []
  const owned = all.filter(g => !g.item || g.item.count > 0)
  const grow = (isIn ? owned : []).map((g): Offer => {
    const isOne = owned.filter(o => o.item?.id === g.item?.id).length === 1
    const verb = g.item ? `Use ${g.item.name}` : 'Evolve'
    const label = isOne ? verb : `${verb}${g.item ? ':' : ' into'} ${intoName(g.into)}`
    return { label, ...(g.off ? { off: g.off } : {}), set: { ask: askOf(g) } }
  })
  const missing = isIn ? all.flatMap(g => (g.item && !g.item.count ? [{ ...g.item, when: g.when }] : [])) : []
  const lacks = missing
    .filter((it, i) => missing.findIndex(o => o.id === it.id) === i)
    .map((it): Offer => ({ label: it.name + (it.when ? `, only ${it.when}` : ''), go: { to: 'mart', at: it.id } }))
  const withOff = (choice: Offer, why?: string): Offer => (why ? { ...choice, off: why } : choice)
  const take: Offer | undefined =
    m.held && withOff({ label: `Take ${m.held.name}`, act: { do: 'take', id, item: m.held.id } }, off.take)
  const canGrow = m.number !== null && growsByItself(m)
  const release = withOff({ label: 'Release…', isBad: true, set: { ask: 'release' } }, off.release)
  const item =
    !isIn || !isStill || !canGrow
      ? (take ??
        (isIn ? { label: 'Give item', set: { edit: 'item' as const, name: undefined, alike: undefined } } : undefined))
      : undefined
  const { candy } = m
  // What it can become now already is no gain of the level.
  const becomes =
    candy && m.ready !== 'yes' && candy.into.length
      ? orList(candy.into.map(into => into.name ?? "one you haven't seen"))
      : ''
  return {
    ...(isIn
      ? {
          swap: withOff(
            {
              label: 'Swap with a boxed one',
              // A search that found only the party would leave nobody to pick.
              set: { ...(list(s, desk).at(-1)!.keys.length ? {} : { ...CLEAN, q: '', species: undefined }), aim: id },
            },
            off.swap,
          ),
          lead: withOff(
            { label: m.at ? 'Make lead' : 'Leads now', act: { do: 'move', id, to: 'party', at: 0 } },
            off.lead,
          ),
          toBox: withOff({ label: 'Move to box', act: { do: 'move', id, to: 'box' } }, off.toBox),
        }
      : {}),
    grow,
    lacks,
    ...(candy
      ? {
          candy: {
            choice: withOff({ label: 'Use Rare Candy', act: { do: 'candy', id, level: candy.level } }, candy.off),
            text:
              candy.off ??
              `Becomes Lv ${candy.level}${becomes ? ` and ${desk.isAuto ? 'evolves' : 'can then evolve'} into ${becomes}` : ''}. You have ${desk.bag.find(b => b.id === 'rare-candy')?.count}. This can't be undone.`,
          },
        }
      : {}),
    ...(isIn && canGrow
      ? {
          still: isStill
            ? { label: 'Let it evolve', act: { do: 'take', id, item: 'everstone' } }
            : withOff({ label: 'Stop it evolving', act: { do: 'give', id, item: 'everstone' } }, m.held && off.take),
        }
      : {}),
    ...(item ? { item } : {}),
    givable,
    gifts: givable.map(b => ({ label: `${b.name}, ${b.count} in Bag`, act: { do: 'give', id, item: b.id } })),
    name: {
      label: nick ? 'Change nickname' : 'Give nickname',
      set: { name: nick, was: nick, sent: undefined, edit: undefined, alike: undefined },
    },
    release,
    ...(m.number === null ? {} : { dex: { label: 'Open in Pokédex', go: { to: 'dex', ...formAt(m.number, m.form) } } }),
  }
}

/** What the fixed line says while there is no news: what is about to be done. Why nothing can be, it says by itself. */
export function restOf(s: BoxPlace, desk: Desk, off: string | null): string {
  if (off) return ''
  const m = monOf(desk, s.at)
  const aimed = desk.party.find(o => o.id === s.aim)
  return m?.place === 'box' && aimed ? joins(m, aimed, desk, Boolean(s.isTold)) : ''
}

export function question(s: BoxPlace, desk: Desk): Question | null {
  if (s.ask === 'partner') return partnerQuestion(desk, s.partner)
  const m = desk.detail(s.at)
  if (!m || !s.ask) return null
  if (s.ask === 'release') {
    if (m.off.release) return null
    const isOnly = twinsOf(desk, m).length === 1
    const text = [
      m.isShiny && 'It is shiny.',
      isOnly && `It is your only ${speciesName(m.species)}.`,
      "It goes back to the wild. This can't be undone.",
      m.held && m.held.id !== 'everstone' && `Its ${m.held.name} goes back to your Bag.`,
    ]
    return {
      title: `Release ${longName(m, desk, [...desk.party, ...desk.box])}?`,
      text: text.filter(Boolean).join(' '),
      keep: 'Keep',
      yes: `Release ${m.name}`,
      isBad: true,
      act: { do: 'release', id: m.id, as: `${m.species}|${m.form}`, name: m.name, place: m.place },
    }
  }
  const way = m.place === 'party' ? m.growth?.find(g => !g.off && g.item?.count !== 0 && askOf(g) === s.ask) : undefined
  return way ? evolveQuestion(m, way) : null
}

export function menu(s: BoxPlace, desk: Desk, a = monOf(desk, s.at) && actionsOf(s, desk)): Offer[] {
  if (!a) return []
  const slots = slotsOf(s, desk).flatMap(({ choice }) => choice ?? [])
  // Two empty places are one move.
  const swaps = slots.filter((c, i) => slots.findIndex(o => o.label === c.label) === i)
  const rest = [a.swap, a.lead, a.toBox, ...a.grow, a.candy?.choice, a.still, a.item, a.name, a.dex, a.release]
  return [...swaps, ...rest].filter((c): c is Offer => c !== undefined && !c.off)
}

export const still = ({ name: _, edit: _e, over: _o, partner: _p, isAtParty: _i, ...s }: BoxPlace): BoxPlace => s

// ── Dragging ──

/** What it does to drop one there: whom it leaves chosen, and the words for it. Null: nothing. */
export function dropOf(id: string, { zone, key }: Spot, desk: Desk, isTold: boolean) {
  const m = monOf(desk, id)
  const on = monOf(desk, key)
  if (!m || on === m) return null
  const swap = (out: Mon, joiner: Mon) => ({
    at: joiner.id,
    act: { do: 'swap', out: out.id, in: joiner.id } satisfies Act,
    text: joins(joiner, out, desk, isTold),
  })
  if (m.place === 'box') {
    if (on) return on.place === 'party' ? swap(on, m) : null
    if (zone !== PARTY) return null
    return { at: id, act: { do: 'move', id, to: 'party' } satisfies Act, text: joins(m, undefined, desk, isTold) }
  }
  if (on?.place === 'party') {
    const [up, down] = m.at > on.at ? [m, on] : [on, m]
    const leads = down.at ? '' : ` ${named(up)} leads then.`
    const text = `${called(m)} and ${called(on)} change places.${leads}`
    return { at: id, act: { do: 'switch', up: up.id, down: down.id } satisfies Act, text }
  }
  if (on) return swap(m, on)
  if (zone === PARTY || desk.detail(id)?.off.toBox) return null
  const next = m.at ? '' : ` ${desk.party[1]!.name} leads then.`
  return { at: id, act: { do: 'move', id, to: 'box' } satisfies Act, text: `${called(m)} goes to the box.${next}` }
}

// ── Drawing ──

export type Box = Hands<BoxPlace>
const AFTER_SWAP = /^swap-/
// By who stands in the place: another computer may put somebody else there.
const swapAt = ({ party }: Desk, i: number) => `swap-${party[i]?.id ?? `free-${i}`}`

export const pictureFor = (
  { ui, picture }: Pick<Box, 'ui' | 'picture'>,
  m: Pick<Mon, 'species' | 'types'> & Partial<Mon>,
  size = ui.size.picture,
): Picture => ({
  path: picture(m.species, {
    size,
    ...(m.form ? { form: m.form } : {}),
    isShiny: m.isShiny === true,
    gender: m.gender ?? null,
  }),
  mark: m.types[0] ? typeIcon(m.types[0]) : 'ask',
})

export const NEWER = 'This one came from a newer version of the game. It is safe here. Update to see it.'
export const marksOf = (m: Mon): Mark[] => [
  ...(m.held ? [{ icon: 'item' as const, says: `Holds ${m.held.name}` }] : []),
  ...(m.isShiny ? [{ icon: 'shiny' as const, says: 'Shiny' }] : []),
  ...(m.gender ? [{ icon: m.gender, says: titleCase(m.gender) }] : []),
]
/** What a row says of one after its name: the signs first, as not each has them, and the levels are under one another. */
export const cellsOf = (m: Mon) => [...marksOf(m), `Lv ${m.level}`, placeOf(m)]
const faceOf = (hands: Box, m: Mon): Omit<CardProps, 'speech'> => ({
  marks: marksOf(m),
  picture: pictureFor(hands, m),
  name: m.name,
})

export const press = (hands: Box, id: string, choice: Offer, how: Partial<ButtonProps> = {}) =>
  button(hands.ui, { id, isSmall: true, ...hands.deal(choice), ...how })
const doDrop = (hands: Box, drop: ReturnType<typeof dropOf>) => {
  if (drop && hands.act(drop.act))
    hands.set({ at: drop.at, aim: undefined, over: undefined, ...(drop.act.do === 'swap' ? { isTold: true } : {}) })
}
const showAll = (hands: Box) => {
  if (hands.isLinked) hands.unlink()
  hands.set({ ...CLEAN, q: '', species: undefined })
}

function left(hands: Box, m: MonDetail | undefined, a: Actions | undefined): Element[] {
  const { desk, s, ui } = hands
  const { size } = ui
  const species = kindOf(s)
  const groups = list(s, desk)
  const found = groups.at(-1)!.keys.length
  const isAll = !species && !s.q.trim() && !s.type && !s.region && !s.only
  const isInParty = !found && groups.length > 1
  const aim = desk.party.find(m => m.id === s.aim)
  const has = read(desk)
  const types = [...has.types].filter(t => t !== s.type)
  const only = (id: 'shiny' | 'item', label: string) => ({
    id,
    label,
    icon: id,
    isOn: s.only === id,
    onPress: () => hands.set({ only: s.only === id ? '' : id }),
  })
  const filters = species
    ? chips(ui, {
        id: 'only',
        label: 'What is shown',
        chips: [
          {
            id: 'kind',
            label: `Only ${speciesName(species)}`,
            icon: 'x',
            isOn: true,
            onPress: () => (hands.isLinked ? hands.unlink() : hands.set({ species: undefined })),
          },
        ],
      })
    : h_flex()
        .flex_wrap()
        .gap(5)
        .items_center()
        .child(
          select(ui, {
            id: 'type',
            label: 'Type',
            value: s.type,
            options: [
              { value: '', label: 'All types' },
              ...[...types, ...(s.type ? [s.type] : [])].sort().map(t => ({ value: t, label: titleCase(t) })),
            ],
            onPick: type => hands.set({ type }),
          }),
        )
        .child(
          select(ui, {
            id: 'region',
            label: 'Region',
            value: s.region,
            options: [
              { value: '', label: 'All regions' },
              ...desk.regions
                .filter(r => r.id === s.region || has.regions.has(r.id))
                .map(r => ({ value: r.id, label: r.name })),
            ],
            onPick: region => hands.set({ region }),
          }),
        )
        .child(chips(ui, { id: 'only', label: 'Only some', chips: [only('shiny', 'Shiny'), only('item', 'Has item')] }))
  const end = isInParty
    ? count(ui, '', 'In your party')
    : isAll
      ? count(ui, `${found}`, `of ${MAX_BOX}`)
      : count(ui, `${found}`, `${size.isNarrow ? '' : 'found '}of ${desk.box.length}`)
  const hint = aim
    ? message(ui, {
        kind: 'hint',
        text: `Pick the one who takes ${named(aim)}'s place`,
        action: { id: 'noaim', label: 'Cancel', onPress: () => hands.set({ aim: undefined }) },
      })
    : desk.box.length >= MAX_BOX && desk.party.length >= MAX_PARTY
      ? message(ui, { kind: 'hint', text: "Your box is full. Release one, or you can't catch more." })
      : null
  const none = nothing(s, desk)
  return [
    top(ui, [
      header(ui, { title: 'PC Box', back: hands.back, end }),
      h_flex()
        .gap(size.isSmall ? 6 : 8)
        .child(field(ui, { id: 'search', field: hands.field('q'), label: 'Search your Pokémon', leadsTo: LIST }))
        .child(
          select(ui, {
            id: 'sort',
            label: 'Sort by',
            sign: 'sort',
            value: s.sort,
            options: [
              { value: 'box', label: 'Box order' },
              { value: 'level', label: 'Highest level' },
              { value: 'number', label: 'Number' },
              { value: 'name', label: 'Name' },
            ],
            onPick: sort => hands.set({ sort: sort as BoxPlace['sort'] }),
          }),
        ),
      filters,
    ]),
    ...(hint ? [div().id('hint').flex_none().px(size.pad).pb(6).child(hint)] : []),
    found || isInParty
      ? hands.list({ label: 'In your box', zone: LIST })
      : empty(ui, {
          title: none.title,
          ...(none.text ? { text: none.text } : {}),
          ...(none.isAll
            ? {}
            : {
                action: {
                  label: size.isNarrow ? 'Show all' : `Show all ${desk.box.length}`,
                  onPress: () => showAll(hands),
                },
              }),
        }),
    // Under the list, that no card is half covered.
    hands
      .line(
        restOf(s, desk, hands.off),
        (a && candyTold(hands, a)) ?? previewOf(hands, m),
        Boolean(s.aim) && m?.place === 'box',
      )
      .mx(size.pad)
      .my(10),
  ]
}

// Who leads wears the crown.
const led = (ui: Ui, { at }: Mon, card: Element) =>
  card.when(!at, el =>
    el.child(
      div()
        .absolute()
        .left(ui.size.isSmall ? 6 : 8)
        .top(ui.size.isSmall ? 5 : 7)
        .child(markOf({ icon: 'crown', says: 'Leads your party' }, ui.size.isSmall ? 13 : 16, ui.p.ink)),
    ),
  )

// The three, each over its own press, in one place whoever is chosen.
function party(hands: Box, m?: Mon): Element {
  const { desk, s, ui } = hands
  const { size, p } = ui
  const slots = slotsOf(s, desk)
  const aimed = slots.findIndex(slot => slot.isAimed)
  const isBoxed = m?.place === 'box'
  const height = size.isSmall ? 90 : 112
  const cards = slots.map(({ mon }, i) => {
    if (mon)
      return led(
        ui,
        mon,
        card(ui, {
          ...faceOf(hands, mon),
          speech: speechOf(mon),
          id: mon.id,
          zone: PARTY,
          height,
          isChosen: mon.id === m?.id,
          sub: `Lv ${mon.level}`,
          onPress: () => hands.set({ ...still(s), at: mon.id, aim: undefined }),
          menu: () => {
            hands.set({ ...still(s), at: mon.id, aim: undefined })
            return menu({ ...s, at: mon.id }, desk).map(c => hands.deal(c))
          },
        }),
      )
    const spot = { zone: PARTY, key: `empty ${i}` }
    const isOver = ui.dragOf(PARTY, spot.key) === 'over'
    return dropPlace(
      ui,
      h_flex()
        .flex_1()
        .min_w(0)
        .h(height)
        .items_center()
        .justify_center()
        .rounded(size.isSmall ? 14 : 18)
        .border(2)
        .border_dashed()
        .border_color(isOver ? p.ink : p.muted)
        .when(isOver, el => el.bg(p.family.box.fill).text_color(p.family.box.ink))
        .when(!isOver, el => el.text_color(p.muted))
        .text_size(size.text.label)
        .child('Free place'),
      spot,
    )
  })
  // Only what is come upon counts: of the one left behind Herdr may tell later.
  const point = (over: string | undefined, cx: Context) => (hands.set({ over }), cx.notify())
  const swapOf = ({ mon, choice, isAimed }: Slot, i: number) => {
    const deal = hands.deal(choice!)
    return h_flex()
      .id(`over-${i}`)
      .on_hover((isOver, cx) => isOver && point(`${i} ${s.at}`, cx))
      .child(
        press(hands, swapAt(desk, i), choice!, {
          ...(deal.isWaiting ? {} : { label: mon ? 'Swap' : 'Move in' }),
          speech: deal.label,
          group: 'swaps',
          // The last place, not the lead's: that is the dearest one to change by mistake.
          isOn: aimed < 0 ? i === MAX_PARTY - 1 : isAimed,
          // After Undo the one aimed at may be gone from the party.
          kind: aimed >= 0 && !isAimed ? 'quiet' : 'main',
          isWide: true,
          ...(mon && !size.isSmall ? { icon: 'swap' as const } : {}),
          onPress: cx => {
            if (deal.off) return
            // Done with: the keyboard stays, and Escape is for the next layer.
            wasAtParty = false
            hands.set({
              aim: undefined,
              over: undefined,
              isAtParty: undefined,
              ...(mon ? { isTold: true as const } : {}),
            })
            deal.onPress(cx)
          },
        }),
      )
  }
  return h_flex()
    .id('party')
    .gap(8)
    .when(isBoxed, el => el.on_hover((isOver, cx) => !isOver && point(undefined, cx)))
    .children(
      cards.map((el, i) =>
        v_flex()
          .flex_1()
          .min_w(0)
          .gap(6)
          // In a row of its own, as a share of a column would be its height.
          .child(
            h_flex()
              .id(`card-${i}`)
              .when(isBoxed, el => el.on_hover((isOver, cx) => isOver && point(undefined, cx)))
              .child(el),
          )
          .when(isBoxed, el => el.child(swapOf(slots[i]!, i))),
      ),
    )
}

/** What a press on the part pointed at would do. */
export function previewOf({ desk, s, ui }: Box, m?: Mon): string | undefined {
  if (ui.drag?.isOn)
    return (ui.drag.over && dropOf(ui.drag.from.key, ui.drag.over, desk, Boolean(s.isTold))?.text) ?? undefined
  if (m?.place !== 'box') return
  const byKey = ui.isByKeys ? slotsOf(s, desk).findIndex((_, i) => swapAt(desk, i) === ui.at) : -1
  const over = s.over?.endsWith(` ${s.at}`) ? s.over.split(' ')[0] : undefined
  const i = Number(over ?? byKey)
  return i < 0 ? undefined : joins(m, desk.party[i], desk, Boolean(s.isTold))
}

// Where its name is given: a button of its own, or the ⋯.
const nickOf = (m: Mon | undefined) => (m?.place === 'box' ? 'nick' : 'more')
export function naming(hands: Box, m: Mon): Element {
  const { desk, s, ui } = hands
  const line = hands.field('name')
  const { act, off } = namedBy(s, desk)
  const close = (cx: Context) => (hands.set({ name: undefined }), ui.go(nickOf(m), cx))
  // It stays open until the save has the name (`draw`): it may be refused.
  const save = (cx: Context) => {
    // A letter typed in the same moment isn't drawn yet.
    const name = line.text
    const { act, off } = namedBy({ ...s, name }, desk)
    if (off || hands.off) return
    if (!act) close(cx)
    else if (hands.act(act)) hands.set({ sent: name, was: undefined })
  }
  // The second of two at once would close the field that the first has opened, or open it again.
  line.onEnter = cx => (ui.heard('enter'), ui.fire(save, cx))
  const input = field(ui, { id: 'name', field: line, label: `Nickname for ${m.name}` })
  return (
    section(ui, 'Nickname', [
      h_flex()
        .gap(8)
        .child(input)
        .child(
          button(ui, {
            id: 'save',
            label: 'Save',
            ...(act && hands.deal({ label: 'Save', act })),
            kind: 'main',
            isSmall: true,
            ...(off ? { off } : {}),
            onPress: save,
          }),
        )
        .child(
          button(ui, {
            id: 'cancel',
            label: 'Cancel',
            isSmall: true,
            onPress: close,
          }),
        ),
      note(
        ui,
        off ? { text: off, kind: 'bad' } : { text: `One word, up to 12 letters and digits. Empty means ${m.kind}.` },
      ),
    ])
      .id('naming')
      // A click elsewhere saves it as Enter does, and does its own. Not one on Undo: a change saved now would end that. The
      // second of a double click may come when Undo is gone.
      .on_mouse_down_out((_e, cx) => {
        if (!(ui.isOverUndo && (ui.isAgain || ui.stops.some(s => s.id === 'undo')))) save(cx)
        cx.notify()
      })
  )
}

export type Parts = Parameters<typeof side>[1]['parts']
type Drawn = ReturnType<View<BoxPlace>['draw']>
/** All that is under the picture. */
function below(hands: Box, m: MonDetail, a: Actions): Parts {
  const { desk, s, ui } = hands
  const { isSmall } = ui.size
  const isIn = m.place === 'party'
  const width = ui.sideWidth - 2 * (isSmall ? 14 : 22)
  const spaced = (part: () => Element) => () => (isSmall ? part() : part().pt(6))
  if (s.alike === m.species) return [twinsSheet(hands, monOf(desk, m.id)!, twinsOf(desk, m))]
  if (s.edit === 'evo') return [() => waysSheet(hands, m, a, width)]
  const first = [
    () => party(hands, m),
    ...(isIn
      ? [
          spaced(() =>
            div().child(
              placeRow(hands, m, a, {
                kind: 'main',
                onPress: cx => (hands.deal(a.swap!).onPress(cx), ui.go(LIST, cx)),
              }),
            ),
          ),
        ]
      : []),
  ]
  if (s.name !== undefined) return [first, () => naming(hands, m)]
  if (s.edit === 'item') return [first, () => gifts(hands, m, a)]
  // "Held at night" under the picture of the item, or the name of the one it holds over what a press does.
  const isLong = isSmall && m.next.length === 1 && m.next[0]!.item && m.next[0]!.text
  const height = !isSmall ? (ui.size.isShort ? 124 : 150) : isLong || m.held ? 108 : isIn ? 84 : 74
  return [
    [
      ...first,
      spaced(() => div().child(tiles(hands, m, a, { width, height, isSide: true }))),
      ...(isIn ? [] : [spaced(() => div().child(nameRow(hands, m, a)))]),
    ],
  ]
}

// The first minute: whom to begin with, chosen once.
export function partners(hands: Box, { region, choices }: NonNullable<Desk['partner']>): Parts {
  const { desk, s, ui } = hands
  const one = choices.find(c => c.species === s.partner)
  const first = region === 'kanto' && !desk.party.length ? 'first' : regionIn(desk, region)?.name
  const choice: Offer = {
    label: one ? `Choose ${one.name}…` : 'Pick one above',
    ...(one ? {} : { off: 'Pick one of the three first.' }),
    set: { ask: 'partner' },
  }
  return [
    () =>
      section(ui, `Choose your ${first} partner`, [
        h_flex()
          .gap(8)
          .children(
            choices.map(c =>
              card(ui, {
                id: `partner-${c.species}`,
                picture: pictureFor(hands, c),
                name: c.name,
                sub: c.types.map(titleCase).join(', '),
                isChosen: c === one,
                speech: `${c.name}, ${c.types.join(' and ')}`,
                onPress: () => hands.set({ partner: c.species }),
              }),
            ),
          ),
        h_flex()
          .pt(6)
          .child(press(hands, 'partner', choice, { kind: 'main', isWide: true, isSmall: false })),
        note(ui, { text: 'You choose once. The other two can still turn up in the wild.' }),
      ]),
  ]
}

// With nobody chosen there is no picture to leave room for: a low field, as high as the close button.
const bare = (ui: Ui, title: string) =>
  h_flex()
    .flex_none()
    .h(ui.size.isSmall ? 56 : 72)
    .px(ui.size.isSmall ? 14 : 24)
    .items_center()
    .text_size(ui.size.isSmall ? 24 : 32)
    .font_bold()
    .text_color(paintOf([], ui.p.isDark).ink)
    .child(title)

/** Its number, and of one with a nickname what it is, form and all: as much of that as has room beside the close button. */
function overOf({ size, sideWidth }: Ui, m: MonDetail): string {
  const number = `No. ${no(m.number!)}`
  if (m.name === m.kind) return number
  const room = sideWidth - (size.isSmall ? 14 : 24) - 62
  return [`${m.kind}, ${number}`, m.kind].find(text => widthOf(text) * size.text.strong <= room) ?? formName(m.form)
}

function right(hands: Box, m: MonDetail | undefined, a: Actions | undefined): Element {
  const { desk, s, ui } = hands
  if (!m) {
    const paint = paintOf([], ui.p.isDark)
    if (desk.partner && !desk.party.length && !desk.box.length)
      return side(ui, { paint, art: bare(ui, 'Your first partner'), parts: partners(hands, desk.partner) })
    const pick = () =>
      v_flex()
        .pt(ui.size.isSmall ? 24 : 80)
        .gap(10)
        .items_center()
        .text_color(ui.p.muted)
        .font_semibold()
        .child(icon('ball', ui.size.isSmall ? 36 : 56, ui.p.muted))
        .child('Pick a Pokémon')
    return side(ui, { paint, art: bare(ui, ''), parts: [() => party(hands), pick] })
  }
  const place = m.place === 'party' ? (m.at ? 'Party' : 'Lead') : 'Box'
  const { dex } = a!
  const twins = twinsOf(desk, m).length
  const art = artwork(ui, {
    paint: paintOf(m.types, ui.p.isDark),
    picture: pictureFor(hands, m, ui.size.isSmall ? 123 : 208),
    over: dex ? overOf(ui, m) : 'From a newer version',
    ...(dex ? { onOver: hands.deal(dex).onPress, overSays: `${m.kind}, No. ${no(m.number!)}` } : {}),
    name: m.name,
    types: m.types,
    facts: [
      { value: `Lv ${m.level}`, label: place },
      ...(m.gender ? [{ value: '', label: titleCase(m.gender), icon: m.gender }] : []),
      // Not a pill beside the types, which would lie over its face.
      ...(m.isShiny ? [{ value: '', label: 'Shiny', icon: 'shiny' as const }] : []),
    ],
    more:
      twins > 1
        ? {
            id: 'alike',
            icon: 'same',
            label: `${twins}`,
            speech: `Compare your ${twins} ${speciesName(m.species)}`,
            onPress: () => hands.set({ alike: s.alike === m.species ? undefined : m.species }),
          }
        : undefined,
    isLow: true,
  })
  return side(ui, { paint: paintOf(m.types, ui.p.isDark), art, parts: below(hands, m, a!) })
}

export const drag = (hands: Box): Dragging => {
  const { desk, s } = hands
  // Another computer may have sent one of the three to the box meanwhile: dropped, that would swap it back in.
  // Or one from the box into the party: that would change places there.
  const isGone = ({ zone, key }: Spot) => {
    const m = monOf(desk, key)
    return m !== undefined && (zone === PARTY) !== (m.place === 'party')
  }
  const drop = (from: Spot, to: Spot) =>
    isGone(from) || isGone(to) ? null : dropOf(from.key, to, desk, Boolean(s.isTold))
  return {
    picture(from) {
      const m = !hands.off && monOf(desk, from.key)
      if (!m) return null
      const { path, mark } = pictureFor(hands, m)
      // '' too, for one that is there in a moment: without anything under the pointer nothing could be dragged.
      return path || `mods/pokemon/icons/${mark}.svg`
    },
    canDrop: (from, to) => drop(from, to) !== null,
    onDrop: (from, to) => doDrop(hands, drop(from, to)),
  }
}

// The parts of each of what opens in the tiles' place.
const OPENED: Record<string, RegExp> = {
  name: /^(name|save|cancel)$/,
  item: /^(gift-.+|tohold|noitem)$/,
  evo: /^((grow|lack|way)-.+|noevo)$/,
  alike: /^(twin-.+|twins|noalike)$/,
}
let wasAtParty = false
// What was open to type or to pick in at the last drawing, and of whom.
let opened = ''
/**
 * A drawing with what may be open in it: the nickname being typed, or what there is to give. From wherever it was opened, a
 * menu too, it is in sight and has the keyboard; it is the last part of the side.
 * @param next what this drawing changes of the place by itself.
 */
export function withForm(given: Box, next: Partial<BoxPlace>, make: (hands: Box) => Drawn): Drawn {
  const { desk, ui } = given
  // The save has the name that was typed: its field closes.
  const { name, sent } = given.s
  const { act, off } = namedBy(given.s, desk)
  const isNamed = name !== undefined && name === sent && !act && !off
  const { at, edit } = { ...given.s, ...next }
  // It has evolved, or is no longer in the party.
  const of = edit && desk.detail(at)
  const isOver = edit && !(of && (edit === 'evo' ? of.next.length > 1 : of.place === 'party'))
  const now = { ...next, ...(isNamed ? { name: undefined } : {}), ...(isOver ? { edit: undefined } : {}) }
  const s = { ...given.s, ...now }
  const hands = { ...given, s }
  // After the drawing: none may write to a field.
  if (Object.keys(now).length) queueMicrotask(() => given.set(now))
  const m = monOf(desk, s.at)
  const form = s.alike ? 'alike' : s.name !== undefined ? 'name' : (s.edit ?? '')
  // It was closed, by Escape too: the keyboard is where it was opened.
  if (!form && opened.endsWith(` ${s.at}`)) {
    const was = opened.split(' ')[0]!
    if (OPENED[was]!.test(ui.at)) ui.at = { name: nickOf(m), item: 'item', evo: 'ways', alike: 'alike' }[was]!
  }
  const drawn = make(hands)
  if (m && form && opened !== `${form} ${s.at}`) {
    const { child } = ui.stops.findLast(stop => stop.child !== undefined)!
    const at = ui.stops.find(stop => (form === 'alike' ? stop.id === `twin-${s.at}` : stop.child === child))!
    ui.at = at.id
    ui.sideScroll.scroll_to_item(at.child!)
    const { input, text } = hands.field('name')
    // The old name goes with the first letter, what was typed doesn't.
    if (s.name && s.name === m.name) queueMicrotask(() => input.set_selected_range({ start: 0, end: text.length }))
  }
  opened = form && `${form} ${s.at}`
  return drawn
}

export const box: View<BoxPlace, 'box'> = {
  start: desk => ({ at: (desk.box.at(-1) ?? desk.party[0])?.id ?? '', q: '', ...CLEAN }),
  arrive(s, { at, species, isAim }, desk) {
    const next: BoxPlace = { at: s.at, q: '', ...CLEAN, sort: s.sort, ...(s.isTold ? { isTold: true } : {}) }
    if (species) next.species = species
    if (isAim) next.aim = at
    const first = species && (list(next, desk)[0]!.keys[0] ?? desk.party.find(m => m.species === species)?.id ?? '')
    return { ...next, at: at ?? first ?? s.at }
  },
  list,
  nameOf: (key, desk) => monOf(desk, key)?.name ?? null,
  choose: (s, key) => ({ ...still(s), at: key }),
  question,
  escape(s) {
    // It lies over the others.
    if (s.alike) return { ...s, alike: undefined }
    if (s.name !== undefined || s.edit) return { ...s, name: undefined, edit: undefined }
    if (s.isAtParty) return { ...s, isAtParty: undefined }
    return s.aim ? { ...s, aim: undefined } : null
  },
  leave(s) {
    const { aim: _, alike: _a, ...rest } = still(s)
    return rest
  },
  unsaved: (s, desk) => (s.name === s.sent ? {} : namedBy(s, desk)),
  menu,
  fields: { q: 'Name or number', name: 'Nickname' },
  speech(key, desk) {
    const m = monOf(desk, key)
    return m ? speechOf(m) : ''
  },
  drag,
  // Of a joining one nobody has to leave for, it is all there is to say yes to.
  enter(hands) {
    const { desk, s, ui } = hands
    const m = monOf(desk, s.at)
    if (!m || hands.off) return
    ui.isByKeys = true
    ui.sideScroll.scroll_to_item(0)
    if (m.place === 'party') return void (ui.at = 'aim')
    const aimed = desk.party.find(o => o.id === s.aim)
    if (aimed || desk.party.length < MAX_PARTY) {
      // As after a press of that place's button: the keyboard goes along with the one who joins, who leaves the list.
      ui.at = swapAt(desk, aimed ? desk.party.indexOf(aimed) : desk.party.length)
      return doDrop(hands, dropOf(m.id, { zone: PARTY, key: aimed?.id ?? '' }, desk, true))
    }
    // The last place, not the lead's: that is the dearest one to change by mistake.
    ui.at = swapAt(desk, MAX_PARTY - 1)
    hands.set({ isAtParty: true })
  },
  cell(key, hands, look) {
    const { desk, ui } = hands
    const m = monOf(desk, key)
    if (!m) return div()
    const alike = placeIfAlike(desk, m)
    const under = alike ? { under: alike, underSays: `Place ${m.at + 1} in the box` } : {}
    return cardFace(ui, { ...faceOf(hands, m), corner: `Lv ${m.level}`, ...under }, look)
  },
  draw(given) {
    const { desk, ui } = given
    // With an empty box there is no list to choose from: the lead is shown, as right after the first partner joined.
    const lead = !desk.box.length && !monOf(desk, given.s.at) ? desk.party[0] : undefined
    // Compared are those of one kind: with another chosen, no more.
    const { at, alike, aim } = given.s
    const kind = alike && monOf(desk, at)?.species !== alike ? { alike: undefined } : {}
    // Another computer took that one out of the party, or the last one out of the box: nobody is looked for any more.
    const gone = aim && (monOf(desk, aim)?.place !== 'party' || !desk.box.length) ? { aim: undefined } : {}
    return withForm(given, { ...(lead ? { at: lead.id } : {}), ...kind, ...gone }, hands => {
      const { s } = hands
      const m = monOf(desk, s.at)
      if (m?.place === 'party' && AFTER_SWAP.test(ui.at)) ui.at = m.id
      else if (wasAtParty && !s.isAtParty && ui.at !== 'search' && !monOf(desk, ui.at)) ui.at = LIST
      wasAtParty = s.isAtParty === true
      // Once a drawing: it is the dearest part of one.
      const all = desk.detail(s.at) ?? undefined
      const a = all && actionsOf(s, desk)
      return { children: left(hands, all, a), side: right(hands, all, a) }
    })
  },
}
