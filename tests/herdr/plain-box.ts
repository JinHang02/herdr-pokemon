// A PC Box with just enough to do for the tests of the shell.
import { div } from 'gpui-kit'

import type { Desk } from '../../src/game/desk'
import { button, cardFace, field, foot, header, paintOf, section, side, top } from '../../src/herdr/kit'
import type { Place, View } from '../../src/herdr/window'

export type BoxPlace = Place & { species?: string; isNaming?: boolean; name?: string }

const all = (desk: Desk) => [...desk.party, ...desk.box]
const has = (name: string, q: string) => name.toLowerCase().includes(q.toLowerCase())

export const plainBox: View<BoxPlace, 'box'> = {
  start: desk => ({ at: desk.box[0]?.id ?? desk.party[0]?.id ?? '', q: '' }),
  arrive: ({ species: _, ...s }, { at, species }) => ({ ...s, q: '', at: at ?? s.at, ...(species ? { species } : {}) }),
  list: (s, desk) => [
    {
      keys: desk.box.filter(m => has(m.name, s.q) && (!s.species || m.species === s.species)).map(m => m.id),
    },
  ],
  nameOf: (key, desk) => all(desk).find(m => m.id === key)?.name ?? null,
  question(s, desk) {
    const m = all(desk).find(m => m.id === s.at)
    if (s.ask !== 'release' || !m) return null
    return {
      title: `Release ${m.name}, Lv ${m.level}?`,
      text: "It goes back to the wild. This can't be undone.",
      keep: 'Keep',
      yes: `Release ${m.name}`,
      isBad: true,
      act: { do: 'release', id: m.id, as: `${m.species}|${m.form}`, name: m.name, place: m.place },
    }
  },
  escape: s => (s.isNaming ? { ...s, isNaming: false } : null),
  leave: ({ isNaming: _, name: __, ...s }) => s,
  menu: s => [
    { label: 'Move to party', act: { do: 'move', id: s.at, to: 'party' } },
    { label: 'Release…', isBad: true, set: { ask: 'release' } },
  ],
  fields: { q: 'Search name', name: 'New name' },
  enter: hands => hands.act({ do: 'move', id: hands.s.at, to: 'party' }),
  speech: key => key,
  cell(key, { desk, ui }, look) {
    const m = all(desk).find(m => m.id === key)
    if (!m) return div()
    const paint = paintOf(m.types, ui.p.isDark)
    const about = { corner: `Lv ${m.level}`, name: m.name }
    return cardFace(ui, { ...about, picture: { path: null, mark: 'box' }, state: 'caught', paint }, look)
  },
  draw(hands) {
    const { desk, s, ui } = hands
    const m = all(desk).find(m => m.id === s.at)
    const lead = desk.party[0]
    const press = (id: string, choice: Parameters<typeof hands.deal>[0]) => button(ui, { id, ...hands.deal(choice) })
    const children = [
      top(ui, [
        header(ui, { title: 'PC Box', back: hands.back }),
        s.isNaming
          ? field(ui, { id: 'name', field: hands.field('name'), label: 'New name' })
          : field(ui, { id: 'search', field: hands.field('q'), label: 'Search', leadsTo: 'list' }),
      ]),
      hands.list({ label: 'In your box' }),
      div()
        .flex_none()
        .px(ui.size.pad)
        .pb(12)
        .child(hands.line('You can undo a swap.', undefined, Boolean(s.aim))),
    ]
    if (!m) return { children, side: side(ui, { paint: paintOf([], ui.p.isDark), art: null, parts: [] }) }
    return {
      children,
      side: side(ui, {
        paint: paintOf(m.types, ui.p.isDark),
        art: null,
        parts: [
          () => section(ui, m.name, [`Lv ${m.level}`]),
          () => press('see', { label: 'See in Pokédex', go: { to: 'dex', at: `${m.number}` } }),
          () => press('rename', { label: 'Rename', set: { isNaming: true, name: '' } }),
          () => press('release', { label: 'Release…', set: { ask: 'release' } }),
        ],
        foot: () =>
          foot(ui, {
            ...(hands.off ? { why: hands.off } : {}),
            children: [
              m.place === 'party' || !lead
                ? press('box', { label: 'Move to box', act: { do: 'move', id: m.id, to: 'box' } })
                : press('swap', { label: `Swap with ${lead.name}`, act: { do: 'swap', out: lead.id, in: m.id } }),
            ],
          }),
      }),
    }
  },
}
