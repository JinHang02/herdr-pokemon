// What the command box and the ball use of Herdr, as a page has it: their own files run on this, unchanged.
const px = n => (typeof n === 'number' ? `${n}px` : n)
const css =
  (...names) =>
  (el, n) => {
    for (const name of names) el.style[name] = px(n)
  }
const set = (name, value) => el => void (el.style[name] = value)
const on = (type, given) => (el, a, b) => {
  const act = b ?? a
  el.addEventListener(type, e =>
    act(given(e), { stop_propagation: () => (e.stopPropagation(), type === 'keydown' && e.preventDefault()) }),
  )
}
const NAMES = { ' ': 'space', Escape: 'escape' }
const nameOf = e => NAMES[e.key] ?? e.key.toLowerCase().replace('arrow', '')
const styled = (el, fn, state) => {
  const rule = {}
  fn(
    new Proxy(
      {},
      {
        get:
          (_t, name, s) =>
          (...args) => (STYLE[name]?.({ style: rule }, ...args), s),
      },
    ),
  )
  const name = `s${++count}`
  el.classList.add(name)
  sheet.insertRule(
    `.${name}:${state}{${Object.entries(rule)
      .map(([k, v]) => `${k.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}:${v}!important`)
      .join(';')}}`,
    0,
  )
}
let count = 0
const sheet = document.head.appendChild(document.createElement('style')).sheet
const add = (el, child) => el.append(child?.node ?? child)
const STYLE = {
  w: css('width'),
  h: css('height'),
  size: css('width', 'height'),
  min_w: css('minWidth'),
  min_h: css('minHeight'),
  max_h: css('maxHeight'),
  p: css('padding'),
  pb: css('paddingBottom'),
  px: css('paddingLeft', 'paddingRight'),
  py: css('paddingTop', 'paddingBottom'),
  gap: css('gap'),
  left: css('left'),
  top: css('top'),
  rounded: css('borderRadius'),
  text_size: css('fontSize'),
  line_height: css('lineHeight'),
  font_family: (el, f) => void (el.style.fontFamily = `${f}, Menlo, monospace`),
  w_full: set('width', '100%'),
  size_full: el => css('width', 'height')(el, '100%'),
  flex: set('display', 'flex'),
  relative: set('position', 'relative'),
  absolute: set('position', 'absolute'),
  flex_none: set('flex', 'none'),
  flex_1: set('flex', '1'),
  items_center: set('alignItems', 'center'),
  justify_center: set('justifyContent', 'center'),
  justify_end: set('justifyContent', 'flex-end'),
  cursor_pointer: set('cursor', 'pointer'),
  overflow_y_scroll: set('overflowY', 'auto'),
  truncate: el => Object.assign(el.style, { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }),
  whitespace_nowrap: set('whiteSpace', 'pre'),
  bg: (el, c) => void (el.style.background = c),
  text_color: (el, c) => void (el.style.color = c),
  border: (el, n) => void (el.style.border = `${n}px solid`),
  border_t: (el, n) => void (el.style.borderTop = `${n}px solid`),
  border_color: (el, c) => void (el.style.borderColor = c),
}
const METHODS = {
  ...STYLE,
  id: (el, id) => void (el.id = id),
  role: (el, role) => el.setAttribute('role', role.replace('list_box_option', 'option').replace('list_box', 'listbox')),
  accessibility_label: (el, text) => el.setAttribute('aria-label', text),
  aria_selected: (el, is) => el.setAttribute('aria-selected', is),
  aria_active_descendant: el => el.classList.add('active'),
  tooltip: (el, text) => void (el.title = text),
  tab_index: (el, n) => void (el.tabIndex = n),
  child: add,
  children: (el, all) => all.forEach(c => add(el, c)),
  hover: (el, fn) => styled(el, fn, 'hover'),
  focus: (el, fn) => styled(el, fn, 'focus-visible'),
  on_click: on('click', e => e),
  on_mouse_down: on('mousedown', e => e),
  on_key_down: on('keydown', e => ({ key: nameOf(e), is_held: e.repeat })),
  track_scroll: (el, handle) => void ((handle.node = el), requestAnimationFrame(() => (el.scrollTop = handle.y))),
  // The key_down handler hears Tab here.
  on_action() {},
  key_context() {},
  track_focus: el => void Object.assign(el, { tabIndex: -1 }).style.setProperty('outline', 'none'),
}
const element = (node, ...first) => {
  const el = new Proxy(
    { node },
    {
      get: (target, name) => {
        if (name in target) return target[name]
        if (name === 'when') return (is, fn) => (is ? fn(el) : el)
        if (!METHODS[name]) throw new Error(`the page has no ${String(name)}`)
        return (...args) => (METHODS[name](node, ...args), el)
      },
    },
  )
  for (const name of first) el[name]()
  return el
}
const block = (tag = 'div', direction) => {
  const node = document.createElement(tag)
  Object.assign(node.style, {
    boxSizing: 'border-box',
    whiteSpace: 'pre-wrap',
    ...(direction && { display: 'flex', flexDirection: direction }),
  })
  return element(node)
}
export const div = () => block()
export const h_flex = () => block('div', 'row')
export const v_flex = () => block('div', 'column')
export const Button = {
  new: id => {
    const b = block('button').id(id)
    Object.assign(b.node.style, { font: 'inherit', padding: 0, border: 0 })
    return b
  },
}
export const image = div
export class View {}
export const InputState = {
  new({ placeholder }) {
    const node = Object.assign(document.createElement('input'), { placeholder, spellcheck: false })
    Object.assign(node.style, { boxSizing: 'border-box', color: 'inherit', outline: 'none', font: 'inherit' })
    const heard = {}
    node.addEventListener('input', () => heard.change?.())
    node.addEventListener('keydown', e => e.key === 'Enter' && heard.submit?.())
    return {
      node,
      on: (event, fn) => (heard[event] = fn),
      focus: () => node.focus(),
      release() {},
      value: () => node.value,
      set_value: text => void (node.value = text),
      selected_range: () => ({ start: node.selectionStart, end: node.selectionEnd }),
      set_selected_range: ({ start, end }) => node.setSelectionRange(start, end),
      replace: text => (node.setRangeText(text, node.selectionStart, node.selectionEnd, 'end'), heard.change?.()),
    }
  },
}
export const Input = { new: state => element(state.node) }
export const ScrollHandle = {
  new() {
    const handle = {
      y: 0,
      offset: () => ({ y: handle.node?.scrollTop ?? 0 }),
      viewport_size: () => ({ height: handle.node?.clientHeight ?? 0 }),
      scroll_to_item(i) {
        const row = handle.node?.children[i]
        if (!row) return
        const [top, bottom] = [
          row.offsetTop - handle.node.offsetTop,
          row.offsetTop - handle.node.offsetTop + row.offsetHeight,
        ]
        const { scrollTop, clientHeight } = handle.node
        handle.y = handle.node.scrollTop =
          top < scrollTop ? top : bottom > scrollTop + clientHeight ? bottom - clientHeight : scrollTop
      },
      release() {},
    }
    return handle
  },
}

// Herdr itself: a layout with the strip in it, an agent's terminal, and one overlay, the box.
const COLOURS = {
  dark: {
    background: '#282c34',
    chrome: '#21252b',
    popover: '#2f343e',
    foreground: '#dce0e5',
    muted: '#a9afbc',
    border: '#464b57',
    input: '#464b57',
    hover: '#363c46',
    selected: '#454a56',
    accent: '#74ade8',
  },
  light: {
    background: '#fafafa',
    chrome: '#ebebec',
    popover: '#ebebec',
    foreground: '#242529',
    muted: '#58585a',
    border: '#c9c9ca',
    input: '#c9c9ca',
    hover: '#dfdfe0',
    selected: '#cacaca',
    accent: '#5c78e2',
  },
}
export const strip = { id: 'pokemon', hidden: false }
export const herdrs = { open() {}, close() {}, changed() {}, notified: [], ran: [] }
window.viewport_size = () => ({ width: innerWidth, height: innerHeight })
export const theme = () => COLOURS[document.documentElement.classList.contains('light') ? 'light' : 'dark']
export const settings = () => ({ zoom: 1, font_family: 'Menlo' })
export const focused = () => ({ pane: 'p1', terminal: 't1' })
export const notify = ({ title }) => void herdrs.notified.push(title)
export const openOverlay = ({ kind, props }) => (kind === 'dialog' && herdrs.open(props), 'none')
export const closeOverlay = id => id === 'mod-pokemon' && herdrs.close()
export function run(name) {
  herdrs.ran.push(name)
  if (name === 'pane.focus') document.getElementById('terminal').focus()
  if (name === 'mod.open') herdrs.open()
  if (name.startsWith('layout.')) ((strip.hidden = name === 'layout.hide'), herdrs.changed())
}
