// The parts the five windows are made of. Each is a function of the window's `Ui` and plain props: it knows nothing of the
// game. In `render`: `ui.begin(family)`, then the parts in the order of the Tab key, then `frame` round them.
import { h_flex, Input, Scrollbar, v_flex, v_virtual_list, Popup } from 'gpui-base'
import { div, image, svg } from 'gpui-kit'
                                                                      
import { window as herdrWindow } from 'herdr'

import { zoom } from './cells.js'
                                       
import { fitText, GOLD, mix, nameFit, widthOf } from './look.js'
                                                                              
import { Ui } from './ui.js'
                                                                   

export * from './look.js'
export * from './ui.js'
                        

/** A picture that may not be there yet: then `mark` stands in its place, at its size, or nothing where `path` is ''. */
                                                             

export const FAMILIES                     = [
  ['party', 'Party'],
  ['dex', 'Pokédex'],
  ['box', 'PC Box'],
  ['mart', 'Mart'],
  ['region', 'Region'],
]
const ICONS = 'mods/pokemon/icons'
const ROUND = 24
const TARGET = 32
// What a ring takes outside its element, and a point.
const RING = 6

// Herdr's own face has no bold: 600 and 700 are the only ones the system's has beside the regular.
const FACES = { macos: '.AppleSystemUIFont', windows: 'Segoe UI', linux: 'Noto Sans' }
// Asked once: the strip is drawn in it many times a second.
let platform                                
export const font = () => FACES[(platform ??= herdrWindow()?.platform) ?? 'macos']
/** A colour under the pointer. */
export const pointedAt = (c       , p         ) => mix(c, p.isDark ? '#ffffff' : p.ink, p.isDark ? 0.09 : 0.05)

/** One of the rail's five under the pointer. */
export function railHover(family        , p         ) {
  const { fill, ink } = p.family[family]
  return ink === '#ffffff' ? mix(fill, '#000000', 0.18) : mix(fill, '#ffffff', 0.3)
}

export const icon = (name          , size        , colour       ) =>
  svg(`${ICONS}/${name}.svg`).flex_none().size(size).text_color(colour)

/** A sign that stands for a word, which pointing at it says. */
                                                   
/** `size`: of the sign alone, which has a little room round it. A shiny one's, the rarest there is, lies on gold. */
export function markOf({ icon: name, says }      , size        , ink       )          {
  const isRare = name === 'shiny'
  return h_flex()
    .id(`mark-${name}`)
    .flex_none()
    .size(size + 3)
    .items_center()
    .justify_center()
    .tooltip(says)
    .when(isRare, el => el.rounded_full().bg(GOLD.fill).border_1().border_color(GOLD.ink))
    .child(icon(name, size, isRare ? GOLD.ink : ink))
}

/** The sign of one of the five windows. */
export const iconOf = (to        )           => (to === 'party' ? 'ball' : to)

// One form of Arceus is of the type ???, which has no icon.
export const typeIcon = (type             ) => (type === 'unknown' ? 'ask' : `type_${type}`)            

/** A picture `size` points wide and high. */
export function pictureOf(ui    , { path, mark }         , size        , ink = ui.p.muted)          {
  if (path) return image(path).flex_none().size(size)
  if (path === '') return div().flex_none().size(size)
  return h_flex()
    .flex_none()
    .size(size)
    .items_center()
    .justify_center()
    .child(icon(mark, Math.round(size * 0.5), ink))
}

// Drawn outside the edge, as Herdr has no outline. `border`: the element's own, inside which it is placed.
export const ring = (radius        , colour       , border = 0) =>
  div()
    .absolute()
    .inset(-5 - border)
    .rounded(radius + 5)
    .border(3)
    .border_color(colour)

                     
            
                      
                            
                                   
               
              
                                               
                          
                
                                                 
                
                
                          
                 
             
                                                                                                                   
                                                      
                                              
                   
                                                                                      
                                                                        
 
/** Makes an element something to press: by the pointer, Enter and Space, with its ring. */
export function pressable(
  ui    ,
  el         ,
  { id, about, label, onPress, off, group, isOn, radius, isQuick, onKey, ...how }       ,
)          {
  const press      = cx => {
    if (!off) ui.fire(onPress, cx, isQuick)
  }
  ui.stop({ id, about, press, ...(onKey ? { onKey } : {}), ...(group ? { group, isOn: isOn === true } : {}) })
  return el
    .id(id)
    .relative()
    .role(how.role ?? 'button')
    .accessibility_label(off ? `${label.replace(/\.$/, '')}. ${off}` : label)
    .when(ui.isActive(id), el => el.aria_active_descendant())
    .when(!off, el => el.cursor_pointer())
    .when(Boolean(off), el => el.tooltip(off ))
    .on_mouse_down('left', (e, cx) => {
      cx.stop_propagation()
      ui.isByKeys = false
      ui.go(id, cx)
      how.onDown?.(e)
    })
    .on_click((e, cx) => (ui.heard('click', e.click_count), press(cx)))
    .when(ui.isAt(id), el => el.child(ring(radius, how.ring ?? ui.p.ink, how.border)))
}

                           
            
               
              
     
                                                                                                                  
                                    
     
                                                                
                                                                                        
                 
                                                                                        
                 
                 
                                                                                                                        
                          
                                    
                     
                                     
                   
                                  
                  
                                                     
             
                                                          
                 
                       
                
                
 
export function button(ui    , props             )          {
  const { label, kind = props.isBad ? 'risky' : 'quiet', isWaiting, isSmall, isWide } = props
  const { p, size } = ui
  const off = isWaiting ? 'Waiting for an answer' : props.off
  if (kind === 'link') {
    const ink = off ? p.muted : (props.ink ?? p.ink)
    return pressable(
      ui,
      h_flex()
        .flex_none()
        .max_w_full()
        .min_h(TARGET)
        .gap(5)
        .items_center()
        .text_size(isSmall ? size.text.label : size.text.strong)
        .font_semibold()
        .text_color(ink)
        .when(props.icon !== undefined, el => el.child(icon(props.icon , 15, ink)))
        .child(
          div()
            .min_w(0)
            .border_b(2)
            .border_color(off ? '#00000000' : ink)
            .hover(s => s.border_b(4))
            .child(label),
        ),
      { ...props, label: props.speech ?? label, off, radius: 6, ring: props.ink },
    )
  }
  const quiet       = { fill: p.off, hover: p.line, press: mix(p.line, p.ink, 0.1), ink: p.ink }
  const fill       = off
    ? { fill: p.off, hover: p.off, press: p.off, ink: p.muted }
    : {
        main: p.family[props.family ?? ui.family],
        danger: p.bad,
        quiet,
        risky: { ...quiet, press: p.line, ink: p.bad.fill },
        keep: { fill: p.ink, hover: mix(p.ink, p.ground, 0.15), press: mix(p.ink, p.ground, 0.25), ink: p.ground },
      }[kind]
  const height = isSmall ? (size.isSmall ? 33 : 36) : size.isSmall ? 40 : 44
  const radius = isSmall ? 13 : height / 2
  return pressable(
    ui,
    h_flex()
      .flex_none()
      .h(height)
      .px(isSmall ? 11 : size.isSmall ? 14 : 18)
      .gap(isSmall ? 6 : 8)
      .items_center()
      .justify_center()
      .rounded(radius)
      .bg(fill.fill)
      .text_color(fill.ink)
      .text_size(isSmall ? size.text.body : size.text.strong)
      .font_bold()
      .whitespace_nowrap()
      .hover(s => s.bg(fill.hover))
      .active(s => s.bg(fill.press))
      .when(isWide === true, el => el.flex_1().min_w(0))
      .when(isWaiting === true, el => el.child(icon('wait', isSmall ? 14 : 18, fill.ink).spin(900)))
      .when(props.icon !== undefined && !isWaiting, el => el.child(icon(props.icon , isSmall ? 16 : 20, fill.ink)))
      .child(label),
    { ...props, label: props.speech ?? label, off, radius },
  )
}

/** Whether a small button with this on it, and with a sign, could run out of the right side. */
export const isTight = ({ size }    , label        , hasIcon = false) =>
  widthOf(label) * size.text.body > size.side - (hasIcon ? 90 : 68)

                                                                                          
/** One line that says how things stand, or why something is off. */
export function note(ui    , { text, kind = 'plain', icon: name }           )          {
  const { p, size } = ui
  const ink = { plain: p.muted, good: p.good, bad: p.bad.fill }[kind]
  return h_flex()
    .gap(7)
    .items_center()
    .text_size(size.text.body)
    .font_semibold()
    .text_color(ink)
    .when(name !== undefined, el => el.child(icon(name , 17, ink)))
    .child(div().flex_1().min_w(0).child(text))
}

                           
               
                                                             
                                                    
                                                           
                           
 
export function header(ui    , { title, back, end }             )          {
  const { p, size } = ui
  const ink = ui.family === 'region' ? p.family.region.ink : p.ink
  const under = ui.family === 'region' ? p.family.region.fill : p.ground
  return (
    h_flex()
      .h(size.isSmall ? 34 : 38)
      .flex_none()
      .gap(size.isSmall ? 6 : 10)
      .items_center()
      .when(back !== undefined, el =>
        el.child(
          pressable(
            ui,
            h_flex()
              .flex_none()
              .h(34)
              .pl(8)
              .pr(size.isNarrow ? 7 : 13)
              .gap(3)
              .items_center()
              .rounded(17)
              .bg(ink)
              .text_color(under)
              .text_size(size.text.label)
              .font_semibold()
              .hover(s => s.bg(mix(ink, under, 0.15)))
              .child(icon('left', 15, under))
              .when(!size.isNarrow, el => el.child(back .label)),
            { id: 'back', label: `Back to ${back .label}`, onPress: back .onPress, radius: 17, ring: ink },
          ),
        ),
      )
      // The way back, or the tab, says where one is as well as the title does, where there is no room for both.
      .when(!(end && (size.isNarrow || (back && size.list < 400))), el =>
        el.child(
          div()
            .flex_none()
            .text_size(size.text.title)
            .line_height(`${size.text.title + 4}px`)
            .font_bold()
            .text_color(ink)
            .child(title),
        ),
      )
      .child(div().flex_1())
      .when(end !== undefined, el => el.child(end ))
  )
}

/** A number and what it is of: 94 of 960. */
export function count(ui    , number        , rest        )          {
  return h_flex()
    .flex_none()
    .gap(4)
    .items_baseline()
    .text_color(ui.p.ink)
    .child(div().text_size(ui.size.text.count).font_bold().child(number))
    .child(div().text_size(ui.size.text.label).text_color(ui.p.muted).child(rest))
}

// What is typed in, and what opens a drop-down.
const well = ({ p, size }    , isOn         ) =>
  h_flex()
    .h(38)
    .items_center()
    .rounded(14)
    .bg(p.card)
    .border(2)
    .border_color(isOn ? p.ink : p.edge)
    .when(!isOn, el => el.hover(s => s.border_color(p.muted)))
    .text_size(size.text.body)
    .text_color(p.ink)

                          
                                                                 
            
              
               
                                                 
                  
 
export function field(ui    , { id, field, label, leadsTo }            )          {
  const { p, size } = ui
  const isSearch = id === 'search'
  const hasKeys = field.hasKeys || (ui.at === id && ui.isByKeys)
  ui.stop({
    id,
    field,
    ...(field.onEnter ? { press: field.onEnter } : {}),
    onKey(key, cx) {
      if (!leadsTo || !/^(up|down|pageup|pagedown)$/.test(key)) return false
      ui.go(leadsTo, cx)
      return true
    },
  })
  return (
    well(ui, hasKeys)
      .id(`${id}-box`)
      .flex_1()
      .min_w(size.isNarrow ? 64 : 90)
      .pl(10)
      .pr(3)
      .gap(8)
      // Before the input's own handler, which takes the keyboard.
      .on_mouse_down('left', (_e, cx) => {
        cx.stop_propagation()
        ui.isByKeys = false
        ui.go(id, cx)
      })
      .when(isSearch, el => el.child(icon('find', 16, p.muted)))
      .child(Input.new(field.input).flex_1().min_w(0).accessibility_label(label))
      .when(isSearch && field.text !== '', el =>
        el.child(
          h_flex()
            .id(`${id}-clear`)
            .role('button')
            .accessibility_label('Clear')
            .size(30)
            .flex_none()
            .items_center()
            .justify_center()
            .rounded(10)
            .cursor_pointer()
            .hover(s => s.bg(p.off))
            .on_mouse_down('left', (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => {
              field.input.set_selected_range({ start: 0, end: field.text.length })
              field.input.replace('')
              ui.go(id, cx)
            })
            .child(icon('x', 14, p.ink)),
        ),
      )
  )
}

                    
            
               
                                             
                
                 
                
                          
                                                 
               
 
/** Filters, tabs or tags in a row: Left and Right go between them. */
export function chips(ui    , { id, label, chips }                                              )          {
  const { p, size } = ui
  const one = (chip      )          => {
    const isTall = chip.count !== undefined
    const isOn = chip.isOn === true
    const ink = chip.off ? p.muted : isOn ? p.ground : p.ink
    const height = isTall ? (size.isSmall ? 42 : 46) : size.isSmall ? 32 : 34
    const radius = isTall ? 14 : height / 2
    const ground = isOn ? p.ink : chip.onPress ? p.off : p.ground
    const el = (isTall ? v_flex() : h_flex())
      .h(height)
      .px(isTall ? (size.isSmall ? 2 : 8) : size.isSmall ? 9 : 11)
      .gap(isTall ? 0 : 6)
      .items_center()
      .justify_center()
      .rounded(radius)
      .bg(ground)
      .text_color(ink)
      .text_size(size.text.label)
      .font_semibold()
      .whitespace_nowrap()
      .when(isTall, el => el.flex_auto())
      // Two and two, not three and one.
      .when(isTall && size.columns === 2, el => el.min_w('45%'))
      .when(!isTall, el => el.flex_none())
      .when(isTall, el =>
        el.child(
          div()
            .text_size(size.text.count)
            .line_height(`${size.text.count + 3}px`)
            .font_bold()
            .child(`${chip.count}`),
        ),
      )
      .when(chip.icon !== undefined, el => el.child(icon(chip.icon , 15, ink)))
      .child(chip.label)
    if (!chip.onPress) return el
    return pressable(
      ui,
      el.when(!isOn && !chip.off, el => el.hover(s => s.bg(p.line))),
      {
        id: `${id}-${chip.id}`,
        label: `${isTall ? `${chip.count} ` : ''}${chip.label}${isOn ? ', on' : ''}`,
        onPress: chip.onPress,
        off: chip.off,
        group: id,
        isOn,
        radius,
        isQuick: true,
      },
    )
  }
  return (
    h_flex()
      .id(id)
      .role('group')
      .accessibility_label(label)
      .flex_none()
      // Among others in a row it would else keep to one line.
      .max_w('100%')
      .gap(chips[0]?.count === undefined ? 5 : size.isSmall ? 3 : 4)
      .flex_wrap()
      .children(chips.map(one))
  )
}

// Beside what scrolls. Herdr's own would show once it is scrolled, and nothing told before that there is more.
export const barOf = (id        ) => Scrollbar.vertical(id).mode('always').absolute().inset_0()

                                                                                                                      
// What a drop-down and a menu open.
function rows(ui    , id        , items       , most = 330)          {
  const { p, size } = ui
  const list = v_flex()
    .id(`${id}-list`)
    .role('list_box')
    .min_h(0)
    .overflow_y_scroll()
    .track_scroll(ui.menuScroll)
    .px(6)
    .text_size(size.text.body)
    .font_semibold()
    .font_family(font())
    .children(
      items.map((item, i) => {
        const ink = item.off ? p.muted : item.isBad ? p.bad.fill : p.ink
        return h_flex()
          .id(`${id}-${i}`)
          .role('list_box_option')
          .accessibility_label(item.off ? `${item.label}. ${item.off}` : item.label)
          .aria_selected(item.isOn === true)
          .flex_none()
          .min_h(36)
          .px(10)
          .py(5)
          .gap(8)
          .items_center()
          .rounded(10)
          .text_color(ink)
          .when(i === ui.row, el => el.bg(p.off).aria_active_descendant())
          .hover(s => s.bg(p.off))
          .when(!item.off, el => el.cursor_pointer())
          .on_click((e, cx) => (ui.heard('click', e.click_count), ui.pick(item, cx)))
          .child(
            h_flex()
              .w(16)
              .flex_none()
              .when(item.icon !== undefined, el => el.child(icon(item.icon , 16, ink))),
          )
          .child(
            v_flex()
              .flex_auto()
              .min_w(0)
              .child(item.label)
              .when(item.off !== undefined, el =>
                el.child(div().text_size(size.text.note).font_normal().child(item.off )),
              ),
          )
      }),
    )
  return (
    v_flex()
      .id(`${id}-sheet`)
      .relative()
      .min_w(180)
      .max_h(Math.min(most, size.height - 90))
      // Not on what scrolls: Herdr counts it twice there, and the bar would tell of more where all is in sight.
      .py(6)
      .rounded(16)
      .bg(p.card)
      .border(2)
      .border_color(p.line)
      .shadow_lg()
      .on_mouse_down('left', (_e, cx) => cx.stop_propagation())
      .on_mouse_down_out((e, cx) => {
        // The second of a double click, whose first has opened it.
        if (e.click_count > 1) return
        ui.shutBy = { id: ui.open, at: e.position }
        ui.shutMenus()
        cx.notify()
      })
      .child(list)
      .child(barOf(`${id}-list`))
  )
}

const MENU = 260
/** The menu of a right click: beside the pointer, on the side that has more room for it. */
function menuAt(ui    , { items, x, y }                                             )          {
  const { width, height } = ui.size
  const isUp = y > height / 2
  const list = rows(ui, 'menu', items, (isUp ? y : height - y) - 8).w(MENU)
  const place = div()
    .id('menu-place')
    .absolute()
    .left(Math.max(8, Math.min(x, width - MENU - 8)))
  return (isUp ? place.bottom(height - y) : place.top(y)).child(list)
}

                           
            
                                  
               
               
                                             
                                                                
                 
                                                     
 
/** A drop-down: Enter, Space or Down opens it, the arrows choose, Enter takes, Escape leaves it. */
export function select(ui    , { id, label, value, options, sign, onPick }             )          {
  const { p, size } = ui
  const isOpen = ui.open === id
  const isSign = sign !== undefined && size.isNarrow
  const items        = options.map(o => ({
    label: o.label,
    icon: o.value === value ? 'ok' : undefined,
    isOn: o.value === value,
    onPress: cx => onPick(o.value, cx),
  }))
  const trigger = well(ui, isOpen)
    .flex_none()
    .px(isSign ? 10 : 11)
    .gap(7)
    .font_semibold()
    .whitespace_nowrap()
    .child(isSign ? icon(sign, 16, p.ink) : (options.find(o => o.value === value)?.label ?? value))
    .when(!isSign, el => el.child(icon('down', 13, p.ink)))
  return opener(ui, trigger, {
    id,
    label: `${label}: ${options.find(o => o.value === value)?.label ?? value}`,
    radius: 14,
    border: 2,
    role: 'combo_box',
    items,
    row: options.findIndex(o => o.value === value),
    anchor: 'top_left',
  })
}

                                                                                 
              
                                   
             
                                                                                                        
                                     
 
/** Makes an element open a list, with the keys of a drop-down. */
export function opener(ui    , el         , { items, row, anchor, ...press }        )          {
  const { id } = press
  const isOpen = ui.open === id
  const open      = cx => {
    ui.shutMenus()
    // The press that led to this click has just closed it.
    const isShut = ui.shutBy?.id === id && !ui.isByKeys
    ui.shutBy = null
    if (isOpen || isShut) return
    ui.open = id
    ui.row = Math.max(0, row)
    ui.menuScroll.scroll_to_item(ui.row)
    cx.notify()
  }
  const trigger = pressable(ui, el, {
    ...press,
    onPress: open,
    onDown({ position: { x, y } }) {
      if (ui.shutBy?.at.x !== x || ui.shutBy.at.y !== y) ui.shutBy = null
    },
    onKey(key, cx) {
      if (ui.open === id) return ui.menuKey(key, items, cx)
      if (key !== 'down') return false
      open(cx)
      return true
    },
  })
  return Popup.new(`${id}-popup`, trigger)
    .anchor(anchor)
    .when(isOpen, el =>
      el.content(
        div()
          .py(6)
          // Over the button it reaches to the left, and is not to leave the window there.
          .child(rows(ui, id, items).when(anchor === 'bottom_right', el => el.w(MENU))),
      ),
    )
}

                                                    
                         
                                            
                 
                                                         
                
                                          
                    
                
                         
                             
                  
              
                                       
              
                                                                        
                   
               
                 
                                                             
                
 
                        
                    
                     
                                                               
                
                                                   
                   
                                          
 
/** A card as a list draws it, with no handlers of its own. It fills what it is put in. */
export function cardFace(
  ui    ,
  card                           ,
  { isChosen, isFocused, isInset, drag, ...look }           = {},
)          {
  const { p, size } = ui
  const isUnseen = card.state === 'unseen'
  const isCaught = card.state === 'caught' && card.paint
  const yellow = p.family.box
  const ground =
    drag === 'over'
      ? yellow.fill
      : isCaught
        ? card.paint .tint
        : isUnseen
          ? p.isDark
            ? p.off
            : p.ground
          : isInset
            ? p.ground
            : p.card
  const ink = drag === 'over' ? yellow.ink : isCaught ? card.paint .ink : p.ink
  const muted = drag === 'over' || isCaught || !card.state ? ink : p.muted
  const isFramed = isChosen || drag === 'over' || drag === 'target'
  const border = isFramed ? (drag === 'target' && !isChosen ? 2 : size.isSmall ? 3 : 4) : isUnseen ? 2 : 0
  const radius = size.isSmall ? 14 : 18
  const under = card.under !== undefined
  const width = look.width ?? (size.list - 2 * size.pad + size.gap) / size.columns - size.gap
  // As if it were chosen, or its name would change when it is.
  const room = width - (size.isSmall ? 8 : 10)
  const name = nameFit(card.name, room, size.text.label, 11)
  const [oneLine, lineOf] = [size.text.label + 6, name.size + 2]
  // What several lines take, the picture gives.
  const more = name.lines.length > 1 ? name.lines.length * lineOf - oneLine : 0
  // The picture under the level and the signs, which a wide one would hide.
  return v_flex()
    .relative()
    .size_full()
    .items_center()
    .justify_end()
    .rounded(radius)
    .bg(ground)
    .border(border)
    .border_color(isFramed ? (drag === 'target' && !isChosen ? p.muted : p.ink) : p.line)
    .when(isUnseen && !isFramed, el => el.border_dashed())
    .hover(s => s.bg(pointedAt(ground, p)))
    .opacity(drag === 'lifted' ? 0.35 : 1)
    .pb(6 - Math.min(border, 4))
    .text_size(size.text.label)
    .text_color(isUnseen ? p.muted : ink)
    .font_semibold()
    .child(pictureOf(ui, card.picture, Math.round(size.picture * (card.sub ? 0.82 : under ? 0.76 : 1)) - more, muted))
    .child(
      v_flex()
        .absolute()
        .left(11 - border)
        .top(8 - border)
        .text_size(12)
        .line_height('14px')
        .text_color(muted)
        .child(card.corner ?? '')
        .when(under, el =>
          el.child(
            div()
              .font_normal()
              .when(card.underSays !== undefined, el => el.id(`under-${card.underSays}`).tooltip(card.underSays ))
              .child(card.under ),
          ),
        ),
    )
    .when(Boolean(card.marks?.length), el =>
      el.child(
        // In a row they would lie over the picture, and on a small card over the level.
        v_flex()
          .absolute()
          .right(Math.max(0, (size.isSmall ? 2 : 4) - border))
          .top(5 - border)
          .children(
            // Three in a small window at 13 would reach down onto a name of two lines.
            card.marks .map(mark =>
              markOf(mark, card.marks .length > 2 ? (size.isSmall ? 10 : 13) : size.isSmall ? 13 : 16, ink),
            ),
          )
          .when(card.badge !== undefined, el => el.items_end().gap(3).child(card.badge )),
      ),
    )
    .children(
      name.lines.map(line =>
        div()
          .max_w_full()
          .px(1)
          .truncate()
          // Or a name that is cut starts at the left.
          .text_center()
          .text_size(name.size)
          .line_height(`${more ? lineOf : oneLine}px`)
          .child(line),
      ),
    )
    .when(card.sub !== undefined, el =>
      el.child(
        div()
          .text_size(fitText(card.sub , room, 12, 11))
          .line_height('15px')
          .whitespace_nowrap()
          .child(card.sub ),
      ),
    )
    .when(card.isNew === true, el =>
      el.child(
        div()
          .absolute()
          .left(8 - border)
          .bottom(26 - border)
          .px(6)
          .rounded(7)
          .bg(p.family.dex.fill)
          .text_color(p.family.dex.ink)
          .text_size(12)
          .font_bold()
          .child('New'),
      ),
    )
    .when(isFocused === true, el => el.child(ring(radius, p.ink, border)))
}

                                         
            
                    
              
                                                                      
               
                         
                
                 
 
/** A card beside the list, such as one of the party. */
export function card(ui    , { id, isChosen, onPress, zone, menu, width, height, ...face }               )          {
  const spot = zone === undefined ? null : { zone, key: id }
  // Three in a row on the side.
  const third = (ui.sideWidth - (ui.size.isSmall ? 28 : 44) - 16) / 3
  const drag = spot ? ui.dragOf(spot.zone, id) : ''
  const el = pressable(ui, div().h(height ?? ui.size.cardRow - ui.size.gap), {
    id,
    label: face.speech,
    onPress,
    radius: ui.size.isSmall ? 14 : 18,
    isQuick: true,
    ...(spot ? { group: spot.zone, onDown: e => ui.grab(spot, e.position) } : {}),
  })
  if (width) el.w(width).flex_none()
  else el.flex_1().min_w(0)
  el.child(cardFace(ui, face, { isChosen: isChosen === true, isInset: true, drag, width: width ?? third }))
  if (menu) withMenu(ui, el, id, menu)
  return spot ? dropPlace(ui, el, spot) : el
}

/** A press of the right button on the part `id` opens its menu. */
export const withMenu = (ui    , el         , id        , menu                  ) =>
  el.on_mouse_down('right', (_e, cx) => {
    ui.isByKeys = false
    ui.go(id, cx)
    askMenu(ui, menu())
  })

// The frame opens it, as it knows where in the window the pointer is.
const askMenu = (ui    , items            ) => void (ui.asked = items)

/** Lets something dragged be dropped on an element. */
export const dropPlace = (ui    , el         , spot                               )          =>
  el.when(ui.drag !== null, el =>
    el.on_window_mouse_move(({ local_position: { x, y }, bounds }, cx) => {
      const isOver = x >= 0 && y >= 0 && x < bounds.width && y < bounds.height
      ui.hoverSpot(spot, isOver, cx)
    }),
  )

                                                     
                                                                                               
const TITLE = 36
/** The rows a list of groups makes. */
export function linesOf   (groups            , columns        , height        )            {
  const lines            = []
  let from = 0
  for (const { title, items } of groups) {
    if (title && items.length) lines.push({ title, height: TITLE })
    for (let i = 0; i < items.length; i += columns, from += Math.min(columns, items.length - (i - columns)))
      lines.push({ items: items.slice(i, i + columns), from, height })
  }
  return lines
}
/** Which entry is at a point of a list, counted from the top of all its rows; null beside them. */
export function entryAt   (lines           , x        , y        , cell        )           {
  if (x < 0 || y < 0) return null
  let top = 0
  for (const line of lines) {
    if (y < top + line.height) return 'items' in line ? (line.items[Math.floor(x / cell)] ?? null) : null
    top += line.height
  }
  return null
}
/** Where a key goes in a list, from one row and column to an entry; the same row's end where there is no more. */
export function entryBy   (lines           , at        , key        , page        )                {
  const full = lines.filter(line => 'items' in line)
  const last = full.at(-1)
  if (!last) return null
  const count = last.from + last.items.length
  const jump = { left: at - 1, right: at + 1, home: 0, end: count - 1 }[key]
  if (jump !== undefined) return Math.max(0, Math.min(count - 1, jump))
  const by = { up: -1, down: 1, pageup: -page, pagedown: page }[key]
  if (!by) return null
  const row = full.findIndex(line => at < line.from + line.items.length)
  const to = full[Math.max(0, Math.min(full.length - 1, row + by))] 
  return to.from + Math.min(at - full[row] .from, to.items.length - 1)
}

                            
            
               
              
                    
                                                                                                                
                         
                                                                                        
                            
                                                                                                             
                                         
                
                                                     
                                  
                                                    
                                
                                   
               
                                               
                  
                               
                    
                                                                            
                                         
 
/** The list of any window: only the rows in view are made. It is one stop, and its arrow keys move what is chosen. */
export function list   (ui    , props              )          {
  const { id, shelf, groups, keyOf, speechOf, face, chosen, onChoose, onOpen, zone, call = make => make() } = props
  const { size } = ui
  if (chosen) ui.showing.key = chosen
  const columns = props.columns ?? size.columns
  const rowHeight = props.rowHeight ?? size.cardRow
  const lines = linesOf(groups, columns, rowHeight)
  const entries = groups.flatMap(g => g.items)
  const keys = entries.map(keyOf)
  const at = chosen ? keys.indexOf(chosen) : -1
  const cell = (size.list - 2 * size.pad + size.gap) / columns
  const page = Math.max(1, Math.floor(shelf.height / rowHeight) - 1)
  if (shelf.asked !== null) {
    const row = lines.findIndex(line => 'items' in line && line.items.some(entry => keyOf(entry) === shelf.asked))
    shelf.asked = null
    if (row >= 0) shelf.scroll.scroll_to_item(row)
  }
  const go = (key        , cx                    ) => {
    onChoose(key, cx)
    shelf.show(key)
    cx.notify()
  }
  ui.stop({
    id,
    isIdle: () => !entries.length,
    onKey(key, cx) {
      if (!entries.length) return false
      if (key === 'enter') {
        if (at >= 0 && onOpen) ui.fire(cx => onOpen(chosen, cx), cx)
        return true
      }
      if (key === 'space') return true
      // With nobody chosen it goes on from where one went, or begins.
      const from = at < 0 ? keys.indexOf('') : at
      const by = entryBy(lines, Math.max(from, 0), key, page)
      if (by === null) return false
      const to = from < 0 ? 0 : by
      const next =
        key !== 'home' && (key === 'end' || to < from)
          ? keys.slice(0, to + 1).findLast(Boolean)
          : keys.slice(to).find(Boolean)
      if (next) go(next, cx)
      return true
    },
  })
  const hit = (local                                      ) => {
    if (!local) return null
    const entry = entryAt(lines, local.x / zoom() - size.pad, local.y / zoom() + shelf.scroll.offset().y, cell)
    // An empty place is nobody.
    return (entry !== null && keyOf(entry)) || null
  }
  const isFocused = ui.isAt(id)
  return div()
    .id(`${id}-box`)
    .role('grid')
    .accessibility_label(props.label)
    .relative()
    .flex_1()
    .min_h(0)
    .w_full()
    .overflow_hidden()
    .on_size_change(({ height }) => void (shelf.height = height / zoom()))
    .on_mouse_down('left', (e                  , cx) => {
      cx.stop_propagation()
      ui.heard('click', e.click_count)
      ui.isByKeys = false
      ui.go(id, cx)
      const key = hit(e.local_position)
      if (key === null) return
      onChoose(key, cx)
      if (e.click_count === 2) onOpen && ui.fire(cx => onOpen(key, cx), cx)
      else if (zone) ui.grab({ zone, key }, e.position)
      cx.notify()
    })
    .on_mouse_down('right', (e                  , cx) => {
      const key = hit(e.local_position)
      if (key === null || !props.menu) return
      ui.isByKeys = false
      ui.go(id, cx)
      onChoose(key, cx)
      askMenu(ui, props.menu(key))
      cx.notify()
    })
    .when(ui.drag !== null && zone !== undefined, el =>
      el
        .on_window_mouse_move(({ local_position: at, bounds }, cx) => {
          const isOver = at.x >= 0 && at.y >= 0 && at.x < bounds.width && at.y < bounds.height
          ui.hover(zone , isOver ? (hit(at) ?? '') : null, cx)
        })
        // What lay under the pointer has moved away: nothing is aimed at until it moves too.
        .on_scroll_wheel((_e, cx) => ui.hover(zone , null, cx)),
    )
    .child(
      v_virtual_list(
        id,
        lines.length,
        lines.map(line => line.height),
        i => {
          const line = lines[i] 
          return 'items' in line ? `r${line.from}` : `t${line.title}`
        },
        ({ start, end }) =>
          call(() =>
            lines.slice(start, end).map(line => {
              if (!('items' in line))
                return h_flex()
                  .h(line.height)
                  .px(size.pad)
                  .items_end()
                  .pb(2)
                  .text_size(size.text.heading)
                  .font_bold()
                  .text_color(ui.p.ink)
                  .child(line.title)
              return h_flex()
                .h(line.height)
                .w_full()
                .px(size.pad)
                .pt(5)
                .pb(size.gap - 5)
                .gap(size.gap)
                .children(
                  line.items.map((entry, i) => {
                    const key = keyOf(entry)
                    // Who left keeps the place (window.ts `steady`): it must not look like a picture that didn't load.
                    if (!key)
                      return div()
                        .id(`${id}- ${line.from + i}`)
                        .flex_none()
                        .w(cell - size.gap)
                        .h_full()
                        .rounded(size.isSmall ? 14 : 18)
                        .border(2)
                        .border_dashed()
                        .border_color(ui.p.line)
                    const isChosen = key === chosen
                    return div()
                      .id(`${id}-${key}`)
                      .role('grid_cell')
                      .accessibility_label(speechOf(entry))
                      .aria_selected(isChosen)
                      .set_position(line.from + i + 1, entries.length)
                      .when(isChosen && ui.isActive(id), el => el.aria_active_descendant())
                      .flex_none()
                      .w(cell - size.gap)
                      .h_full()
                      .child(
                        face(entry, {
                          isChosen,
                          isFocused: isChosen && isFocused,
                          drag: zone ? ui.dragOf(zone, key) : '',
                        }),
                      )
                  }),
                )
            }),
          ),
      )
        .track_scroll(shelf.scroll)
        // The ring round the last row in view is as far under it as over it.
        .pb(10 - size.gap)
        .size_full(),
    )
    .child(barOf(id))
}

                         
                   
               
                                                  
                
                                   
              
                                         
                  
                                           
                                             
                                                  
                 
                
 
// Behind an item that is nearly black.
const ITEM_DISC = '#dbe2f1'
/** How wide an item of the Mart is drawn: in its row, or large, where it stays under the name, however long that is. */
export const itemSide = ({ isSmall, isShort }       , isLarge = false) =>
  isLarge ? (isSmall ? (isShort ? 74 : 112) : 160) : isSmall ? 32 : 36
/** As many cards of the Mart beside one another as their names have room in. */
export const wareColumns = ({ list, pad, gap, isSmall }       ) =>
  Math.max(1, Math.min(4, Math.floor((list - 2 * pad + gap) / (isSmall ? 100 : 130))))
/** A row of them with its gap. */
export const wareRow = ({ isSmall }       ) => (isSmall ? 114 : 138)
/** A card of the Mart as a list draws it, with no handlers of its own. */
export function itemFace(ui    , item           , { isChosen, isFocused }           = {})          {
  const { p, size } = ui
  const border = size.isSmall ? 3 : 4
  const columns = wareColumns(size)
  // What a name has: the card less its border and a little air.
  const room = (size.list - 2 * size.pad + size.gap) / columns - size.gap - 2 * border - 4
  const name = nameFit(item.title, room, size.text.body, 12)
  const disc = size.isSmall ? 40 : 56
  const corner = () => div().absolute().top(4).text_size(size.text.label).font_bold()
  return v_flex()
    .relative()
    .size_full()
    .items_center()
    .justify_center()
    .gap(size.isSmall ? 0 : 2)
    .text_center()
    .rounded(18)
    .bg(p.card)
    .border(border)
    .border_color(isChosen ? p.ink : '#00000000')
    .hover(s => s.bg(pointedAt(p.card, p)))
    .text_color(p.ink)
    .when(item.picture !== undefined, el =>
      el.child(
        h_flex()
          .flex_none()
          .size(disc)
          .items_center()
          .justify_center()
          .rounded_full()
          .when(item.isDim === true, el => el.bg(ITEM_DISC))
          .child(pictureOf(ui, item.picture , itemSide(size))),
      ),
    )
    .child(
      v_flex()
        .items_center()
        .text_size(name.size)
        .line_height(`${name.size + 3}px`)
        .font_semibold()
        .whitespace_nowrap()
        .children(name.lines.map(line => div().child(line))),
    )
    .when(item.end !== undefined, el =>
      el.child(
        div()
          .text_size(size.text.body)
          .line_height('18px')
          .when(!item.isPoor, el => el.font_bold())
          .text_color(item.isPoor ? p.muted : p.ink)
          .child(item.end ),
      ),
    )
    .when(Boolean(item.owned), el => el.child(corner().left(7).child(`×${item.owned}`)))
    .when(item.sign !== undefined, el =>
      el.child(
        corner()
          .right(6)
          .child(icon(item.sign .icon, 15, item.sign .isGood ? p.good : p.muted)),
      ),
    )
    .when(isFocused === true, el => el.child(ring(18, p.ink, border)))
}

                        
            
               
                                                                                
                          
                
                    
               
 
/** A row on the right side: one of yours. */
export function row(ui    , { id, title, cells, speech, isChosen, onPress }          )          {
  const { p, size } = ui
  const last = cells.length > 1 && typeof cells.at(-1) === 'string' ? (cells.at(-1)          ) : null
  const place = () => div().font_normal().text_size(size.text.label).text_color(p.muted).child(last )
  const el = h_flex()
    .flex_none()
    .w_full()
    .min_h(38)
    .px(12)
    .gap(size.isSmall ? 6 : 8)
    .items_center()
    .rounded(12)
    .bg(p.ground)
    .border(3)
    .border_color(isChosen ? p.ink : '#00000000')
    .text_color(p.ink)
    .text_size(size.text.body)
    .font_semibold()
    .child(
      v_flex()
        .flex_1()
        .min_w(0)
        .line_height(1.3)
        // A name of several words goes on on the next line.
        .child(
          div()
            .when(!title.includes(' '), el => el.truncate())
            .child(title),
        )
        .when(size.isSmall && last !== null, el => el.child(place())),
    )
    .children(
      (last === null ? cells : cells.slice(0, -1)).map(cell =>
        typeof cell === 'string'
          ? div()
              .flex_none()
              .whitespace_nowrap()
              .min_w(size.isSmall ? 44 : 48)
              .child(cell)
          : markOf(cell, 16, p.ink),
      ),
    )
    .when(!size.isSmall && last !== null, el =>
      el.child(place().flex_none().whitespace_nowrap().min_w(88).text_right()),
    )
  if (!onPress) return el
  return pressable(
    ui,
    el.hover(s => s.bg(p.off)),
    { id, label: speech, onPress, radius: 12, border: 3, isQuick: true },
  )
}

                        
                              
               
              
                 
                                  
               
                 
                
                  
 
export function bar(ui    , { total, seen, caught, goal, family = 'dex', speech, isThin }          )          {
  const { p } = ui
  const share = (n        , most = 100)               =>
    `${Math.min(most, Math.round((n / Math.max(total, 1)) * 1000) / 10)}%`
  const height = isThin ? 10 : 16
  const part = (n        , colour       ) =>
    div()
      .absolute()
      .left(0)
      .top(0)
      .h_full()
      // One short of all is seen to be.
      .w(share(n, n < total ? 98 : 100))
      .rounded(height / 2)
      .bg(colour)
  // Its white end tells it from the paler part, and in the dark from the rest of the bar, if there is any.
  const done = (n        ) =>
    part(n, p.family[family].fill)
      .when(n < seen || (p.isDark && n < total), el => el.border_r(2).border_color('#ffffff'))
      // In the light the colour alone is too near to the rest of the bar.
      .when(caught === undefined && !p.isDark && n < total, el => el.border_r(2).border_color(p.ink))
  return div()
    .id(`bar-${speech}`)
    .role('progress_indicator')
    .accessibility_label(speech)
    .relative()
    .w_full()
    .h(height)
    .rounded(height / 2)
    .bg(p.off)
    .when(seen > 0, el => el.child(caught === undefined ? done(seen) : part(seen, p.seen)))
    .when(Boolean(caught), el => el.child(done(caught )))
    .when(goal !== undefined, el =>
      el.child(
        div()
          .absolute()
          .left(share(goal ))
          .top(-5)
          .w(4)
          .h(height + 10)
          .ml(-2)
          .rounded(2)
          .bg(p.ink),
      ),
    )
}

                            
            
               
               
              
                                      
                                                  
 
/** How many: two buttons and the number between them. Up and Down count too, Home is one and End the most. */
export function stepper(ui    , { id, label, value, most, onStep }              )          {
  const { p, size } = ui
  const height = size.isSmall ? 40 : 44
  const onKey                 = (key, cx) => {
    const to = { up: value + 1, down: value - 1, home: 1, end: most }[key]
    if (to === undefined) return false
    if (to !== value && to >= 1 && to <= most) onStep(to - value, cx)
    return true
  }
  const one = (by        )          => {
    const isOff = by < 0 ? value <= 1 : value >= most
    return pressable(
      ui,
      h_flex()
        .size(height)
        .items_center()
        .justify_center()
        .rounded(height / 2)
        .when(!isOff, el => el.hover(s => s.bg(p.line)))
        .child(icon(by < 0 ? 'minus' : 'plus', 17, isOff ? p.muted : p.ink)),
      {
        id: `${id}${by < 0 ? '-less' : '-more'}`,
        label: `${by < 0 ? 'One fewer' : 'One more'}. ${label}: ${value}`,
        onPress: cx => onStep(by, cx),
        off: isOff ? (by < 0 ? '1 is the least' : `${most} is the most`) : undefined,
        group: id,
        isOn: by > 0 && value <= 1,
        radius: height / 2,
        isQuick: true,
        onKey,
      },
    )
  }
  return h_flex()
    .flex_none()
    .items_center()
    .rounded(height / 2)
    .bg(p.off)
    .child(one(-1))
    .child(
      div()
        .min_w(size.isSmall ? 26 : 34)
        .text_center()
        .text_size(19)
        .font_bold()
        .text_color(p.ink)
        .child(`${value}`),
    )
    .child(one(1))
}

                            
              
                                                                                                 
                                  
                 
                                                                                                
                                                                                                                     
 
/** What happened or will happen, in one fixed place, with its Undo. */
export function message(ui    , { text, kind = 'quiet', icon: name, action }              )          {
  const { p, size } = ui
  const [ground, ink] = {
    quiet: [p.off, p.ink]         ,
    loud: [p.ink, p.ground]         ,
    hint: [p.family.box.fill, p.family.box.ink]         ,
  }[kind]
  return h_flex()
    .id(`message-${kind}`)
    .role('status')
    .accessibility_label(text)
    .flex_none()
    .min_h(size.isSmall ? 44 : 48)
    .pl(12)
    .pr(action ? 6 : 12)
    .py(4)
    .gap(8)
    .items_center()
    .rounded(14)
    .bg(ground)
    .text_color(ink)
    .text_size(size.text.label)
    .line_height('17px')
    .when(name !== undefined, el => el.child(icon(name , 17, ink)))
    .child(
      div()
        .flex_1()
        .min_w(0)
        .when(kind !== 'quiet', el => el.font_semibold())
        .child(text),
    )
    .when(action !== undefined, el =>
      el.child(
        pressable(
          ui,
          h_flex()
            .flex_none()
            .h(size.isSmall ? 32 : 36)
            .px(13)
            .items_center()
            .rounded(11)
            .bg(ink)
            .text_color(ground)
            .font_bold()
            .hover(s => s.bg(mix(ink, ground, 0.15)))
            .active(s => s.bg(mix(ink, ground, 0.25)))
            .when(action .onPoint !== undefined, el =>
              el.on_window_mouse_move(({ local_position: { x, y }, bounds }) =>
                action .onPoint (x >= 0 && y >= 0 && x < bounds.width && y < bounds.height),
              ),
            )
            .child(action .label),
          { ...action , label: `${action .label}. ${text}`, radius: 11, ring: ink },
        ),
      ),
    )
}

                                                                                                   
/** In a list's place when it has nothing to show: what that means, and the way out. */
export function empty(ui    , { title, text, action }            )          {
  const { p, size } = ui
  return v_flex()
    .flex_1()
    .min_h(0)
    .px(size.pad + 12)
    .pt(36)
    .gap(10)
    .items_center()
    .text_center()
    .text_color(p.muted)
    .text_size(size.text.body)
    .child(div().text_size(18).font_bold().text_color(p.ink).child(title))
    .when(text !== undefined, el => el.child(text ))
    .when(action !== undefined, el => el.child(button(ui, { id: 'empty', ...action , isSmall: true })))
}

                        
              
                  
                                            
               
              
                                                              
                   
              
                       
                                                                                  
                                     
                                                                                                            
                                                           
                           
                             
                                                             
                                                         
               
                                                                                                    
                                                                                                
                                                      
                 
                                                                 
                  
                                                                
                 
                                              
                    
 
/** The coloured panel with the big picture. */
export function artwork(ui    , art          )          {
  const { size } = ui
  const { paint } = art
  ui.showing.name = art.name
  const height = size.isSmall
    ? size.isShort
      ? 132
      : art.isLow
        ? 150
        : 188
    : art.isLow
      ? size.isShort
        ? 172
        : 212
      : 276
  const share = size.isSmall ? 0.82 : !art.isLow ? 0.76 : art.types && !size.isShort ? 0.85 : 0.98
  const width = ui.sideWidth
  const pad = size.isSmall ? 14 : 24
  const isLowest = size.isSmall && size.isShort
  const isTightest = Boolean(art.isLow) && size.isShort
  const top = isLowest ? 6 : size.isSmall || isTightest ? 8 : art.isLow ? 12 : 16
  // A low one reaches as high as the close button.
  const right = art.isItem ? pad - 6 : size.isSmall ? 0 : art.isLow ? 40 : -6
  const most = Math.round(size.text.name * (art.isLow ? 0.8 : 1))
  // Beside the close button.
  const name = nameFit(art.name, width - pad - 62, most, 18, size.isSmall ? 15 : 18)
  const [wide, high] = [Math.max(...name.lines.map(widthOf)) * name.size, name.lines.length * name.size * 1.08]
  const number = Math.round(size.text.number * (art.isLow ? 0.78 : 1))
  const gap = size.isSmall ? 10 : 16
  const facts = (art.facts ?? []).map(({ value, label, icon }) =>
    Math.max(icon ? number : widthOf(value) * number, widthOf(label) * size.text.label),
  )
  // The sign of those alike stands after them: its picture, words and edges.
  if (art.more) facts.push(widthOf(art.more.label) * size.text.body + (size.isSmall ? 42 : 48))
  // No word lies on the picture, which is as narrow as leaves room beside the word, or as low as leaves it above.
  // An island fills only a part of its picture: none lies further left or higher in it than this.
  const [left, above] = ui.family === 'region' ? [0.15, 0.48] : [0, 0]
  const clear = (wide        , bottom        ) =>
    Math.max((width - pad - wide - right) / (1 - left), (height - bottom) / (1 - above)) - 4
  const under = top + (art.over === undefined ? 0 : 24)
  const types = (art.types ?? []).map(type => type[0] .toUpperCase() + type.slice(1))
  const isWrapped = Boolean(art.isLow) || isLowest
  const pillHeight = size.isSmall ? 24 : 28
  // How wide each row of them is. Herdr's lines are narrower than `widthOf` says: more may stand in a row than it tells.
  const rowsAt = (share        ) =>
    types.reduce          ((rows, label) => {
      const wide = widthOf(label) * size.text.label * share + (size.isSmall ? 35 : 40)
      const last = rows.at(-1)
      return last !== undefined && last + 5 + wide <= width - 2 * pad
        ? [...rows.slice(0, -1), last + 5 + wide]
        : [...rows, wide]
    }, [])
  const picture = art.isItem
    ? itemSide(size, true)
    : Math.floor(
        Math.min(
          height * share,
          clear(art.badge || art.tags ? width : widthOf(art.over ?? '') * size.text.strong, under),
          clear(wide, under + high),
          size.isSmall ? (height - 46) / (1 - above) : height,
          ...(isWrapped
            ? [0.85, 1].flatMap(share =>
                rowsAt(share).map((row, i) => clear(row, under + high + 7 + (i + 1) * (pillHeight + 5))),
              )
            : []),
          clear(
            facts.reduce((sum, wide) => sum + wide + gap, -gap),
            height,
          ),
        ),
      )
  // A light one is no larger than it needs, as white words can't be read on it.
  const disc = Math.round(art.isDim ? picture * 1.12 : height * (art.isLow ? 1.28 : 1.13))
  const pill = (label        , name          , radius        , says         ) =>
    h_flex()
      .when(says !== undefined, el => el.id(`tag-${label}`).role('image').accessibility_label(says ).tooltip(says ))
      .flex_none()
      .h(pillHeight)
      .pl(size.isSmall ? 7 : 8)
      .pr(size.isSmall ? 9 : 11)
      .gap(size.isSmall ? 4 : 6)
      .items_center()
      .rounded(radius)
      .whitespace_nowrap()
      .bg(paint.ink)
      .text_color(paint.field)
      .text_size(size.text.label)
      .font_bold()
      .child(icon(name, 15, paint.field))
      .child(label)
  const tags = (art.tags ?? []).map(tag => pill(tag.label, tag.icon, 7, tag.says))
  const pills = (art.types ?? []).map((type, i) => pill(types[i] , typeIcon(type), 14, art.typeSays?.(types[i] )))
  return div()
    .relative()
    .flex_none()
    .w_full()
    .h(height)
    .overflow_hidden()
    .child(
      div()
        .absolute()
        .right(art.isDim ? pad - 6 - (disc - picture) / 2 : Math.round(disc * -0.15))
        .bottom(art.isDim ? 4 - (disc - picture) / 2 : Math.round(disc * -0.22))
        .size(disc)
        .rounded_full()
        .bg(art.isDim ? ITEM_DISC : paint.disc),
    )
    .child(
      div()
        .absolute()
        .right(right)
        .bottom(art.isItem ? 4 : art.picture.path ? 2 : 0)
        .child(pictureOf(ui, art.picture, picture, paint.ink)),
    )
    .child(
      v_flex()
        .relative()
        .size_full()
        .px(pad)
        .pt(top)
        .pb(size.isSmall || isTightest ? 8 : 14)
        .when(size.isSmall, el => el.line_height(1.25))
        .items_start()
        .text_color(paint.ink)
        .when(art.over !== undefined, el =>
          el.child(
            h_flex()
              .gap(8)
              .items_center()
              .child(
                art.onOver
                  ? // As high as the words, though it is easier to hit.
                    h_flex()
                      .h(24)
                      .child(
                        button(ui, {
                          id: 'over',
                          label: art.over ,
                          speech: art.overSays,
                          kind: 'link',
                          ink: paint.ink,
                          onPress: art.onOver,
                        }),
                      )
                  : div().text_size(size.text.strong).font_semibold().child(art.over ),
              )
              .when(art.badge !== undefined, el => el.child(art.badge ))
              .children([...(art.beside ?? []), ...tags]),
          ),
        )
        .child(
          div()
            .whitespace_nowrap()
            .text_size(name.size)
            .line_height(`${Math.round(name.size * 1.08)}px`)
            .font_bold()
            .children(name.lines.map(line => div().child(line))),
        )
        .when(art.line !== undefined, el => el.child(div().mt(4).text_size(16).font_bold().child(art.line )))
        .when(pills.length > 0, el =>
          el.child(
            (isWrapped ? h_flex().flex_wrap() : v_flex())
              .mt(size.isSmall ? 4 : 7)
              .gap(5)
              .items_start()
              .children(pills),
          ),
        )
        .child(div().flex_1())
        .when(Boolean(art.facts?.length), el =>
          el.child(
            h_flex()
              .gap(gap)
              .items_end()
              .children(
                art.facts .map(fact =>
                  v_flex()
                    .child(
                      fact.icon
                        ? markOf({ icon: fact.icon, says: fact.label }, number, paint.ink)
                        : div()
                            .text_size(number)
                            .line_height(`${size.text.number + 2}px`)
                            .font_bold()
                            .child(fact.value),
                    )
                    .child(div().text_size(size.text.label).font_semibold().whitespace_nowrap().child(fact.label)),
                ),
              )
              .when(art.more !== undefined, el =>
                el.child(
                  pressable(
                    ui,
                    h_flex()
                      .flex_none()
                      .h(size.isSmall ? 28 : 32)
                      .px(size.isSmall ? 9 : 12)
                      .gap(5)
                      .items_center()
                      .rounded(16)
                      .bg(paint.field)
                      .border(2)
                      .border_color(paint.ink)
                      .text_size(size.text.body)
                      .font_bold()
                      .hover(s => s.bg(paint.disc))
                      .tooltip(art.more .speech)
                      .child(icon(art.more .icon, 15, paint.ink))
                      .child(art.more .label),
                    { ...art.more , label: art.more .speech, radius: 16, border: 2, ring: paint.ink },
                  ),
                ),
              ),
          ),
        ),
    )
}

                         
              
                     
     
                                                                                                                     
                                    
     
                                                                           
                                             
                                    
 
/**
 * The right half: a picture on its colour, and a sheet that scrolls with it over a foot that stays. Of the Party, what is
 * under the cards.
 */
export function side(ui    , { paint, art, parts, foot }           )          {
  const { p, size } = ui
  const isCard = ui.family === 'region'
  const isBelow = ui.family === 'party'
  const round = isCard ? 22 : ROUND
  const pad = size.isSmall ? 14 : 22
  const gap = size.isSmall ? 8 : 12
  const groups = parts.flatMap(part => (part ? [[part].flat()] : []))
  const heads = new Set(groups.map((_, i) => groups.slice(0, i).flat().length))
  ui.stop({
    id: 'side',
    isIdle: () => ui.sideScroll.content_size().height <= ui.sideScroll.viewport_size().height + 1,
    onKey(key) {
      if (key !== 'up' && key !== 'down' && key !== 'home' && key !== 'end') return false
      ui.scrollSide(key, made.length)
      return true
    },
  })
  const made = ui.inside(groups.flat())
  const part = (i        ) =>
    div()
      .id(`side-${i}`)
      .flex_none()
      // Under it room for a ring, over the next one's.
      .pb(RING)
      .mb(-RING)
      .on_size_change(({ height }) => (ui.sideHeights[i] = height / zoom() - RING))
  return (
    v_flex()
      .id('side')
      .role('region')
      .accessibility_label('Details')
      .when(ui.isActive('side'), el => el.aria_active_descendant())
      .relative()
      .flex_none()
      .w(ui.sideWidth)
      .when(isCard, el =>
        el
          .h(size.height - 2 * gap)
          .my(gap)
          .mr(gap)
          .rounded(round)
          .shadow_lg(),
      )
      .when(isBelow, el => el.flex_1().mx(size.pad).mb(size.pad).rounded(round))
      .when(!isCard && !isBelow, el => el.h_full().rounded_tr(round).rounded_br(round))
      .min_h(0)
      .bg(paint.field)
      // Over what scrolls, or that would pass under the close button.
      .when(art !== null, el => el.child(art ))
      .child(
        v_flex()
          .id('side-scroll')
          .flex_1()
          .min_h(0)
          .overflow_y_scroll()
          .track_scroll(ui.sideScroll)
          // A message under it makes it lower.
          .on_size_change((_size, cx) => ui.keepInSight(cx))
          .bg(p.card)
          .rounded_t(size.isSmall ? 18 : ROUND)
          .when(!foot, el => el.rounded_br(round).when(isCard || isBelow, el => el.rounded_bl(round)))
          .children(
            made.map((el, i) =>
              part(i)
                .px(pad)
                .pt(heads.has(i) ? (size.isSmall ? 12 : 16) : 6)
                .child(el),
            ),
          )
          .child(div().flex_none().h(12)),
      )
      .when(foot !== undefined, el =>
        el.child(
          v_flex()
            .flex_none()
            .px(pad)
            .pt(10)
            .pb(14)
            .gap(8)
            .bg(p.card)
            .border_t(2)
            .border_color(p.off)
            .rounded_br(round)
            .when(isCard || isBelow, el => el.rounded_bl(round))
            .child(foot ()),
        ),
      )
      .child(barOf('side-scroll'))
      .when(ui.isAt('side'), el =>
        el.child(
          div()
            .absolute()
            .inset(4)
            .rounded(round - 4)
            .border(3)
            .border_color(p.ink),
        ),
      )
  )
}

/** The foot of the right half: buttons in a row, and over them why they are off or what they cost. */
export function foot(
  ui    ,
  { why, isBad, children }                                                        ,
)          {
  return v_flex()
    .gap(8)
    .when(why !== undefined, el => el.child(note(ui, { text: why , kind: isBad ? 'bad' : 'plain' })))
    .child(h_flex().gap(8).items_center().children(children))
}

/** The mark of a region, before its name. */
export const regionDot = (ui    , color        , size = 12)          =>
  div()
    .size(size)
    .flex_none()
    .rounded_full()
    .bg(color         )
    .border(1)
    .border_color(ui.p.ink)

/** A heading and what is under it. */
export function section(ui    , title        , children                      )          {
  return v_flex()
    .gap(6)
    .text_color(ui.p.ink)
    .text_size(ui.size.text.strong)
    .child(div().text_size(ui.size.text.heading).font_bold().child(title))
    .children(children)
}

                             
               
              
                                                       
                                       
                                                                                       
                                                           
                                  
               
 
// Whether two buttons beside each other have too little room for what they say.
export function isStacked({ size }    , labels          ) {
  const pad = size.isSmall ? 18 + 14 : 24 + 18
  const room = (Math.min(400, size.width - 32) - 8) / 2 - pad
  return labels.some(label => widthOf(label) * size.text.strong > room)
}

function question(ui    , { title, text, keep, yes, top }               )          {
  const { p, size } = ui
  const isWide = !isStacked(ui, [keep.label, yes?.label ?? ''])
  return h_flex()
    .id('scrim')
    .absolute()
    .inset_0()
    .items_center()
    .justify_center()
    .rounded(ROUND)
    .bg(p.scrim)
    .on_mouse_down('left', (_e, cx) => cx.stop_propagation())
    .on_mouse_down('right', (_e, cx) => cx.stop_propagation())
    .child(
      v_flex()
        .id('question')
        .role('alert_dialog')
        .accessibility_label(`${title} ${text}`)
        .w(Math.min(400, size.width - 32))
        .max_h_full()
        .p(size.isSmall ? 18 : 24)
        .gap(14)
        .rounded(ROUND)
        .shadow_lg()
        .bg(p.card)
        .text_color(p.ink)
        .text_size(size.text.strong)
        .when(top !== undefined, el => el.child(top ))
        // In a small window the words give way, and the buttons stay.
        .child(
          v_flex()
            .id('words')
            .min_h(0)
            .gap(14)
            .overflow_y_scroll()
            .track_scroll(ui.menuScroll)
            .child(div().flex_none().text_size(24).line_height('28px').font_bold().child(title))
            .child(div().flex_none().child(text)),
        )
        .child(
          (isWide ? h_flex() : v_flex())
            .gap(8)
            .child(button(ui, { id: 'keep', kind: 'keep', isWide, ...keep }))
            .when(yes !== undefined, el =>
              el.child(button(ui, { id: 'yes', kind: yes .isDanger ? 'danger' : 'main', isWide, ...yes  })),
            ),
        ),
    )
}

                                       
                                                      
               
                                                
                                                                                                  
                     
               
                                                         
                                  
                                      
 
/** The window: the rail with its five, the two halves, the close button, and what lies over them. The last part made. */
export function frame(ui    , props            )          {
  const { p, size, family } = ui
  const fam = p.family[family]
  ui.keys = props
  ui.startSide()
  const parts = ui.stops
  ui.stops = []
  const tabHeight = size.isSmall ? Math.min(58, Math.floor((size.height - 45) / 5)) : 68
  const tab = ([to, name]                  )          => {
    const isHere = to === family
    const ink = isHere ? p.ink : fam.ink
    return pressable(
      ui,
      v_flex()
        .h(tabHeight)
        .flex_none()
        .gap(4)
        .items_center()
        .justify_center()
        .rounded(size.isSmall ? 15 : 18)
        .text_size(13)
        .text_color(ink)
        .when(isHere, el => el.bg(p.card).font_bold())
        .when(!isHere, el => el.font_semibold().hover(s => s.bg(railHover(family, p))))
        .child(icon(iconOf(to), 24, ink))
        .child(name),
      {
        id: `tab-${to}`,
        label: `${name}${isHere ? ', shown' : ''}`,
        onPress: cx => {
          if (!isHere) props.onGo(to, cx)
        },
        group: 'tabs',
        isOn: isHere,
        // The rail is narrow: inside the tab's own edge.
        radius: size.isSmall ? 9 : 12,
        border: -6,
        ring: ink,
        isQuick: true,
        role: 'tab',
      },
    )
  }
  const rail = v_flex()
    .w(size.rail)
    .flex_none()
    .h_full()
    .px(size.isSmall ? 4 : 8)
    .py(size.isSmall ? 10 : 14)
    .gap(size.isSmall ? 5 : 8)
    .children(FAMILIES.map(tab))
    .child(div().flex_1())
    // In a low window there is no room for it: the Mart tells it too.
    .when(!size.isSmall || size.height >= 360, el =>
      el.child(
        div().text_center().text_size(12).font_bold().text_color(fam.ink).whitespace_nowrap().child(props.money),
      ),
    )
  ui.stops.push(...parts)
  const dark        = p.isDark ? '#3f3a49' : '#17131a'
  const shut = pressable(
    ui,
    h_flex()
      .size(size.isSmall ? 36 : 40)
      .items_center()
      .justify_center()
      .rounded_full()
      .bg(dark)
      .hover(s => s.bg('#4b4554'))
      .active(s => s.bg('#6b6476'))
      .child(icon('x', 17, '#ffffff')),
    { id: 'shut', label: 'Close', onPress: props.onShut, radius: 20, border: -6, ring: '#ffffff', isQuick: true },
  )
  const toast = props.toast && message(ui, { kind: 'loud', ...props.toast })
  ui.settle(props.question?.title ?? null)
  let asked                 = null
  if (props.question) {
    ui.stops = []
    asked = question(ui, props.question)
    ui.no = props.question.keep.onPress
  }
  const isSea = family === 'region'
  return (
    h_flex()
      .id('window')
      .role('dialog')
      .accessibility_label(FAMILIES.find(([of]) => of === family) [1])
      .key_context(Ui.context)
      .track_focus(ui.handle)
      .relative()
      .size_full()
      .overflow_hidden()
      .rounded(ROUND)
      .bg(fam.fill)
      .font_family(font())
      .text_color(p.ink)
      .text_size(size.text.body)
      .on_size_change((now, cx) => ui.resize(now.width / zoom(), now.height / zoom(), cx))
      .on_action('pokemon_next', (_e, cx) => (cx.stop_propagation(), ui.step(1, cx)))
      .on_action('pokemon_previous', (_e, cx) => (cx.stop_propagation(), ui.step(-1, cx)))
      .on_key_down((e, cx) => {
        if (ui.press(e, cx)) cx.stop_propagation()
      })
      .on_mouse_down('right', (e, cx) => {
        cx.stop_propagation()
        if (e.local_position) ui.openAsked(e.local_position.x / zoom(), e.local_position.y / zoom())
        cx.notify()
      })
      .on_mouse_down('back', (e, cx) => {
        ui.heard('back', e.click_count)
        if (props.onBack) ui.fire(props.onBack, cx)
      })
      .when(ui.drag !== null, el =>
        el.on_window_mouse_move((e, cx) =>
          ui.moveDrag(e, { x: e.local_position.x / zoom(), y: e.local_position.y / zoom() }, cx),
        ),
      )
      // Always: a tap may be over before the window is drawn again.
      .on_window_mouse_up('left', (_e, cx) => ui.drop(cx))
      .child(rail)
      .child(
        h_flex()
          .relative()
          .flex_1()
          .min_w(0)
          .h_full()
          .rounded(ROUND)
          .bg(isSea ? fam.fill : p.ground)
          .child(
            v_flex()
              .flex_1()
              .min_w(0)
              .h_full()
              .when(isSea, el => el.text_color(fam.ink))
              .children(props.children)
              // Under the list, that no card is half covered; the map has room for it.
              .when(Boolean(toast) && !isSea, el =>
                el.child(
                  div()
                    .id('toast')
                    .flex_none()
                    .px(size.pad)
                    .py(10)
                    .child(toast           ),
                ),
              ),
          )
          .child(props.side)
          .child(
            div()
              .absolute()
              .right(size.isSmall ? 8 : 14)
              .top(size.isSmall ? 8 : 14)
              .child(shut),
          ),
      )
      .when(Boolean(toast) && isSea, el =>
        el.child(
          div()
            .id('toast')
            .absolute()
            .left(size.rail + 12)
            .bottom(12)
            .w(Math.min(420, size.list - 24))
            .rounded(14)
            .shadow_lg()
            .child(toast           ),
        ),
      )
      .when(ui.menu !== null, el => el.child(menuAt(ui, ui.menu )))
      .when(asked !== null, el => el.child(asked ))
      .child(ui.ghost)
  )
}

/** The rows over a list: the header, a bar, the search, the chips. */
export function top(ui    , children           )          {
  const { isSmall } = ui.size
  return v_flex()
    .flex_none()
    .px(ui.size.pad)
    .pt(isSmall ? 10 : 16)
    .pb(isSmall ? 6 : 8)
    .gap(isSmall ? 7 : 10)
    .children(children)
}
