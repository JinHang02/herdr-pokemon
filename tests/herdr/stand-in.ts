// Herdr's drawing modules for a test without a screen: elements that only keep what they were told. Import it before
// anything that draws.
import { registerHooks } from 'node:module'

import type { Desk } from '../../src/game/desk'
import { familyOf } from '../../src/game/desk-read'
import type { Hands, Name, Place, View } from '../../src/herdr/window'

const KIT = `
  const el = of => new Proxy(of, { get: (_, k) => k === 'of' ? of : k === 'then' ? undefined : (...a) => {
    if (k === 'when') return a[0] ? a[1](el(of)) : el(of)
    if (k === 'child' || k === 'children' || k === 'content') of.kids.push(...a.flat(9))
    else of[/^on_(mouse_down|window_mouse_up|action)$/.test(k) ? k + ':' + a[0] : k] = a
    return el(of)
  } })
  export const div = () => el({ kids: [] }), h_flex = () => el({ kids: [], isRow: true }), v_flex = div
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
  export const openOverlay = () => '', closeOverlay = () => {}, focused = () => null, run = () => {}, shared = () => null, setShared = () => {}`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})

const { div } = await import('gpui-kit')
const { Ui, Field } = await import('../../src/herdr/kit')
const { iconFiles } = await import('../../src/herdr/icons')
const { goodsFiles } = await import('../../src/herdr/goods')
const NAMES = new Map<unknown, Name>([
  [(await import('../../src/herdr/view-box')).box, 'box'],
  [(await import('../../src/herdr/view-dex')).dex, 'dex'],
  [(await import('../../src/herdr/view-mart')).mart, 'mart'],
  [(await import('../../src/herdr/view-party')).party, 'party'],
])
const FILES = new Set([
  ...Object.keys(iconFiles()).map(name => `mods/pokemon/icons/${name}`),
  ...Object.keys(goodsFiles(iconFiles())).map(name => `mods/pokemon/goods/${name}`),
])
const cx = {
  bind_keys() {},
  new: () => ({ set_props() {}, release() {} }),
  focus_handle: () => ({ focus() {}, is_focused: () => true, release() {} }),
  timer: { after() {} },
  notify() {},
  stop_propagation() {},
}
export const WINDOWS: [number, number][] = [
  [480, 360],
  [640, 480],
  [960, 640],
  [1180, 780],
]

/**
 * A view drawn as the shell does it: its texts, its parts to press by id, and the state after what was pressed.
 * Throws for a picture that isn't in the mod and for two parts with one id.
 */
export function drawn(
  view: View<any, any>,
  desk: Desk,
  s: Place,
  [width, height] = WINDOWS[2]!,
  off: string | null = null,
  picture: Hands<any>['picture'] = () => null,
  ui = new Ui(cx as any, width!, height!),
  back?: Hands<any>['back'],
) {
  ui.begin(NAMES.get(view) ?? 'region')
  const told: unknown[] = []
  const lines: string[] = []
  const hands: Hands<any> = {
    desk,
    s,
    ui,
    off,
    set: next => void told.push(next),
    act: act => void told.push(act),
    go: goal => void told.push(goal),
    deal: ({ label, off, isBad, ...how }) => ({
      label,
      ...(off ? { off } : {}),
      ...(isBad ? { isBad } : {}),
      onPress: () => void told.push(how),
    }),
    isLinked: false,
    unlink() {},
    family: number => familyOf(desk, number),
    back,
    list: () => div().children(view.list(s, desk).flatMap(g => g.keys.map(key => view.cell!(key, hands, {})))),
    line: rest => (lines.push(rest), div().child(rest)),
    picture,
    field: () => new Field('', () => {}),
  }
  const { children, side } = view.draw(hands)
  const texts: string[] = []
  const pictures: string[] = []
  const parts = new Map<string, any>()
  const walk = (el: any): void => {
    if (typeof el === 'string') return void texts.push(el)
    const { of } = el
    if (of.id) parts.set(of.id[0], of)
    const path = of.image ?? of.svg
    if (path) pictures.push(path)
    if (path !== undefined && !FILES.has(path)) throw new Error(`no such picture: ${path}`)
    of.kids.forEach(walk)
  }
  for (const el of [...children, side]) walk(el)
  const ids = ui.stops.map(stop => stop.id)
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (twice.length) throw new Error(`two parts are called ${twice}`)
  return {
    ui,
    whole: [...children, side],
    texts,
    pictures,
    /** What each part with an id was told. */
    parts,
    // What the fixed line says while there is no news to take its place.
    lines,
    ids,
    press(id: string) {
      ui.stops.find(stop => stop.id === id)!.press!(cx as any)
      return told.at(-1)
    },
    key(id: string, key: string) {
      ui.stops.find(stop => stop.id === id)!.onKey!(key, cx as any)
      return told.at(-1)
    },
  }
}
