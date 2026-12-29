// The signs of a fight over the scene: what stands over the wild one's head, at the feet of yours, and in the row of moves.
import { h_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                              

                                                       
                                                
                                       
import { font, icon } from './kit.js'
import { GOLD, widthOf } from './look.js'
import { P } from './strip.js'

// The signs over the scene read on any sky, in light and dark: as the game colours its own.
export const SIGN = '#1d2029'
export const SIGN_HOVER = '#3b4052'
export const SIGN_HEIGHT = 26
export const SIGN_TEXT = 13
/** Around a row. */
export const EDGE = 6
export const textWidth = (text        , size = SIGN_TEXT) => Math.ceil(widthOf(text) * size)

const [LEVEL, RESTING, FOE, POP] = ['#c3c8d4', '#b9d2ff', '#ff7d74', '#ffd75e']         
const TROUGH = '#474d61'
// How long a bar takes to its new width.
const BAR = { duration: 500, easing: 'linear' }         
// Below the buttons at the top, whether the moves have a line of their own under them or not.
const topOf = (isLow         ) => EDGE + SIGN_HEIGHT + 2 + (isLow ? SIGN_HEIGHT + EDGE : 0)
export const LOW = EDGE + SIGN_HEIGHT + EDGE

                                                                                                               
                                                                           

const inkOf = (hp        )        => (hp > 50 ? '#6fdc8c' : hp > 20 ? '#ffc83d' : '#ff7a6b')
const bar = (id        , hp        , w        , h        ) =>
  div()
    .flex_none()
    .w(w)
    .h(h)
    .rounded(h / 2)
    .bg(TROUGH)
    .overflow_hidden()
    .child(
      div()
        .id(id)
        .h(h)
        .rounded(h / 2)
        .w(hp && Math.max(3, (w * hp) / 100))
        .bg(inkOf(hp))
        .transition('width', BAR),
    )
const words = (text        , ink       ) => div().flex_none().text_color(ink).child(text)

// Beside each other where they stand in each other, and all of them in sight.
function spread                                       (signs     , room        )      {
  signs.sort((a, b) => a.left - b.left)
  let end = 2
  for (const it of signs) end = (it.left = Math.max(it.left, end)) + it.w + 2
  end = room - 2
  for (const it of signs.toReversed()) end = (it.left = Math.min(it.left, end - it.w)) - 2
  return signs
}

const cutName = (text        , ink       , w        ) => words(text, ink).w(w).overflow_hidden().text_ellipsis()
/** The most each name may take that they all share `room`: the short ones leave the rest to the long. */
function share(widths          , room        ) {
  for (const [i, w] of [...widths].sort((a, b) => a - b).entries()) {
    const each = room / (widths.length - i)
    if (w > each) return Math.max(0, Math.floor(each))
    room -= w
  }
  return Infinity
}

/**
 * The signs that go with those they belong to, in points of the scene.
 * @param room how much of the scene is to be seen across.
 * @param isLow whether the row of moves has a line of its own.
 */
export function tagsOf(fight            , { spots, width, height }        , room        , isLow         )          {
  if (!spots) return []
  const ground = (height - 1) * P
  const least = topOf(isLow)
  const out          = []
  const { foe, party } = fight
  // On a narrow strip the names at their feet go.
  const named = party.flatMap((it, i) => {
    const spot = spots.party[i]
    // One has left the party, and the next is not there yet.
    if (!spot || !it.name) return []
    const [name, level] = [width >= 100 ? it.name : '', `Lv ${it.level}`]
    const wide = name ? textWidth(name, 11) : 0
    const last = it.isDown ? textWidth('resting', 11) : 34
    const rest = (name ? 5 : 0) + textWidth(level, 11) + 5 + last
    return [{ i, it, spot, name, level, wide, rest }]
  })
  // What is left for the names; less than none, and they stand closer.
  const left = named.reduce((left, it) => left - it.rest - 12, room - 2)
  const most = share(
    named.map(it => it.wide),
    left,
  )
  const feet = named.map(({ i, it, spot, name, level, wide, rest }) => {
    const w = (left < 0 ? 4 : 10) + rest + Math.min(wide, most)
    const says = wide > most ? `${name}, ${level}` : undefined
    const children = [
      ...(name ? [says ? cutName(name, '#ffffff', most) : words(name, '#ffffff')] : []),
      words(level, LEVEL),
      it.isDown ? words('resting', RESTING) : bar(`tag-${i}-hp`, it.hp, 34, 6),
    ]
    return { i, w, left: spot.x * P - w / 2, children, says }
  })
  for (const { i, w, left, children, says } of spread(feet, room))
    out.push({ tag: { id: `tag-${i}`, who: i, left, top: ground - 14, w, h: 14 }, size: 11, children, says })
  // Whole as long as any of its Pokémon is in sight.
  if (foe && spots.foe && Math.abs(spots.foe.x * P - room / 2) < (room + spots.foe.width * P) / 2) {
    const { x, up, isSmooth } = spots.foe
    const level = `Lv ${foe.level}`
    const rest = 14 + (foe.isShiny ? 18 : 0) + 5 + textWidth(level, 12.5) + 5 + 52
    const wide = textWidth(foe.name, 12.5)
    // On a strip with no room for any of it the start of the name stays, and the bar runs out.
    const most = Math.max(Math.min(wide, 50), room - 4 - rest)
    const w = rest + Math.min(wide, most)
    const left = Math.max(2, Math.min(room - w - 2, x * P - w / 2))
    const top = Math.max(least, ground - up * P - 20)
    out.push({
      tag: { id: 'tag-wild', who: 'wild', left, top, w, h: 18, isSmooth },
      size: 12.5,
      says: wide > most ? `${foe.name}, ${level}` : undefined,
      children: [
        ...(foe.isShiny ? [icon('shiny', 13, GOLD.fill)] : []),
        wide > most ? cutName(foe.name, FOE, most) : words(foe.name, FOE),
        words(level, LEVEL),
        bar('tag-wild-hp', foe.hp, 52, 7),
      ],
    })
  }
  const pops = spots.pops.map(({ x, up, text }, i) => {
    const w = textWidth(text) + 16
    return { i, up, text, w, left: x * P - w / 2 }
  })
  for (const { i, up, text, w, left } of spread(pops, room)) {
    const top = Math.max(least, ground - up * P - 22)
    out.push({
      tag: { id: `pop-${i}-${text}`, who: null, left, top, w, h: 22, isSmooth: true },
      size: 13,
      children: [words(text, POP)],
    })
  }
  return out
}

/** @param ms how long what glides takes to its new place, as in `scene`. */
export const drawTags = (tags         , ms        )            =>
  tags.map(({ tag: { id, left, top, w, h, isSmooth }, size, children, says }) =>
    h_flex()
      // Only of a name that is cut: the rest is read as it stands.
      .when(says !== undefined, el => el.accessibility_label(says ))
      // The same element at rest and in motion, or its bar would jump.
      .id(id)
      .absolute()
      .left(left)
      .top(top)
      .when(isSmooth === true, el =>
        el.transition('left', { duration: ms, easing: 'linear' }).transition('top', { duration: ms, easing: 'linear' }),
      )
      .w(w)
      .h(h)
      .gap(5)
      .items_center()
      .justify_center()
      .rounded(h / 2)
      .bg(SIGN)
      .text_size(size)
      .font_family(font())
      .font_bold()
      .whitespace_nowrap()
      .children(children),
  )

// ── The moves ──

const ASKS = 'Press again'
export const EFFECTS                                                          = {
  'super effective': ['strong', '#8ff0a4'],
  'not very effective': ['down', '#c3c8d4'],
  'no effect': ['x', '#a8adba'],
}
const EFFECT_ICON = 14
export const MORE_ICON = 16
/** The room in and between what is on a button. */
                                                            
const FITS                                  = [
  { pad: 10, gap: 6, text: 13, hasWords: true },
  { pad: 10, gap: 6, text: 13, hasWords: false },
  { pad: 7, gap: 4, text: 13, hasWords: false },
  { pad: 5, gap: 3, text: 12, hasWords: false },
]
const TYPE_ICON = 15
/** The row in the widest form that fits: how wide it is, and each move's name in it. */
export function fitMoves(rows           , room        ) {
  const nameOf = ({ name, isAsking }         , text        ) =>
    // Both words keep their room, or the button would move away under the second press.
    Math.max(textWidth(name, text), isAsking === undefined ? 0 : textWidth(ASKS, text))
  const widthIn = ({ pad, gap, text, hasWords }                       ) =>
    rows.reduce(
      (sum, row) =>
        sum +
        2 * pad +
        TYPE_ICON +
        gap +
        nameOf(row, text) +
        (row.note ? gap + EFFECT_ICON + (hasWords ? 4 + textWidth(row.note, text) : 0) : 0) +
        1,
      2 * pad + MORE_ICON,
    )
  const fit = FITS.find(it => widthIn(it) <= room) ?? FITS.at(-1) 
  const w = widthIn(fit)
  // Where even that is too much, the names are cut off.
  const less = Math.max(0, w - room) / rows.length
  return { fit, w: Math.min(w, room), names: rows.map(row => nameOf(row, fit.text) - less) }
}
                                               

/** What stands on a move's button. */
export function moveFace({ name, note, isAsking }         , type         , { fit }       , width        )            {
  const [sign, ink] = note ? EFFECTS[note] : []
  return [
    type,
    div()
      .flex_none()
      .w(width)
      .overflow_hidden()
      .text_ellipsis()
      .text_size(fit.text)
      // Or what is cut off for the dots cuts a g or p at its foot too.
      .line_height(1.4)
      .text_color(isAsking ? '#ffb3a7' : note === 'no effect' ? ink  : '#ffffff')
      .child(isAsking ? ASKS : name),
    ...(sign
      ? [
          h_flex()
            .flex_none()
            .gap(4)
            .items_center()
            .child(icon(sign, EFFECT_ICON, ink ))
            .children(fit.hasWords ? [div().text_size(fit.text).text_color(ink ).child(note )] : []),
        ]
      : []),
  ]
}

/** What a screen reader says of it. */
export const sayMove = ({ name, type, note, isAsking }         , foe = 'it') =>
  [name, type ? `${type[0] .toUpperCase()}${type.slice(1)} type` : 'no type', note].filter(Boolean).join(', ') +
  (isAsking ? `. It would make ${foe} faint. Press again to do it` : '')
