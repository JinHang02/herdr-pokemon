// The Mart: shelves of items and tickets, what each does for yours, and buying.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
import type { Element } from 'gpui-kit'

import { BALLS } from '../game/catch'
import type { Desk, Into, Mon, ShelfItem } from '../game/desk'
import { regionIn } from '../game/desk-read'
import { typesOf } from '../game/encounter'
import { commas, FREE_BALL, itemById, MAX_BAG, TABS, withArticle } from '../game/items'
import { MAX_LEVEL, orList, speciesName } from '../game/save'
import { SPECIES } from '../game/species-data'
import { walletLabel } from '../game/shop'
import { goodPath } from './goods'
import {
  artwork,
  button,
  chips,
  empty,
  field,
  foot,
  header,
  icon,
  itemFace,
  itemSide,
  mix,
  note,
  pictureOf,
  pressable,
  side,
  stepper,
  top,
  typeIcon,
  wareColumns,
  wareRow,
  widthOf,
} from './kit'
import type { IconName, ItemProps, Paint, Picture, Ui } from './kit'
import { evolveQuestion, formAt, longName, named, nameAmong, withoutHeld } from './window'
import type { Choice, Hands, Place, View } from './window'

export type Shelf = ShelfItem['tab']
// `count` holds for as long as `had` are owned: after a purchase it is 1 again, and after a refusal as it was.
// `about`: the item whose "?" is open.
export type MartPlace = Place & { tab: Shelf; count: number; had: number; about?: string }
// `mon`: whose picture it goes with; `short`: what is written where the label is spoken; `says`: what else is spoken.
type MartChoice = Choice<MartPlace> & { mon?: Mon; short?: string; says?: string }
type Use = MartChoice & { from: Into; into: Into; under?: string }

export const SHELVES: Shelf[] = [...TABS, 'Tickets']
export const EARN = 'Your agents earn ₽ with finished turns, passing tests and commits.'
/** In full up to 99,999, as the rail has no room for more. */
export const shortYen = (n: number) => walletLabel(n).replace(/[🛒 ]/gu, '')
/** Written out while there is room for it, then as the wallet has it: `₽1T`. */
export const yen = (n: number) => (n < 1e9 ? `₽${commas(n)}` : shortYen(n))
// So many at most of what it evolves.
const MOST_LINKS = 8

// "kings rock", "King's Rock", "up-grade" and "poke ball" find what they mean.
const plain = (text: string) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
// "5 am" stays on one line.
const whole = (text: string) => text.replace(/(\d) (?=[ap]m)/g, '$1\u00a0')
const shelfOf = (id: string): Shelf => (id === FREE_BALL ? 'Balls' : (itemById(id)?.tab ?? 'Tickets'))
// What the games' own words leave open: how much. Behind the "?" are theirs.
const LINES: Record<string, string> = {
  'rare-candy': "One level up. It can't be undone.",
  'lucky-egg': 'Its holder gets half as much XP again, from work and from wild ones it defeats.',
  'soothe-bell': 'Its holder grows friendly half again as fast.',
}
const NAMES = Object.keys(SPECIES)
// Nearly black on a dark ground.
const isDim = (id: string, { p }: Ui) => p.isDark && id === 'linking-cord'
// Nobody can buy it: it is there to compare with, and to go back to.
const FREE: ShelfItem = {
  id: FREE_BALL,
  name: 'Poké Ball',
  color: '',
  tab: 'Balls',
  kind: 'ball',
  price: 0,
  text: 'Free, and it never runs out.',
  owned: 0,
  most: 0,
  fits: [],
  uses: [],
  isPartial: false,
}
/** All there is to see on the shelves. */
export const goodsOf = (desk: Desk) => [FREE, ...desk.shelf()]
/** An item's name as the Mart says it: a ticket's is short. */
export const titleOf = (i: ShelfItem, desk: Desk) =>
  i.ticket ? `${regionIn(desk, i.ticket.region)!.name} ticket` : i.name

function shown(s: MartPlace, desk: Desk): ShelfItem[] {
  const goods = goodsOf(desk)
  if (!s.q.trim()) return goods.filter(i => i.tab === s.tab)
  const words = plain(s.q).split(' ').filter(Boolean)
  if (!words.length) return []
  const found = goods.filter(i => words.every(word => plain(i.name).includes(word)))
  // "firestone", only when nothing else is meant: "est" isn't a Fire Stone.
  const joined = (text: string) => plain(text).replaceAll(' ', '')
  return found.length ? found : goods.filter(i => joined(i.name).includes(joined(s.q)))
}

// With nobody chosen, as after a search that found nothing, the first there is.
const chosen = (s: MartPlace, desk: Desk) => {
  const goods = shown(s, desk)
  return s.at ? goods.find(i => i.id === s.at) : goods[0]
}

/** What a card says of an item, in signs, and in whole for a screen reader. */
export function rowOf(i: ShelfItem, desk: Desk, path = goodPath(i.id)): ItemProps {
  const title = titleOf(i, desk)
  const isPoor = desk.money < i.price
  const ball = desk.balls.rows.find(b => b.id === i.id)
  const owned = i.owned >= MAX_BAG ? `${MAX_BAG} in your Bag, full` : `${i.owned} in your Bag`
  const sub = i.owned ? owned : ball && whole(BALLS[i.id]!.hint)
  const inUse = i.id === desk.balls.inUse
  const has = i.ticket?.state
  // Of no use now to who has none and can't buy one.
  const isGood = !has && Boolean(ball?.on && (i.owned || !isPoor))
  const said =
    has === 'owned'
      ? [title, 'Owned']
      : has === 'unavailable'
        ? [title, yen(i.price), waitOf(i, desk)]
        : [
            title,
            sub,
            inUse && 'in use',
            i === FREE ? 'Free' : yen(i.price),
            isGood ? 'Good now' : isPoor && 'Too expensive',
          ]
  const sign: ItemProps['sign'] = isGood
    ? { icon: 'up', isGood: true }
    : inUse || has === 'owned'
      ? { icon: 'ok', isGood: true }
      : has === 'unavailable'
        ? { icon: 'lock' }
        : undefined
  return {
    picture: { path, mark: i.ticket ? 'region' : 'item' },
    title,
    ...(i.owned && !i.ticket ? { owned: i.owned } : {}),
    ...(has === 'owned' ? {} : { end: i === FREE ? 'Free' : yen(i.price) }),
    ...(isPoor && !isGood && has !== 'owned' ? { isPoor } : {}),
    ...(sign ? { sign } : {}),
    speech: said.filter(Boolean).join(', '),
  }
}
function waitOf(i: ShelfItem, desk: Desk) {
  const at = desk.regions.findIndex(r => r.id === i.ticket!.region)
  return i.ticket!.region === desk.next && !desk.isUndecided
    ? `See ${desk.regions[at - 1]!.toSee} more first`
    : 'Not yet'
}

/** One of the party that the item can be used on now, or why not. */
function growthOf(i: ShelfItem, id: string, desk: Desk) {
  return desk.detail(id)?.growth?.find(g => g.item?.id === i.id)
}

const sentence = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}.`
const forOnly = ({ only }: Into) => (only ? `, ${only} only` : '')

function worksOn(i: ShelfItem, desk: Desk): { choices: MartChoice[]; notes: string[] } {
  if (i.ticket || i.kind === 'ball') return { choices: [], notes: [] }
  if (i.kind === 'candy') {
    const notes: string[] = []
    const choices = desk.party
      .filter(m => i.owned && m.level < MAX_LEVEL)
      .map((mon): MartChoice => {
        const { level, into, off } = desk.detail(mon.id)!.candy!
        // What it can become now already is no gain of the level.
        const becomes =
          mon.ready !== 'yes' && into.length ? orList(into.map(it => it.name ?? "one you haven't seen")) : ''
        const then = becomes && `${desk.isAuto ? 'evolves' : 'can then evolve'} into ${becomes}`
        if (off) notes.push(off)
        else if (then) notes.push(`At Lv ${level} ${nameAmong(mon, desk)} ${then}.`)
        return {
          label: `Use on ${nameAmong(mon, desk)}`,
          short: 'Use',
          says: `Becomes Lv ${level}${then ? ` and ${then}` : ''}. This can't be undone.`,
          act: { do: 'candy', id: mon.id, level },
          mon,
          ...(off ? { off } : {}),
        }
      })
    if (!choices.length) notes.push(`Works on anyone in your party below Lv ${MAX_LEVEL}.`)
    return { choices, notes: [...new Set(notes)] }
  }
  const ids = new Map(i.fits.map(f => [f.id, forOnly(f.into)]))
  const inParty = desk.party.filter(m => ids.has(m.id))
  const inBox = desk.box.filter(m => ids.has(m.id))
  const kinds = Map.groupBy(inBox, m => m.species)
  const notes: string[] = []
  const isGiven = i.kind === 'hold' && i.owned > 0
  // Those it does something for first.
  const choices = (isGiven ? [...new Set([...inParty, ...desk.party])] : inParty).map((mon): MartChoice => {
    const whom = nameAmong(mon, desk)
    if (isGiven) {
      // What it holds goes back to the Bag, as when it is taken.
      const has = mon.held?.id === i.id
      const isStuck = !has && mon.held && desk.detail(mon.id)?.off.take
      const stuck = isStuck
        ? `${whom} holds ${withArticle(mon.held!.name)}, which would have to go back, and your Bag can't hold another (${MAX_BAG} already).`
        : undefined
      if (stuck) notes.push(stuck)
      const off = has ? `${whom} holds one already.` : stuck
      const act = { do: 'give' as const, id: mon.id, item: i.id }
      return { label: `Give to ${whom}`, short: has ? 'Has one' : 'Give', act, mon, ...(off ? { off } : {}) }
    }
    const growth = i.kind === 'evolve' ? growthOf(i, mon.id, desk) : undefined
    const why = growth?.off
    if (why) notes.push(why)
    if (!growth || !i.owned) return { label: `${whom}, in your party`, go: { to: 'box', at: mon.id }, mon }
    return {
      label: `Use on ${whom}…`,
      short: 'Evolve',
      set: { ask: `use ${mon.id}` },
      mon,
      ...(why ? { off: why } : {}),
    }
  })
  for (const [species, all] of kinds) {
    const first = all[0]!
    const only = ids.get(first.id)!
    // The link opens all of the species, also those it doesn't work on.
    const total = desk.box.filter(m => m.species === species).length
    const many = all.length < total ? `${all.length} of ${total}` : `${all.length}`
    const kind = all.length < total || all.some(m => m.kind !== first.kind) ? speciesName(species) : first.kind
    const label = all.length > 1 ? `${many} ${kind} in your box` : `${named(first)}, in your box`
    const rest = all.every(m => ids.get(m.id) === only) ? only : ''
    choices.push({
      label: label + rest,
      short: (all.length > 1 ? `${many} ${kind}` : named(first)) + rest,
      go: { to: 'box', at: first.id, species },
      mon: first,
    })
  }
  if (i.kind === 'evolve' && kinds.size && !inParty.length) notes.push('Put one in your party to use it.')
  if (i.kind === 'hold') {
    const times = new Map(i.fits.map(f => [f.id, f.when]))
    for (const { id, kind } of [...inParty, ...inBox])
      if (times.get(id)) notes.push(`${kind} evolves only ${times.get(id)}.`)
    if (!isGiven) notes.push('Any Pokémon can hold it.')
  } else if (!choices.length)
    notes.push(`None of yours can use it now${i.isPartial ? ', as far as this version knows' : ''}.`)
  return { choices, notes: [...new Set(notes)] }
}

export type Ware = {
  item: ShelfItem
  /** Over the name, and the name. */
  over: string
  name: string
  /** What it is for here, where the games' own words say something else. */
  does?: string
  /** What is read of it at once. */
  line?: string
  /** What its "?" opens. */
  about?: string
  works: ReturnType<typeof worksOn>
  /** Of a ball that helps only now and then: whether it does now, and why. */
  moment?: { text: string; isGood: boolean }
  uses: Use[]
  /** How many more species it evolves than are shown. */
  more: number
  /** How a ticket stands that can't be bought. */
  state?: { text: string; isGood: boolean }
  /** How many it buys. 0: it isn't for sale to the person. */
  count: number
  most: number
  /** Beside the button: what is left, or why it is off. */
  why?: string
  isBad: boolean
  /** Of the free ball the same as `use`. */
  main: MartChoice
  map?: MartChoice
  /** Takes a ball into use; off when it is. */
  use?: MartChoice
}
/** All the right side says of what is chosen; null when it isn't in the list, so that nothing unseen is ever bought. */
export function wareOf(s: MartPlace, desk: Desk, off: string | null = null): Ware | null {
  const item = chosen(s, desk)
  if (!item) return null
  const region = regionIn(desk, item.ticket?.region)
  const see = (label: string): MartChoice => ({ label, go: { to: 'region', at: item.ticket!.region } })
  const ball = desk.balls.rows.find(b => b.id === item.id)
  const use: MartChoice | undefined =
    ball && ball.count !== 0
      ? {
          label: 'Use this ball',
          act: { do: 'ball', id: ball.id },
          ...(ball.id === desk.balls.inUse ? { off: 'It is in use.' } : {}),
        }
      : undefined
  const isClosed = item.ticket !== undefined && (desk.isUndecided || item.ticket.state !== 'buyable')
  const most = item.ticket ? 1 : Math.max(1, item.most)
  const count = isClosed ? 0 : s.had === item.owned ? Math.max(1, Math.min(s.count, most)) : 1
  const does =
    item.tab === 'Hold items'
      ? item.kind === 'hold'
        ? "Here it's held to evolve, then used up."
        : "Here it's used to evolve, not held."
      : undefined
  const line = ball ? whole(item.text) : item.ticket ? (isClosed ? undefined : item.text) : (LINES[item.id] ?? does)
  const about = item.ticket
    ? undefined
    : ball
      ? item === FREE
        ? 'It also flies when the ball in use would do no better.'
        : 'It flies only when it beats the free Poké Ball. One that misses comes back, one that hits is used up.'
      : does && item.kind !== 'hold'
        ? withoutHeld(item.text)
        : item.text
  const ware = {
    item,
    over: region ? 'Ferry ticket' : item.tab,
    name: region?.name ?? item.name,
    ...(does ? { does } : {}),
    ...(line ? { line } : {}),
    ...(about ? { about } : {}),
    works: worksOn(item, desk),
    ...(ball && BALLS[ball.id]!.waits
      ? {
          moment: ball.on
            ? { text: `Good now: ${ball.on}.`, isGood: true }
            : { text: sentence(ball.off!), isGood: false },
        }
      : {}),
    ...(use ? { use } : {}),
    uses: item.uses.slice(0, MOST_LINKS).map(({ from, into, when }): Use => {
      const under = [into.only && `${into.only} only`, when && `only ${when}`].filter(Boolean).join(', ')
      return {
        label: `${from.name ?? '???'} › ${into.name ?? '???'}${forOnly(into)}${when ? `, only ${when}` : ''}`,
        says: `${from.name} evolves into ${into.name ?? "one you haven't seen"}${under ? `, ${under}` : ''}`,
        go: { to: 'dex', ...formAt(from.number, from.form) },
        from,
        into,
        ...(under ? { under } : {}),
      }
    }),
    more: Math.max(0, item.uses.length - MOST_LINKS),
    count,
    most,
  }
  if (item === FREE) return { ...ware, isBad: off !== null, ...(off ? { why: off } : {}), main: use! }
  if (isClosed) {
    const isOwned = item.ticket!.state === 'owned'
    const label = isOwned
      ? `See ${region!.name} on the map`
      : desk.isUndecided
        ? 'Choose now'
        : `See what opens ${region!.name}`
    return {
      ...ware,
      isBad: false,
      state: isOwned ? { text: 'You own this ticket.', isGood: true } : { text: item.off!, isGood: false },
      main: see(label),
    }
  }
  const why = off ?? item.off
  const total = count * item.price
  return {
    ...ware,
    isBad: Boolean(why),
    why: why ?? `${yen(desk.money - total)} left`,
    main: { label: `Buy for ${yen(total)}`, act: { do: 'buy', id: item.id, qty: count }, ...(why ? { off: why } : {}) },
    ...(region ? { map: see(`See ${region.name} on the map`) } : {}),
  }
}

const at = (i: ShelfItem | undefined): Pick<MartPlace, 'at' | 'count' | 'had'> => ({
  at: i?.id ?? '',
  count: 1,
  had: i?.owned ?? 0,
})
/** Another shelf: its first, and of the tickets the next one. */
export function toShelf(tab: Shelf, desk: Desk): Partial<MartPlace> {
  const goods = desk.shelf().filter(i => i.tab === tab)
  return { tab, q: '', ...at(goods.find(i => i.ticket && i.ticket.region === desk.next) ?? goods[0]) }
}
/** So many more or fewer; it stops where the purse and the Bag do. */
export const step = (ware: Ware, by: number): Partial<MartPlace> => ({
  count: Math.max(1, Math.min(ware.most, ware.count + by)),
  had: ware.item.owned,
})

export const mart = {
  start: desk => ({ q: '', tab: 'Balls', ...at(desk.shelf().find(i => i.tab === 'Balls')) }),
  arrive(s, goal, desk) {
    const item = goodsOf(desk).find(i => i.id === goal.at)
    return item ? { ...s, q: '', tab: item.tab, ...at(item) } : { ...s, q: '' }
  },
  list: (s, desk) => [{ keys: shown(s, desk).map(i => i.id) }],
  nameOf(key, desk) {
    const item = goodsOf(desk).find(i => i.id === key)
    return item ? titleOf(item, desk) : null
  },
  // Its shelf too: what was found by a search stays chosen when the search goes.
  choose: (s, key) => ({ ...s, at: key, count: 1, ...(key ? { tab: shelfOf(key) } : {}) }),
  question(s, desk) {
    const item = chosen(s, desk)
    const m = desk.party.find(m => s.ask === `use ${m.id}`)
    const growth = item && m && item.owned > 0 && growthOf(item, m.id, desk)
    return growth && !growth.off ? evolveQuestion(m, growth, { title: `Evolve ${nameAmong(m, desk)}?` }) : null
  },
  menu(s, desk) {
    const ware = wareOf(s, desk)
    return ware ? [...new Set([ware.main, ware.map, ware.use, ...ware.works.choices])].filter(c => c !== undefined) : []
  },
  fields: { q: 'Search' },
  // It asks for nothing by itself: the button that pays has the keyboard then.
  enter: ({ ui }) => void Object.assign(ui, { at: 'main', isByKeys: true }),
  speech(key, desk) {
    const item = goodsOf(desk).find(i => i.id === key)
    return item ? rowOf(item, desk).speech : ''
  },
  cell(key, { desk, s, ui, picture }, look) {
    const item = goodsOf(desk).find(i => i.id === key)
    // The games' own picture, and our drawing until it is there.
    const path = picture(key, { size: itemSide(ui.size) }) ?? goodPath(key)
    if (!item) return div()
    const face = { ...rowOf(item, desk, path), ...(isDim(item.id, ui) ? { isDim: true } : {}) }
    return itemFace(ui, face, { ...look, isChosen: chosen(s, desk) === item })
  },
  draw(hands) {
    const { desk, s, ui } = hands
    const { size } = ui
    const isEmpty = !shown(s, desk).length
    return {
      children: [
        top(ui, [
          header(ui, { title: 'Mart', back: hands.back, end: purse(ui, yen(desk.money)) }),
          h_flex().child(
            field(ui, { id: 'search', field: hands.field('q'), label: 'Search the Mart', leadsTo: 'list' }),
          ),
          chips(ui, {
            id: 'shelves',
            label: 'Shelves',
            chips: SHELVES.map(tab => ({
              id: tab.split(' ')[0]!.toLowerCase(),
              label: tab,
              isOn: !s.q.trim() && tab === s.tab,
              onPress: () => hands.set(toShelf(tab, desk)),
            })),
          }),
        ]),
        isEmpty
          ? empty(ui, {
              title: `The Mart has no “${s.q.trim()}”`,
              action: { label: 'Show all', onPress: () => hands.set(toShelf(s.tab, desk)) },
            })
          : hands.list({ label: s.q.trim() ? 'Found' : s.tab, columns: wareColumns(size), rowHeight: wareRow(size) }),
      ],
      side: sheet(hands),
    }
  },
} satisfies View<MartPlace, 'mart'>

const paintOf = (ui: Ui): Paint => {
  const { fill, ink } = ui.p.family.mart
  const disc = mix(fill, '#000000', 0.28)
  return { field: fill, disc, tint: disc, ink }
}
/** The money alone; a screen reader is told whose it is. */
const purse = (ui: Ui, money: string) =>
  div()
    .id('money')
    .role('group')
    .accessibility_label(`You have ${money}`)
    .text_size(ui.size.text.count)
    .font_bold()
    .text_color(ui.p.ink)
    .child(money)
const words = (ui: Ui, text: string) => div().text_size(ui.size.text.body).text_color(ui.p.ink).child(text)
/** The inner box of the side, as on the other pages. */
const box = ({ p, size }: Ui, children: (Element | false | undefined)[]) =>
  v_flex()
    .p(size.isSmall ? 8 : 12)
    .gap(8)
    .rounded(size.isSmall ? 14 : 18)
    .bg(p.ground)
    .text_color(p.ink)
    .children(children.filter(c => !!c))

/** Its picture; of one not seen only the shape of the plain one. */
function monPic({ ui, picture }: Hands<MartPlace>, it: Into | Mon, size: number): Picture {
  if ('species' in it) {
    const how = { size, form: it.form, isShiny: it.isShiny, gender: it.gender ?? null }
    return { path: picture(it.species, how), mark: it.types[0] ? typeIcon(it.types[0]) : 'ask' }
  }
  const species = NAMES[it.number - 1]!
  if (it.name === null) return { path: picture(species, { size, form: 'regular', ink: ui.p.silhouette }), mark: 'ask' }
  return { path: picture(species, { size, form: it.form }), mark: typeIcon(typesOf(species, it.form)[0]!) }
}

/** A thing to press that is more than words. */
const press = (hands: Hands<MartPlace>, el: Element, id: string, c: MartChoice, radius: number, label = c.label) => {
  const { onPress, off } = hands.deal(c)
  const { p } = hands.ui
  return pressable(
    hands.ui,
    el.when(!off, el => el.hover(s => s.bg(p.line))),
    {
      id,
      label,
      onPress,
      off,
      radius,
    },
  )
}

/** Those of the party it is for, each with its picture and what can be done: side by side where the names fit. */
function faces(hands: Hands<MartPlace>, list: MartChoice[]): { row?: () => Element; rows: (() => Element)[] } {
  const { ui, desk } = hands
  const { size } = ui
  // The side less its margins, the box's and the gaps.
  const column = (ui.sideWidth - (size.isSmall ? 28 + 16 + 12 : 44 + 24 + 16)) / 3
  const nameOfIt = (c: MartChoice) => nameAmong(c.mon!, desk)
  const isAbreast = list.every(c => widthOf(nameOfIt(c)) * size.text.label <= column)
  const one = (c: MartChoice, i: number) => {
    const m = c.mon!
    const isLink = 'go' in c
    const see: MartChoice = { label: `${longName(m, desk)}, in your party`, go: { to: 'box', at: m.id } }
    const does = () => {
      const { label, ...how } = hands.deal(c)
      const speech = c.says ? `${label}. ${c.says}` : label
      return button(ui, {
        ...how,
        id: `works-do-${i}`,
        label: how.isWaiting ? label : c.short!,
        speech,
        kind: 'main',
        family: 'party',
        isSmall: true,
      })
    }
    const face = (isAbreast ? v_flex() : h_flex())
      .min_w(0)
      .gap(isAbreast ? 2 : 8)
      .items_center()
      .rounded(12)
      .child(pictureOf(ui, monPic(hands, m, size.isSmall ? 40 : 56), size.isSmall ? 40 : 56))
      .child(
        v_flex()
          .min_w(0)
          .when(isAbreast, el => el.items_center().text_center())
          .text_size(size.text.label)
          .font_bold()
          .child(nameOfIt(c)),
      )
    const link = press(hands, face, `works-${i}`, see, 12, isLink ? c.label : see.label)
    if (isAbreast)
      return v_flex()
        .w(column)
        .gap(6)
        .items_center()
        .child(link)
        .when(!isLink, el => el.child(does()))
    return h_flex()
      .gap(8)
      .items_center()
      .child(link.flex_1())
      .when(!isLink, el => el.child(does()))
  }
  if (!list.length) return { rows: [] }
  // Else one by one in rows, so that the keys can bring each into sight.
  return isAbreast
    ? { row: () => h_flex().gap(8).items_start().children(list.map(one)), rows: [] }
    : { rows: list.map((c, i) => () => box(ui, [one(c, i)])) }
}

/** Those in the box: to the box, where one can be put in the party. */
function boxed(hands: Hands<MartPlace>, list: MartChoice[], from: number): Element {
  const { ui } = hands
  return h_flex()
    .flex_wrap()
    .gap(6)
    .children(
      list.map((c, i) => {
        const chip = h_flex()
          .flex_none()
          .max_w_full()
          .min_h(32)
          .gap(5)
          .px(9)
          .items_center()
          .rounded(16)
          .bg(ui.p.off)
          .text_size(ui.size.text.label)
          .font_semibold()
          .child(pictureOf(ui, monPic(hands, c.mon!, 24), 24))
          .child(div().min_w(0).child(c.short!))
          .child(icon('box', 14, ui.p.muted))
        return press(hands, chip, `works-${from + i}`, c, 16)
      }),
    )
}

/** What it evolves, as from › to in pictures: a look into the Pokédex. */
function ways(hands: Hands<MartPlace>, list: Use[], more: number): Element {
  const { ui } = hands
  const { size, p } = ui
  const side = size.isSmall ? 28 : 44
  return h_flex()
    .flex_wrap()
    .gap(4)
    .justify_center()
    .items_center()
    .children(
      list.map((u, i) => {
        const el = v_flex()
          .w(size.isSmall ? 76 : 112)
          .min_h(size.isSmall ? 34 : 48)
          .items_center()
          .justify_center()
          .rounded(12)
          .bg(p.card)
          .child(
            h_flex()
              .gap(2)
              .items_center()
              .child(pictureOf(ui, monPic(hands, u.from, side), side))
              .child(icon('right', 12, p.muted))
              .child(pictureOf(ui, monPic(hands, u.into, side), side)),
          )
          .when(u.under !== undefined, el =>
            el.child(div().text_size(12).line_height('15px').text_center().child(u.under!)),
          )
        return press(hands, el, `uses-${i}`, u, 12, u.says).when(u.under === undefined, el => el.tooltip(u.says!))
      }),
    )
    .when(more > 0, el => el.child(note(ui, { text: `and ${more} more` })))
}

function sheet(hands: Hands<MartPlace>): Element {
  const { desk, s, ui } = hands
  const ware = wareOf(s, desk, hands.off)
  const paint = paintOf(ui)
  if (!ware)
    return side(ui, {
      paint,
      art: artwork(ui, { paint, picture: { path: null, mark: 'mart' }, name: 'Pick an item' }),
      parts: [],
    })
  const { item, works, uses, state, moment, use, line, about } = ware
  const isTicket = item.ticket !== undefined
  const isOpen = about !== undefined && s.about === item.id
  const toggle = () =>
    pressable(
      ui,
      h_flex()
        .flex_none()
        .size(28)
        .items_center()
        .justify_center()
        .rounded(14)
        .when(isOpen, el => el.bg(paint.ink))
        .child(icon('ask', 18, isOpen ? paint.field : paint.ink)),
      {
        id: 'about',
        label: isOpen ? 'What it is, shown' : 'What it is',
        onPress: () => hands.set({ about: isOpen ? '' : item.id }),
        radius: 14,
        ring: paint.ink,
      },
    )
  // How a ball stands, as one sign: there is room for no more in the lowest window. All of it is told with it.
  const sign: { label: string; icon: IconName } | undefined = moment
    ? moment.isGood
      ? { label: 'Good now', icon: 'up' }
      : { label: 'Waits', icon: 'clock' }
    : use?.off
      ? { label: 'In use', icon: 'ok' }
      : undefined
  const says = [use?.off && 'In use.', moment?.text].filter(Boolean).join(' ')
  const taken =
    use &&
    !use.off &&
    (() => h_flex().child(button(ui, { id: item === FREE ? 'main' : 'use', isSmall: true, ...hands.deal(use) })))
  const party = works.choices.filter(c => c.mon?.place === 'party')
  const others = works.choices.filter(c => c.mon?.place === 'box')
  const { row, rows } = faces(hands, party)
  const said = [
    ...(line ? [() => words(ui, line).font_bold()] : []),
    ...(state
      ? [
          () =>
            note(ui, { text: state.text, kind: state.isGood ? 'good' : 'plain', icon: state.isGood ? 'ok' : 'lock' }),
        ]
      : []),
    ...(row ? [row] : []),
    ...(taken ? [taken] : []),
  ]
  const isPoor = item !== FREE && item.ticket?.state !== 'owned' && desk.money < item.price
  const notes = works.notes.length ? () => note(ui, { text: works.notes.join(' ') }) : undefined
  return side(ui, {
    paint,
    art: artwork(ui, {
      paint,
      picture: {
        path: hands.picture(item.id, { size: itemSide(ui.size, true) }) ?? goodPath(item.id, true),
        mark: isTicket ? 'region' : 'item',
      },
      isItem: true,
      over: ware.over,
      ...(about ? { beside: [toggle()] } : {}),
      name: ware.name,
      ...(sign ? { tags: [{ ...sign, says }] } : {}),
      ...(isDim(item.id, ui) ? { isDim: true } : {}),
      ...(isTicket
        ? {}
        : {
            facts: [
              item === FREE
                ? { value: '∞', label: 'Always in your Bag' }
                : { value: `${item.owned}`, label: 'In your Bag' },
            ],
          }),
    }),
    parts: [
      isOpen && (() => box(ui, [words(ui, about!)])),
      // What is said of them stands over those in the box, but under those of the party.
      (said.length > 0 || others.length > 0 || (rows.length === 0 && notes !== undefined)) &&
        (() =>
          box(ui, [
            ...said.map(f => f()),
            rows.length === 0 && notes?.(),
            others.length > 0 && boxed(hands, others, party.length),
          ])),
      ...rows,
      rows.length > 0 && notes,
      uses.length > 0 && (() => box(ui, [ways(hands, uses, ware.more)])),
    ],
    foot:
      item === FREE && !hands.off
        ? undefined
        : () =>
            v_flex()
              .gap(8)
              .when(state !== undefined && !state.isGood, el => el.child(note(ui, { text: yen(item.price) })))
              .when(ware.why !== undefined, el =>
                el.child(
                  h_flex()
                    .gap(ui.size.isSmall ? 8 : 16)
                    .items_center()
                    .child(
                      div()
                        .flex_1()
                        .min_w(0)
                        .child(note(ui, { text: ware.why!, kind: ware.isBad ? 'bad' : 'plain' })),
                    )
                    .when(item.kind === 'ball' && ware.most > 10, row =>
                      row.child(
                        button(ui, {
                          id: 'ten',
                          kind: 'link',
                          label: '10',
                          speech: 'Make it 10',
                          off: ware.count === 10 ? 'It is 10' : undefined,
                          onPress: () => hands.set(step(ware, 10 - ware.count)),
                        }),
                      ),
                    )
                    .when(ware.most > 1, row =>
                      row.child(
                        button(ui, {
                          id: 'most',
                          kind: 'link',
                          label: `Max ${ware.most}`,
                          speech: `As many as you can buy: ${ware.most}`,
                          off: ware.count === ware.most ? `${ware.most} is the most` : undefined,
                          onPress: () => hands.set(step(ware, ware.most)),
                        }),
                      ),
                    ),
                ),
              )
              .when(item !== FREE, el => el.child(hands.line(isPoor ? EARN : '')))
              .when(item !== FREE, el =>
                el.child(
                  foot(ui, {
                    children: [
                      ...(isTicket
                        ? []
                        : [
                            stepper(ui, {
                              id: 'count',
                              label: 'How many',
                              value: ware.count,
                              most: ware.most,
                              onStep: by => hands.set(step(ware, by)),
                            }),
                          ]),
                      button(ui, { id: 'main', kind: 'main', isWide: true, ...hands.deal(ware.main) }),
                      ...(ware.map
                        ? [
                            button(ui, {
                              ...hands.deal(ware.map),
                              id: 'map',
                              label: '',
                              icon: 'region',
                              speech: ware.map.label,
                            }),
                          ]
                        : []),
                    ],
                  }),
                ),
              ),
  })
}
