import { widthOf } from '../../src/herdr/look'

type Box = { w: number; h: number }
// How wide and high an element is drawn, as Herdr lays it out, in `room` points; what is placed over it counts for nothing.
export function boxOf(el: any, room = Infinity, size = 14, lead: number | string = 1.618): Box {
  if (typeof el === 'string') {
    return { w: widthOf(el) * size, h: typeof lead === 'number' ? lead * size : parseFloat(lead) }
  }
  const { of } = el
  const get = (...names: string[]): number => names.map(name => of[name]?.[0]).find(v => typeof v === 'number') ?? 0
  const [font, line] = [of.text_size?.[0] ?? size, of.line_height?.[0] ?? lead]
  const [x, y] = [get('pl', 'px', 'p') + get('pr', 'px', 'p'), get('pt', 'py', 'p') + get('pb', 'py', 'p')]
  const gap = get('gap')
  const kids: Box[] = of.kids.filter((it: any) => !it.of?.absolute).map((it: any) => boxOf(it, room - x, font, line))
  const lines: Box[] = []
  for (const kid of kids) {
    const last = lines.at(-1)
    if (!last || !of.isRow || (of.flex_wrap && last.w + gap + kid.w > room - x)) lines.push({ ...kid })
    else Object.assign(last, { w: last.w + gap + kid.w, h: Math.max(last.h, kid.h) })
  }
  const w = Math.max(0, ...lines.map(it => it.w)) + x
  const h = lines.reduce((sum, it) => sum + it.h, 0) + gap * Math.max(0, lines.length - 1) + y
  const own = of.size?.[0]
  return { w: own ?? w, h: (own ?? of.h?.[0] ?? h) + get('mt') }
}

type Line = { text: string; size: number }
const textsOf = (el: any, size = 14): Line[] =>
  typeof el === 'string'
    ? [{ text: el, size }]
    : el.of.kids.flatMap((kid: any) => textsOf(kid, el.of.text_size?.[0] ?? size))
/** The lines a name is drawn on, one under the other; throws where they aren't the whole name. */
export function linesOf(el: any, name: string): Line[] {
  const all = textsOf(el)
  for (const at of all.keys())
    for (let to = at + 1; to <= all.length; to++) {
      const lines = all.slice(at, to)
      if (
        lines
          .map(line => line.text)
          .join(' ')
          .replace('- ', '-') === name
      )
        return lines
    }
  throw new Error(`no ${name} in ${all.map(line => line.text)}`)
}
/** By how much the widest of them is wider than `room`. */
export const overOf = (lines: Line[], room: number) =>
  Math.max(...lines.map(({ text, size }) => widthOf(text) * size)) - room

const shareOf = (el: any): boolean => Boolean(el.of?.flex_1 || el.of?.flex_auto || el.of?.min_w)
const words = (el: any): string =>
  typeof el === 'string' ? el : (el.of.accessibility_label?.[0] ?? el.of.kids.map(words).join(' '))
/**
 * What in `el` is wider than the `room` it has: its words, and by how much. What may shrink counts as its least width, and
 * a text that may wrap as its longest word. A line in Herdr is 0.88 as wide as `widthOf` says.
 */
export function cutIn(el: any, room: number): string[] {
  const cut: string[] = []
  const insets = (of: any) => {
    const [all, x] = [of.p?.[0] ?? 0, of.px?.[0]]
    return (of.pl?.[0] ?? x ?? all) + (of.pr?.[0] ?? x ?? all) + 2 * (of.border?.[0] ?? 0)
  }
  const fixed = (of: any) => [of.w?.[0], of.size?.[0]].find(it => typeof it === 'number')
  const shown = (of: any) => of.kids.filter((it: any) => !it.of?.absolute)
  const least = (el: any, size: number, isWhole: boolean, isInRow = false): number => {
    if (typeof el === 'string')
      return Math.max(...(isWhole ? [el] : el.split(' ')).map(it => widthOf(it) * size * 0.88))
    const { of } = el
    const own = fixed(of)
    if (own !== undefined) return own
    const isAll = isWhole || Boolean(of.whitespace_nowrap)
    const kids = shown(of).map((it: any) =>
      shareOf(it)
        ? Number(it.of.min_w?.[0]) || 0
        : least(it, of.text_size?.[0] ?? size, isAll || !!(of.isRow && it.of?.flex_none), Boolean(of.isRow)),
    )
    // What may not shrink in a row wraps nothing either, unless it is told how wide it may be.
    const isLine = of.isRow && (!of.flex_wrap || (isInRow && of.flex_none && !of.max_w))
    const gaps = (of.gap?.[0] ?? 0) * Math.max(0, kids.length - 1)
    return insets(of) + (isLine ? kids.reduce((sum: number, it: number) => sum + it, gaps) : Math.max(0, ...kids))
  }
  const walk = (el: any, room: number, size: number, isWhole: boolean) => {
    if (typeof el === 'string') return
    const { of } = el
    const font = of.text_size?.[0] ?? size
    const isAll = isWhole || Boolean(of.whitespace_nowrap)
    const wide = least(el, size, isWhole)
    const kids = shown(of)
    const before = cut.length
    for (const kid of kids) walk(kid, Math.min(room, fixed(of) ?? room) - insets(of), font, isAll)
    if (wide > room + 2 && cut.length === before) cut.push(`${words(el)}: ${Math.round(wide)} of ${Math.round(room)}`)
  }
  walk(el, room, 14, false)
  return cut
}
