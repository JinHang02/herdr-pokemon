// What can be done with one of yours, as the Party and the PC Box both show it: how it evolves, what it holds and the Rare
// Candy as a tile each, the row of buttons with its ⋯, and what opens in the tiles' place.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                       

                                                        
import { HELD_BACK, NAMES, no, sentence } from './game/desk-read.js'
import { comesFrom } from './game/evolutions.js'
import { itemById, MAX_BAG } from './game/items.js'
import { speciesName } from './game/save.js'
import { goodPath } from './goods.js'
import { icon, nameFit, note, pictureOf, pressable, row, widthOf } from './kit.js'
                                                                         
import { ARROW, growthArrow, moreMenu, tile } from './tiles.js'
import { cellsOf, NEWER, pictureFor, press, speechOf } from './view-box.js'
                                                     
import { withoutHeld } from './window.js'

/** In points: of the whole row of tiles. `isSide`: on the side of the PC Box, where they are small. */
                                                              
/** Of one tile, inside its edge. */
                 

const padOf = ({ size }    ) => (size.isSmall ? 6 : 10)
const gapOf = ({ size }    ) => (size.isSmall ? 2 : 4)
const lineOf = ({ size }    ) => (size.isSmall ? 16 : 18)
const verbOf = ({ size }    ) => (size.isSmall ? 26 : 32)

export const itemPicture = ({ picture }                      , id        , size        )          => ({
  path: (itemById(id) && picture(id, { size })) ?? goodPath(id, size > 56),
  mark: 'item',
})
/** What a click does, under the picture. */
const verb = (ui    , text        , { isMain, sign }                                        = {}) => {
  const ink = isMain ? '#ffffff' : ui.p.ink
  return h_flex()
    .flex_none()
    .mt(ui.size.isSmall ? 2 : 4)
    .h(ui.size.isSmall ? 22 : 28)
    .px(ui.size.isSmall ? 9 : 13)
    .gap(5)
    .items_center()
    .rounded(14)
    .bg(isMain ? '#17131a' : ui.p.line)
    .text_color(ink)
    .text_size(ui.size.text.label)
    .whitespace_nowrap()
    .when(sign !== undefined, el => el.child(icon(sign , 14, ink)))
    .child(text)
}
/** How many there are, in the corner of a picture. */
const numbered = ({ p, size }    , picture         , side        , count        ) =>
  div()
    .relative()
    .flex_none()
    .size(side)
    .child(picture)
    .when(count > 0, el =>
      el.child(
        h_flex()
          .absolute()
          .right(-8)
          .bottom(-2)
          .h(size.isSmall ? 18 : 22)
          .min_w(size.isSmall ? 20 : 24)
          .px(size.isSmall ? 5 : 6)
          .items_center()
          .justify_center()
          .rounded(11)
          .bg(p.ink)
          .text_color(p.ground)
          .text_size(size.text.label)
          .font_bold()
          .child(`${count}`),
      ),
    )
/** A quiet word: a name, or why not. */
const cap = (ui    , text        , width        ) =>
  strong(ui, text, width, ui.size.text.label).font_semibold().text_color(ui.p.muted)
const strong = (ui    , text        , width        , font = ui.size.text.body) => {
  const { size, lines } = nameFit(text, width, font, 11)
  return v_flex()
    .text_size(size)
    .line_height(`${lines.length > 1 ? size + 2 : lineOf(ui)}px`)
    .children(lines)
}

// ── How it evolves ──

/** `now`: a press evolves it. `buy`: one leads to the item. `join`: in the party it could. */
                                                                                                             
export function waysOf(m           , a         )        {
  const all = m.growth ?? []
  const owned = all.filter(g => !g.item || g.item.count > 0)
  return m.next.map((next, i)      => {
    const { into, how, item, isHeld } = next
    const name = into.name ?? `one you haven't seen, No. ${no(into.number)}`
    const used = isHeld ? undefined : item
    // It holds back no stone.
    const isHeldBack = m.held?.id === 'everstone' && !used
    const growth = all.find(g => g.into.number === into.number && g.into.form === into.form && g.item?.id === used?.id)
    const at = growth ? owned.indexOf(growth) : -1
    const later = (off        , state               = 'later')      => ({
      ...next,
      id: `way-${i}`,
      offer: { label: '', off, set: {} },
      state,
      label: `Evolves into ${name}`,
    })
    if (m.place === 'box') {
      if (at >= 0 && !isHeldBack)
        return later(
          `${used ? `${sentence(how)} Your ${used.name} works on it.` : 'Ready to evolve.'} Put it in your party first.`,
          'join',
        )
      return later(isHeldBack ? HELD_BACK : sentence(how))
    }
    // By what it leads to: the order is another once an item is gone from the Bag.
    const grow = `grow-${into.number}-${into.form}${used ? `-${used.id}` : ''}`
    const offer = a.grow[at]
    if (offer)
      return offer.off
        ? {
            ...next,
            id: grow,
            offer,
            state: 'later',
            label: `Evolves into ${name} ${how.replace('evolves ', '')}`,
          }
        : {
            ...next,
            id: grow,
            offer,
            state: 'now',
            label: `Evolve into ${name}${used ? `. Uses your ${used.name}` : ''}`,
          }
    const lack = used ? a.lacks.findIndex(c => 'go' in c && c.go.to === 'mart' && c.go.at === used.id) : -1
    if (lack >= 0)
      return {
        ...next,
        id: `lack-${used .id}`,
        offer: a.lacks[lack] ,
        state: 'buy',
        label: `Buy ${used .name} in the Mart. ${sentence(how).slice(0, -1)} into ${name}`,
      }
    return later(isHeldBack ? HELD_BACK : sentence(how))
  })
}

// Seen on the yellow of what is ready, in light and dark.
const SHAPE = '#5b5663'
/** Shiny if it is, as it stays; one not seen yet is a shape. */
const futureOf = (hands     , m           , { into, state }     , size        )          => ({
  path: hands.picture(NAMES[into.number - 1] , {
    size,
    form: into.form,
    isShiny: m.isShiny,
    gender: m.gender,
    ...(into.name === null ? { ink: state === 'now' ? SHAPE : hands.ui.p.silhouette } : {}),
  }),
  mark: 'ask',
})
// '♥ 0%' reads as what is needed. The ways to break it with the whole said, for a friendship's way: the fewest lines first.
const ofWhole = (text        )             => {
  const [, heart, rest] = /^(♥\u00a0\d+)% ?(.*)$/.exec(text) ?? []
  const under = rest ? [rest] : []
  return heart === undefined
    ? []
    : [
        [`${heart}\u00a0of\u00a0100%`, ...under],
        [heart, 'of\u00a0100%', ...under],
      ]
}
// In few words, where there is no room for more.
const brief = (text        ) =>
  text
    .replace(/\d+% (?=by|at)/, '')
    .replace('under a ', '')
    .replace('a certain\u00a0Pokémon', '???')
    .replace('a certain Pokémon', '???')
    .replace(/\b(by|at) (?=day|night|dusk)/, '')

/** From what it is to what it becomes, and over the › how. */
function growing(hands     , m           , way     , { width, isSide }       , height        , by         )          {
  const { ui } = hands
  const { isSmall } = ui.size
  const isNarrow = isSide && width < 200
  // In the lowest window a second line over the item's picture makes the tile higher than its row.
  const short = isSmall && ui.size.isShort ? way.text?.replace('under a ', '') : way.text
  const text = by ? undefined : way.text && (isNarrow ? brief(way.text) : short)
  const font = isSmall ? 12 : 14
  // The heart is of another font, and wider.
  const wide = (text        ) => Math.ceil(widthOf(text) * font) + (text.includes('♥') ? 10 : 2)
  const most = ARROW[isSmall ? 0 : 1]
  const item = by ?? way.item?.id
  // A word a line leaves the most room for the pictures, but may be too high.
  const [line, sign] = isSmall ? [15, 14] : [18, 18]
  // The arrow with these words, and the pictures that leaves room for.
  const fit = (words        , high        ) => {
    const arrow = Math.max(words, item ? (isSmall ? 22 : 30) : 18)
    const beside = Math.floor(Math.min(height, (width - arrow - 8) / 2))
    // It is in sight over the tiles as well, and on a narrow one two would be too small to tell.
    const isBoth = beside >= (isNarrow ? 40 : 28)
    const size = isBoth ? beside : Math.floor(Math.min(height, width - arrow - 4))
    return { arrow, isBoth, size, high }
  }
  const oneLine = Math.min(most, text ? wide(text) : 0)
  const narrow = text ? Math.max(...text.split(' ').map(wide)) : 0
  const high = (lines        ) => lines * line + (item ? (isSmall ? 23 : 31) : 0) + sign + 1
  const today = fit(isNarrow && high(text?.split(' ').length ?? 0) <= height ? narrow : oneLine, 0)
  // Only where it takes nothing from the pictures.
  const whole = ofWhole(text ?? '')
    .map(lines => ({ lines, ...fit(Math.max(...lines.map(wide)), high(lines.length)) }))
    .find(it => it.arrow <= most && it.high <= height && it.isBoth === today.isBoth && it.size >= today.size)
  const { arrow, isBoth, size } = whole ?? today
  const ink = way.state === 'now' ? ui.p.family[ui.family].ink : undefined
  return h_flex()
    .flex_none()
    .gap(4)
    .items_center()
    .justify_center()
    .when(isBoth, el => el.child(pictureOf(ui, pictureFor(hands, m, size), size, ink)))
    .child(
      growthArrow(ui, {
        ...(text ? { text: whole?.lines ?? text } : {}),
        ...(item ? { item: itemPicture(hands, item, isSmall ? 22 : 30) } : {}),
        ...(ink ? { ink } : {}),
      }).max_w(arrow),
    )
    .child(pictureOf(ui, futureOf(hands, m, way, size), size, ink))
}

/** Each way as its picture and what it takes. */
function kids(hands     , m           , ways       , { width, height, isSide }       )          {
  const { ui } = hands
  const { p, size } = ui
  const columns = Math.min(4, ways.length)
  const rows = Math.ceil(ways.length / columns)
  const wide = Math.floor((width - 4 * (columns - 1)) / columns)
  const high = Math.floor((height - 4 * (rows - 1)) / rows)
  const [sign, line] = size.isSmall ? [16, 14] : [20, 16]
  const one = (way     ) => {
    const deal = hands.deal(way.offer)
    const main = way.state === 'now' && !deal.off ? p.family[ui.family] : undefined
    const text = way.text && (columns > 3 || isSide ? brief(way.text) : way.text)
    const short = text ? Math.ceil((widthOf(text) * 12) / (wide - 4)) : 0
    const name = rows === 1 && high >= 104 ? nameFit(way.into.name ?? '???', wide - 4, size.text.label, 11) : undefined
    const roomFor = (lines        ) => {
      const under = (way.item ? sign : 0) + lines * line + (name ? name.lines.length * line : 0)
      return Math.min(isSide || rows > 1 ? 62 : 96, wide - 4, high - under - 6)
    }
    const whole = ofWhole(text ?? '').find(
      lines =>
        // The heart is of another font, and wider.
        lines.every(it => widthOf(it) * 12 + 10 <= wide - 4) && roomFor(lines.length) >= roomFor(short),
    )
    const picture = roomFor(whole?.length ?? short)
    const el = v_flex()
      .w(wide)
      .h(high)
      .items_center()
      .justify_center()
      .rounded(12)
      .text_center()
      .font_bold()
      .text_size(12)
      .line_height(`${line}px`)
      .text_color(main?.ink ?? p.ink)
      .when(main !== undefined, el => el.bg(main .fill))
      .when(!deal.off, el => el.hover(s => s.bg(main?.hover ?? p.off)).tooltip(way.label))
      .child(pictureOf(ui, futureOf(hands, m, way, picture), picture, main?.ink))
      .when(way.item !== undefined, el => el.child(pictureOf(ui, itemPicture(hands, way.item .id, sign), sign)))
      .when(Boolean(text), el => el.children(whole ?? [text ]))
      .when(name !== undefined, el =>
        el.child(
          v_flex()
            .text_size(name .size)
            .when(!main, el => el.text_color(p.muted))
            .children(name .lines),
        ),
      )
    return pressable(ui, el, { id: way.id, label: way.label, onPress: deal.onPress, off: deal.off, radius: 12 })
  }
  return h_flex().flex_none().w(width).flex_wrap().gap(4).justify_center().children(ways.map(one))
}

function growthTile(hands     , m           , a         , room       , grow        )          {
  const { ui } = hands
  const ways = waysOf(m, a)
  const { width, height, isSide } = room
  const most = isSide ? 96 : 138
  if (!ways.length) {
    const told = m.number === null ? NEWER : m.evolves.startsWith('evolves') && sentence(m.evolves)
    const text = told || (comesFrom(m.species) ? 'Fully evolved' : "Doesn't evolve")
    const size = Math.min(most, height - (told ? 3.5 : 1) * lineOf(ui) - 4)
    const says = told
      ? div().text_size(ui.size.text.label).line_height('15px').font_semibold().text_color(ui.p.muted).child(told)
      : cap(ui, text, width)
    return tile(ui, {
      id: 'grown',
      label: text,
      grow,
      children: [...(size >= 24 && m.number !== null ? [pictureOf(ui, pictureFor(hands, m, size), size)] : []), says],
    })
  }
  const ready = ways.find(way => way.state === 'now')
  // Two rows of them with their items need this much.
  if (ways.length > 1 && (isSide || (ways.length > 4 && height < 100))) {
    const way = ready ?? ways[0] 
    const size = Math.min(most, height - lineOf(ui) - 4)
    const text = `${ways.length} ways`
    return tile(ui, {
      id: 'ways',
      label: `${text} to evolve${ready ? ', one of them now' : ''}${m.held?.id === 'everstone' ? `. ${HELD_BACK}` : ''}`,
      isMain: ready !== undefined,
      grow,
      onPress: () => hands.set({ edit: 'evo', name: undefined }),
      children: [
        pictureOf(ui, futureOf(hands, m, way, size), size, ready && ui.p.family[ui.family].ink),
        div().text_size(ui.size.text.label).child(text),
      ],
    })
  }
  if (ways.length > 1) {
    const isBoth = !ui.size.isSmall && width > 340
    const own = isBoth ? Math.min(92, height) : 0
    return tile(ui, {
      grow,
      children: [
        h_flex()
          .gap(4)
          .items_center()
          .when(isBoth, el =>
            el.child(pictureOf(ui, pictureFor(hands, m, own), own)).child(icon('right', 20, ui.p.muted)),
          )
          .child(kids(hands, m, ways, { ...room, width: width - (isBoth ? own + 28 : 0) })),
      ],
    })
  }
  const way = ways[0] 
  // The Everstone keeps it as it is.
  const isStopped = m.held?.id === 'everstone' && a.still !== undefined && (!way.item || way.isHeld)
  const picture = Math.min(most, height - verbOf(ui) - 4)
  const line = growing(hands, m, way, room, picture, isStopped ? 'everstone' : undefined)
  if (isStopped) {
    const { label, onPress, off } = hands.deal(a.still )
    return tile(ui, { id: 'still', label, onPress, ...(off ? { off } : {}), grow, children: [line, verb(ui, label)] })
  }
  const { onPress, off } = hands.deal(way.offer)
  const buy = `Buy ${way.item?.name}`
  const isWide = widthOf(buy) * ui.size.text.label + (ui.size.isSmall ? 38 : 46) <= width
  const foot = {
    now: () => verb(ui, 'Evolve', { isMain: !off }),
    buy: () => verb(ui, isWide ? buy : 'Buy', { sign: 'mart' }),
    join: () => cap(ui, 'Evolves in your party', width),
    later: () => cap(ui, way.offer.off === HELD_BACK ? 'Evolving is off' : (way.into.name ?? '???'), width),
  }[way.state]()
  return tile(ui, {
    id: way.id,
    label: way.label,
    onPress,
    ...(off ? { off } : {}),
    isMain: way.state === 'now',
    grow,
    children: [line, foot],
  })
}

// ── What it holds, and the Rare Candy ──

/** What an item does while it is held. */
const doesOf = (id        ) => withoutHeld(itemById(id)?.text ?? NEWER)

function itemTile(hands     , m           , a         , { width, height, isSide }       )          {
  const { ui } = hands
  const { p, size } = ui
  const isTight = isSide && size.isSmall
  const { held } = m
  // An Everstone that holds it back is let go by the same press.
  const offer = a.item ?? { ...a.still , label: `Take ${held?.name}` }
  const deal = hands.deal(offer)
  const off = offer.off ?? hands.off ?? deal.off
  const title = held?.name ?? (isTight ? 'Give' : 'Give item')
  const name = nameFit(title, width, size.text.body, 11)
  const under = name.lines.length * lineOf(ui) + (held ? (isTight ? lineOf(ui) : verbOf(ui)) : 0)
  const side = Math.min(isTight ? 38 : isSide ? 64 : 96, width, height - under - (held ? 2 : 1) * gapOf(ui))
  const label = held ? `${offer.label}. ${doesOf(held.id)}` : 'Give item'
  const face = held
    ? pictureOf(ui, itemPicture(hands, held.id, side), side)
    : h_flex()
        .flex_none()
        .size(side)
        .items_center()
        .justify_center()
        .rounded_full()
        .border(2)
        .border_dashed()
        .border_color(p.edge)
        .child(icon('plus', Math.round(side * 0.4), p.muted))
  // Only of this item is the Bag full.
  const act = offer.off
    ? cap(ui, size.isSmall ? `Bag: ${MAX_BAG}` : `Held, ${MAX_BAG} in Bag`, width)
    : isTight
      ? cap(ui, 'Take', width)
      : verb(ui, 'Take')
  return tile(ui, {
    id: 'item',
    about: held?.id,
    label,
    onPress: deal.onPress,
    ...(off ? { off } : {}),
    grow: 1,
    children: [face, strong(ui, title, width), ...(held ? [act] : [])],
  }).when(held !== undefined && !off, el => el.tooltip(label))
}

/** What a press would do that can't be undone, said while it is pointed at: not once it is done. */
export function candyTold({ s, ui, off }     , a         )                     {
  if (off || !a.candy || a.candy.choice.off || s.over === `done ${s.at}`) return
  return s.over === `candy ${s.at}` || (ui.isByKeys && ui.at === 'candy') ? a.candy.text : undefined
}
function candyTile(hands     , m           , a         , { width, height, isSide }       )          {
  const { desk, s, ui } = hands
  const { size } = ui
  const isTight = isSide && size.isSmall
  const { choice, text } = a.candy 
  const { onPress, off } = hands.deal(choice)
  const count = desk.bag.find(b => b.id === 'rare-candy')?.count ?? 0
  const isTop = m.candy .into.length === 0 && m.toNext === 'max level'
  const why = isTop ? 'Max level' : desk.isResting ? 'Resting' : undefined
  const name = !count ? (isSide || size.isSmall ? 'No candy' : 'No Rare Candy') : isTight ? 'Candy' : 'Rare Candy'
  // A tight one says why under the name, not in place of it.
  const isTwoLines = count > 0 && (!isTight || why !== undefined)
  const under = lineOf(ui) + (isTwoLines ? (isTight ? lineOf(ui) : verbOf(ui)) : 0)
  const side = Math.min(
    isTight ? 38 : isSide ? 64 : 96,
    width - (count ? 16 : 0),
    height - under - (isTwoLines ? 2 : 1) * gapOf(ui),
  )
  const picture = div()
    .when(choice.off !== undefined, el => el.opacity(0.42))
    .child(pictureOf(ui, itemPicture(hands, 'rare-candy', side), side))
  const face = numbered(ui, picture, side, count)
  const mine = `candy ${s.at}`
  return tile(ui, {
    id: 'candy',
    label: choice.off ? choice.label : `${choice.label}. ${text}`,
    ...(off ? { off } : {}),
    onPress: cx => {
      hands.set({ over: `done ${s.at}` })
      onPress(cx)
    },
    grow: 1,
    children: [face, strong(ui, name, width), ...(isTwoLines ? [why ? cap(ui, why, width) : verb(ui, 'Use')] : [])],
  }).when(!off, el =>
    el.on_hover((isOver, cx) => {
      if (isOver) hands.set({ over: mine })
      else if (s.over) hands.set({ over: undefined })
      cx.notify()
    }),
  )
}

/** The three in a row. One of the box has no use for candy, and nothing can be given to it there. */
export function tiles(hands     , m           , a         , room      )          {
  const { ui } = hands
  const hasItem = a.item !== undefined || a.still?.label === 'Let it evolve'
  const share = room.isSide ? 1.5 : 1.6
  const all = share + Number(hasItem) + Number(a.candy !== undefined)
  const gap = ui.size.isSmall ? 8 : 12
  const each = (room.width - gap * (Math.ceil(all) - 2)) / all
  const inner = (share        )        => ({
    isSide: room.isSide,
    width: Math.floor(each * share) - 2 * padOf(ui),
    height: room.height - 2 * padOf(ui),
  })
  return h_flex()
    .h(room.height)
    .gap(gap)
    .items_stretch()
    .children([
      growthTile(hands, m, a, inner(share), share),
      ...(hasItem ? [itemTile(hands, m, a, inner(1))] : []),
      ...(a.candy ? [candyTile(hands, m, a, inner(1))] : []),
    ])
}

// ── The row under or over them ──

const more = (hands     , m           , a         ) => {
  const item = (icon          , offer                   )             => {
    if (!offer) return []
    const { label, onPress, off = offer === a.name ? hands.off : undefined } = hands.deal(offer)
    return [{ icon, label, onPress, ...(off ? { off } : {}), ...(offer.isBad ? { isBad: true } : {}) }]
  }
  return moreMenu(hands.ui, [
    // Nothing to press: what there is to know of the two.
    {
      icon: 'clock',
      label: `Friendship ${m.friendship}%`,
      off: `Together for ${m.together}, ${m.toNext}`,
      onPress() {},
    },
    ...item('pen', a.name),
    ...item(a.still?.label === 'Let it evolve' ? 'up' : 'lock', a.still),
    ...item('dex', a.dex),
    ...item('free', a.release),
  ])
}
const acting = (
  hands     ,
  id        ,
  offer       ,
  label        ,
  icon          ,
  how                       = {},
) => {
  const deal = hands.deal(offer)
  const { size, family } = hands.ui
  return press(hands, id, offer, {
    ...(deal.isWaiting ? {} : { label }),
    speech: deal.label,
    off: deal.off ?? hands.off ?? undefined,
    isWide: true,
    // Three words have just room there.
    ...(size.isSmall && family === 'box' ? {} : { icon }),
    ...how,
  })
}
const inRow = (hands     , children           ) =>
  h_flex()
    .gap(hands.ui.size.isSmall && hands.ui.family === 'box' ? 4 : 8)
    .children(children)
/** Of one of the party. */
export const placeRow = (hands     , m           , a         , aim                       = {}) =>
  inRow(hands, [
    acting(hands, 'aim', a.swap , 'Swap…', 'swap', aim),
    acting(hands, 'lead', a.lead , !m.at ? 'Leads' : hands.ui.family === 'box' ? 'Lead' : 'Make lead', 'crown'),
    acting(hands, 'tobox', a.toBox , 'To box', 'box'),
    more(hands, m, a),
  ])
/** Of one of the box. */
export const nameRow = (hands     , m           , a         ) =>
  inRow(hands, [acting(hands, 'nick', a.name, 'Nickname', 'pen'), more(hands, m, a)])

// ── What opens in the tiles' place ──

/** `child`: made first, as the keyboard goes to the first of it. */
function sheet(hands     , title        , id        , child          )          {
  const { p, size } = hands.ui
  const side = size.isSmall ? 33 : 36
  const shut = pressable(
    hands.ui,
    h_flex()
      .flex_none()
      .size(side)
      .items_center()
      .justify_center()
      .rounded(13)
      .bg(p.off)
      .hover(s => s.bg(p.line))
      .child(icon('x', 14, p.ink)),
    { id, label: 'Close', onPress: () => hands.set({ edit: undefined, alike: undefined }), radius: 13, isQuick: true },
  )
  return v_flex()
    .gap(size.isSmall ? 6 : 10)
    .text_color(p.ink)
    .child(
      h_flex()
        .gap(8)
        .items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(size.text.heading).font_bold().child(title))
        .child(shut),
    )
    .when(child !== undefined, el => el.child(child ))
}

export function gifts(hands     , m     , a         )          {
  const { ui } = hands
  const { p, size } = ui
  const wide = size.isSmall ? 82 : 112
  const picture = size.isSmall ? 34 : 52
  const one = (id        , name        , label        , face         , onPress       , isDone         ) => {
    const deal = hands.deal(onPress)
    const el = v_flex()
      .flex_none()
      .w(wide)
      .min_h(size.isSmall ? 74 : 96)
      .px(6)
      .py(8)
      .gap(size.isSmall ? 4 : 6)
      .items_center()
      .justify_center()
      .rounded(16)
      .bg(p.ground)
      .text_center()
      .text_color(deal.off ? p.muted : p.ink)
      .when(!deal.off, el => el.hover(s => s.bg(p.off)).tooltip(label))
      .child(face)
      .child(strong(ui, name, wide - 12).font_semibold())
    return pressable(ui, el, {
      id,
      label,
      radius: 16,
      off: deal.off,
      onPress(cx) {
        if (isDone) hands.set({ edit: undefined })
        deal.onPress(cx)
        if (isDone) ui.go('item', cx)
      },
    })
  }
  // Each by its item: the Bag may be another by the time of the press.
  const list = a.gifts.map((gift, i) => {
    const { id, name, count } = a.givable[i] 
    const face = numbered(ui, pictureOf(ui, itemPicture(hands, id, picture), picture), picture, count)
    return one(`gift-${id}`, name, `Give ${gift.label}. ${doesOf(id)}`, face, gift, true)
  })
  const shop = h_flex()
    .size(picture)
    .items_center()
    .justify_center()
    .child(icon('mart', picture / 2, p.ink))
  const buy        = { label: 'Buy one in the Mart', go: { to: 'mart', at: 'lucky-egg' } }
  list.push(one('tohold', list.length ? 'Buy more' : 'Buy one', buy.label, shop, buy, false))
  const body = v_flex()
    .gap(8)
    .child(h_flex().flex_wrap().gap(8).items_stretch().children(list))
    .when(!a.gifts.length, el => el.child(note(ui, { text: 'Nothing in your Bag can be held.' })))
  return sheet(hands, `Give ${m.name} an item`, 'noitem', body)
}

/** Every way of one that has several, on the side. */
export function waysSheet(hands     , m           , a         , width        )          {
  const ways = waysOf(m, a)
  const high = (hands.ui.size.isSmall ? 74 : 104) * Math.ceil(ways.length / 4)
  return sheet(
    hands,
    `${ways.length} ways to evolve`,
    'noevo',
    kids(hands, m, ways, { width, height: high, isSide: true }),
  )
}

// More of one kind than this are looked through in the list.
const MOST_TWINS = 12
/** All of its kind, the highest level first: to be compared, and chosen. */
export function twinsSheet(hands     , m     , twins       )                    {
  const shown = twins.slice(0, MOST_TWINS)
  if (!shown.includes(m)) shown[MOST_TWINS - 1] = m
  const all        = { label: `See all ${twins.length} in the box`, go: { to: 'box', species: m.species, at: m.id } }
  return [
    () => sheet(hands, `${twins.length} ${speciesName(m.species)}`, 'noalike'),
    ...shown.map(
      o => () =>
        row(hands.ui, {
          id: `twin-${o.id}`,
          title: o.name,
          cells: cellsOf(o),
          speech: speechOf(o),
          isChosen: o === m,
          onPress: () => hands.set({ at: o.id }),
        }),
    ),
    ...(twins.length > MOST_TWINS ? [() => press(hands, 'twins', all, { kind: 'link' })] : []),
  ]
}
