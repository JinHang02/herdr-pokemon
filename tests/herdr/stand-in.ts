// Herdr's drawing modules for a test without a screen: elements that only keep what they were told. Import it before
// anything that draws.
import { registerHooks } from 'node:module'

const KIT = `
  const el = of => new Proxy(of, { get: (_, k) => k === 'of' ? of : k === 'then' ? undefined : (...a) => {
    if (k === 'when') return a[0] ? a[1](el(of)) : el(of)
    if (k === 'child' || k === 'children' || k === 'content') of.kids.push(...a.flat(9))
    else of[/^on_(mouse_down|window_mouse_up|action)$/.test(k) ? k + ':' + a[0] : k] = a
    return el(of)
  } })
  export const div = () => el({ kids: [] }), h_flex = div, v_flex = div
  export const image = path => el({ kids: [], image: path }), svg = path => el({ kids: [], svg: path })
  export class View {}
  export const Input = { new: div }, Scrollbar = { vertical: div }, Popup = { new: (_id, trigger) => div().child(trigger) }
  export const v_virtual_list = (_id, count, sizes, key, rows) => div().children(rows({ start: 0, end: count }))
  const handle = () => ({ offset: () => ({ x: 0, y: 0 }), content_size: () => ({ height: 900 }), viewport_size: () => ({ height: 300 }), scroll_to_item() {}, release() {} })
  export const ScrollHandle = { new: handle }, VirtualListScrollHandle = { new: handle }
  export const InputState = { new() {
    let text = ''
    return { on() {}, focus() {}, release() {}, value: () => text, set_value: t => void (text = t), set_selected_range() {}, replace() {} }
  } }
  const path = () => new Proxy({}, { get: () => path })
  export const PathBuilder = { stroke: path, fill: path }
  export const settings = () => ({ zoom: 1 }), theme = () => ({ background: globalThis.background ?? '#101010' })
  globalThis.window = { paint_path: div, viewport_size: () => ({ width: 1000, height: 800 }) }
  export const window = () => ({ platform: 'macos', width: 1000, height: 800, viewport: { width: 1000, height: 800 } })
  export const openOverlay = () => '', closeOverlay = () => {}, focused = () => null, run = () => {}, setShared = () => {}`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})
