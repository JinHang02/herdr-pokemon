// The parts that the pages' tiles are made of, beside those of kit.ts.
import { h_flex, v_flex } from 'gpui-base'
                                              

import { RARITIES } from './game/rarity.js'
                                            
import { icon, opener, pictureOf, pressable } from './kit.js'
                                                                 

/** A shape and a colour each, so that neither has to tell it alone. White on them can be read. */
export const RARITY_LOOK                                                  = {
  common: { icon: 't_common', fill: '#5b6070' },
  uncommon: { icon: 't_uncommon', fill: '#1d7a45' },
  rare: { icon: 't_rare', fill: '#1f5fd0' },
  legendary: { icon: 't_legendary', fill: '#7434e0' },
  mythical: { icon: 'gem', fill: '#b8206f' },
  'ultra-beast': { icon: 't_ultra-beast', fill: '#00707f' },
}
/** `isSmall`: the sign alone, for a card. */
export function rarityBadge(ui    , rarity        , { isSmall = false }                        = {})          {
  const { name, hint } = RARITIES[rarity]
  const { icon: sign, fill } = RARITY_LOOK[rarity]
  const isLow = ui.size.isSmall
  const says = `${name}. ${hint}`
  return h_flex()
    .id(`rarity-${rarity}`)
    .role('image')
    .accessibility_label(says)
    .tooltip(says)
    .flex_none()
    .h(isSmall || isLow ? 22 : 26)
    .items_center()
    .justify_center()
    .rounded(7)
    .border(isSmall ? 1.5 : 2)
    .border_color('#ffffff')
    .bg(fill)
    .child(icon(sign, isSmall || isLow ? 13 : 15, '#ffffff'))
    .when(isSmall, el => el.w(22))
    .when(!isSmall, el =>
      el
        .pl(isLow ? 4 : 7)
        .pr(isLow ? 7 : 10)
        .gap(isLow ? 3 : 5)
        .text_size(ui.size.text.label)
        .font_bold()
        .text_color('#ffffff')
        .whitespace_nowrap()
        .child(name),
    )
}

                         
                                    
             
                                         
                
                     
               
                                            
              
                                                           
                  
                                                                                               
               
 
/** The inner box on a card or side, with what is in it in the middle. Its row needs `items_stretch`. */
export function tile(ui    , { id, label = '', children, onPress, off, isMain, grow }           )          {
  const { p, size } = ui
  const radius = size.isSmall ? 14 : 18
  const main = isMain && !off ? p.family[ui.family] : undefined
  const el = v_flex()
    .min_w(0)
    .p(size.isSmall ? 6 : 10)
    .gap(size.isSmall ? 2 : 4)
    .items_center()
    .justify_center()
    .text_center()
    .rounded(radius)
    .bg(main?.fill ?? p.ground)
    .text_color(off ? p.muted : (main?.ink ?? p.ink))
    .text_size(size.text.body)
    .line_height(size.isSmall ? '16px' : '18px')
    .font_bold()
    .when(grow === undefined, el => el.flex_none())
    .when(grow !== undefined, el => el.flex_1().flex_grow(grow ))
    .children(children)
  if (onPress)
    return pressable(
      ui,
      el.when(!off, el => el.hover(s => s.bg(main?.hover ?? p.off))),
      { id: id , label, onPress, off, radius },
    )
  return el
    .when(id !== undefined, el => el.id(id ))
    .when(Boolean(label || off), el => el.role('group').accessibility_label([label, off].filter(Boolean).join('. ')))
    .when(id !== undefined && off !== undefined, el => el.tooltip(off ))
}

/**
 * From one stage to the next: how, over the ›. It breaks into lines rather than being cut. A picture says nothing to a
 * screen reader: the tile's label has to. `ink`: on another ground than a tile's own.
 */
export function growthArrow(ui    , { text, item, ink }                                                )          {
  const { p, size } = ui
  return v_flex()
    .flex_none()
    .max_w(ARROW[size.isSmall ? 0 : 1])
    .gap(1)
    .items_center()
    .text_center()
    .text_size(size.isSmall ? 12 : 14)
    .line_height(size.isSmall ? '15px' : '18px')
    .font_bold()
    .text_color(ink ?? p.ink)
    .when(item !== undefined, el => el.child(pictureOf(ui, item , size.isSmall ? 22 : 30)))
    .when(text !== undefined, el => el.child(text ))
    .child(icon('right', size.isSmall ? 14 : 18, ink ?? p.muted))
}
/** The most an arrow is wide, in a small window and a large one. */
export const ARROW = [84, 104]         

/** The ⋯ button at the end of a row, and what it opens over it. `row`: the one the keys start on. */
export function moreMenu(
  ui    ,
  { id, items, row = 0, off }                                                               ,
)          {
  const { p, size } = ui
  const height = size.isSmall ? 33 : 36
  const el = h_flex()
    .flex_none()
    .size(height)
    .items_center()
    .justify_center()
    .rounded(13)
    .bg(ui.open === id ? p.line : p.off)
    .when(!off, el => el.hover(s => s.bg(p.line)))
    .child(icon('more', 19, off ? p.muted : p.ink))
  return opener(ui, el, { id, label: 'More', off, radius: 13, items, row, anchor: 'bottom_right' })
}
