// The Mart: shelves of items and tickets, what each does for yours, and buying.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                              

                                                         
import { commas, itemById, MAX_BAG, TABS } from './game/items.js'
import { goodPath } from './goods.js'
import {
  artwork,
  button,
  chips,
  count as countOf,
  empty,
  field,
  foot,
  header,
  itemFace,
  mix,
  note,
  section,
  side,
  stepper,
  top,
} from './kit.js'
                                                 
                                                          

                                    
// `count` holds for as long as `had` are owned: after a purchase it is 1 again, and after a refusal as it was.
                                                                          
                                   

export const SHELVES          = [...TABS, 'Tickets']
export const EARN = 'Your agents earn ₽ with finished turns, passing tests and commits.'
export const yen = (n        ) => `₽${commas(n)}`
// So many at most of what it works on, and of what it evolves.
const MOST_LINKS = 8

// "kings rock", "King's Rock" and "up-grade" find what they mean.
const plain = (text        ) => text.toLowerCase().replace(/[^a-z0-9 ]/g, '')
const shelfOf = (id        )        => itemById(id)?.tab ?? 'Tickets'
const regionOf = (i           , desk      ) => desk.regions.find(r => r.id === i.ticket?.region)
/** An item's name as the Mart says it: a ticket's is short. */
export const titleOf = (i           , desk      ) => (i.ticket ? `${regionOf(i, desk) .name} ticket` : i.name)

function shown(s           , desk      )              {
  if (!s.q.trim()) return desk.shelf().filter(i => i.tab === s.tab)
  const words = plain(s.q).split(' ').filter(Boolean)
  if (!words.length) return []
  return desk.shelf().filter(i => words.every(word => plain(i.name).includes(word)))
}

// With nobody chosen, as after a search that found nothing, the first there is.
const chosen = (s           , desk      ) => {
  const goods = shown(s, desk)
  return s.at ? goods.find(i => i.id === s.at) : goods[0]
}

/** What a row says of an item. */
export function rowOf(i           , desk      , path = goodPath(i.id))            {
  const title = titleOf(i, desk)
  const isPoor = desk.money < i.price
  const sub = i.owned >= MAX_BAG ? `${MAX_BAG} in your bag, full` : `${i.owned} in your bag`
  const said                                                        =
    i.ticket?.state === 'owned'
      ? { endSub: 'Owned', endIcon: 'ok' }
      : i.ticket?.state === 'unavailable'
        ? { end: yen(i.price), endSub: waitOf(i, desk), endIcon: 'lock' }
        : {
            ...(i.owned ? { sub } : {}),
            end: yen(i.price),
            ...(isPoor ? { endSub: 'Too expensive' } : {}),
          }
  return {
    picture: { path, mark: i.ticket ? 'region' : 'item' },
    title,
    ...said,
    speech: [title, said.sub, said.end, said.endSub].filter(Boolean).join(', '),
  }
}
function waitOf(i           , desk      ) {
  const at = desk.regions.findIndex(r => r.id === i.ticket .region)
  return i.ticket .region === desk.next && !desk.isUndecided
    ? `See ${desk.regions[at - 1] .toSee} more first`
    : 'Not yet'
}

/** One of the party that the item can be used on now, or why not. */
function growthOf(i           , id        , desk      ) {
  return desk.detail(id)?.growth?.find(g => g.item?.id === i.id)
}

const forOnly = ({ only }      ) => (only ? `, ${only} only` : '')

function worksOn(
  i           ,
  desk      ,
  off               ,
)                                                            {
  if (i.ticket) return { title: '', choices: [], notes: [] }
  if (i.kind === 'candy')
    return {
      title: 'Use it on',
      choices: i.owned
        ? desk.party.map(m => ({ label: `${m.name}, Lv ${m.level}`, go: { to: 'box'         , at: m.id } }))
        : [],
      notes: i.owned && desk.party.length ? [] : ['Works on anyone in your party below Lv 100.'],
    }
  const ids = new Map(i.fits.map(f => [f.id, forOnly(f.into)]))
  const inParty = desk.party.filter(m => ids.has(m.id))
  const kinds = Map.groupBy(
    desk.box.filter(m => ids.has(m.id)),
    m => m.species,
  )
  const notes           = []
  const choices               = inParty.map(m => {
    const growth = i.kind === 'evolve' && i.owned ? growthOf(i, m.id, desk) : undefined
    if (!growth) return { label: `${m.name}, in your party`, go: { to: 'box', at: m.id } }
    const why = off ?? growth.off
    if (why) notes.push(why)
    return { label: `Use on ${m.name}…`, set: { ask: `use ${m.id}` }, ...(why ? { off: why } : {}) }
  })
  for (const [species, all] of kinds) {
    const first = all[0] 
    const only = ids.get(first.id) 
    const label = all.length > 1 ? `${all.length} ${first.kind} in your box` : `${first.name}, in your box`
    choices.push({
      label: label + (all.every(m => ids.get(m.id) === only) ? only : ''),
      go: { to: 'box', at: first.id, species },
    })
  }
  if (i.kind === 'evolve' && kinds.size && !inParty.length) notes.push('Swap one into your party to use it.')
  if (i.kind === 'hold') {
    notes.push('Anyone in your party can hold it.')
    const taker = desk.party.find(m => !m.held) ?? desk.party[0]
    if (i.owned && taker) choices.push({ label: 'Give it to one in your party', go: { to: 'box', at: taker.id } })
  } else if (!choices.length)
    notes.push(`None of yours can use it now${i.isPartial ? ', as far as this version knows' : ''}.`)
  return { title: 'Works on', choices, notes: [...new Set(notes)] }
}

                    
                 
                                     
              
              
                                   
                    
                                                         
              
                                                  
                                           
                                                              
               
              
                                                           
              
                
                  
                  
 
/** All the right side says of what is chosen; null when it isn't in the list, so that nothing unseen is ever bought. */
export function wareOf(s           , desk      , off                = null)              {
  const item = chosen(s, desk)
  if (!item) return null
  const region = regionOf(item, desk)
  const see = (label        )             => ({ label, go: { to: 'region', at: item.ticket .region } })
  const isClosed = item.ticket !== undefined && (desk.isUndecided || item.ticket.state !== 'buyable')
  const most = item.ticket ? 1 : Math.max(1, item.most)
  const count = isClosed ? 0 : s.had === item.owned ? Math.max(1, Math.min(s.count, most)) : 1
  const ware = {
    item,
    over: region ? 'Ferry ticket' : item.tab,
    name: region?.name ?? item.name,
    works: worksOn(item, desk, off),
    uses: item.uses.slice(0, MOST_LINKS).map(({ from, into })             => ({
      label: `${from.name ?? '???'} › ${into.name ?? '???'}${forOnly(into)}`,
      go: { to: 'dex', at: `${from.number}` },
    })),
    more: Math.max(0, item.uses.length - MOST_LINKS),
    count,
    most,
  }
  if (isClosed) {
    const isOwned = item.ticket .state === 'owned'
    const label = isOwned
      ? `See ${region .name} on the map`
      : desk.isUndecided
        ? 'Choose now'
        : `See what opens ${region .name}`
    return {
      ...ware,
      isBad: false,
      state: isOwned ? { text: 'You own this ticket.', isGood: true } : { text: item.off , isGood: false },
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

const at = (i                       )                                          => ({
  at: i?.id ?? '',
  count: 1,
  had: i?.owned ?? 0,
})
/** Another shelf: its first, and of the tickets the next one. */
export function toShelf(tab       , desk      )                     {
  const goods = desk.shelf().filter(i => i.tab === tab)
  return { tab, q: '', ...at(goods.find(i => i.ticket && i.ticket.region === desk.next) ?? goods[0]) }
}
/** One more or fewer; the buttons stop where the purse and the Bag do. */
export const step = (ware      , by        )                     => ({
  count: Math.max(1, Math.min(ware.most, ware.count + by)),
  had: ware.item.owned,
})

export const mart = {
  start: desk => ({ q: '', tab: 'Stones', ...at(desk.shelf().find(i => i.tab === 'Stones')) }),
  arrive(s, goal, desk) {
    const item = desk.shelf().find(i => i.id === goal.at)
    return item ? { ...s, q: '', tab: item.tab, ...at(item) } : { ...s, q: '' }
  },
  list: (s, desk) => [{ keys: shown(s, desk).map(i => i.id) }],
  nameOf(key, desk) {
    const item = desk.shelf().find(i => i.id === key)
    return item ? titleOf(item, desk) : null
  },
  // Its shelf too: what was found by a search stays chosen when the search goes.
  choose: (s, key) => ({ ...s, at: key, count: 1, ...(key ? { tab: shelfOf(key) } : {}) }),
  question(s, desk) {
    const item = chosen(s, desk)
    const m = desk.party.find(m => s.ask === `use ${m.id}`)
    const growth = item && m && item.owned > 0 && growthOf(item, m.id, desk)
    if (!growth || growth.off) return null
    const { name, number, form } = growth.into
    return {
      title: `Evolve ${m.name}?`,
      text: `${name ? `It becomes ${name}.` : "You haven't seen what it becomes yet."} It can't change back. This uses one ${item.name}.`,
      keep: 'Not now',
      yes: `Evolve ${m.name}`,
      act: { do: 'evolve', id: m.id, into: { number, form }, item: item.id, as: `${m.species}|${m.form}` },
    }
  },
  menu(s, desk) {
    const ware = wareOf(s, desk)
    return ware ? [ware.main, ...(ware.map ? [ware.map] : []), ...ware.works.choices] : []
  },
  fields: { q: 'Search' },
  // It asks for nothing by itself: the button that pays has the keyboard then.
  enter: ({ ui }) => void Object.assign(ui, { at: 'main', isByKeys: true }),
  cell(key, { desk, s, ui, picture }, look) {
    const item = desk.shelf().find(i => i.id === key)
    // The games' own picture, and our drawing until it is there.
    const path = picture(key, { size: ui.size.isSmall ? 36 : 44 }) ?? goodPath(key)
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
              id: tab.split(' ')[0] .toLowerCase(),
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
}                                  

// The same for all, so that nothing jumps when a real picture comes: a nearly black item and the white name both read on it.
const DISC = '#5b8def'
const paintOf = (ui    )        => {
  const { fill, ink } = ui.p.family.mart
  return { field: fill, disc: DISC, tint: DISC, ink }
}
const words = (ui    , text        ) => div().text_size(ui.size.text.body).text_color(ui.p.ink).child(text)

/** Choices in a row: what does something is a button, and a way elsewhere a chip. */
function choices                 (hands          , id        , label        , list             )          {
  const { ui } = hands
  const does = list.filter(c => !('go' in c))
  const links = list.filter(c => 'go' in c)
  // A column, as the chips wrap only at a width they are given.
  return v_flex()
    .gap(6)
    .when(does.length > 0, el =>
      el.child(
        h_flex()
          .flex_wrap()
          .gap(6)
          .children(does.map((c, i) => button(ui, { id: `${id}-do-${i}`, isSmall: true, ...hands.deal(c) }))),
      ),
    )
    .when(links.length > 0, el =>
      el.child(chips(ui, { id, label, chips: links.map((c, i) => ({ id: `${i}`, ...hands.deal(c) })) })),
    )
}

function sheet(hands                  )          {
  const { desk, s, ui } = hands
  const ware = wareOf(s, desk, hands.off)
  if (!ware)
    return side(ui, {
      paint: paintOf(ui),
      art: artwork(ui, { paint: paintOf(ui), picture: { path: null, mark: 'mart' }, name: 'Nothing chosen' }),
      parts: [() => words(ui, 'Choose an item to see it here.')],
    })
  const { item, works, uses, state } = ware
  const isTicket = item.ticket !== undefined
  const paint = paintOf(ui)
  // In a small window what it does for yours comes first, or it would be out of sight.
  const about = () => words(ui, item.text)
  return side(ui, {
    paint,
    art: artwork(ui, {
      paint,
      picture: {
        path:
          hands.picture(item.id, { size: ui.size.isSmall ? (ui.size.isShort ? 121 : 154) : 244 }) ??
          goodPath(item.id, true),
        mark: isTicket ? 'region' : 'item',
      },
      over: ware.over,
      name: ware.name,
      ...(isTicket ? {} : { facts: [{ value: `${item.owned}`, label: 'In your bag' }] }),
    }),
    parts: [
      !ui.size.isSmall && about,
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
      ui.size.isSmall && about,
      uses.length > 0 &&
        (() =>
          section(ui, 'Evolves', [
            choices(hands, 'uses', 'What it evolves', uses),
            ...(ware.more ? [note(ui, { text: `and ${ware.more} more` })] : []),
          ])),
      ware.map && (() => button(ui, { id: 'map', kind: 'link', ...hands.deal(ware.map ) })),
    ],
    foot: () =>
      v_flex()
        .gap(8)
        .child(hands.line(EARN))
        .child(
          foot(ui, {
            ...(ware.why ? { why: ware.why } : {}),
            isBad: ware.isBad,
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
  })
}
