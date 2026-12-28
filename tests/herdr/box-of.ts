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
