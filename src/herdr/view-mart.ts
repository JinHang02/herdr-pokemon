// The Mart: shelves of items and tickets, what each does for yours, and buying.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
import type { Element } from 'gpui-kit'

import { BALLS } from '../game/catch'
import type { Desk, Into, ShelfItem } from '../game/desk'
import { regionIn } from '../game/desk-read'
import { commas, FREE_BALL, itemById, MAX_BAG, TABS } from '../game/items'
import { MAX_LEVEL, speciesName } from '../game/save'
import { walletLabel } from '../game/shop'
import { goodPath } from './goods'
import {
  artwork,
  button,
  chips,
  count as countOf,
  empty,
  field,
  foot,
  header,
  isTight,
  itemFace,
  itemSide,
  mix,
  note,
  section,
  side,
  stepper,
  top,
} from './kit'
import type { ItemProps, Paint, Ui } from './kit'
import { evolveQuestion, formAt, longName, named, nameAmong, withoutHeld } from './window'
import type { Choice, Hands, Place, View } from './window'

export type Shelf = ShelfItem['tab']
// `count` holds for as long as `had` are owned: after a purchase it is 1 again, and after a refusal as it was.
export type MartPlace = Place & { tab: Shelf; count: number; had: number }
// `whom`: which of yours a button is for.
type MartChoice = Choice<MartPlace> & { whom?: string }

export const SHELVES: Shelf[] = [...TABS, 'Tickets']
export const EARN = 'Your agents earn ₽ with finished turns, passing tests and commits.'
/** In full up to 99,999, as the rail has no room for more. */
export const shortYen = (n: number) => walletLabel(n).replace(/[🛒 ]/gu, '')
/** Written out while there is room for it, then as the wallet has it: `₽1T`. */
export const yen = (n: number) => (n < 1e9 ? `₽${commas(n)}` : shortYen(n))
// So many at most of what it works on, and of what it evolves.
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

/** What a row says of an item. */
export function rowOf(i: ShelfItem, desk: Desk, path = goodPath(i.id)): ItemProps {
  const title = titleOf(i, desk)
  const isPoor = desk.money < i.price
  const ball = desk.balls.rows.find(b => b.id === i.id)
  const owned = i.owned >= MAX_BAG ? `${MAX_BAG} in your Bag, full` : `${i.owned} in your Bag`
  const sub = i.owned ? owned : ball && whole(BALLS[i.id]!.hint)
  const said: Pick<ItemProps, 'sub' | 'subGood' | 'end' | 'endSub' | 'endIcon' | 'isGood'> =
    i.ticket?.state === 'owned'
      ? { endSub: 'Owned', endIcon: 'ok' }
      : i.ticket?.state === 'unavailable'
        ? { end: yen(i.price), endSub: waitOf(i, desk), endIcon: 'lock' }
        : {
            ...(sub ? { sub } : {}),
            ...(i.id === desk.balls.inUse ? { subGood: 'in use' } : {}),
            end: i === FREE ? 'Free' : yen(i.price),
            // Of no use now to who has none and can't buy one.
            ...(ball?.on && (i.owned || !isPoor)
              ? { endSub: 'Good now', endIcon: 'up', isGood: true }
              : isPoor
                ? { endSub: 'Too expensive' }
                : {}),
          }
  return {
    picture: { path, mark: i.ticket ? 'region' : 'item' },
    title,
    ...said,
    speech: [title, said.sub, said.subGood, said.end, said.endSub].filter(Boolean).join(', '),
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

function worksOn(i: ShelfItem, desk: Desk): { title: string; choices: MartChoice[]; notes: string[] } {
  if (i.ticket || i.kind === 'ball') return { title: '', choices: [], notes: [] }
  if (i.kind === 'candy') {
    const choices = desk.party
      .filter(m => i.owned && m.level < MAX_LEVEL)
      .map(m => ({ label: longName(m, desk), go: { to: 'box' as const, at: m.id } }))
    const notes = choices.length ? [] : [`Works on anyone in your party below Lv ${MAX_LEVEL}.`]
    return { title: 'Use it on', choices, notes }
  }
  const ids = new Map(i.fits.map(f => [f.id, forOnly(f.into)]))
  const inParty = desk.party.filter(m => ids.has(m.id))
  const inBox = desk.box.filter(m => ids.has(m.id))
  const kinds = Map.groupBy(inBox, m => m.species)
  const notes: string[] = []
  const isGiven = i.kind === 'hold' && i.owned > 0
  // Those it does something for first.
  const choices = (isGiven ? [...new Set([...inParty, ...desk.party])] : inParty).map((m): MartChoice => {
    const whom = longName(m, desk)
    if (isGiven) {
      // What it holds goes back to the Bag, as when it is taken.
      const off =
        m.held?.id === i.id ? `${nameAmong(m, desk)} holds one already.` : m.held && desk.detail(m.id)?.off.take
      if (off) notes.push(off)
      const act = { do: 'give' as const, id: m.id, item: i.id }
      return { label: `Give to ${nameAmong(m, desk)}`, act, whom, ...(off ? { off } : {}) }
    }
    const growth = i.kind === 'evolve' ? growthOf(i, m.id, desk) : undefined
    const why = growth?.off
    if (why) notes.push(why)
    if (!growth || !i.owned) return { label: `${nameAmong(m, desk)}, in your party`, go: { to: 'box', at: m.id } }
    return { label: `Use on ${nameAmong(m, desk)}…`, set: { ask: `use ${m.id}` }, whom, ...(why ? { off: why } : {}) }
  })
  for (const [species, all] of kinds) {
    const first = all[0]!
    const only = ids.get(first.id)!
    // The link opens all of the species, also those it doesn't work on.
    const total = desk.box.filter(m => m.species === species).length
    const many = all.length < total ? `${all.length} of ${total}` : `${all.length}`
    const kind = all.length < total || all.some(m => m.kind !== first.kind) ? speciesName(species) : first.kind
    const label = all.length > 1 ? `${many} ${kind} in your box` : `${named(first)}, in your box`
    choices.push({
      label: label + (all.every(m => ids.get(m.id) === only) ? only : ''),
      go: { to: 'box', at: first.id, species },
    })
  }
  if (i.kind === 'evolve' && kinds.size && !inParty.length) notes.push('Put one in your party to use it.')
  if (i.kind === 'hold') {
    const times = new Map(i.fits.map(f => [f.id, f.when]))
    for (const { id, kind } of [...inParty, ...inBox])
      if (times.get(id)) notes.push(`${kind} evolves only ${times.get(id)}.`)
    notes.push('Anyone in your party can hold it.')
  } else if (!choices.length)
    notes.push(`None of yours can use it now${i.isPartial ? ', as far as this version knows' : ''}.`)
  return { title: isGiven ? 'Give it to' : 'Works on', choices, notes: [...new Set(notes)] }
}

export type Ware = {
  item: ShelfItem
  /** Over the name, and the name. */
  over: string
  name: string
  /** What it is for here, where the games' own words say something else. */
  does?: string
  works: ReturnType<typeof worksOn>
  /** Of a ball that helps only now and then: whether it does now, and why. */
  moment?: { text: string; isGood: boolean }
  uses: MartChoice[]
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
  const ware = {
    item,
    over: region ? 'Ferry ticket' : item.tab,
    name: region?.name ?? item.name,
    ...(item.tab === 'Hold items'
      ? {
          does:
            item.kind === 'hold' ? "Here it's held to evolve, then used up." : "Here it's used to evolve, not held.",
        }
      : {}),
    works: worksOn(item, desk),
    ...(ball && BALLS[ball.id]!.waits
      ? {
          moment: ball.on
            ? { text: `Good now: ${ball.on}.`, isGood: true }
            : { text: sentence(ball.off!), isGood: false },
        }
      : {}),
    ...(use ? { use } : {}),
    uses: item.uses.slice(0, MOST_LINKS).map(({ from, into, when }): MartChoice => ({
      label: `${from.name ?? '???'} › ${into.name ?? '???'}${forOnly(into)}${when ? `, only ${when}` : ''}`,
      go: { to: 'dex', ...formAt(from.number, from.form) },
    })),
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
    why: why ?? `You'll have ${yen(desk.money - total)} left`,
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
    return item ? itemFace(ui, rowOf(item, desk, path), { ...look, isChosen: chosen(s, desk) === item }) : div()
  },
  draw(hands) {
    const { desk, s, ui } = hands
    const { size } = ui
    const isEmpty = !shown(s, desk).length
    return {
      children: [
        top(ui, [
          header(ui, { title: 'Mart', back: hands.back, end: countOf(ui, yen(desk.money), 'You have', false) }),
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
          : hands.list({ label: s.q.trim() ? 'Found' : s.tab, columns: 1, rowHeight: size.itemRow }),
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
const words = (ui: Ui, text: string) => div().text_size(ui.size.text.body).text_color(ui.p.ink).child(text)

/** Choices in a row: what does something is a button, and a way elsewhere a chip. */
function choices(hands: Hands<MartPlace>, id: string, label: string, list: MartChoice[]): Element {
  const { ui } = hands
  const does = list.filter(c => !('go' in c))
  const links = list.filter(c => 'go' in c)
  // A column, as the chips wrap only at a width they are given.
  return v_flex()
    .gap(6)
    .when(does.length > 0, el =>
      el.child(
        // Where one would be cut, each says whom over a short button, as in the Pokédex.
        does.some(c => isTight(ui, c.label))
          ? v_flex()
              .gap(8)
              .children(
                does.map((c, i) => {
                  const { label, ...rest } = hands.deal(c)
                  const short = label.split(' ')[0]!
                  return v_flex()
                    .gap(4)
                    .items_start()
                    .child(note(ui, { text: c.whom! }))
                    .child(button(ui, { ...rest, id: `${id}-do-${i}`, label: short, speech: label, isSmall: true }))
                }),
              )
          : h_flex()
              .flex_wrap()
              .gap(6)
              .children(does.map((c, i) => button(ui, { id: `${id}-do-${i}`, isSmall: true, ...hands.deal(c) }))),
      ),
    )
    .when(links.length > 0, el =>
      el.child(chips(ui, { id, label, chips: links.map((c, i) => ({ id: `${i}`, ...hands.deal(c) })) })),
    )
}

function sheet(hands: Hands<MartPlace>): Element {
  const { desk, s, ui } = hands
  const ware = wareOf(s, desk, hands.off)
  if (!ware)
    return side(ui, {
      paint: paintOf(ui),
      art: artwork(ui, { paint: paintOf(ui), picture: { path: null, mark: 'mart' }, name: 'Nothing chosen' }),
      parts: [() => words(ui, 'Choose an item to see it here.')],
    })
  const { item, does, works, uses, state, moment, use } = ware
  const isBall = item.kind === 'ball'
  const isTicket = item.ticket !== undefined
  const paint = paintOf(ui)
  // In a low window what it does for yours, and when, comes first, or it would be out of sight.
  const isLow = ui.size.isSmall || ui.size.isShort
  const about = () =>
    isBall
      ? words(ui, whole(item.text)).text_size(ui.size.text.heading).line_height(1.3).font_bold()
      : words(ui, does && item.kind !== 'hold' ? withoutHeld(item.text) : item.text)
  const now =
    moment &&
    (() => note(ui, { text: moment.text, ...(moment.isGood ? { kind: 'good', icon: 'up' } : { icon: 'clock' }) }))
  const taken =
    use &&
    (() =>
      use.off
        ? note(ui, { text: 'In use', kind: 'good', icon: 'ok' })
        : h_flex().child(button(ui, { id: item === FREE ? 'main' : 'use', isSmall: true, ...hands.deal(use) })))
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
      name: ware.name,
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
      [...(does ? [() => words(ui, does).font_semibold()] : []), ...(isLow && !isBall ? [] : [about])],
      // In a small one there may be no room for both.
      ...(ui.size.isSmall ? [taken, now] : [now, taken]),
      isBall &&
        (() =>
          words(
            ui,
            item === FREE
              ? 'It also flies when the ball in use would do no better.'
              : 'It flies only when it beats the free Poké Ball, and a miss costs nothing. So none is wasted.',
          )),
      state &&
        (() =>
          note(ui, { text: state.text, kind: state.isGood ? 'good' : 'plain', icon: state.isGood ? 'ok' : 'lock' })),
      state && !state.isGood && (() => words(ui, `Price: ${yen(item.price)}`)),
      [
        ...(works.choices.length
          ? [() => section(ui, works.title, [choices(hands, 'works', works.title, works.choices)])]
          : []),
        ...(works.notes.length ? [() => note(ui, { text: works.notes.join(' ') })] : []),
      ],
      uses.length > 0 &&
        (() =>
          section(ui, 'Evolves', [
            choices(hands, 'uses', 'What it evolves', uses),
            ...(ware.more ? [note(ui, { text: `and ${ware.more} more` })] : []),
          ])),
      isLow && !isBall && about,
      ware.map && (() => button(ui, { id: 'map', kind: 'link', ...hands.deal(ware.map!) })),
    ],
    foot: () =>
      v_flex()
        .gap(8)
        .child(hands.line(item === FREE ? 'Nothing to buy here: you always have these.' : EARN))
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
              .when(isBall && ware.most > 10, row =>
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
              ],
            }),
          ),
        ),
  })
}
