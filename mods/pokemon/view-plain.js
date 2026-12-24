// The four windows until each has a view of its own: their names, and enough to do for the shell's tests. An example of
// what a view is made of, too.
import { div } from 'gpui-kit'

                                        
import { button, cardFace, empty, field, FAMILIES, foot, header, section, side, top } from './kit.js'
import { paintOf } from './look.js'
                                    
                                           

                                                                                      

const all = (desk      ) => [...desk.party, ...desk.box]
const has = (name        , q        ) => name.toLowerCase().includes(q.toLowerCase())
const mark = (mark        ) => ({ path: null, mark })

export const plainBox                        = {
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
  cell(key, { desk, ui }, look) {
    const m = all(desk).find(m => m.id === key)
    if (!m) return div()
    const paint = paintOf(m.types, ui.p.isDark)
    const about = { corner: `Lv ${m.level}`, name: m.name, speech: `${m.name}, level ${m.level}` }
    return cardFace(ui, { ...about, picture: mark('box'), state: 'caught', paint }, look)
  },
  draw(hands) {
    const { desk, s, ui } = hands
    const m = all(desk).find(m => m.id === s.at)
    const lead = desk.party[0]
    const press = (id        , choice                                  ) => button(ui, { id, ...hands.deal(choice) })
    const children = [
      top(ui, [
        header(ui, { title: 'PC Box', back: hands.back }),
        s.isNaming
          ? field(ui, { id: 'name', field: hands.field('name'), label: 'New name' })
          : field(ui, { id: 'search', field: hands.field('q'), label: 'Search', leadsTo: 'list' }),
      ]),
      hands.list({ label: 'In your box' }),
      div().flex_none().px(ui.size.pad).pb(12).child(hands.line('You can undo a swap.')),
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

// The other three: what there is, and a link on.
export const plain =                                      (name   )                 => {
  let known                                                     
  const entries = (desk      ) => (known?.desk === desk ? known : (known = { desk, all: read(desk) })).all
  const read = (desk      )                     =>
    name === 'dex'
      ? desk.dex().map(r => [`${r.number}`, r.name ?? `No. ${r.number}`])
      : name === 'mart'
        ? desk.shelf().map(i => [i.id, i.name])
        : desk.regions.map(r => [r.id, r.name])
  const nameOf = (key        , desk      ) => entries(desk).find(([id]) => id === key)?.[1] ?? null
  return {
    start: desk => ({ at: entries(desk)[0]?.[0] ?? '', q: '' }),
    arrive: (s, goal) => ({ ...s, q: '', at: ('at' in goal && goal.at) || s.at }),
    list: (s, desk) => [{ keys: entries(desk).flatMap(([id, name]) => (has(name, s.q) ? [id] : [])) }],
    nameOf,
    fields: { q: 'Search' },
    cell: (key, { desk, ui }, look) => {
      const label = nameOf(key, desk) ?? key
      return cardFace(ui, { corner: '', name: label, speech: label, picture: mark(name) }, look)
    },
    draw(hands) {
      const { desk, s, ui } = hands
      const on = { dex: 'mart', mart: 'region', region: 'box' }[name]                             
      const search = field(ui, { id: 'search', field: hands.field('q'), label: 'Search', leadsTo: 'list' })
      const title = FAMILIES.find(([id]) => id === name) [1]
      const isEmpty = !entries(desk).some(([, label]) => has(label, s.q))
      return {
        children: [
          top(ui, [header(ui, { title, back: hands.back }), search]),
          isEmpty ? empty(ui, { title: 'Nothing found' }) : hands.list({ label: title }),
        ],
        side: side(ui, {
          paint: paintOf([], ui.p.isDark),
          art: null,
          parts: [
            () => section(ui, nameOf(s.at, desk) ?? 'Nothing chosen', []),
            () => button(ui, { id: 'on', ...hands.deal({ label: 'Go on', go: { to: on } }) }),
          ],
        }),
      }
    },
  }
}
