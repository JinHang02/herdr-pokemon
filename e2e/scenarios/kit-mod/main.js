// The parts of src/herdr/kit.ts on four sample pages, with made-up entries and stand-in pictures. For tests alone.
import { v_flex } from 'gpui-base'
import { div, View } from 'gpui-kit'
import { closeOverlay, nextCommand, openOverlay, props, setShared } from 'herdr'

import * as K from './kit.js'
import * as T from './tiles.js'

const NAMES =
  'Bulbasaur Ivysaur Venusaur Charmander Charmeleon Charizard Squirtle Wartortle Blastoise Caterpie Metapod Butterfree Crabominable Nidoran♀ Farfetch’d Type:_Null'
    .split(' ')
    .map(name => name.replace('_', ' '))
const TYPES = [
  ['grass', 'poison'],
  ['fire'],
  ['water'],
  ['bug'],
  ['normal', 'flying'],
  ['electric'],
  ['psychic'],
  ['ghost', 'dark'],
  ['fairy'],
]
const STATES = ['seen', 'unseen', 'unseen', 'caught', 'caught', 'seen', 'seen', 'caught']
const REGIONS = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar']
const ALL = Array.from({ length: 960 }, (_, i) => ({
  n: i + 1,
  key: `${i + 1}`,
  name: NAMES[i % NAMES.length],
  types: TYPES[(i >> 1) % TYPES.length],
  state: STATES[i % STATES.length],
  level: 5 + ((i * 7) % 60),
  isMale: i % 2 === 0,
}))
const ITEMS = ['Fire', 'Water', 'Thunder', 'Leaf', 'Ice', 'Moon', 'Sun', 'Shiny', 'Dusk', 'Dawn'].map((name, i) => ({
  key: name,
  name: `${name} Stone`,
  i,
}))
const no = n => String(n).padStart(3, '0')
const sign = icon => ({ icon, says: icon })
const picture = (n, isSilhouette = false) => ({
  path: `mods/kit-pictures/${n}${isSilhouette ? '-ink' : ''}.svg`,
  mark: 'ask',
})
const TALLY = { renders: 0, most: 0, faces: 0, mostRows: 0, said: [] }

export default class Sample extends View {
  init(_props, cx) {
    this.isWindow = Boolean(props()?.overlay)
    if (this.isWindow) {
      const { width, height } = props()
      this.ui = new K.Ui(cx, width, height)
      this.shelves = { dex: new K.Shelf(), box: new K.Shelf(), mart: new K.Shelf() }
      this.search = new K.Field('Search name or number', () => this.ui.at)
      Object.assign(this, {
        page: 'dex',
        chosen: '4',
        filter: 'all',
        home: 'Kanto',
        quantity: 1,
        item: 'Fire',
        party: ['12', '5', '20'],
      })
    }
    cx.spawn(async cx => {
      for (;;) {
        const [, who, id, code] = /^(\w+) (\S+) ([\s\S]*)$/.exec(await nextCommand())
        if (who !== (this.isWindow ? 'window' : 'strip')) continue
        let out
        try {
          const [name, ...rest] = code.split(' ')
          out = await this[name](cx, rest.length ? JSON.parse(rest.join(' ')) : undefined)
        } catch (err) {
          out = { error: `${err?.stack ?? err}` }
        }
        setShared('kit.out', { id, out: out ?? null })
      }
    })
  }
  close() {
    if (!this.isWindow) return
    for (const it of [this.ui, this.search, ...Object.values(this.shelves)]) it.release()
  }

  // What a scenario asks.
  open(_cx, size) {
    this.id = openOverlay({
      mod: 'pokemon',
      kind: 'window',
      frame: 'none',
      key: 'kit',
      ...size,
      props: { view: 'kit', ...size },
    })
  }
  shut() {
    closeOverlay(this.id)
  }
  tally() {
    const out = {
      ...TALLY,
      at: this.ui?.at,
      size: this.ui?.size,
      sideOffset: this.ui?.sideScroll.offset().y,
      sideEnd: this.ui && this.ui.sideScroll.content_size().height - this.ui.sideScroll.viewport_size().height,
      offset: this.shelves?.[this.page]?.scroll.offset(),
      chosen: this.chosen,
      page: this.page,
      open: this.ui?.open,
      search: this.search?.text,
      isRoot: this.ui?.handle.is_focused(),
    }
    Object.assign(TALLY, { renders: 0, most: 0, faces: 0, mostRows: 0, said: [] })
    return out
  }
  set(cx, state) {
    Object.assign(this, state)
    if (state.query !== undefined) this.search.set(state.query)
    cx.notify()
  }
  key(cx, key) {
    if (key === 'tab') globalThis.window.dispatch_action('pokemon_next')
    else this.ui.press({ key, keystroke: key, key_char: key.length === 1 ? key : undefined, modifiers: {} }, cx)
  }
  go(cx, id) {
    this.ui.go(id, cx)
  }
  show(_cx, key) {
    this.shelves[this.page].show(key)
  }
  // From the list's fourth card, over the second of the party.
  hold(cx) {
    this.ui.grab({ zone: 'boxed', key: this.chosen }, { x: 0, y: 0 })
    this.ui.moveDrag(
      { position: { x: 90, y: 90 }, pressed_button: 'left' },
      { x: this.ui.size.width - this.ui.size.side + 120, y: this.ui.size.height * 0.45 },
      cx,
    )
    this.ui.hover('party', 'p1', cx)
  }
  letGo(cx) {
    this.ui.drop(cx)
  }
  rightClick(cx, [x, y]) {
    this.ui.asked = this.menu()
    this.ui.openAsked(x, y)
    cx.notify()
  }

  menu() {
    const tell = text => () => TALLY.said.push(text)
    return [
      { label: 'Swap with party', icon: 'swap', onPress: tell('swap') },
      { label: 'Open in Pokédex', icon: 'dex', onPress: tell('dex') },
      {
        label: 'Give an item',
        icon: 'item',
        off: 'Only a Pokémon in your party can be given an item',
        onPress: tell('give'),
      },
      { label: 'Release…', icon: 'x', isBad: true, onPress: tell('release') },
    ]
  }

  render() {
    if (!this.isWindow) return div()
    this.rowsMs = 0
    const from = Date.now()
    const out = this[this.page]()
    TALLY.renders++
    TALLY.most = Math.max(TALLY.most, Date.now() - from)
    return out
  }

  frame(more) {
    const tell = text => () => TALLY.said.push(text)
    return K.frame(this.ui, {
      money: '₽18,000',
      onGo: to => (this.page = to),
      onShut: tell('shut'),
      onBack: tell('back'),
      onUndo: tell('undo'),
      toast: this.toast,
      question: this.asks && {
        title: `Release ${this.whom ?? 'Charmander'}, Lv 23?`,
        text: 'It goes back to the wild. This can’t be undone.',
        keep: { label: 'Keep', onPress: () => (this.asks = false) },
        yes: {
          label: this.whom ? `Release ${this.whom}` : 'Release',
          isDanger: true,
          onPress: () => ((this.asks = false), TALLY.said.push('released')),
        },
      },
      ...more,
    })
  }

  dex() {
    const { ui } = this
    ui.begin('dex')
    const isDark = ui.p.isDark
    const query = this.search.text.toLowerCase()
    const shown = ALL.filter(
      it => (this.filter === 'all' || it.state === this.filter) && it.name.toLowerCase().includes(query),
    )
    const at = ALL[this.chosen - 1]
    const isSeen = at.state !== 'unseen'
    const paint = K.paintOf(isSeen ? at.types : [], isDark)
    const count = state => ALL.filter(it => it.state === state).length
    const groups = query
      ? REGIONS.map((title, i) => ({ title, items: shown.filter(it => Math.floor((it.n - 1) / 120) === i) }))
      : [{ items: shown }]
    const left = [
      K.top(ui, [
        K.header(ui, {
          title: 'Pokédex',
          back: this.hasBack ? { label: 'PC Box', onPress() {} } : undefined,
          end: K.select(ui, {
            id: 'region',
            label: 'Region',
            value: this.home,
            options: REGIONS.map(r => ({ value: r, label: r })),
            onPick: r => (this.home = r),
          }),
        }),
        v_flex()
          .gap(7)
          .child(K.bar(ui, { total: 151, seen: 59, caught: 18, goal: 91, speech: '59 seen and 18 caught of 151' }))
          .child(
            div()
              .flex()
              .flex_wrap()
              .items_center()
              .justify_between()
              .child(K.count(ui, '59', 'of 151 seen, 18 caught'))
              .child(K.button(ui, { id: 'goal', kind: 'link', label: '32 more to see opens Johto', onPress() {} })),
          ),
        K.field(ui, { id: 'search', field: this.search, label: 'Search name or number', leadsTo: 'list' }),
        K.chips(ui, {
          id: 'filter',
          label: 'Show',
          chips: [
            ['all', 'All', ALL.length],
            ['unseen', 'Not seen', count('unseen')],
            ['seen', 'Seen, not caught', count('seen')],
            ['caught', 'Caught', count('caught')],
          ].map(([id, label, count]) => ({
            id,
            label,
            count,
            isOn: this.filter === id,
            onPress: () => (this.filter = id),
          })),
        }),
      ]),
      shown.length
        ? K.list(ui, {
            id: 'list',
            label: 'Species',
            shelf: this.shelves.dex,
            groups,
            keyOf: it => it.key,
            speechOf: it => `${no(it.n)} ${it.name}`,
            chosen: this.chosen,
            onChoose: key => (this.chosen = key),
            onOpen: key => TALLY.said.push(`open ${key}`),
            menu: () => this.menu(),
            face: (it, look) => {
              TALLY.faces++
              const from = performance.now()
              const made = K.cardFace(
                ui,
                {
                  corner: no(it.n),
                  marks: it.state === 'unseen' ? [] : [sign(it.state === 'caught' ? 'ball' : 'eye')],
                  picture: picture(it.n, it.state === 'unseen'),
                  name: it.state === 'unseen' ? '???' : it.name,
                  state: it.state,
                  paint: K.paintOf(it.types, isDark),
                  isNew: it.n === 6,
                },
                look,
              )
              // The rows in view are made after the render, in one go.
              this.rowsMs = (this.rowsMs ?? 0) + performance.now() - from
              TALLY.mostRows = Math.max(TALLY.mostRows, this.rowsMs)
              return made
            },
          })
        : K.empty(ui, {
            title: `No Pokémon you've seen is called “${this.search.text}”`,
            text: "One you haven't seen can be found by its number.",
            action: { label: 'Show all', onPress: () => this.search.set('') },
          }),
    ]
    const step = (n, ways, isHere) => ({
      id: `${n}`,
      name: ALL[n - 1].name,
      picture: picture(n),
      isHere,
      ways,
      onPress: () => (this.chosen = `${n}`),
      speech: ALL[n - 1].name,
    })
    const side = K.side(ui, {
      paint,
      art: K.artwork(ui, {
        paint,
        picture: this.isBare ? { path: null, mark: K.typeIcon(at.types[0]) } : picture(at.n, !isSeen),
        over: `No. ${no(at.n)}`,
        name: isSeen ? at.name : '???',
        ...(isSeen
          ? {
              types: at.types,
              facts: [
                { value: '5', label: 'Seen' },
                { value: '5', label: 'Times caught' },
              ],
            }
          : { line: 'Not seen yet' }),
      }),
      parts: [
        [
          () => K.section(ui, 'Evolution', []),
          ...K.evolutionParts(ui, {
            paint,
            stages: this.isWide
              ? [
                  [step(133, [{ text: 'First' }], true)],
                  [134, 135, 136, 196, 197, 470, 471, 700].map((n, i) =>
                    step(n, i % 2 ? [{ text: 'Friendship, by day' }] : [{ text: 'Water Stone', onPress() {} }]),
                  ),
                ]
              : [
                  [step(4, [], true)],
                  [step(5, [{ text: 'Level 16' }])],
                  [step(6, [{ text: 'Fire Stone', onPress() {} }])],
                ],
          }),
        ],
        [
          () => K.section(ui, 'You have 5', []),
          ...[39, 34, 23].map(
            (level, i) => () =>
              K.row(ui, {
                id: `mine-${i}`,
                title: 'Charmander',
                cells: [`Lv ${level}`, sign('female'), `Box, no. ${70 - i}`],
                speech: 'Charmander',
                onPress() {},
              }),
          ),
        ],
        () =>
          K.section(ui, 'Where to look', [
            'Lives in Kanto. Most often in the hills, by day.',
            K.note(ui, { text: 'A good time', kind: 'good', icon: 'ok' }),
          ]),
      ],
      foot: () =>
        K.foot(ui, {
          children: [
            K.button(ui, {
              id: 'main',
              kind: 'main',
              icon: 'box',
              label: 'See in PC Box (5)',
              isWide: true,
              onPress: () => TALLY.said.push('box'),
            }),
          ],
        }),
    })
    return this.frame({ children: left, side })
  }

  // The parts of tiles.js: every badge, a tile of each kind, the longest ways to evolve.
  tiles() {
    const { ui } = this
    ui.begin('box')
    const row = (...kids) => div().flex().items_stretch().gap(8).children(kids)
    const good = item => ({ path: `mods/pokemon/goods/${item}.svg`, mark: 'item' })
    const grows = way =>
      div()
        .flex()
        .items_center()
        .gap(2)
        .children([
          K.pictureOf(ui, picture(4), ui.size.isSmall ? 26 : 44),
          T.growthArrow(ui, way),
          K.pictureOf(ui, picture(5), ui.size.isSmall ? 26 : 44),
        ])
    const badges = isSmall => row(...Object.keys(T.RARITY_LOOK).map(r => T.rarityBadge(ui, r, { isSmall })))
    const press = { onPress: () => TALLY.said.push('tile') }
    const left = [
      K.top(ui, [K.header(ui, { title: 'Tiles' }), badges(true)]),
      v_flex()
        .flex_1()
        .min_h(0)
        .mx(ui.size.pad)
        .mb(ui.size.pad)
        .p(8)
        .gap(8)
        .rounded(20)
        .bg(ui.p.card)
        .child(
          row(
            T.tile(ui, { id: 'evo', label: 'Evolves', grow: 1.6, children: [grows({ text: 'Lv 36' })], ...press }),
            T.tile(ui, {
              id: 'egg',
              label: 'Egg',
              grow: 1,
              children: [K.pictureOf(ui, good('lucky-egg'), 44)],
              ...press,
            }),
            T.tile(ui, {
              id: 'candy',
              label: 'Candy',
              grow: 1,
              children: ['No Rare Candy'],
              off: 'None left',
              ...press,
            }),
          ),
        )
        .child(
          T.tile(ui, {
            children: [
              row(
                grows({ item: good('fire-stone') }),
                T.growthArrow(ui, { text: 'with a Peat Block only under a full moon' }),
              ),
            ],
          }),
        )
        .child(
          div()
            .flex()
            .gap(8)
            .child(
              K.button(ui, { id: 'swap', label: 'Swap…', icon: 'swap', isSmall: true, isWide: true, onPress() {} }),
            )
            .child(T.moreMenu(ui, { id: 'more', items: this.menu() })),
        ),
    ]
    const side = K.side(ui, {
      paint: K.paintOf(['fire'], ui.p.isDark),
      art: K.artwork(ui, { paint: K.paintOf(['fire'], ui.p.isDark), picture: picture(4), name: 'Badges' }),
      parts: Object.keys(T.RARITY_LOOK).map(r => () => row(T.rarityBadge(ui, r))),
    })
    return this.frame({ children: left, side })
  }

  box() {
    const { ui } = this
    ui.begin('box')
    const isDark = ui.p.isDark
    const at = ALL[this.chosen - 1]
    const paint = K.paintOf(at.types, isDark)
    const face = (it, name = it.name) => ({
      corner: `Lv ${it.level}`,
      marks: [...(it.n % 5 ? [] : ['shiny']), ...(it.n % 3 ? [] : ['item']), it.isMale ? 'male' : 'female'].map(sign),
      picture: picture(it.n),
      name,
      speech: `${name}, level ${it.level}`,
    })
    const pick = (id, value, options) =>
      K.select(ui, { id, label: id, value, options: options.map(o => ({ value: o, label: o })), onPick() {} })
    const left = [
      K.top(ui, [
        K.header(ui, { title: 'PC Box', end: K.count(ui, '960', 'of 960') }),
        div()
          .flex()
          .gap(8)
          .child(K.field(ui, { id: 'search', field: this.search, label: 'Search', leadsTo: 'list' }))
          .child(pick('sort', 'Box order', ['Box order', 'Level', 'Number', 'Name'])),
        div()
          .flex()
          .flex_wrap()
          .gap(5)
          .child(
            pick('type', 'All types', [
              'All types',
              ...'fire water grass electric normal fighting flying poison ground rock bug ghost'.split(' '),
            ]),
          )
          .child(pick('from', 'All regions', ['All regions', ...REGIONS]))
          .child(
            K.chips(ui, {
              id: 'only',
              label: 'Only',
              chips: [
                { id: 'shiny', label: 'Shiny', icon: 'shiny', onPress() {} },
                { id: 'item', label: 'Has item', icon: 'item', isOn: true, onPress() {} },
              ],
            }),
          ),
      ]),
      ...(this.isAway
        ? [
            div()
              .px(ui.size.pad)
              .pb(6)
              .child(
                K.message(ui, {
                  kind: 'loud',
                  icon: 'lock',
                  text: 'Waiting for studio. Your Pokémon are safe. Changes are off until it answers.',
                }),
              ),
          ]
        : []),
      K.list(ui, {
        id: 'list',
        label: 'Boxed Pokémon',
        shelf: this.shelves.box,
        groups: [{ items: ALL }],
        keyOf: it => it.key,
        speechOf: it => face(it).speech,
        chosen: this.chosen,
        zone: 'boxed',
        onChoose: key => (this.chosen = key),
        menu: () => this.menu(),
        face: (it, look) => K.cardFace(ui, face(it), look),
      }),
    ]
    const off = this.isAway ? 'Waiting for studio' : undefined
    const party = () =>
      v_flex()
        .gap(8)
        .child(K.section(ui, `Swap ${at.name} into your party, with:`, []))
        .child(
          div()
            .flex()
            .gap(8)
            .children(
              this.party.map((key, i) => {
                const it = ALL[key - 1]
                return v_flex()
                  .flex_1()
                  .min_w(0)
                  .p(4)
                  .gap(6)
                  .rounded(18)
                  .bg(ui.p.ground)
                  .child(
                    K.card(ui, {
                      ...face(it, i ? it.name : 'Volt'),
                      corner: undefined,
                      sub: `${i ? '' : 'Lead, '}Lv ${it.level}`,
                      id: `p${i}`,
                      zone: 'party',
                      onPress() {},
                    }),
                  )
                  .child(
                    K.button(ui, {
                      id: `swap-${i}`,
                      kind: 'main',
                      icon: 'swap',
                      label: 'Swap',
                      isSmall: true,
                      off,
                      isWaiting: this.isBusy && i === 1,
                      onPress: () => TALLY.said.push(`swap ${i}`),
                    }),
                  )
              }),
            ),
        )
    const side = K.side(ui, {
      paint,
      art: K.artwork(ui, {
        paint,
        isLow: true,
        picture: picture(at.n),
        over: `${at.name}, No. ${no(at.n)}`,
        onOver: () => TALLY.said.push('over'),
        name: 'Mochi',
        types: at.types,
        facts: [
          { value: `Lv ${at.level}`, label: `Box, no. ${at.n}` },
          { value: '', icon: 'female', label: 'Female' },
        ],
      }),
      parts: [
        party,
        () =>
          K.message(
            ui,
            this.done
              ? {
                  text: 'Mochi joined. Volt went to the box.',
                  action: { id: 'undo', label: 'Undo', onPress: () => TALLY.said.push('undone') },
                }
              : { text: 'You can undo a swap.' },
          ),
        () =>
          div()
            .flex()
            .gap(8)
            .child(K.button(ui, { id: 'nick', label: 'Change nickname', isSmall: true, off, onPress() {} }))
            .child(
              K.button(ui, {
                id: 'release',
                kind: 'risky',
                label: 'Release…',
                isSmall: true,
                off,
                onPress: () => (this.asks = true),
              }),
            ),
        [
          () => K.section(ui, `Compare your 5 ${at.name}`, []),
          ...[40, 28, 23, 12].map(
            (level, i) => () =>
              K.row(ui, {
                id: `twin-${i}`,
                title: i === 2 ? 'Mochi' : at.name,
                cells: [`Lv ${level}`, sign('female'), `Box, no. ${48 + i}`],
                isChosen: i === 2,
                speech: at.name,
                onPress() {},
              }),
          ),
        ],
      ],
    })
    return this.frame({
      children: left,
      side,
      drag: {
        picture: from => picture(from.zone === 'boxed' ? from.key : this.party[from.key[1]]).path,
        canDrop: (from, to) => from.zone !== to.zone,
        onDrop: (from, to) => TALLY.said.push(`${from.zone} ${from.key} on ${to.zone} ${to.key}`),
      },
    })
  }

  mart() {
    const { ui } = this
    ui.begin('mart')
    const at = ITEMS.find(it => it.key === this.item)
    const mart = ui.p.family.mart
    const paint = { ...K.paintFrom(mart.fill), disc: K.mix(mart.fill, '#ff8b3d', 0.35) }
    const left = [
      K.top(ui, [
        K.header(ui, { title: 'Mart', end: K.count(ui, '₽18,000', 'You have', false) }),
        K.field(ui, { id: 'search', field: this.search, label: 'Search', leadsTo: 'list' }),
        K.chips(ui, {
          id: 'tabs',
          label: 'Kinds',
          chips: ['Stones', 'Hold items', 'Special', 'Other', 'Tickets'].map((label, i) => ({
            id: label,
            label,
            isOn: !i,
            onPress() {},
          })),
        }),
      ]),
      K.list(ui, {
        id: 'list',
        label: 'Items',
        shelf: this.shelves.mart,
        groups: [{ items: ITEMS }],
        keyOf: it => it.key,
        speechOf: it => it.name,
        chosen: this.item,
        columns: K.wareColumns(ui.size),
        rowHeight: K.wareRow(ui.size),
        onChoose: key => (this.item = key),
        onOpen: (_key, cx) => ui.go('buy', cx),
        face: (it, look) =>
          K.itemFace(
            ui,
            {
              picture: picture(it.i + 1),
              title: it.name,
              ...(it.i === 2 ? { owned: 1 } : {}),
              ...(it.i === 5 ? { sign: { icon: 'lock' } } : {}),
              end: '₽3,000',
              speech: it.name,
            },
            look,
          ),
      }),
    ]
    const side = K.side(ui, {
      paint,
      art: K.artwork(ui, {
        paint,
        over: 'Stones',
        name: at.name,
        picture: picture(at.i + 1),
        facts: [{ value: '0', label: 'In your bag' }],
      }),
      parts: [
        () =>
          K.section(ui, 'What it does', [
            'A peculiar stone that can make certain species of Pokémon evolve. The stone has a fiery orange heart.',
          ]),
        () => K.note(ui, { kind: 'good', icon: 'ok', text: 'Works on 10 in your box' }),
        () =>
          K.section(ui, 'Evolves', [
            K.chips(ui, {
              id: 'on',
              label: 'Evolves',
              chips: ['Vulpix', 'Growlithe', 'Eevee'].map(label => ({ id: label, label, onPress() {} })),
            }),
          ]),
      ],
      foot: () =>
        K.foot(ui, {
          why: this.isPoor ? 'You need ₽3,000 more' : "You'll have ₽15,000 left",
          isBad: this.isPoor,
          children: [
            K.stepper(ui, {
              id: 'quantity',
              label: 'How many',
              value: this.quantity,
              most: 6,
              onStep: by => (this.quantity += by),
            }),
            K.button(ui, {
              id: 'buy',
              kind: 'main',
              label: 'Buy for ₽3,000',
              isWide: true,
              off: this.isPoor ? 'You need ₽3,000 more' : undefined,
              isWaiting: this.isBusy,
              onPress: () => TALLY.said.push('bought'),
            }),
          ],
        }),
    })
    return this.frame({ children: left, side })
  }

  region() {
    const { ui } = this
    ui.begin('region')
    const paint = K.paintFrom('#ffd75e')
    const fam = ui.p.family.region
    const left = [
      K.top(ui, [K.header(ui, { title: 'Region' })]),
      div()
        .flex_1()
        .relative()
        .child(
          K.pressable(ui, div().child('Johto, next').text_color(fam.ink), {
            id: 'johto',
            label: 'Johto',
            onPress() {},
            radius: 14,
            ring: fam.ink,
          })
            .absolute()
            .left(60)
            .top(60),
        ),
    ]
    const side = K.side(ui, {
      paint,
      art: K.artwork(ui, {
        paint,
        isLow: true,
        name: 'Johto',
        line: 'No. 152 to 251',
        picture: { path: null, mark: 'region' },
      }),
      parts: [
        () =>
          K.section(ui, 'See 32 more Pokémon in Kanto', [
            K.bar(ui, { total: 91, seen: 59, family: 'region', speech: '59 of 91', isThin: true }),
            K.note(ui, { text: '59 of 91 seen' }),
          ]),
        () =>
          K.section(ui, 'Most common there', [
            K.chips(ui, {
              id: 'types',
              label: 'Types',
              chips: ['flying', 'water', 'normal'].map(t => ({
                id: t,
                label: t[0].toUpperCase() + t.slice(1),
                icon: K.typeIcon(t),
              })),
            }),
          ]),
      ],
      foot: () =>
        K.foot(ui, {
          children: [
            K.button(ui, {
              id: 'show',
              kind: 'main',
              family: 'dex',
              label: 'Show the ones not seen',
              isWide: true,
              onPress() {},
            }),
          ],
        }),
    })
    return this.frame({ children: left, side })
  }
}
