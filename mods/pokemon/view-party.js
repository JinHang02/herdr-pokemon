// The Party: your three side by side with how they are, and under them what can be done with the one chosen. It is the
// place of the PC Box (view-box.ts) without its list.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                              

                                                        
import { MAX_LEVEL, MAX_PARTY, titleCase, xpForLevel } from './game/save.js'
import {
  bar,
  count,
  dropPlace,
  empty,
  GOLD,
  header,
  icon,
  markOf,
  nameFit,
  paintOf,
  pictureOf,
  pointedAt,
  pressable,
  side,
  top,
  widthOf,
  withMenu,
} from './kit.js'
                                         
import { candyTold, gifts, placeRow, tiles, waysSheet } from './own-tiles.js'
import {
  actionsOf,
  box,
  CLEAN,
  drag,
  marksOf,
  menu,
  monOf,
  naming,
  partners,
  pictureFor,
  press,
  previewOf,
  question,
  speechOf,
  still,
  withForm,
} from './view-box.js'
                                                                      
                                    

// From this width on the cards tell more.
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
  const others = headOf(ui) + pad + (isSmall ? 190 : isWide(ui) ? 320 : 250)
  return [Math.max(isSmall ? 58 : 78, Math.min(HIGHEST, height - others - words)), words]
}
const headOf = ({ size }    ) => (size.isSmall ? 57 : 72)
const panelOf = (ui    ) => {
  const [high, words] = heightsOf(ui)
  return ui.size.height - headOf(ui) - high - words - ui.size.pad
}

// By its level, or by a stone in the Bag: whatever can be pressed on its tile.
const canEvolve = ({ growth }           ) => Boolean(growth?.some(g => !g.off && g.item?.count !== 0))

function big(hands     , m     , width        )          {
  const { desk, s, ui } = hands
  const { size } = ui
  const spot = { zone: 'party', key: m.id }
  const held = ui.dragOf(spot.zone, spot.key)
  // As a card of the PC Box that one is held over.
  const { fill, ink } = ui.p.family.box
  const p = held === 'over' ? { ...ui.p, card: fill, ink, muted: ink } : ui.p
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
  if (canEvolve(all)) pills.push(['Can evolve', p.family.party.fill, p.family.party.ink])
  // Where the longest of them ends, with its icon and edge: some pictures go to their very edge.
  const ends = pills.map(([text, , , sign]) => start + widthOf(text) * 12 + (sign ? 30 : 14))
  const from = isLow ? Math.ceil(Math.max(0, ...ends)) : 0
  const picture = Math.round(Math.min(width - 16, high * 0.92, width - from))
  const middle = Math.max(width / 2, from + picture / 2)
  const kinds = m.types.map(titleCase).join(', ')
  const what =
    m.name === m.kind
      ? kinds || 'From a newer version'
      : kinds
        ? `${m.kind} · ${kinds}`
        : `${m.kind}, from a newer version`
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
  // Asked for with the card's own, or it would not be there as a drag begins.
  pictureFor(hands, m)
  const choose = () => hands.set({ ...still(s), at: m.id })
  const el = pressable(
    ui,
    v_flex()
      .flex_none()
      .w(width)
      .h(high + words)
      .rounded(radius)
      .bg(p.card)
      .opacity(held === 'lifted' ? 0.35 : 1)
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
                .child(fact('Together', all.together)),
            ),
          ),
      )
      // Over the picture, whose colour goes to the edge.
      .when(isChosen || held === 'target' || held === 'over', el =>
        el.child(
          div()
            .absolute()
            .inset(0)
            .rounded(radius)
            .border(held === 'target' && !isChosen ? 2 : size.isSmall ? 3 : 4)
            .border_color(held === 'target' && !isChosen ? p.muted : p.ink),
        ),
      ),
    {
      id: m.id,
      label: [speechOf(m), canEvolve(all) && 'can evolve', all.toNext].filter(Boolean).join(', '),
      onPress: choose,
      radius,
      group: 'party',
      isOn: isChosen,
      isQuick: true,
      onDown: e => ui.grab(spot, e.position),
    },
  )
  return withMenu(
    ui,
    dropPlace(ui, el, spot),
    m.id,
    () => (choose(), menuOf({ ...s, at: m.id }, desk).map(c => hands.deal(c))),
  )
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
    .child(icon('ball', size.isSmall ? 24 : 40, p.muted))
    .child('Free place')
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

/** Under the cards: what can be done with the one chosen, or the form that is open. */
function below(hands     , m     )          {
  const { desk, s, ui } = hands
  const { p, size } = ui
  const a = actsOf(s, desk)
  const all = desk.detail(m.id) 
  const pad = size.isSmall ? 14 : 22
  const width = size.width - size.rail - 2 * size.pad - 2 * pad
  // What the panel has beside them: its edges, the row, and between the two.
  const height = Math.max(size.isSmall ? 76 : 104, panelOf(ui) - (size.isSmall ? 70 : 80))
  const parts = ()        => {
    if (s.name !== undefined) return [() => naming(hands, m)]
    if (s.edit === 'item') return [() => gifts(hands, m, a)]
    if (s.edit === 'evo') return [() => waysSheet(hands, all, a, width)]
    return [
      [
        () => tiles(hands, all, a, { width, height, isSide: false }),
        () =>
          div()
            .when(!size.isSmall, el => el.pt(6))
            .child(placeRow(hands, all, a)),
      ],
    ]
  }
  ui.showing.name = m.id
  return side(ui, { paint: { ...paintOf([], p.isDark), field: p.ground }, art: null, parts: parts() })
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
  drag,
  fields: { name: 'Nickname' },
  draw: given =>
    withForm(given, {}, hands => {
      const { desk, s, ui } = hands
      const { isSmall } = ui.size
      const m = monOf(desk, s.at)
      // There is no list to have the keyboard, nor always one chosen.
      if (ui.at === 'list' || !ui.at) ui.at = (m ?? desk.party[0])?.id ?? ''
      const end = count(ui, `${desk.party.length}`, `of ${MAX_PARTY}`)
      const a = m && actsOf(s, desk)
      const head = div()
        .relative()
        // The close button is there.
        .pr(isSmall ? 40 : 52)
        .child(header(ui, { title: 'Party', back: hands.back, ...(desk.party.length ? { end } : {}) }))
        // Over what is there, that nothing moves for it.
        .when(desk.party.length > 0, el =>
          el.child(
            hands
              // Beside what a drag will do, Undo would be of the change before.
              .line('', (a && candyTold(hands, a)) ?? (m && previewOf(hands, m)), ui.drag?.isOn)
              .absolute()
              .top(-5)
              .right(isSmall ? 40 : 52)
              .max_w(Math.min(620, ui.size.width - ui.size.rail - 2 * ui.size.pad - (isSmall ? 100 : 130))),
          ),
        )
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
        // The one that was chosen has left, by what somebody did on another computer.
        if (desk.party.length) return empty(ui, { title: 'Pick a Pokémon' })
        return empty(ui, { title: 'Your party is empty', text: 'New catches come here.' })
      }
      return { children: [top(ui, [head, ...(desk.party.length ? [three(hands)] : [])]), rest()], side: div() }
    }),
}
