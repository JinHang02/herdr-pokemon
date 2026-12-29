// How the game's own dialogs are drawn in Herdr: an older save to keep or to wipe, a journey to restart, a region's first
// partner. What they ask, and what a press or a key does, is the game's (dialogs.ts).
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                       

                                                      
import { WIPED } from './game/dialogs.js'
import { commas, titleCase } from './game/items.js'
import { regionById } from './game/travel-regions.js'
import { theme, viewport, zoom } from './cells.js'
import { fitText, font, icon, paletteFor, pointedAt, ring, typeIcon } from './kit.js'
                                           

const SIZE = { width: 660, height: 372 }
// Left free around it.
const FREE = 12
/** How large it is in points, the same whatever is asked; `scale`: of its parts, less in a window too small for them. */
export function askSize() {
  const { width, height } = viewport()
  const room = (points        ) => points / zoom() - 2 * FREE
  const scale = Math.min(1, room(width) / SIZE.width, room(height) / SIZE.height)
  return { scale, width: SIZE.width * scale, height: SIZE.height * scale }
}

                                                                                           
                        
            
                  
                                                                                                 
                                                      
                                          
                                  
                                 
                            
                   
 

/** The words of a dialog; `yes` and `no` where it is a question. */
export function wordsFor(asks      ) {
  if (asks.kind === 'starter') {
    const region = regionById(asks.region).name
    const name = asks.cards[asks.sel] .name
    return asks.isAsking
      ? {
          title: `Choose ${name}?`,
          text: `Your first partner in ${region}. You choose once. The other two can still turn up in the wild.`,
          no: 'Not yet',
          yes: `Choose ${name}`,
          keys: 'Enter is yes   n is no   x closes',
          idle: 'Click an answer. ✕ is for later.',
        }
      : {
          title: `Choose your first partner in ${region}`,
          text: 'You choose once. The other two can still turn up in the wild.',
          keys: '← → look   Enter chooses   x is for later   or type choose <name> in Pokémon…',
          idle: 'Click one, or type choose <name> in Pokémon… ✕ is for later.',
        }
  }
  if (asks.isConfirming) {
    const typed = `${asks.isRestart ? 'restart' : 'fresh'} yes`
    return {
      title: asks.isRestart ? 'Restart your journey from scratch?' : 'Start fresh?',
      text: `${WIPED} You start again in Kanto with ₽3,000 and a new first partner. This can't be undone.`,
      no: asks.isRestart ? 'Keep playing' : 'Keep my save',
      yes: 'Wipe and start',
      keys: `n is no   x closes   for yes, click it or type ${typed} in Pokémon…`,
      idle: `Click an answer, or type ${typed} in Pokémon…`,
    }
  }
  const { owned, seen, balance } = asks.summary ?? {}
  return {
    title: 'Regions are here',
    text: asks.summary
      ? `Your save: ${commas(owned )} Pokémon, ${commas(seen )} seen, ₽${commas(balance )}.`
      : 'Choose what happens to your save.',
    keys: '← → look   Enter chooses   x is for later   or type keep or fresh in Pokémon…',
    idle: 'Click one, or type keep or fresh in Pokémon… ✕ is for later.',
  }
}

export function askView({ asks, hasKeys, picture, can, press, point, close }          )          {
  const p = paletteFor(theme().background )
  const { scale } = askSize()
  const px = (points        ) => points * scale
  const words = wordsFor(asks)
  const { title, text, no, yes } = words
  const isPartner = asks.kind === 'starter'
  const isQuestion = yes !== undefined
  const high = px(246)

  const looks = ()         => {
    const plain = (words        ) => div().text_center().child(words)
    if (isPartner)
      return asks.cards.map(({ species, name, types }, i) => ({
        id: species,
        name,
        label: `${name}, ${types.map(titleCase).join(' and ')}`,
        pictures: [picture(i, px(132)) ?? icon(typeIcon(types[0]         ), px(66), p.muted)],
        more: h_flex()
          .gap(px(8))
          .children(
            types.map(type =>
              h_flex()
                .gap(px(4))
                .items_center()
                .child(icon(typeIcon(type         ), px(14), p.ink))
                .child(titleCase(type)),
            ),
          ),
      }))
    const [keep, fresh] = [
      'Keeps everything. You start in Kanto, with later regions locked.',
      'Wipes your progress and gives you a first partner in Kanto.',
    ]
    const party = [0, 1, 2].map(i => picture(i, px(82))).filter(el => el !== null)
    return [
      {
        id: 'keep',
        name: 'Keep my save',
        label: `Keep my save. ${keep}`,
        pictures: party.length ? party : [icon('box', px(66), p.muted)],
        more: plain(keep ),
      },
      {
        id: 'fresh',
        name: 'Start fresh…',
        label: `Start fresh. ${fresh}`,
        pictures: [icon('ball', px(86), p.family.box.fill)],
        more: plain(fresh ),
      },
    ]
  }
  const width = (count        ) => px((SIZE.width - 44 - 10 * (count - 1)) / count)
  const card = ({ id, name, label, pictures, more }      , n        , { length }        ) =>
    v_flex()
      .id(`ask-${id}`)
      .role('button')
      .accessibility_label(label)
      .relative()
      .flex_none()
      .w(width(length))
      .h(high)
      .p(px(12))
      .items_center()
      .rounded(px(18))
      .bg(p.ground)
      .cursor_pointer()
      .hover(s => s.bg(pointedAt(p.ground, p)))
      .on_mouse_move(() => (asks.sel ?? 0) !== n && point(n))
      .on_click(() => press({ pick: n }))
      .child(h_flex().flex_1().gap(px(6)).items_center().justify_center().children(pictures))
      .child(
        div()
          .text_size(fitText(name, width(length) - px(24), px(18), px(11)))
          .line_height(`${px(26)}px`)
          .font_bold()
          .whitespace_nowrap()
          .child(name),
      )
      .child(
        div()
          .text_size(px(13))
          .line_height(`${px(18)}px`)
          .font_semibold()
          .child(more),
      )
      .when((asks.sel ?? 0) === n && hasKeys, el => el.aria_active_descendant().child(ring(px(18), p.ink)))
  const answer = (act              , label        , { fill, hover, ink }                                      ) =>
    h_flex()
      .id(`ask-${act}`)
      .role('button')
      .accessibility_label(label)
      .flex_none()
      .h(px(44))
      .px(px(18))
      .items_center()
      .rounded(px(22))
      .bg(fill)
      .text_color(ink)
      .text_size(px(15))
      .font_bold()
      .whitespace_nowrap()
      .cursor_pointer()
      .hover(s => s.bg(hover))
      .on_click(() => press(act))
      .child(label)
  const question = () =>
    h_flex()
      .flex_none()
      .h(high)
      .gap(px(16))
      .items_center()
      .child(
        v_flex()
          .flex_1()
          .min_w(0)
          .gap(px(18))
          .child(
            div()
              .text_size(px(15))
              .line_height(`${px(22)}px`)
              .child(text),
          )
          .child(
            // No comes first, and Yes ends before the card that a slow second click would meet there.
            h_flex()
              .gap(px(8))
              .child(answer('no', no , { fill: p.ink, hover: pointedAt(p.ink, p), ink: p.ground }))
              .when(can('yes'), el => el.child(answer('yes', yes , isPartner ? p.family.box : p.bad))),
          ),
      )
      .child(
        h_flex()
          .flex_none()
          .w(px(240))
          .justify_center()
          .child(
            isPartner
              ? (picture(asks.sel, px(210)) ??
                  icon(typeIcon(asks.cards[asks.sel] .types[0]         ), px(100), p.muted))
              : icon('ball'                   , px(120), p.bad.fill),
          ),
      )
  return v_flex()
    .id('ask')
    .size_full()
    .p(px(21))
    .gap(px(12))
    .rounded(px(22))
    .border(1)
    .border_color(p.line)
    .bg(p.card)
    .font_family(font())
    .text_color(p.ink)
    .child(
      h_flex()
        .flex_none()
        .h(px(46))
        .gap(px(12))
        .child(
          v_flex()
            .flex_1()
            .min_w(0)
            .child(
              div()
                .text_size(px(22))
                .line_height(`${px(28)}px`)
                .font_bold()
                .whitespace_nowrap()
                .child(title),
            )
            .when(!isQuestion, el =>
              el.child(
                div()
                  .text_size(px(14))
                  .line_height(`${px(18)}px`)
                  .text_color(p.muted)
                  .child(text),
              ),
            ),
        )
        .child(
          h_flex()
            .id('ask-close')
            .role('button')
            .accessibility_label(isQuestion && !isPartner ? 'Close, nothing is wiped' : 'Later')
            .flex_none()
            .size(px(36))
            .items_center()
            .justify_center()
            .rounded(px(12))
            .bg(p.off)
            .cursor_pointer()
            .hover(s => s.bg(p.line))
            .on_click(close)
            .child(icon('x', px(18), p.ink)),
        ),
    )
    .child(isQuestion ? question() : h_flex().flex_none().gap(px(10)).children(looks().map(card)))
    .child(
      div()
        .flex_none()
        .text_size(px(12))
        .line_height(`${px(16)}px`)
        .text_color(p.muted)
        .child(hasKeys ? words.keys : words.idle),
    )
}
