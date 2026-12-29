// The Party: your three side by side with how they are, and under them what can be done with the one chosen. It is the
// place of the PC Box (view-box.ts) without its list.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                              

                                                        
import { itemById } from './game/items.js'
import { MAX_LEVEL, MAX_PARTY, titleCase, xpForLevel } from './game/save.js'
import {
  bar,
  count,
  empty,
  GOLD,
  header,
  icon,
  markOf,
  nameFit,
  note,
  paintOf,
  pictureOf,
  pointedAt,
  pressable,
  section,
  side,
  top,
  widthOf,
  withMenu,
} from './kit.js'
                                         
import {
  actionsOf,
  box,
  CLEAN,
  gifts,
  lacksOf,
  marksOf,
  menu,
  monOf,
  naming,
  NEWER,
  partners,
  pictureFor,
  press,
  question,
  restOf,
  speechOf,
  still,
  withForm,
  wrapped,
} from './view-box.js'
                                                                      
import { withoutHeld } from './window.js'
                                    

// From this width on, what is under the cards stands in three columns, and the cards tell more.
const WIDE = 960

/** How much of the way to its next level it has gone, up to 1. */
export const progressOf = ({ level, xp }                                 ) =>
  level < MAX_LEVEL ? (xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level)) : 1

/** As in the PC Box, but who takes its place is picked there. */
export function actsOf(s          , desk      )                            {
  const a = actionsOf(s, desk)
  const { label, off } = a.swap 
  return { ...a, swap: { label, ...(off ? { off } : {}), go: { to: 'box', at: s.at, isAim: true } } }
}
const menuOf = (s          , desk      ) => (monOf(desk, s.at) ? menu(s, desk, actsOf(s, desk)) : [])

const isWide = ({ size }    ) => size.width - size.rail >= WIDE

const HIGHEST = 222
// The picture's height, as what is under it leaves room, but no less than three marks need; then the words'.
function heightsOf(ui    )                   {
  const { height, isSmall, pad } = ui.size
  const words = isWide(ui) ? 152 : isSmall ? 75 : 114
  const others = (isSmall ? 57 : 72) + pad + (isSmall ? 190 : 296)
  return [Math.max(isSmall ? 58 : 78, Math.min(HIGHEST, height - others - words)), words]
}

function big(hands     , m     , width        )          {
  const { desk, s, ui } = hands
  const { p, size } = ui
  const all = desk.detail(m.id) 
  const paint = paintOf(m.types, p.isDark)
  const isChosen = m.id === s.at
  const [high, words] = heightsOf(ui)
  // Then the pills go down beside the picture: in a row, or two on a narrow card, they would hide its face.
  const isLow = high < (width < 270 ? HIGHEST : 160)
  const radius = size.isSmall ? 16 : 22
  const pad = size.isSmall ? 10 : 17
  const disc = Math.round(Math.min(width, high * 1.3))
  const start = size.isSmall ? 8 : isLow ? 10 : 12
  const pills                                                             = []
  if (!m.at) pills.push(['Lead', paint.ink, paint.field])
  if (m.isShiny) pills.push(['Shiny', GOLD.fill, GOLD.ink, 'shiny'])
  if (m.ready === 'yes') pills.push(['Can evolve', p.family.party.fill, p.family.party.ink])
  // Where the longest of them ends, with its icon and edge: some pictures go to their very edge.
  const ends = pills.map(([text, , , sign]) => start + widthOf(text) * 12 + (sign ? 30 : 14))
  const from = isLow ? Math.ceil(Math.max(0, ...ends)) : 0
  const picture = Math.round(Math.min(width - 16, high * 0.92, width - from))
  const middle = Math.max(width / 2, from + picture / 2)
  const kinds = m.types.map(titleCase).join(', ')
  const what = m.name === m.kind ? kinds || 'From a newer version' : `${m.kind}, ${kinds || 'from a newer version'}`
  const lv = `Lv ${m.level}`
  const strong = size.isSmall ? 16 : 22
  const room = width - 2 * pad
  // A species that is too long beside its level has the line to itself, and the level goes one down.
  const beside = room - widthOf(lv) * strong - 8
  const isLong = !isWide(ui) && m.name === m.kind && widthOf(m.name) * 12 > beside
  const name = nameFit(m.name, isLong ? room : beside, strong, 12, size.isSmall ? 12 : 14)
  const next = isLong ? lv : isWide(ui) ? all.toNext : ''
  const about = nameFit(what, room - (next ? widthOf(next) * size.text.label + 8 : 0), size.text.label, 11, 11)
  const pill = (text        , fill       , ink       , name           ) =>
    h_flex()
      .flex_none()
      .gap(4)
      .items_center()
      .px(isLow ? 6 : 9)
      .rounded(11)
      // What is as light as the card's colour has its edge.
      .border_1()
      .border_color(name ? ink : fill)
      .bg(fill)
      .text_color(ink)
      .text_size(12)
      .line_height(isLow ? '15px' : '20px')
      .font_bold()
      .when(name !== undefined, el => el.child(icon(name , 12, ink)))
      .child(text)
  const small = (text        , ink = p.muted) =>
    div().min_w(0).truncate().text_size(size.text.label).text_color(ink).child(text)
  const fact = (label        , value                  ) =>
    v_flex()
      .min_w(0)
      .child(small(label))
      .child(typeof value === 'string' ? small(value, p.ink).font_semibold() : value)
  const choose = () => hands.set({ ...still(s), at: m.id })
  const el = pressable(
    ui,
    v_flex()
      .flex_none()
      .w(width)
      .h(high + words)
      .rounded(radius)
      .bg(p.card)
      .hover(s => s.bg(pointedAt(p.card, p)))
      .child(
        div()
          .relative()
          .flex_none()
          .w_full()
          .h(high)
          .overflow_hidden()
          .rounded_t(radius)
          .bg(paint.field)
          .child(
            div()
              .absolute()
              .left(Math.round(middle - disc / 2))
              .top(Math.round(high * 0.1))
              .size(disc)
              .rounded_full()
              .bg(paint.disc),
          )
          .child(
            div()
              .absolute()
              .left(Math.round(middle - picture / 2))
              .bottom(2)
              .child(pictureOf(ui, pictureFor(hands, m, picture), picture, paint.ink)),
          )
          .child(
            (isLow ? v_flex() : h_flex())
              .absolute()
              .left(start)
              .top(isLow ? 5 : 12)
              // Beside the signs.
              .right(size.isSmall ? 22 : 34)
              .bottom(0)
              .flex_wrap()
              .items_start()
              .content_start()
              .gap(isLow ? 1 : 5)
              .children(pills.map(it => pill(...it))),
          )
          .child(
            v_flex()
              .absolute()
              .right(size.isSmall ? 4 : 10)
              .top(size.isSmall ? 6 : 12)
              .children(
                marksOf(m)
                  .filter(mark => mark.icon !== 'shiny')
                  .map(mark => markOf(mark, size.isSmall ? 14 : 18, paint.ink)),
              ),
          ),
      )
      .child(
        v_flex()
          .px(pad)
          .pt(size.isSmall ? 6 : 11)
          .gap(size.isSmall ? 3 : 5)
          .text_color(p.ink)
          .child(
            h_flex()
              .gap(8)
              .items_baseline()
              .justify_between()
              .font_bold()
              .line_height(`${name.lines.length > 1 ? name.size + 2 : strong + 4}px`)
              .child(
                div()
                  .min_w(0)
                  .text_size(name.size)
                  .children(name.lines.map(line => div().truncate().child(line))),
              )
              .when(!isLong, el => el.child(div().flex_none().text_size(strong).child(lv))),
          )
          .child(
            h_flex()
              .gap(8)
              .justify_between()
              .child(
                div()
                  .min_w(0)
                  .when(about.lines.length > 1, el => el.line_height('12px'))
                  .children(about.lines.map(line => small(line).text_size(about.size))),
              )
              .when(next !== '', el => el.child(small(next, isLong ? p.ink : p.muted).flex_none())),
          )
          .child(bar(ui, { total: 1, seen: progressOf(all), family: 'party', speech: all.toNext, isThin: true }))
          .when(!isWide(ui) && !size.isSmall, el => el.child(small(all.toNext)))
          .when(isWide(ui), el =>
            el.child(
              h_flex()
                .pt(5)
                .gap(18)
                .items_start()
                .child(fact('Friendship', `${all.friendship}%`))
                .child(fact('Together', all.together))
                .child(fact('Item', m.held?.name ?? 'None').flex_1()),
            ),
          ),
      )
      // Over the picture, whose colour goes to the edge.
      .when(isChosen, el =>
        el.child(
          div()
            .absolute()
            .inset(0)
            .rounded(radius)
            .border(size.isSmall ? 3 : 4)
            .border_color(p.ink),
        ),
      ),
    {
      id: m.id,
      label: [speechOf(m), m.ready === 'yes' && 'can evolve', all.toNext].filter(Boolean).join(', '),
      onPress: choose,
      radius,
      group: 'party',
      isOn: isChosen,
      isQuick: true,
    },
  )
  return withMenu(ui, el, m.id, () => (choose(), menuOf({ ...s, at: m.id }, desk).map(c => hands.deal(c))))
}

const free = (hands     , i        , width        )          => {
  const { desk, ui } = hands
  const { p, size } = ui
  const [high, words] = heightsOf(ui)
  return v_flex()
    .flex_none()
    .w(width)
    .h(high + words)
    .p(12)
    .gap(12)
    .items_center()
    .justify_center()
    .rounded(size.isSmall ? 16 : 22)
    .border(2)
    .border_dashed()
    .border_color(p.line)
    .text_color(p.muted)
    .text_center()
    .child('A free place. New catches come here.')
    .when(desk.box.length > 0, el =>
      el.child(
        press(hands, `free-${i}`, { label: size.isSmall ? 'PC Box' : 'Pick from the PC Box', go: { to: 'box' } }),
      ),
    )
}

function three(hands     )          {
  const { desk, ui } = hands
  const { pad, isSmall, width, rail } = ui.size
  const gap = isSmall ? 8 : 14
  const places = Math.max(MAX_PARTY, desk.party.length)
  const each = Math.floor((width - rail - 2 * pad - gap * (places - 1)) / places)
  return h_flex()
    .id('three')
    .gap(gap)
    .children(
      Array.from({ length: places }, (_, i) =>
        desk.party[i] ? big(hands, desk.party[i], each) : free(hands, i, each),
      ),
    )
}

// The words of one button among many.
const candyOf = ({ candy }         ) => candy && (candy.choice.off ?? `Rare Candy: ${candy.text}`)
// In a narrow window not all is in sight, but what can't be taken back is: right under the buttons.
const warnOf = (ui    , a         ) => (isWide(ui) || a.candy?.choice.off ? undefined : candyOf(a))

// What can be done with it under three titles, and what is to be known of each.
function groupsOf(hands     , a                           , all           ) {
  const { ui } = hands
  const off = (offer       ) => ({ off: offer.off ?? hands.off ?? undefined })
  // The one way without an item, by the name of what it leads to, if that is known.
  const plain = all.growth?.filter(g => !g.item)
  const into = plain?.length === 1 ? plain[0] .into.name : null
  const grow = a.grow.map((c, i) =>
    press(
      hands,
      `grow-${i}`,
      c.label === 'Evolve' && into ? { ...c, label: `Evolve into ${into}` } : c,
      i || c.off ? {} : { kind: 'main' },
    ),
  )
  const held = all.held ? withoutHeld(itemById(all.held.id)?.text ?? NEWER) : 'It holds nothing.'
  const notes = (texts                               ) =>
    [...new Set(texts)].flatMap(text => (text ? [note(ui, { text })] : []))
  return [
    {
      title: 'Grow',
      presses: [
        ...grow,
        ...(a.candy ? [press(hands, 'candy', a.candy.choice)] : []),
        ...(a.still ? [press(hands, 'still', a.still)] : []),
      ],
      about: [
        ...notes([warnOf(ui, a) ? null : candyOf(a), ...a.how, ...a.why.filter(text => text !== a.item?.off)]),
        ...(a.lacks.length ? [lacksOf(hands, a)] : []),
      ],
    },
    {
      title: 'Item',
      width: 220,
      presses: a.item ? [press(hands, 'item', a.item, off(a.item))] : [],
      about: notes([a.item?.off, held]),
    },
    {
      title: 'Place',
      width: 290,
      presses: [
        press(hands, 'lead', a.lead ),
        press(hands, 'aim', a.swap, { ...off(a.swap), label: 'Swap…', speech: a.swap.label }),
        press(hands, 'tobox', a.toBox ),
      ],
      about: [],
    },
  ]
}

function below(hands     , m     )          {
  const { desk, s, ui } = hands
  const { p, size } = ui
  const a = actsOf(s, desk)
  const all = desk.detail(m.id) 
  const isTyping = s.name !== undefined
  const isOpen = isTyping || s.edit === 'item'
  // Made where they are drawn: a button learns from that which part to scroll to for the keyboard.
  const others = () => [
    press(hands, 'nick', a.name, { off: hands.off ?? undefined }),
    ...(a.dex ? [press(hands, 'over', a.dex)] : []),
    press(hands, 'release', a.release, a.release.off || !hands.off ? {} : { off: hands.off }),
  ]
  const parts = ()        => {
    if (isTyping) return [() => naming(hands, m)]
    if (isOpen) return [() => gifts(hands, m, a)]
    // What there is to press comes first where not all of it can be seen.
    if (!isWide(ui)) {
      let groups                              = []
      return [
        () => wrapped((groups = groupsOf(hands, a, all)).flatMap(it => it.presses)),
        () => wrapped(others()),
        () =>
          note(ui, {
            text: [
              size.isSmall && `${all.toNext[0] .toUpperCase()}${all.toNext.slice(1)}.`,
              warnOf(ui, a),
              `Friendship ${all.friendship}%. Together for ${all.together}.`,
            ]
              .filter(Boolean)
              .join(' '),
          }),
        () =>
          v_flex()
            .gap(8)
            .text_color(p.ink)
            .children(groups.flatMap(it => it.about)),
      ]
    }
    const columns = () =>
      groupsOf(hands, a, all).map(({ title, width, presses, about }) =>
        v_flex()
          .min_w(0)
          .gap(8)
          .when(width === undefined, el => el.flex_1())
          .when(width !== undefined, el => el.flex_none().w(width ))
          .child(div().text_size(size.text.label).font_semibold().text_color(p.muted).child(title))
          .child(wrapped(presses))
          .children(about),
      )
    return [
      () => section(ui, `What you can do with ${m.name}`, [h_flex().pt(4).gap(24).items_start().children(columns())]),
    ]
  }
  ui.showing.name = m.id
  return side(ui, {
    paint: { ...paintOf([], p.isDark), field: p.ground },
    art: null,
    parts: parts(),
    // In a small one a form has all the room there is, and so have the buttons over the word that they rest: what is
    // told comes there.
    foot:
      size.isSmall && (isOpen || desk.isResting)
        ? undefined
        : () => {
            const line = div()
              .flex_1()
              .min_w(0)
              .child(hands.line(restOf(s, desk, hands.off)))
            return isOpen || !isWide(ui)
              ? line
              : h_flex()
                  .gap(8)
                  .items_center()
                  .children([...others(), line])
          },
  })
}

export const party                          = {
  start: desk => ({ at: desk.party[0]?.id ?? '', q: '', ...CLEAN }),
  arrive: (s, { at }) => ({ ...s, at: at ?? s.at }),
  list: (_s, desk) => [{ keys: desk.party.map(m => m.id) }],
  nameOf(key, desk) {
    const m = monOf(desk, key)
    return m?.place === 'party' ? m.name : null
  },
  choose: box.choose ,
  question,
  escape: box.escape ,
  leave: box.leave ,
  unsaved: box.unsaved ,
  menu: menuOf,
  fields: { name: 'Nickname' },
  draw: given =>
    withForm(given, {}, hands => {
      const { desk, s, ui } = hands
      const { isSmall } = ui.size
      const m = monOf(desk, s.at)
      // There is no list to have the keyboard.
      if (m && (ui.at === 'list' || !ui.at)) ui.at = m.id
      const end = count(ui, `${desk.party.length}`, `of ${MAX_PARTY}`)
      const head = div()
        // The close button is there.
        .pr(isSmall ? 40 : 52)
        .child(header(ui, { title: 'Party', back: hands.back, ...(desk.party.length ? { end } : {}) }))
      const rest = () => {
        if (m) return below(hands, m)
        if (desk.partner && !desk.party.length)
          return side(ui, {
            paint: { ...paintOf([], ui.p.isDark), field: ui.p.ground },
            art: null,
            parts: [
              ...partners(hands, desk.partner),
              () => hands.line(hands.off ?? 'The one you pick walks on your strip.'),
            ],
          })
        return empty(ui, { title: 'Your party is empty', text: 'New catches come here.' })
      }
      return { children: [top(ui, [head, ...(desk.party.length ? [three(hands)] : [])]), rest()], side: div() }
    }),
}
