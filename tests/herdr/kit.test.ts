// The look kit: every pair of colours it puts together can be read, and its keyboard, menus, drag and list work without a
// screen, on a stand-in for Herdr that keeps what elements were told.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'

import { boxOf, linesOf, overOf } from './box-of'

const KIT = `
  const el = of => new Proxy(of, { get: (_, k) => k === 'of' ? of : (...a) => {
    if (k === 'when') return a[0] ? a[1](el(of)) : el(of)
    if (k === 'child' || k === 'children' || k === 'content') of.kids.push(...a.flat(9))
    else if (/^on_(mouse_down|window_mouse_up|action)$/.test(k)) of[k + ':' + a[0]] = a[1]
    else of[k] = a
    return el(of)
  } })
  export const div = () => el({ kids: [] }), h_flex = () => el({ kids: [], isRow: true }), v_flex = div
  export const image = path => (globalThis.pictures.push(path), div()), svg = path => { if (!path.startsWith('mods/')) throw new Error(path); return div() }
  export class View {}
  export const Input = { new: div }, Scrollbar = { vertical: div }, Popup = { new: (_id, trigger) => div().child(trigger) }
  export const v_virtual_list = (_id, count, sizes, key, rows) => { sizes.map((_, i) => key(i)); return div().children(rows({ start: 0, end: Math.min(count, 9) })) }
  const handle = () => { let height = 900; return { offset: () => ({ x: 0, y: globalThis.offset ?? 0 }), content_size: () => ({ height }), viewport_size: () => ({ height: 300 }), scroll_to_item: i => void globalThis.rows.push(i), release() {} } }
  export const ScrollHandle = { new: handle }, VirtualListScrollHandle = { new: handle }
  export const InputState = { new() {
    let text = ''; const on = {}
    return { on: (e, fn) => (on[e] = fn), focus() { globalThis.real = 'field' }, release() {}, value: () => text, set_value: t => void (text = t), set_selected_range() { text = '' }, replace(t) { text += t; on.change?.({}, { notify() {} }) } }
  } }
  export const settings = () => ({ zoom: 1 }), theme = () => ({ background: '#101010' }), window = () => ({ platform: 'macos', width: 1000, height: 800, viewport: { width: 1000, height: 800 } })`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})
const rows: number[] = []
const pictures: string[] = []
Object.assign(globalThis, { rows, pictures })
const K = await import('../../src/herdr/kit')
const { cellsOf } = await import('../../src/herdr/view-box')
const { rarityBadge } = await import('../../src/herdr/tiles')
const { rarityOf } = await import('../../src/game/rarity')
const { SPECIES } = await import('../../src/game/species-data')
const { displayName, speciesName } = await import('../../src/game/save')

const TYPES =
  'fire water grass electric normal fighting flying poison ground rock bug ghost steel psychic ice dragon dark fairy'.split(
    ' ',
  )

for (const background of ['#ffffff', '#101010']) {
  const p = K.paletteFor(background)
  const name = p.isDark ? 'dark' : 'light'
  const check = (least: number, pairs: [string, string, string][]) => {
    const low = pairs
      .map(([what, a, b]) => `${what}: ${a} on ${b} ${K.contrast(a, b).toFixed(2)}`)
      .filter((_, i) => K.contrast(pairs[i]![1], pairs[i]![2]) < least)
    assert.deepEqual(low, [])
  }
  const pressed = K.mix(p.line, p.ink, 0.1)

  test(`every text can be read, ${name}`, () => {
    const keep = [p.ink, K.mix(p.ink, p.ground, 0.15), K.mix(p.ink, p.ground, 0.25)]
    check(4.5, [
      ...[p.ground, p.card, p.off, p.line, pressed].flatMap((on): [string, string, string][] => [
        ['text', p.ink, on],
        ['text pointed at', p.ink, K.pointedAt(on, p)],
      ]),
      ...[p.ground, p.card, p.off, K.pointedAt(p.ground, p), K.pointedAt(p.card, p), K.pointedAt(p.off, p)].map(
        (on): [string, string, string] => ['small text', p.muted, on],
      ),
      ...[p.off, p.line, p.card, p.ground].map((on): [string, string, string] => ['risky', p.bad.fill, on]),
      ['good', p.good, p.card],
      ['good', p.good, p.ground],
      ['good, pointed at', p.good, K.pointedAt(p.card, p)],
      ...keep.map((on): [string, string, string] => ['on ink', p.ground, on]),
      ...[...Object.values(p.family), p.bad].flatMap((f): [string, string, string][] => [
        ['button', f.ink, f.fill],
        ['button pointed at', f.ink, f.hover],
        ['button pressed', f.ink, f.press],
      ]),
      ...K.FAMILIES.map(([of]): [string, string, string] => ['rail pointed at', p.family[of].ink, K.railHover(of, p)]),
    ])
  })
  test(`every text can be read on every type's and region's colours, ${name}`, () => {
    const paints = [
      K.paintOf([], p.isDark),
      ...TYPES.flatMap(a => TYPES.map(b => K.paintOf(a === b ? [a] : [a, b], p.isDark))),
      ...['#e3350d', '#ffd75e', '#4dad5b', '#6cc5f0', '#444444', '#c0c0c0', '#8a4fff', '#ffffff', '#000000'].map(c =>
        K.paintFrom(c),
      ),
      ...Object.values(p.family).map(f => K.paintFrom(f.fill)),
    ]
    check(
      4.5,
      paints.flatMap(({ field, disc, tint, ink }): [string, string, string][] => [
        ['field', ink, field],
        ['disc', ink, disc],
        ['tint', ink, tint],
        ['tint pointed at', ink, K.pointedAt(tint, p)],
      ]),
    )
  })
  test(`every mark and ring can be seen, ${name}`, () => {
    check(3, [
      ...[p.ground, p.card, p.off].map((on): [string, string, string] => ['ring', p.ink, on]),
      ...Object.values(p.family).map((f): [string, string, string] => ['ring on the rail', f.ink, f.fill]),
      // In the dark its white end tells it from the rest of the bar.
      ['a bar, caught', p.isDark ? '#ffffff' : p.family.dex.fill, p.off],
      ['a bar, seen', p.seen, p.off],
      ['between them', '#ffffff', p.family.dex.fill],
      ['between them', '#ffffff', p.seen],
      ['a drop target', p.muted, p.ground],
      ['the edge of what is typed in', p.edge, p.card],
      ['the edge of what is typed in', p.edge, p.ground],
      ['over a drop target', p.family.box.ink, p.family.box.fill],
    ])
  })
  if (!p.isDark)
    test('a shape not seen is about 3 to 1 against what it stands on, and no darker than that takes', () => {
      const { field, disc } = K.paintOf([], false)
      const on: [string, string, string][] = [
        ['on the ground', p.silhouette, p.ground],
        ['on a card', p.silhouette, p.card],
        ['on its page', p.shade, field],
        ['on the disc of its page', p.shade, disc],
      ]
      check(3, on)
      // Pointed at, a card and a step of a chain are a little darker.
      check(2.8, [
        ['pointed at', p.silhouette, K.pointedAt(p.ground, p)],
        ['a step pointed at', p.silhouette, p.off],
      ])
      for (const [shape, ground] of [
        [p.silhouette, p.ground],
        [p.shade, field],
      ] as const)
        assert.ok(K.contrast(shape, ground) < 3.5, `${shape} on ${ground}`)
    })
  if (p.isDark)
    test('a silhouette stands out from everything it lies on in the dark, and is no text', () => {
      const { field, disc, tint } = K.paintOf([], true)
      check(
        2,
        [p.ground, p.card, p.off, field, disc, tint, p.muted].map((on): [string, string, string] => [
          'silhouette',
          p.silhouette,
          on,
        ]),
      )
    })
}

test('a picture there in a moment leaves its place empty, or its mark would only flash', () => {
  const kids = (path: string | null) => (K.pictureOf(ui, { path, mark: 'ask' }, 40) as any).of.kids.length
  assert.deepEqual([kids(''), kids(null)], [0, 1])
})

test('a name is made as small as it must be, and no smaller than allowed', () => {
  assert.equal(K.fitText('Mew', 300, 46, 18), 46)
  assert.ok(K.fitText('Crabominable', 200, 46, 18) < 46)
  assert.equal(K.fitText('W'.repeat(80), 100, 46, 18), 18)
})

test('the name of a species or form is never cut on a card, over the picture or in a row, in any window', () => {
  const names = Object.entries(SPECIES).flatMap(([id, { forms }]) =>
    ['regular', ...Object.keys(forms)].map(form => displayName(id, form)),
  )
  const low = new Map<string, string>()
  const picture = { path: null, mark: 'ask' as const }
  for (const width of [586, 616, 640, 650, 700, 777, 800, 801, 820, 891, 910, 960, 1100, 1180])
    for (const isChosen of [true, false]) {
      const ui = new K.Ui(context, width, 480)
      ui.begin('box')
      const { size, sideWidth } = ui
      const pad = size.isSmall ? 14 : 22
      const list = (size.list - 2 * size.pad + size.gap) / size.columns - size.gap
      const aside = (sideWidth - 2 * pad - 16) / 3 - 8
      for (const name of names) {
        const check = (where: string, el: any, room: number, high = Infinity) => {
          const over = overOf(linesOf(el, name), room)
          if (over > 0) low.set(`${where} ${width}`, `${name}: ${over.toFixed()} too wide`)
          const { h } = boxOf(el)
          if (h > high) low.set(`${where} ${width}`, `${name}: ${h.toFixed()} of ${high} high`)
        }
        const face = (more: object, room: number) =>
          K.cardFace(ui, { name, picture, ...more }, { isChosen, width: room })
        const frame = isChosen ? (size.isSmall ? 6 : 8) : 0
        check('list', face({ corner: 'Lv 100' }, list), list - frame, size.cardRow - size.gap)
        check('side', face({ sub: 'Lead, Lv 100' }, aside), aside - frame, size.isSmall ? 90 : 104)
        const art = K.artwork(ui, { paint: K.paintOf([], false), picture, name, isLow: true }) as any
        check('art', art, sideWidth - pad - 62, art.of.h[0])
      }
      // In a row a name goes on another line by itself, but for a word that is too wide.
      const cells = ['Lv 100', ...['item', 'female', 'shiny'].map(icon => ({ icon, says: icon })), 'Box, no. 960']
      const row = K.row(ui, { id: '', title: 'Exeggutor (Alola)', cells, speech: '' } as any) as any
      const [title, ...others] = row.of.kids
      const rest = others.reduce(
        (sum: number, it: any) => sum + boxOf(it, Infinity, size.text.body).w + row.of.gap[0],
        0,
      )
      const room = sideWidth - 2 * pad - 30 - rest
      const word = K.widthOf('Crabominable') * size.text.body
      if (word > room || title.of.kids[0].of.truncate) low.set(`row ${width}`, `${word.toFixed()} in ${room.toFixed()}`)
    }
  assert.deepEqual([...low], [])
})

test('under a name, a long line gets smaller too, so that it stays inside the frame of a small card', () => {
  const sizeOf = (sub: string, width: number) => {
    const face = K.cardFace(ui, { name: 'Mew', sub, picture: { path: null, mark: 'ask' } }, { isChosen: true, width })
    return (face as any).of.kids.at(-1).of.text_size[0]
  }
  assert.deepEqual([sizeOf('Lv 9', 73), sizeOf('Lead, Lv 100', 73), sizeOf('Lead, Lv 100', 120)], [12, 11, 12])
})

test('the lead at level 100 has air on both sides of its line in a small PC Box', () => {
  const small = new K.Ui(context, 650, 408)
  small.begin('box')
  const face = (
    K.card(small, {
      id: 'a',
      name: 'Mew',
      sub: 'Lead, Lv 100',
      picture: { path: null, mark: 'ask' },
      speech: '',
      isChosen: true,
      onPress() {},
    }) as any
  ).of.kids[0].of
  const third = (small.sideWidth - 28 - 2 * 8) / 3
  // 64 points is what the line takes in Herdr.
  assert.ok((third - 2 * face.border[0] - 64) / 2 >= 3, `${third}`)
})

test('the levels of rows are under one another, whatever signs they have and wherever they are', () => {
  for (const [width, height] of SIZES) {
    const some = new K.Ui(context, width, height)
    some.begin('box')
    // What a row ends with: the level and, but in a small window, the place.
    const ends = [
      { level: 9, at: 0, held: null, isShiny: false, gender: undefined },
      { level: 100, at: 959, held: { name: 'Lucky Egg' }, isShiny: true, gender: 'male' },
    ].map(m => {
      const el = K.row(some, {
        id: 'a',
        title: 'Mew',
        cells: cellsOf({ ...m, place: 'box' } as any),
        speech: '',
      }) as any
      return el.of.kids.slice(some.size.isSmall ? -1 : -2).map(({ of }: any) => ({
        text: of.kids[0],
        least: of.min_w?.[0],
        size: of.text_size?.[0] ?? some.size.text.body,
      }))
    })
    const texts = ends.map(end => end.map((it: any) => it.text))
    assert.deepEqual(
      texts,
      some.size.isSmall
        ? [['Lv 9'], ['Lv 100']]
        : [
            ['Lv 9', 'Box, no.\u00a01'],
            ['Lv 100', 'Box, no.\u00a0960'],
          ],
    )
    assert.deepEqual(
      ends[0].map((it: any) => it.least),
      ends[1].map((it: any) => it.least),
    )
    // A line in Herdr is 0.88 as wide as `widthOf` says.
    for (const { text, least, size } of ends[1])
      assert.ok(least >= K.widthOf(text) * size * 0.88, `${width}: ${text} is wider than ${least}`)
  }
})

test('a name that is cut is in the middle too, and the signs beside the picture on every card', () => {
  for (const [width, height] of SIZES) {
    const small = new K.Ui(context, width, height)
    small.begin('box')
    const side = (small.sideWidth - (small.size.isSmall ? 28 : 44) - 16) / 3
    const list = (small.size.list - 2 * small.size.pad + small.size.gap) / small.size.columns - small.size.gap
    for (const [room, more] of [
      [side, { sub: 'Lv 9' }],
      [list, { corner: 'Lv 9' }],
    ] as const) {
      const props = {
        name: 'W'.repeat(12),
        picture: { path: null, mark: 'ask' as const },
        marks: ['item', 'shiny', 'female'].map(icon => ({ icon, says: icon })),
      }
      // The picture first: what is drawn after it, its level and its signs, it never hides.
      const [picture, , signs, name] = (
        K.cardFace(small, { ...props, ...more, speech: '' } as any, { width: room }) as any
      ).of.kids
      assert.ok(name.of.text_center)
      // A picture is empty round its edge.
      const over = room / 2 + boxOf(picture).w / 2 - (room - signs.of.right[0] - boxOf(signs).w)
      assert.ok(over <= boxOf(picture).w / 8, `${width} ${JSON.stringify(more)}: ${over} over the picture`)
      // The frame of the chosen one is drawn over them.
      const chosen = K.cardFace(small, { ...props, ...more, speech: '' } as any, { width: room, isChosen: true }) as any
      assert.ok(
        chosen.of.kids[2].of.right[0] >= 0,
        `${width}: a sign ${-chosen.of.kids[2].of.right[0]} under the frame`,
      )
    }
  }
})

const SIZES = [
  [616, 376],
  [650, 408],
  [640, 480],
  [960, 640],
  [1180, 780],
] as const
const artOf = (ui: InstanceType<typeof K.Ui>, props: Partial<Parameters<typeof K.artwork>[1]> & { name: string }) =>
  K.artwork(ui, { paint: K.paintOf([], false), picture: { path: null, mark: 'ask' }, ...props }) as any

test('every word over the picture of every species fits its panel, at every size', () => {
  const seen = [
    { value: '999', label: 'Seen' },
    { value: '999', label: 'Caught' },
    { value: '99', label: 'Shiny' },
  ]
  const inBox = [
    { value: 'Lv 100', label: 'Box, no. 960' },
    { value: '', label: 'Female', icon: 'female' as const },
  ]
  const low: string[] = []
  for (const [width, height] of SIZES)
    for (const [i, [id, { types }]] of Object.entries(SPECIES).entries()) {
      const kinds = {
        dex: {
          over: `No. ${i + 1}`,
          name: speciesName(id),
          badge: rarityBadge(new K.Ui(context, width, height), rarityOf(id)!),
          facts: seen,
          isLow: true,
        },
        box: {
          over: `${speciesName(id)}, No. ${i + 1}`,
          onOver() {},
          name: i % 2 ? 'W'.repeat(12) : 'Alcremie (Rainbow Swirl Strawberry)',
          facts: inBox,
          isLow: true,
        },
      }
      for (const [family, props] of Object.entries(kinds)) {
        const ui = new K.Ui(context, width, height)
        ui.begin(family as 'dex' | 'box')
        const panel = artOf(ui, { ...props, types: types as any })
        const words = panel.of.kids.at(-1)
        const pad = words.of.px[0]
        const { h } = boxOf(words, ui.sideWidth)
        const rows = words.of.kids.map((it: any) => boxOf(it, ui.sideWidth - 2 * pad).w)
        // The first line is beside the close button, and what is under it has the panel's width.
        const [first, ...others] = rows
        const shut = ui.size.isSmall ? 8 + 36 : 14 + 40
        // A margin at the foot may be used, but 4 points of it.
        if (h - words.of.pb[0] + 4 > panel.of.h[0]) low.push(`${width} ${family} ${id}: ${h} of ${panel.of.h[0]} high`)
        if (first > ui.sideWidth - pad - shut - 4) low.push(`${width} ${family} ${id}: the first line is ${first} wide`)
        if (Math.max(...others) > ui.sideWidth - 2 * pad) low.push(`${width} ${family} ${id}: ${others} wide`)
      }
    }
  assert.deepEqual([low.length, low.slice(0, 8)], [0, []])
})
test('nothing to be read lies on the picture, for every species, form and nickname, at every size', () => {
  const low: string[] = []
  const least = new Map<string, number>()
  const names = Object.entries(SPECIES).flatMap(([id, { forms, types }], i) =>
    ['regular', ...Object.keys(forms)].map(form => ({ id, no: i + 1, types, name: displayName(id, form) })),
  )
  const kinds = (it: (typeof names)[number]) => ({
    dex: {
      over: `No. ${it.no}`,
      name: it.name,
      facts: [
        { value: '9999', label: 'Seen' },
        { value: '9999', label: 'Caught' },
        { value: '99', label: 'Shiny' },
      ],
      isLow: true,
    },
    ...Object.fromEntries(
      ['Lead', 'Party, no. 3', 'Box, no. 960'].map(label => [
        label,
        {
          over: `${speciesName(it.id)}, No. ${it.no}`,
          onOver() {},
          name: label === 'Lead' ? 'W'.repeat(12) : it.name,
          facts: [
            { value: 'Lv 100', label },
            { value: '', label: 'Female', icon: 'female' as const },
            { value: '', label: 'Shiny', icon: 'shiny' as const },
          ],
          isLow: true,
        },
      ]),
    ),
  })
  for (const [width, height] of SIZES)
    for (const it of names)
      for (const [kind, props] of Object.entries(kinds(it))) {
        const ui = new K.Ui(context, width, height)
        ui.begin(kind === 'dex' ? 'dex' : 'box')
        const { of } = artOf(ui, { ...props, types: it.types as any })
        const [panel, [, place, words]] = [of.h[0], of.kids]
        const side = boxOf(place).w
        const [left, top] = [ui.sideWidth - place.of.right[0] - side, panel - place.of.bottom[0] - side]
        const [over, name, ...others] = words.of.kids
        const rows = [
          { what: 'over', el: over, under: words.of.pt[0] + boxOf(over).h },
          { what: 'name', el: name, under: words.of.pt[0] + boxOf(over).h + boxOf(name).h },
          { what: 'facts', el: others.at(-1), under: panel },
        ]
        for (const { what, el, under } of rows)
          if (words.of.px[0] + boxOf(el).w > left && under > top) low.push(`${width} ${kind} ${it.name}: ${what}`)
        least.set(`${width} ${kind}`, Math.min(least.get(`${width} ${kind}`) ?? 999, side / panel))
      }
  assert.deepEqual([low.length, low.slice(0, 8)], [0, []])
  // And it is still a picture.
  assert.deepEqual(
    [...least].filter(([, share]) => share < 0.5),
    [],
  )
})
test('in a small window a picture ends under the close button', () => {
  for (const [width, height] of SIZES.slice(0, 3))
    for (const family of ['dex', 'box'] as const) {
      const ui = new K.Ui(context, width, height)
      ui.begin(family)
      const { of } = artOf(ui, { name: 'Pikachu', isLow: family === 'box' })
      const place = of.kids[1]
      const top = of.h[0] - place.of.bottom[0] - boxOf(place).w
      assert.ok(top >= 8 + 36, `${width}x${height} ${family}: ${top}`)
    }
})
test('in a low window as much of the side is left to scroll as three of its rows and their heading take', () => {
  const ui = new K.Ui(context, 650, 408)
  ui.begin('dex')
  assert.ok(408 - artOf(ui, { name: 'Eevee' }).of.h[0] - 66 >= 36 + 3 * 50 + 12)
})
test('a bar is full when everything is, and only then', () => {
  for (const background of ['#ffffff', '#101010']) {
    const ui = new K.Ui(context, 960, 640)
    ui.begin('dex')
    ui.p = K.paletteFor(background)
    const ends = (seen: number, caught: number) =>
      (K.bar(ui, { total: 905, seen, caught, speech: '' }) as any).of.kids.map(({ of }: any) => [
        of.w[0],
        Boolean(of.border_r),
      ])
    assert.deepEqual(ends(905, 905), [
      ['100%', false],
      ['100%', false],
    ])
    assert.deepEqual(ends(905, 904), [
      ['100%', false],
      ['98%', true],
    ])
    assert.deepEqual(ends(904, 904), [
      ['98%', false],
      ['98%', ui.p.isDark],
    ])
    assert.deepEqual(ends(181, 0), [['20%', false]])
  }
})

const groups = [
  { title: 'Kanto', items: ['a', 'b', 'c', 'd', 'e'] },
  { title: 'Johto', items: [] },
  { title: 'Hoenn', items: ['f', 'g'] },
]
test('a list is laid out, pointed at and gone through by keys, over the ends of its groups', () => {
  const lines = K.linesOf(groups, 3, 100)
  assert.deepEqual(
    lines.map(line => ('items' in line ? [line.from, line.items.join('')] : line.title)),
    ['Kanto', [0, 'abc'], [3, 'de'], 'Hoenn', [5, 'fg']],
  )
  const at = (x: number, y: number) => K.entryAt(lines, x, y, 50)
  assert.deepEqual(
    [at(10, 10), at(10, 40), at(149, 135), at(60, 137), at(120, 140), at(1, 300), at(1, 900)],
    [null, 'a', 'c', 'e', null, 'f', null],
  )
  assert.deepEqual([at(-1, 40), at(151, 40)], [null, null])
  const by = (from: number, key: string) => K.entryBy(lines, from, key, 2)
  assert.deepEqual(
    [by(0, 'left'), by(2, 'right'), by(2, 'down'), by(4, 'down'), by(6, 'up'), by(6, 'down')],
    [0, 3, 4, 6, 4, 6],
  )
  assert.deepEqual([by(0, 'end'), by(6, 'home'), by(0, 'pagedown'), by(6, 'pageup'), by(0, 'x')], [6, 0, 5, 1, null])
  assert.equal(K.entryBy([], 0, 'down', 2), null)
})

// A window of a list, some buttons and a question.
let clock = 10_000
let said: string[] = []
const cx = { notify() {}, stop_propagation() {} } as any
const later: ((c: unknown) => void)[] = []
const context = {
  timer: { after: (_ms: number, act: (c: unknown) => void) => void later.push(act) },
  bind_keys() {},
  new: () => ({ set_props() {}, release() {} }),
  focus_handle: () => ({
    focus: () => void Object.assign(globalThis, { real: 'window' }),
    is_focused: () => (globalThis as any).real === 'window',
    release() {},
  }),
} as any
let ui: InstanceType<typeof K.Ui>
let shelf: InstanceType<typeof K.Shelf>
let search: InstanceType<typeof K.Field>
let state: { chosen: string; page: 'box' | 'region'; asks: boolean | string; off?: string; quantity: number }
let root: any
const hidden = new Set<string>()
const say = (text: string) => () => void said.push(text)
const draw = () => {
  ui.begin(state.page)
  const paint = K.paintOf(['fire'], false)
  root = K.frame(ui, {
    money: '1',
    onGo: to => void said.push(`go ${to}`),
    onShut: say('shut'),
    onBack: say('back'),
    onUndo: say('undo'),
    drag: {
      picture: () => 'mods/x.png',
      canDrop: (from, to) => from.zone !== to.zone && !hidden.has(to.key),
      onDrop: (from, to) => void said.push(`${from.key} on ${to.key}`),
    },
    question: state.asks
      ? {
          title: state.asks === true ? 'Sure?' : state.asks,
          text: '',
          keep: { label: 'Keep', onPress: () => void (state.asks = false) },
          yes: { label: 'Release', isDanger: true, onPress: say('released') },
        }
      : undefined,
    children: [
      K.select(ui, {
        id: 'sort',
        label: 'Sort',
        value: 'b',
        options: ['a', 'b', 'c'].map(v => ({ value: v, label: v })),
        onPick: v => void said.push(`sort ${v}`),
      }),
      ...(hidden.has('search') ? [] : [K.field(ui, { id: 'search', field: search, label: 'Search', leadsTo: 'list' })]),
      K.chips(ui, {
        id: 'filter',
        label: 'Show',
        chips: ['x', 'y', 'z'].map(id => ({ id, label: id, isOn: id === 'y', onPress: say(id) })),
      }),
      K.list(ui, {
        id: 'list',
        label: 'All',
        shelf,
        groups,
        columns: 3,
        keyOf: key => key,
        speechOf: key => key,
        chosen: state.chosen,
        zone: 'boxed',
        onChoose: key => void (state.chosen = key),
        onOpen: key => void said.push(`open ${key}`),
        menu: key => [
          { label: 'One', off: 'no', onPress: say('one') },
          { label: 'Two', onPress: say(`two ${key}`) },
        ],
        face: (key, look) =>
          K.cardFace(ui, { name: key, picture: { path: null, mark: 'ask' }, state: 'caught', paint }, look),
      }),
    ],
    side: K.side(ui, {
      paint,
      art: K.artwork(ui, { paint, name: 'Mew', picture: { path: 'mods/a.png', mark: 'ask' } }),
      parts: [
        () =>
          K.card(ui, {
            id: 'p0',
            zone: 'party',
            name: 'P',
            speech: 'P',
            picture: { path: 'mods/a.png', mark: 'ask' },
            onPress: say('p0'),
          }),
        [
          () =>
            K.row(ui, {
              id: 'mine',
              title: 'Mew',
              cells: ['Lv 3', { icon: 'male', says: 'Male' }],
              speech: 'Mew',
              onPress: say('mine'),
            }),
        ],
        false,
      ],
      foot: () =>
        K.foot(ui, {
          why: 'why',
          children: [
            K.stepper(ui, {
              id: 'q',
              label: 'How many',
              value: state.quantity,
              most: 2,
              onStep: by => void (state.quantity += by),
            }),
            K.button(ui, { id: 'buy', kind: 'main', label: 'Buy', off: state.off, onPress: say('buy') }),
          ],
        }),
    }),
  })
  for (const act of later.splice(0)) act(cx)
}
const key = (key: string, more = {}) => {
  const isOurs = ui.press(
    {
      key,
      keystroke: key,
      is_held: false,
      modifiers: {},
      ...(key.length === 1 ? { key_char: key } : {}),
      ...more,
    } as any,
    cx,
  )
  draw()
  return isOurs
}
const tab = (by: 1 | -1 = 1) => (ui.step(by, cx), draw(), ui.at)
const find = (el: any, id: string): any => {
  const of = el?.of
  if (!of?.kids) return null
  if (of.id?.[0] === id) return of
  for (const kid of of.kids) {
    const found = find(kid, id)
    if (found) return found
  }
  return null
}
beforeEach(t => {
  ;(t as unknown as import('node:test').TestContext).mock.method(Date, 'now', () => clock)
  clock += 10_000
  said = []
  hidden.clear()
  rows.length = 0
  state = { chosen: 'b', page: 'box', asks: false, quantity: 1 }
  ui = new K.Ui(context, 960, 640)
  shelf = new K.Shelf()
  search = new K.Field('Search', () => {})
  draw()
})

test('Tab goes round the window, a group at a time, and comes to what is on', () => {
  ui.at = 'shut'
  const round = ['tab-box', 'sort', 'search', 'filter-y', 'list', 'side', 'p0', 'mine', 'q-more', 'buy', 'shut']
  assert.deepEqual(
    round.map(() => tab()),
    round,
  )
  assert.equal(tab(), 'tab-box')
  assert.equal(tab(-1), 'shut')
  assert.equal(tab(-1), 'buy')
  ui.go('filter-y', cx)
  key('left')
  assert.equal(ui.at, 'filter-x')
  key('left')
  assert.equal(ui.at, 'filter-x')
  assert.equal(tab(), 'list')
})
test('what the keyboard comes to in the side is scrolled into view, and what is pressed stays put', () => {
  find(root, 'mine')['on_mouse_down:left']({ position: { x: 5, y: 5 } }, cx)
  assert.deepEqual([ui.at, rows], ['mine', []])
  ui.go('p0', cx)
  tab()
  assert.equal(rows.at(-1), 1)
})
test('the list is gone through, opened and searched by keys', () => {
  ui.go('list', cx)
  for (const k of ['right', 'down', 'enter']) key(k)
  assert.deepEqual([state.chosen, said], ['e', ['open e']])
  key('q')
  assert.deepEqual([ui.at, search.text], ['search', 'q'])
  key('down')
  assert.equal(ui.at, 'list')
  key('escape')
  assert.equal(said.at(-1), 'shut')
})
test('Escape asks the window what else is open before it shuts it', () => {
  let layers = 1
  ui.keys.onEscape = () => layers-- > 0
  ui.escape(cx)
  assert.deepEqual(said, [])
  ui.escape(cx)
  assert.deepEqual(said, ['shut'])
})
test('an empty place can not be chosen, and the arrow keys pass over it', () => {
  const chosen: string[] = []
  let at = 'a'
  const items = ['a', '', 'c', '', 'e', 'f', '']
  const show = () => {
    ui.begin('box')
    K.list(ui, {
      id: 'list',
      label: '',
      shelf,
      groups: [{ items }],
      columns: 3,
      keyOf: k => k,
      speechOf: k => k,
      chosen: at,
      onChoose: k => void chosen.push((at = k)),
      face: k => (assert.ok(k), K.itemFace(ui, { title: k, speech: k })),
    })
    // As the frame does at its end.
    ui.settle(null)
    ui.go('list', cx)
  }
  // Drawn as an empty place, not as nothing: that would look like a picture that didn't load.
  let holes = 0
  const walk = (el: any): void => {
    if (!el?.of) return
    if (el.of.id?.[0].startsWith('list- ')) (holes++, assert.ok(el.of.border_dashed && el.of.h_full))
    el.of.kids.forEach(walk)
  }
  ui.begin('box')
  walk(
    K.list(ui, {
      id: 'list',
      label: '',
      shelf,
      groups: [{ items }],
      columns: 3,
      keyOf: k => k,
      speechOf: k => k,
      chosen: at,
      onChoose() {},
      face: k => K.itemFace(ui, { title: k, speech: k }),
    }),
  )
  assert.equal(holes, 3)
  const go = (k: string) => (show(), ui.press({ key: k, keystroke: k, modifiers: {} } as any, cx), at)
  assert.deepEqual([go('right'), go('left'), go('down'), go('end'), go('home')], ['c', 'a', 'e', 'f', 'a'])
  // Its own place went empty: on from there.
  at = ''
  assert.equal(go('right'), 'c')
  at = ''
  assert.equal(go('left'), 'a')
})
test('the ring round what is chosen is whole in the last row in view, in every window', () => {
  const { size } = ui
  for (const [width, height] of [
    [650, 408],
    [1180, 797],
  ] as const) {
    ui.size = K.sizesFor(width, height)
    ui.begin('dex')
    const drawn = K.list(ui, {
      id: 'list',
      label: '',
      shelf,
      groups: [{ items: ['a'] }],
      keyOf: k => k,
      speechOf: k => k,
      chosen: 'a',
      onChoose: () => {},
      face: k => K.itemFace(ui, { title: k, speech: k }, { isChosen: true, isFocused: true }),
    }) as any
    const rows = drawn.of.kids[0].of
    const [row] = rows.kids
    const card = row.of.kids[0].of.kids[0].of
    const ring = card.kids.find((kid: any) => kid.of?.inset)
    const reach = -ring.of.inset[0] - (card.border?.[0] ?? 0)
    assert.ok(row.of.pt[0] >= reach, `${width}: over it`)
    assert.ok(row.of.pb[0] + (rows.pb?.[0] ?? 0) >= reach, `${width}: under it`)
  }
  ui.size = size
})
test('the name of a region stands nearer to its own cards than to those above it, in every window', () => {
  const { size } = ui
  for (const [width, height] of [
    [650, 408],
    [1180, 797],
  ] as const) {
    ui.size = K.sizesFor(width, height)
    ui.begin('dex')
    const drawn = K.list(ui, {
      id: 'list',
      label: '',
      shelf,
      groups: [{ items: ['a'] }, { title: 'Johto', items: ['b'] }],
      keyOf: k => k,
      speechOf: k => k,
      chosen: 'a',
      onChoose: () => {},
      face: k => K.itemFace(ui, { title: k, speech: k }),
    }) as any
    const [above, { of: title }, own] = drawn.of.kids[0].of.kids
    const words = boxOf(title.kids[0], Infinity, title.text_size[0]).h
    const over = above.of.pb[0] + title.h[0] - title.pb[0] - words
    const under = title.pb[0] + own.of.pt[0]
    assert.ok(under < over, `${width}: ${under} under it, ${over} over it`)
  }
  ui.size = size
})
test('a drop-down takes the arrows and Enter, and Escape closes it alone', () => {
  ui.go('sort', cx)
  key('enter')
  assert.deepEqual([ui.open, ui.row], ['sort', 1])
  key('escape')
  assert.deepEqual([ui.open, said], ['', []])
  for (const k of ['down', 'down', 'enter']) key(k)
  assert.deepEqual([ui.open, said], ['', ['sort c']])
})
test('a press and its echo act once, a stepper as often as it is pressed, and what is off never', () => {
  ui.go('buy', cx)
  key('enter')
  clock += 200
  key('enter')
  assert.deepEqual(said, ['buy'])
  clock += 600
  key('enter', { is_held: true })
  state.off = 'No money'
  draw()
  key('enter')
  assert.deepEqual(said, ['buy'])
  ui.go('q-more', cx)
  key('space')
  assert.equal(state.quantity, 2)
  key('space')
  assert.equal(state.quantity, 2)
  key('left')
  key('space')
  assert.equal(state.quantity, 1)
  // Up and down count, also held, and no further than there is.
  for (let n = 0; n < 5; n++) key('up', { is_held: n > 0 })
  assert.equal(state.quantity, 2)
  key('home')
  assert.equal(state.quantity, 1)
  key('end')
  assert.equal(state.quantity, 2)
  for (let n = 0; n < 5; n++) key('down', { is_held: n > 0 })
  assert.equal(state.quantity, 1)
})
test('with the clock set back an hour, a button pressed before works again at once', () => {
  ui.at = 'buy'
  key('enter')
  clock -= 3_600_000
  key('enter')
  assert.deepEqual(said, ['buy', 'buy'])
})

test('a question has the keyboard, on No, and gives it back', () => {
  ui.go('mine', cx)
  state.asks = true
  draw()
  assert.equal(ui.at, 'keep')
  // Drawn with its ring at once, not at the next drawing.
  assert.ok(find(root, 'keep').aria_active_descendant)
  assert.deepEqual([tab(), tab()], ['yes', 'keep'])
  key('z', { keystroke: 'cmd-z', modifiers: { platform: true } })
  key('backspace')
  key('q')
  assert.deepEqual([said, search.text], [[], ''])
  key('escape')
  assert.deepEqual([state.asks, ui.at, said], [false, 'mine', []])
})
test('the words of a question scroll in a small window, by the arrows too, and its buttons stay', () => {
  state.asks = 'Release Fletchinder, Lv 100?'
  draw()
  const card = find(root, 'question')
  const words = find(root, 'words')
  assert.ok(card.max_h_full && words.overflow_y_scroll && words.min_h)
  for (const id of ['keep', 'yes']) assert.ok(find(root, id) && !find({ of: words }, id), `${id} is not among them`)
  rows.length = 0
  const { at } = ui
  for (const by of ['down', 'up']) assert.ok(key(by))
  assert.deepEqual([rows, ui.at, state.asks], [[1, 0], at, 'Release Fletchinder, Lv 100?'])
})
test('Cmd+Z undoes and Backspace goes back, but not in a field', () => {
  key('z', { keystroke: 'cmd-z', modifiers: { platform: true } })
  clock += 1000
  key('backspace')
  assert.deepEqual(said, ['undo', 'back'])
  ui.go('search', cx)
  clock += 1000
  assert.equal(key('backspace'), false)
  assert.equal(key('z', { keystroke: 'cmd-z', modifiers: { platform: true } }), false)
  assert.deepEqual(said, ['undo', 'back'])
})
test('a card dragged onto another zone is dropped there, and a click drags nothing', () => {
  const move = (x: number) => ui.moveDrag({ position: { x, y: 0 }, pressed_button: 'left' } as any, { x, y: 0 }, cx)
  ui.grab({ zone: 'boxed', key: 'a' }, { x: 0, y: 0 })
  move(3)
  ui.hover('party', 'p0', cx)
  ui.drop(cx)
  assert.deepEqual([said, ui.drag], [[], null])
  ui.grab({ zone: 'boxed', key: 'a' }, { x: 0, y: 0 })
  move(30)
  assert.deepEqual(
    [ui.dragOf('boxed', 'a'), ui.dragOf('boxed', 'b'), ui.dragOf('party', 'p0')],
    ['lifted', '', 'target'],
  )
  ui.hover('boxed', 'b', cx)
  ui.hover('party', 'p0', cx)
  // The place left tells after the one come to.
  ui.hover('boxed', null, cx)
  assert.equal(ui.dragOf('party', 'p0'), 'over')
  draw()
  ui.drop(cx)
  assert.deepEqual(said, ['a on p0'])
  ui.grab({ zone: 'boxed', key: 'a' }, { x: 0, y: 0 })
  move(30)
  ui.hover('party', 'p0', cx)
  key('escape')
  ui.drop(cx)
  assert.deepEqual(said, ['a on p0'])
})
test('a press on a card of the party gives it the keyboard and may start a drag', () => {
  find(root, 'p0')['on_mouse_down:left']({ position: { x: 5, y: 5 } }, cx)
  assert.deepEqual([ui.at, ui.drag?.from], ['p0', { zone: 'party', key: 'p0' }])
})
test('the pointer chooses, opens with a double click, and asks for a menu', () => {
  // The second column, in the first row under a title.
  const at = {
    local_position: { x: ui.size.pad + (ui.size.list - 2 * ui.size.pad) * 0.5, y: 60 },
    position: { x: 0, y: 0 },
  }
  const down = (button: string, count = 1) => {
    find(root, 'list-box')[`on_mouse_down:${button}`]({ ...at, click_count: count }, cx)
    if (button === 'right') find(root, 'window')['on_mouse_down:right'](at, cx)
    draw()
  }
  state.chosen = 'g'
  draw()
  down('left')
  assert.equal(state.chosen, 'b')
  assert.equal(ui.drag?.from.key, 'b')
  ui.drop(cx)
  down('left', 2)
  down('left', 2)
  assert.deepEqual(said, ['open b'])
  down('right')
  assert.equal(ui.menu?.items.length, 2)
  key('enter')
  assert.ok(ui.menu)
  key('down')
  clock += 1000
  key('enter')
  assert.deepEqual([said.at(-1), ui.menu], ['two b', null])
  assert.ok(find(root, 'mine'))
})
test('an entry asked for before the list was drawn is brought into view when it is', () => {
  const late = new K.Shelf()
  late.show('g')
  rows.length = 0
  K.list(ui, {
    id: 'late',
    label: '',
    shelf: late,
    groups,
    columns: 3,
    keyOf: k => k,
    speechOf: k => k,
    chosen: 'g',
    onChoose() {},
    face: k => K.itemFace(ui, { title: k, speech: k }),
  })
  assert.deepEqual([rows, late.asked], [[4], null])
})

// Where Herdr sends the keys: to a line that is typed in, or to the window.
const real = () => (globalThis as unknown as { real: string }).real
const rightPress = (x: number, y: number) => {
  const at = { local_position: { x, y }, position: { x, y }, click_count: 1 }
  find(root, 'list-box')['on_mouse_down:right'](at, cx)
  find(root, 'window')['on_mouse_down:right'](at, cx)
  draw()
}
test('a question asked while a line is typed in takes the keys, and gives them back', () => {
  ui.go('search', cx)
  draw()
  assert.equal(real(), 'field')
  state.asks = true
  draw()
  assert.deepEqual([ui.at, real()], ['keep', 'window'])
  clock += 1000
  key('enter')
  assert.deepEqual([state.asks, ui.at, real()], [false, 'search', 'field'])
})
test('a menu opened while a line is typed in takes the keys', () => {
  ui.go('search', cx)
  draw()
  rightPress(ui.size.pad + 5, 60)
  assert.deepEqual([ui.menu?.items.length, ui.at, real()], [2, 'list', 'window'])
})
test('when the part with the keyboard goes, the list has it', () => {
  ui.go('search', cx)
  draw()
  hidden.add('search')
  draw()
  assert.deepEqual([ui.at, real()], ['list', 'window'])
  key('right')
  assert.equal(state.chosen, 'c')
})
test('a click on an open drop-down closes it, and the next one opens it', () => {
  const click = (at: { x: number; y: number }) => {
    find(root, 'sort-sheet')?.on_mouse_down_out[0]({ position: at }, cx)
    draw()
    find(root, 'sort')['on_mouse_down:left']({ position: at }, cx)
    draw()
    find(root, 'sort').on_click[0]({ click_count: 1 }, cx)
    draw()
    return ui.open
  }
  assert.deepEqual([click({ x: 5, y: 5 }), click({ x: 5, y: 5 }), click({ x: 5, y: 5 })], ['sort', '', 'sort'])
  // Closed by a press elsewhere, it opens at the first click.
  find(root, 'sort-sheet').on_mouse_down_out[0]({ position: { x: 300, y: 300 } }, cx)
  draw()
  assert.equal(click({ x: 5, y: 5 }), 'sort')
})
test('a menu is inside the window, whatever its reasons are', () => {
  for (const [x, y] of [
    [5, 5],
    [955, 635],
    [955, 5],
    [5, 635],
  ] as const) {
    rightPress(100, 60)
    Object.assign(ui.menu!, { x, y })
    draw()
    const { left, top, bottom } = find(root, 'menu-place')
    const list = find(root, 'menu-sheet')
    const [width, height] = [list.w[0], list.max_h[0]]
    assert.ok(left[0] >= 0 && left[0] + width <= 960, `${x}: ${left[0]} + ${width}`)
    assert.ok((top ?? bottom)[0] >= 0 && (top ?? bottom)[0] + height <= 640, `${y}: ${top ?? bottom} + ${height}`)
    ui.shutMenus()
    draw()
  }
})

test('Down and Up on the side bring the next part that is out of sight', () => {
  const at = (offset: number) => Object.assign(globalThis, { offset })
  // Two parts of 100 and 400, each with the 6 for a ring that lie over the next, of which 300 are seen.
  for (const [i, height] of [106, 406].entries()) find(root, `side-${i}`).on_size_change[0]({ width: 0, height }, cx)
  ui.go('side', cx)
  rows.length = 0
  try {
    key('down')
    at(76)
    key('down')
    at(100)
    key('up')
    key('home')
    key('end')
    assert.deepEqual(rows, [1, 1, 0, 0, 1])
  } finally {
    at(0)
  }
})
test('the picture stays over what scrolls, so that nothing passes under the close button', () => {
  ui.begin('dex')
  const art = K.artwork(ui, { paint: K.paintOf([], false), name: 'Eevee', picture: { path: null, mark: 'ask' } })
  const drawn = K.side(ui, { paint: K.paintOf([], false), art, parts: [() => K.section(ui, 'Evolution', [])] })
  const isIn = (el: any): boolean => el === art || Boolean((el?.of?.kids ?? el?.kids)?.some(isIn))
  assert.equal(isIn(drawn), true)
  assert.equal(isIn(find(drawn, 'side-scroll')), false)
  // And its sheet keeps its round top: what scrolls has no ground of its own.
  assert.ok(find(drawn, 'side-scroll').rounded_t)
  assert.equal(find(drawn, 'side-0').bg, undefined)
})

test('that there is more below is seen before it was scrolled: in the side, the list, a drop-down and a menu', () => {
  const bars = ({ of }: any): number =>
    Number(of?.mode?.[0] === 'always') + (of?.kids ?? []).reduce((sum: number, kid: any) => sum + bars(kid ?? {}), 0)
  assert.equal(bars(root), 2)
  ui.open = 'sort'
  draw()
  assert.equal(bars(root), 3)
  rightPress(100, 60)
  assert.equal(ui.open, '')
  assert.equal(bars(root), 3)
})
test('a menu with all it has in sight tells of no more: what scrolls has no room above or below, which Herdr counts twice', () => {
  rightPress(100, 60)
  ui.open = 'sort'
  draw()
  for (const id of ['side-scroll', 'menu-list', 'sort-list']) {
    const of = find(root, id)
    assert.ok(of.overflow_y_scroll)
    assert.deepEqual([of.p, of.py, of.pt, of.pb], [undefined, undefined, undefined, undefined], id)
  }
  ui.shutMenus()
  draw()
})
test('a second question straight after the first starts on No again', () => {
  ui.go('mine', cx)
  state.asks = true
  draw()
  assert.equal(tab(), 'yes')
  state.asks = 'And this one?'
  draw()
  assert.equal(ui.at, 'keep')
  state.asks = false
  draw()
  assert.equal(ui.at, 'mine')
})
test('the part with the keyboard stays in sight when a message makes the side lower, and under a mouse nothing moves', () => {
  const lower = () => {
    rows.length = 0
    find(root, 'side-scroll').on_size_change[0]({ width: 300, height: 200 }, cx)
    return rows.length
  }
  ui.isByKeys = true
  ui.go('mine', cx)
  assert.equal(lower(), 1)
  ui.isByKeys = false
  assert.equal(lower(), 0)
})
test('nothing is dropped where it no longer can be', () => {
  ui.grab({ zone: 'boxed', key: 'a' }, { x: 0, y: 0 })
  ui.moveDrag({ position: { x: 30, y: 0 }, pressed_button: 'left' } as any, { x: 30, y: 0 }, cx)
  ui.hover('party', 'p0', cx)
  hidden.add('p0')
  ui.drop(cx)
  assert.deepEqual(said, [])
})
test('Cmd+Z right after a press is heard, and once however long it is held', () => {
  const undo = (is_held = false) => key('z', { keystroke: 'cmd-z', modifiers: { platform: true }, is_held })
  ui.go('buy', cx)
  key('enter')
  clock += 200
  undo()
  undo(true)
  assert.deepEqual(said, ['buy', 'undo'])
})
test('a tap let go before the next drawing leaves no drag', () => {
  find(root, 'p0')['on_mouse_down:left']({ position: { x: 5, y: 5 } }, cx)
  assert.ok(ui.drag)
  find(root, 'window')['on_window_mouse_up:left']({}, cx)
  assert.equal(ui.drag, null)
})
test('a screen reader is told of one part that has the keyboard', () => {
  const active = (el: any): string[] =>
    el?.of?.kids ? [...(el.of.aria_active_descendant ? [el.of.id[0]] : []), ...el.of.kids.flatMap(active)] : []
  for (const [at, id] of [
    ['buy', 'buy'],
    ['list', 'list-b'],
    ['side', 'side'],
  ] as const) {
    ui.go(at, cx)
    draw()
    assert.deepEqual(active(root), [id])
  }
  assert.ok(find(root, 'side').role && find(root, 'side').accessibility_label)
  ui.go('sort', cx)
  key('enter')
  assert.deepEqual(active(root), ['sort-1'])
  key('escape')
  rightPress(ui.size.pad + 5, 60)
  assert.deepEqual(active(root), ['menu-0'])
})
test('a narrow list has two columns, and a long name on a button has the width it needs', () => {
  assert.deepEqual(
    [K.sizesFor(616, 376).columns, K.sizesFor(640, 480).columns, K.sizesFor(960, 640).columns],
    [2, 3, 4],
  )
  assert.deepEqual(
    ['Release', 'Release Crabominable', `Release ${'W'.repeat(12)}`].map(yes => K.isStacked(ui, ['Keep', yes])),
    [false, true, true],
  )
})

test('the side starts at the top for another one, and stays where it is while the same one changes', () => {
  const dexUi = new K.Ui(context, 960, 640)
  const paint = K.paintOf([], false)
  // What a window shows: the one chosen in its list, if the list is there, and the words over its picture.
  const show = (family: 'dex' | 'box' | 'region', name: string, chosen?: string, over = '') => {
    rows.length = 0
    dexUi.begin(family)
    const list =
      chosen !== undefined &&
      K.list(dexUi, {
        id: 'list',
        label: 'All',
        shelf,
        groups,
        keyOf: key => key,
        speechOf: key => key,
        chosen,
        onChoose() {},
        face: (key, look) => K.cardFace(dexUi, { name: key, picture: { path: null, mark: 'ask' }, speech: key }, look),
      })
    const art = K.artwork(dexUi, { paint, picture: { path: null, mark: 'ask' }, name, over })
    const side = K.side(dexUi, { paint, art, parts: [() => K.section(dexUi, 'Evolution', [])] })
    K.frame(dexUi, { money: '1', onGo() {}, onShut() {}, children: list ? [list] : [], side })
    return rows.length > 0
  }
  const steps: [boolean, ...Parameters<typeof show>][] = [
    [true, 'dex', 'Tyrogue', 'a'],
    [true, 'dex', 'Wurmple', 'b'],
    // Its level, its count, a list that is searched or gone for a while.
    [false, 'dex', 'Wurmple', 'b', 'No. 265'],
    [false, 'dex', 'Wurmple', undefined, 'No. 265'],
    [false, 'dex', 'Wurmple', 'b', 'No. 265'],
    [true, 'dex', 'Pick a Pokémon'],
    // Another window, and back; two of a name; a new nickname.
    [true, 'box', 'Pikachu', 'b'],
    [true, 'box', 'Pikachu', 'c'],
    [false, 'box', 'Sparky', 'c'],
    [true, 'dex', 'Wurmple', 'b', 'No. 265'],
    // A map is no list.
    [true, 'region', 'Kanto'],
    [false, 'region', 'Kanto'],
    [true, 'region', 'Johto'],
  ]
  Object.assign(globalThis, { offset: 90 })
  try {
    for (const [i, [isNew, ...how]] of steps.entries()) assert.equal(show(...how), isNew, `${i}: ${how}`)
  } finally {
    Object.assign(globalThis, { offset: 0 })
  }
})
test('the ring of what has the keyboard has room in the side, wherever its part is brought into view', () => {
  ui.begin('dex')
  const part = () => K.button(ui, { id: 'use', label: 'Use Thunder Stone', onPress() {} })
  const drawn = K.side(ui, { paint: K.paintOf([], false), art: null, parts: [[part, part], part] })
  for (const i of [0, 1, 2]) {
    const { pt, pb, px, mb } = find(drawn, `side-${i}`)
    assert.ok(pt[0] >= 5 && pb[0] >= 5 && px[0] >= 5, `part ${i}`)
    // Which moves nothing.
    assert.equal(mb[0], -pb[0])
  }
})

// As a card of the party in a small PC Box: a shiny one with a gender that holds an item, and a name of two lines.
test('three signs on a small card end above its name, or are beside it', () => {
  const small = new K.Ui(context, 650, 408)
  small.begin('box')
  const width = (small.sideWidth - 28 - 2 * 8) / 3
  const { of } = (
    K.card(small, {
      id: 'a',
      name: 'Venusaur (Mega)',
      sub: 'Lv 30',
      picture: { path: null, mark: 'ask' },
      marks: ['item', 'shiny', 'female'].map(icon => ({ icon, says: icon })),
      speech: '',
      height: 90,
      onPress() {},
    }) as any
  ).of.kids[0]
  const [, , signs, ...words] = of.kids.filter((kid: any) => kid.of)
  const right = width - signs.of.right[0]
  const [left, end] = [right - boxOf(signs).w, signs.of.top[0] + of.border[0] + boxOf(signs).h]
  let top = 90 - 6 - words.reduce((sum: number, line: any) => sum + boxOf(line, width).h, 0)
  for (const line of words) {
    const text = line.of.kids[0]
    // A line in Herdr is 0.88 as wide as `widthOf` says.
    const across = (width + K.widthOf(text) * line.of.text_size[0] * 0.88) / 2
    // A sign has 1.5 points of empty room round it, and `widthOf` errs wide.
    assert.ok(end <= top || across <= left + 2, `${text}: the signs end at ${end}, it begins at ${top}`)
    top += boxOf(line, width).h
  }
})

test('the five tabs are whole in a window of any height, and the money is whole or not there', () => {
  for (const height of [298, 305, 333, 340, 355, 366, 400, 500, 640]) {
    const ui = new K.Ui(context, height * 1.6, height)
    ui.begin('dex')
    const find = (el: any): any =>
      el?.of && (el.of.w?.[0] === ui.size.rail && el.of.py ? el.of : el.of.kids.map(find).find(Boolean))
    const rail = find(
      K.frame(ui, { money: '1', onGo() {}, onShut() {}, children: [], side: K.section(ui, 'Evolution', []) }),
    )
    const parts = rail.kids.filter((it: any) => !it.of.flex_1)
    const tall = parts.reduce((sum: number, it: any) => sum + (it.of.h?.[0] ?? 18), 0)
    const all = tall + 2 * rail.py[0] + (rail.kids.length - 1) * rail.gap[0]
    assert.ok(all <= height, `${all} in ${height}`)
    assert.ok(parts[0].of.h[0] >= 48, `${parts[0].of.h[0]} in ${height}`)
  }
})
