// The Region window: a map of the eight, where one is, and the road to the next.
import { h_flex, v_flex } from 'gpui-base'
import { div, image, PathBuilder } from 'gpui-kit'
                                                                        

                                                        
import { no, regionIn } from './game/desk-read.js'
import { WIPED } from './game/dialogs.js'
import { MAX_BOX, MAX_PARTY, titleCase } from './game/save.js'
import { regionById, TICKET_PRICE } from './game/travel-regions.js'
                                                      
import { goodPath, islandPath } from './goods.js'
import {
  artwork,
  bar,
  button,
  card,
  foot,
  GOLD,
  header,
  icon,
  paintFrom,
  paintOf,
  pictureOf,
  side,
  top,
  typeIcon,
  widthOf,
} from './kit.js'
import { tile } from './tiles.js'
                                            
import { EARN, yen } from './view-mart.js'
                                                                

// `pick`: the first partner pointed out, not chosen for good yet.
                                                               
                                       

/** One of the three tiles on the way to the next region. `says` is all of it, for the pointer and a screen reader. */
                                                                                                                   
                     
                                                                                                                  
                                                   
                
                                           
                                          
                                         
                
                                                                               
               
                                           
              
                    
                     
 

const hereOf = (desk      ) => desk.regions.find(r => r.isHere) 
const before = (r           , desk      ) => desk.regions[desk.regions.indexOf(r) - 1]
const isFull = (r           ) => r.seen === r.total

function medalOf(r           )                 {
  if (!isFull(r)) return undefined
  if (r.caught === r.total) return { label: 'Complete', says: `All ${r.total} caught.` }
  return { label: 'All seen', says: `All ${r.total} seen, ${r.total - r.caught} left to catch.` }
}

/** How many are finished, for over the map; null for none. */
export function finished(desk      )                {
  const caught = desk.regions.filter(r => r.caught === r.total).length
  const seen = desk.regions.filter(isFull).length
  const of = desk.regions.length
  return caught ? `${caught} of ${of} complete` : seen ? `${seen} of ${of} all seen` : null
}

function stepsTo(r           , desk      )         {
  const from = before(r, desk) 
  const short = TICKET_PRICE - desk.money
  return [
    r.ticket === 'buyable'
      ? { word: 'Seen', says: `You've seen enough in ${from.name}.` }
      : {
          count: from.toSee ,
          word: 'to see',
          says: `See ${from.toSee} more Pokémon in ${from.name}.`,
          bar: { total: from.needed , seen: from.seen },
          go: { to: 'dex', region: from.id, isUnseen: true },
        },
    {
      word: yen(TICKET_PRICE),
      says: `Buy the ticket for ${yen(TICKET_PRICE)} in the Mart.${short > 0 ? ` You need ${yen(short)} more.` : ''}`,
      go: { to: 'mart', at: `ticket-${r.id}` },
    },
    { word: 'Sail', says: `Then you can sail to ${r.name}.` },
  ]
}

/** All the card says of the chosen region. @param off why nothing can be changed now. */
export function panelOf(s             , desk      , off                = null)               {
  const row = regionIn(desk, s.at)
  if (!row) return null
  const dex               = { label: 'Pokédex', go: { to: 'dex', region: row.id } }
  const act = (label        , act     )               => ({ label, act, ...(off ? { off } : {}) })
  const why = off ? { why: off } : {}
  const sail = act(`Sail to ${row.name}`, { do: 'sail', to: row.id })
  if (desk.isUndecided)
    return {
      kind: 'old',
      row,
      text: 'Keep it and go on from Kanto, or start fresh with a first partner. Tickets wait until you choose.',
      ...why,
      main: act('Keep my save', { do: 'keep' }),
      more: { label: 'Start fresh…', isBad: true, set: { ask: 'fresh' }, ...(off ? { off } : {}) },
    }
  if (desk.partner?.region === row.id) {
    const pick = desk.partner.choices.find(c => c.species === s.pick)
    const isStuck = !hasRoom(desk)
    return {
      kind: 'partner',
      row,
      text: 'You choose once. The other two can still turn up in the wild.',
      ...(isStuck ? { why: off ?? 'Your party and PC Box are full. Release one in PC Box first.' } : why),
      main: isStuck
        ? { label: 'Open PC Box', go: { to: 'box' } }
        : pick
          ? { label: `Choose ${pick.name}…`, set: { ask: 'partner' }, ...(off ? { off } : {}) }
          : { label: 'Pick one above', set: {}, off: off ?? 'None is picked yet.' },
      ...(row.isHere ? {} : { more: sail }),
    }
  }
  if (row.ticket === 'owned') {
    const medal = medalOf(row)
    return {
      kind: 'mine',
      row,
      sign: row.isHere ? { label: 'You are here', icon: 'pin' } : { label: 'Ticket owned', icon: 'ok' },
      ...(medal ? { medal } : {}),
      ...(row.isHere ? { main: { ...dex, label: 'Open the Pokédex' } } : { ...why, main: sail, more: dex }),
    }
  }
  if (row.id !== desk.next) {
    const next = desk.next && regionIn(desk, desk.next)
    const prior = before(row, desk) 
    return {
      kind: 'far',
      row,
      // Only a save made by hand has a gap.
      sign: { label: prior.ticket === 'owned' ? 'Closed' : `After ${prior.name}`, icon: 'lock' },
      ...(next ? { main: { label: `Show ${next.name}`, set: { at: next.id } }, more: dex } : { main: dex }),
    }
  }
  const from = before(row, desk) 
  const isOnSale = row.ticket === 'buyable'
  return {
    kind: 'next',
    row,
    sign: isOnSale ? { label: 'On sale', icon: 'mart' } : { label: 'Next', icon: 'lock' },
    steps: stepsTo(row, desk),
    ...(isOnSale && desk.money < TICKET_PRICE
      ? { text: `You need ${yen(TICKET_PRICE - desk.money)} more. ${EARN}` }
      : {}),
    main: isOnSale
      ? { label: 'Get the ticket', go: { to: 'mart', at: `ticket-${row.id}` } }
      : { label: `Find them in ${from.name}`, go: { to: 'dex', region: from.id, isUnseen: true } },
  }
}

// ── The map ──

                                                                                 
/** What stands under an island. `more` goes after the name where there is room, or `short`. */
export function labelOf(r           , desk      )        {
  const { name } = r
  if (r.isHere) return { icon: 'pin', name, more: ', you are here', short: ', here' }
  if (r.ticket === 'owned') return { icon: isFull(r) ? 'medal' : 'ok', name, more: '', short: '' }
  if (r.ticket === 'buyable') return { icon: 'mart', name, more: ', on sale', short: '' }
  return { icon: 'lock', name, more: r.id === desk.next ? ', next' : '', short: '' }
}

// Where each lies, in hundredths of the map: from Kanto, at the bottom left, up to Galar.
const AT                     = [
  [25, 88],
  [73, 80],
  [27, 63],
  [75, 54],
  [26, 38],
  [74, 29],
  [27, 13],
  [74, 5],
]
const [TOP, BOTTOM] = [5, 88]
// The least between two on one side.
const NEAREST = 24
const RATIO = 136 / 94
const LABEL = 26
// So much of an island is over its label, which lies on the shallows.
const OVER = 0.87

                                                                  
                                                                            
/**
 * Where the islands and their labels go on a map of this size. Each side keeps to its own half, and one lies over the
 * other only where there is room: so no label ever lies on an island but its own.
 */
export function mapOf(desk      , width        , height        )         {
  const share = NEAREST / (BOTTOM - TOP)
  const tall = Math.min(132, (share * height - 2) / (1 + share))
  const half = width / 2
  const islandHeight = Math.max(8, Math.min((tall - LABEL) / OVER, (half - 8) / RATIO))
  const islandWidth = islandHeight * RATIO
  return desk.regions.map((r, i) => {
    const [atX, atY] = AT[i] 
    const from = i % 2 ? half : 0
    const inside = (of        ) => Math.max(from + 3, Math.min((atX / 100) * width - of / 2, from + half - 3 - of))
    const label = labelOf(r, desk)
    const texts = [label.name + label.more, label.name + label.short, label.name]
    // The icon, its gap and the round ends.
    const wide = (text        ) => Math.ceil(widthOf(text) * 13) + 42
    const text = texts.find(text => wide(text) <= half - 6) ?? label.name
    const labelWidth = Math.min(wide(text), half - 6)
    const y = ((atY - TOP) / (BOTTOM - TOP)) * (height - tall) + (tall - islandHeight * OVER - LABEL) / 2
    return {
      island: { x: inside(islandWidth), y, width: islandWidth, height: islandHeight },
      label: { x: inside(labelWidth), y: y + islandHeight * OVER, width: labelWidth, height: LABEL },
      text,
      icon: label.icon,
    }
  })
}

/** An arrow leads along the road, as the regions open: up and right on, down and left back. */
export const along = (key        , at        , desk      )                  => {
  const ids = desk.regions.map(r => r.id)
  const by = { right: 1, up: 1, left: -1, down: -1, home: -99, end: 99 }[key]
  if (!by) return null
  return ids[Math.max(0, Math.min(ids.length - 1, ids.indexOf(at            ) + by))] 
}

// ── What lives there ──

                                                                                               
/** The first partners of a region, named once they were seen. */
export const partnersOf = ({ id, starters }           )            =>
  starters.map((of, i) => ({ ...of, species: regionById(id).starters[i]  }))

const hasRoom = (desk      ) => desk.party.length < MAX_PARTY || desk.box.length < MAX_BOX

export const region = {
  start: desk => ({
    at: desk.isUndecided ? hereOf(desk).id : (desk.partner?.region ?? desk.next ?? hereOf(desk).id),
    q: '',
  }),
  arrive: ({ pick: _, ...s }, { at }) => ({ ...s, at: at ?? s.at }),
  list: (_s, desk) => [{ keys: desk.regions.map(r => r.id) }],
  nameOf: (key, desk) => regionIn(desk, key)?.name ?? null,
  choose: ({ pick: _, ...s }, key) => ({ ...s, at: key }),
  question(s, desk) {
    if (s.ask === 'fresh' && desk.isUndecided)
      return {
        title: 'Start fresh?',
        text: `${WIPED} You start again in Kanto with ₽3,000 and a new first partner. This can't be undone.`,
        keep: 'Keep my save',
        yes: 'Wipe and start',
        isBad: true,
        act: { do: 'fresh' },
      }
    const pick = desk.partner?.region === s.at && desk.partner.choices.find(c => c.species === s.pick)
    if (s.ask !== 'partner' || !pick || !hasRoom(desk)) return null
    return {
      title: `Choose ${pick.name}?`,
      text: 'You choose once. The other two can still turn up in the wild.',
      keep: 'Not yet',
      yes: `Choose ${pick.name}`,
      act: { do: 'partner', region: desk.partner .region, species: pick.species },
    }
  },
  menu(s, desk) {
    const it = panelOf(s, desk)
    return it ? [it.main, ...(it.more ? [it.more] : [])] : []
  },
  // Nothing is sailed or wiped by it: the main button has the keyboard then.
  enter: ({ ui }) => void Object.assign(ui, { at: 'main', isByKeys: true }),
  draw(hands) {
    const { desk, ui } = hands
    const { ink } = ui.p.family.region
    const done = finished(desk)
    const end = h_flex()
      .gap(7)
      .items_center()
      .text_size(ui.size.text.strong)
      .font_bold()
      .text_color(ink)
      .child(icon('medal', 18, ink))
      .child(done ?? '')
    return {
      children: [top(ui, [header(ui, { title: 'Region', back: hands.back, end: done ? end : undefined })]), map(hands)],
      side: sheet(hands),
    }
  },
}                                      

// The shell lays its notices here, and Kanto isn't to be under them.
const NOTICES = 66
const FAR        = '#ffffff99'
// On white, in light and dark alike.
const INK        = '#17131a'

function map(hands                    )          {
  const { desk, s, ui } = hands
  const { size, p } = ui
  const { ink, fill } = p.family.region
  const width = size.list
  const height = size.height - (size.isSmall ? 50 : 62) - NOTICES
  const spots = mapOf(desk, width, height)
  const choose = (at        ) => hands.set({ at, pick: undefined })
  ui.stop({
    id: 'list',
    press: () => region.enter(hands),
    onKey(key) {
      const to = along(key, s.at, desk)
      if (to && to !== s.at) choose(to)
      return to !== null
    },
  })
  const middle = ({ island: b }      ) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
  const roads = spots.slice(1).map((spot, i) => {
    const from = middle(spots[i] )
    const to = middle(spot)
    const isOwned = desk.regions[i + 1] .ticket === 'owned'
    const path = PathBuilder.stroke(isOwned ? 3 : 2)
      .move_to(from.x, from.y)
      .cubic_bezier_to(to.x, to.y, (from.x + to.x) / 2, from.y, (from.x + to.x) / 2, to.y)
    return (globalThis.window                     )
      .paint_path((isOwned ? path : path.dash_array([3, 7])).build(), isOwned ? '#ffffff' : FAR)
      .absolute()
      .inset_0()
  })
  const place = (el         , b     ) => el.absolute().left(b.x).top(b.y).w(b.width).h(b.height)
  return div()
    .id('map')
    .role('list_box')
    .accessibility_label('The eight regions')
    .relative()
    .flex_none()
    .w(width)
    .h(height)
    .children(roads)
    .children(
      desk.regions.map((r, i) => {
        const { island, label, text, icon: mark } = spots[i] 
        const isChosen = r.id === s.at
        const isFar = r.ticket !== 'owned' && r.id !== desk.next
        const [ground, words]          = isChosen
          ? [INK, '#ffffff']
          : isFar
            ? ['#00000066', '#ffffff']
            : ['#ffffff', INK]
        const at = {
          x: Math.min(island.x, label.x),
          y: island.y,
          width: Math.max(island.x + island.width, label.x + label.width) - Math.min(island.x, label.x),
          height: label.y + label.height - island.y,
        }
        const inside = (b     )      => ({ ...b, x: b.x - at.x, y: b.y - at.y })
        // The map has a sign for it, and words only where there is room.
        // With a first partner to choose there it has no sign.
        const sign = r.isHere ? 'You are here' : panelOf({ q: '', at: r.id }, desk) .sign?.label
        const stands = sign?.replace(/^./, c => `, ${c.toLowerCase()}`) ?? ''
        const ask = (cx                             ) => {
          ui.isByKeys = false
          ui.go('list', cx)
          if (!isChosen) choose(r.id)
        }
        return place(div(), at)
          .id(`island-${r.id}`)
          .role('list_box_option')
          .accessibility_label(`${r.name}${stands}. ${r.seen} of ${r.total} seen, ${r.caught} caught`)
          .aria_selected(isChosen)
          .when(isChosen, el => el.aria_active_descendant())
          .cursor_pointer()
          .on_mouse_down('left', (e                  , cx) => {
            cx.stop_propagation()
            ask(cx)
            if (e.click_count === 2) region.enter(hands)
          })
          .on_mouse_down('right', (_e, cx) => {
            ask(cx)
            ui.asked = region.menu({ q: '', at: r.id }, desk).map(hands.deal)
          })
          .child(place(image(islandPath(r.id, isFar ? 'far' : undefined)), inside(island)))
          .child(
            place(h_flex(), inside(label))
              .justify_center()
              .items_center()
              .gap(5)
              .rounded(13)
              .bg(ground )
              .border(2)
              .border_color(isChosen ? '#ffffff' : '#00000000')
              .text_color(words )
              .text_size(13)
              .font_bold()
              .whitespace_nowrap()
              .hover(st => st.border_color('#ffffff'))
              .child(icon(mark, 14, words ))
              .child(text)
              .when(isChosen && ui.isAt('list'), el =>
                el.child(div().absolute().inset(-7).rounded(18).border(3).border_color(ink)),
              ),
          )
      }),
    )
    .bg(fill)
}

const typesOf = (of         ) => of.types.map(titleCase).join(', ')

function sheet(hands                    )          {
  const { desk, s, ui } = hands
  const { p, size } = ui
  const it = panelOf(s, desk, hands.off) 
  const { row } = it
  const paint        = paintFrom(row.color         )
  const words = (text        ) => div().text_size(size.text.body).text_color(p.ink).child(text)
  const isPlain = it.kind !== 'old' && it.kind !== 'partner'
  const stands = () =>
    tile(ui, {
      children: [
        h_flex()
          .w_full()
          .justify_between()
          .items_center()
          .gap(8)
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(icon(it.sign .icon, 15, p.ink))
              .child(it.sign .label),
          )
          .when(it.medal !== undefined, el =>
            el.child(
              h_flex()
                .id('medal')
                .role('image')
                .accessibility_label(`${it.medal .label}. ${it.medal .says}`)
                .tooltip(it.medal .says)
                .flex_none()
                .h(26)
                .px(10)
                .gap(5)
                .items_center()
                .rounded(13)
                .bg(GOLD.fill)
                .text_color(GOLD.ink)
                .child(icon('medal', 15, GOLD.ink))
                .child(it.medal .label),
            ),
          ),
        bar(ui, {
          family: 'region',
          total: row.total,
          seen: row.seen,
          caught: row.caught,
          speech: `${row.seen} of ${row.total} seen, ${row.caught} caught`,
        }),
      ],
    })
  const picture = size.isSmall ? 34 : 56
  const step = ({ word, says, count, bar: of, go }      , i        ) => {
    const top =
      i === 0 && count !== undefined
        ? div()
            .text_size(size.isSmall ? 17 : 26)
            .line_height(size.isSmall ? '22px' : '34px')
            .child(`${count}`)
        : i === 0
          ? icon('ok', size.isSmall ? 18 : 26, p.good)
          : i === 1
            ? pictureOf(ui, { path: goodPath(`ticket-${row.id}`), mark: 'region' }, picture)
            : icon('region', size.isSmall ? 24 : 34, p.ink)
    return tile(ui, {
      id: `step-${i}`,
      label: says,
      grow: 1,
      ...(go ? { onPress: () => hands.go(go) } : {}),
      children: [
        top,
        div().child(word),
        ...(of
          ? [
              div()
                .w_full()
                .child(
                  bar(ui, {
                    ...of,
                    family: 'party',
                    isThin: true,
                    speech: `${of.seen} of the ${of.total} needed seen`,
                  }),
                ),
            ]
          : []),
      ],
    }).tooltip(says)
  }
  const three = (list           , press                       ) =>
    h_flex()
      .gap(8)
      .children(
        list.map(of =>
          card(ui, {
            id: `partner-${of.species}`,
            name: of.name ?? '???',
            picture: {
              path: hands.picture(of.species, { size: size.picture, ...(of.name ? {} : { ink: p.silhouette }) }),
              mark: of.name ? typeIcon(of.types[0] ) : 'ask',
            },
            state: of.name ? 'seen' : 'unseen',
            paint: paintOf(of.types, p.isDark),
            isChosen: it.kind === 'partner' && s.pick === of.species,
            onPress: () => press(of),
            ...(of.name && it.kind === 'partner' ? { sub: typesOf(of) } : {}),
            speech: of.name ? `${of.name}, ${typesOf(of)}` : `Not seen, number ${no(of.number)}`,
          }),
        ),
      )
  return side(ui, {
    paint,
    art: artwork(ui, {
      paint,
      picture: { path: islandPath(row.id, 'big'), mark: 'region' },
      name: row.name,
      over: `No. ${no(row.first)} to ${no(row.last)}`,
      isLow: true,
      // Alone they would read as what can be caught now.
      ...(isPlain
        ? { types: row.types, typeSays: (type        ) => `${type}: one of the three commonest types in ${row.name}` }
        : {}),
      ...(it.kind === 'mine'
        ? {
            facts: [
              { value: `${row.seen}`, label: 'Seen' },
              { value: `${row.caught}`, label: 'Caught' },
              { value: `${row.total}`, label: 'In all' },
            ],
          }
        : it.sign
          ? // No room there for another region's name, which the map and the sign's words have.
            {
              tags: [
                { ...it.sign, ...(size.isSmall && it.kind === 'far' ? { label: 'Closed' } : {}), says: it.sign.label },
              ],
            }
          : {}),
    }),
    parts: [
      (it.kind === 'old' || it.kind === 'partner') && (() => tile(ui, { children: [words(it.text )] })),
      it.kind === 'mine' && stands,
      it.steps && (() => h_flex().gap(8).items_stretch().children(it.steps .map(step))),
      it.kind === 'next' && it.text !== undefined && (() => words(it.text )),
      it.kind === 'partner' && (() => three(desk.partner .choices, of => hands.set({ pick: of.species }))),
      isPlain && (() => three(partnersOf(row), of => hands.go({ to: 'dex', at: `${of.number}` }))),
    ],
    foot: () =>
      v_flex()
        .gap(8)
        .child(
          foot(ui, {
            ...(it.why ? { why: it.why, isBad: true } : {}),
            children: [
              button(ui, {
                id: 'main',
                kind: 'main',
                isWide: true,
                ...('go' in it.main ? { family: it.main.go.to } : {}),
                ...('act' in it.main && it.main.act.do === 'sail' ? { icon: 'region'          } : {}),
                ...hands.deal(it.main),
              }),
              ...(it.more ? [button(ui, { id: 'more', ...hands.deal(it.more) })] : []),
            ],
          }),
        ),
  })
}
