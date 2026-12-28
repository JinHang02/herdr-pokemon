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
