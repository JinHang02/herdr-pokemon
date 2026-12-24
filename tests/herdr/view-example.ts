// The smallest view there can be: the names in the box. What a real one does, in few lines, and what the tests of the
// window are tried on.
import { Input, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'

import type { Place, View } from '../../src/herdr/window'

export type NamesPlace = Place & { isShiny: boolean; species?: string; isPicking?: boolean; over?: string }

const all = (desk: Parameters<View<NamesPlace>['list']>[1]) => [...desk.party, ...desk.box]

export const names: View<NamesPlace, 'box'> = {
  start: desk => ({ at: desk.box[0]?.id ?? desk.party[0]?.id ?? '', q: '', isShiny: false }),
  arrive: (s, { at, species }) => ({ ...s, q: '', isShiny: false, species, at: at ?? s.at }),
  list: (s, desk) => [
    {
      keys: desk.box
        .filter(m => m.name.toLowerCase().includes(s.q.toLowerCase()))
        .filter(m => (!s.isShiny || m.isShiny) && (!s.species || m.species === s.species))
        .map(m => m.id),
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
      act: { do: 'release', id: m.id, as: `${m.species}|${m.form}` },
    }
  },
  escape: s => (s.isPicking ? { ...s, isPicking: false } : null),
  leave: ({ over: _, ...s }) => s,
  menu: (s, desk) => [
    { label: 'Make lead', act: { do: 'move', id: s.at, to: 'party', at: 0 } },
    { label: 'Release…', isBad: true, set: { ask: 'release' }, off: desk.detail(s.at)?.off.release },
  ],
  enter: hands => hands.act({ do: 'move', id: hands.s.at, to: 'party' }),
  grid: ({ width }) => ({ columns: width < 800 ? 3 : 4, row: 60 }),
  cell: (key, { desk, s }) =>
    div()
      .id(key)
      .size_full()
      .p(6)
      .when(key === s.at, el => el.border(2))
      .child(all(desk).find(m => m.id === key)?.name ?? ''),
  draw: hands =>
    v_flex()
      .size_full()
      .child(Input.new(hands.field('q', 'Search')))
      .child(hands.list())
      .child(hands.line('You can undo a swap.')),
}
