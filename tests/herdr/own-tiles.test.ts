// The three tiles of the Party and the PC Box, and the row beside them: every species and form there is, and every
// situation that one of yours can be in.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Desk } from '../../src/game/desk'
import { FRIENDSHIP_MS } from '../../src/game/evolution'
import { stagesOf } from '../../src/game/evolutions'
import { ITEMS } from '../../src/game/items'
import { speciesName } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import type { BoxPlace } from '../../src/herdr/view-box'
import { boxed, deskFor, inParty, SAVES } from '../desk-sample'
import { drawn, WINDOWS } from './stand-in'

const { party } = await import('../../src/herdr/view-party')
const { box } = await import('../../src/herdr/view-box')
const { contrast, paletteFor, widthOf } = await import('../../src/herdr/look')

const KINDS = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
  ['regular', ...Object.keys(forms)].map(form => [species, form] as const),
)
const ALL_SEEN = Object.fromEntries(Object.keys(SPECIES).map(s => [s, { seen: 1, caught: 1, shiny: 0, first: 1 }]))
const EVERYTHING = Object.fromEntries(ITEMS.map(i => [i.id, 999]))
const SIZES = [WINDOWS[0]!, [650, 408], [891, 562], [1180, 797]] as [number, number][]
const VIEWS = { party, box } as const
const page = (
  view: keyof typeof VIEWS,
  desk: Desk,
  at: string,
  size: number[],
  more: Partial<BoxPlace> = {},
  off?: string,
) => drawn(VIEWS[view], desk, { ...VIEWS[view].start(desk), at, ...more } as BoxPlace, size as [number, number], off)
type Page = ReturnType<typeof page>

// How large a part is at least, broken between words as Herdr does; what stands out of its own box is told.
type Laid = { w: number; h: number }
function lay(el: any, room: number, over: string[], font = 14, line = 18, isWhole = false): Laid {
  if (typeof el === 'string') {
    const parts = isWhole ? [el] : el.split(' ')
    const wide = parts.map(it => widthOf(it) * font)
    if (Math.max(...wide) > room + 0.5) over.push(`“${el}” in ${Math.round(room)}`)
    let [lines, at] = [1, 0]
    for (const w of wide) {
      if (at && at + w > room) (lines++, (at = 0))
      at += w + widthOf(' ') * font
    }
    return { w: lines > 1 ? room : Math.max(at - widthOf(' ') * font, 0), h: lines * line }
  }
  const { of } = el
  const get = (...names: string[]): number => names.map(name => of[name]?.[0]).find(v => typeof v === 'number') ?? 0
  const size = of.text_size?.[0] ?? font
  const lead = of.line_height
    ? parseFloat(of.line_height[0]) * (typeof of.line_height[0] === 'number' ? size : 1)
    : line
  const [x, y] = [get('pl', 'px', 'p') + get('pr', 'px', 'p'), get('pt', 'py', 'p') + get('pb', 'py', 'p')]
  const own = Math.min(room, of.max_w?.[0] ?? Infinity, of.w?.[0] ?? of.size?.[0] ?? Infinity)
  const gap = get('gap')
  const kids = of.kids.filter((it: any) => !it.of?.absolute)
  const rows: Laid[] = []
  let left = own - x
  for (const kid of kids) {
    const laid = lay(
      kid,
      of.isRow && !of.flex_wrap ? left : own - x,
      over,
      size,
      lead,
      isWhole || !!of.whitespace_nowrap,
    )
    const last = rows.at(-1)
    if (!last || !of.isRow || (of.flex_wrap && last.w + gap + laid.w > own - x)) rows.push({ ...laid })
    else Object.assign(last, { w: last.w + gap + laid.w, h: Math.max(last.h, laid.h) })
    left -= laid.w + gap
  }
  const w = Math.max(0, ...rows.map(it => it.w)) + x
  const h = rows.reduce((sum, it) => sum + it.h, 0) + gap * Math.max(0, rows.length - 1) + y
  if (w > own + 1 && kids.length) over.push(`${of.id?.[0] ?? 'a part'} is ${Math.round(w)} in ${Math.round(own)}`)
  const high = of.size?.[0] ?? of.h?.[0]
  if (high !== undefined && h > high + 1) over.push(`${of.id?.[0] ?? 'a part'} is ${Math.round(h)} high in ${high}`)
  return { w: of.size?.[0] ?? of.w?.[0] ?? w, h: (high ?? h) + get('mt') }
}
const rowOf = (el: any): any =>
  el?.of?.kids?.some(
    (kid: any) => /^(way|grow|lack|still|ways|grown)/.test(kid.of?.id?.[0] ?? '') || kid.of?.flex_grow,
  ) && el.of.items_stretch
    ? el
    : (el?.of?.kids ?? []).map(rowOf).find(Boolean)
/** What stands out of the tiles, or is told of them wrongly. */
function wrongs({ whole, parts, ui }: Page, size: number[], view: string): string[] {
  const row = whole.map(rowOf).find(Boolean)
  if (!row) return ['no tiles']
  const over: string[] = []
  const { isSmall, width, rail, pad } = ui.size
  const all = (view === 'box' ? ui.sideWidth : width - rail - 2 * pad) - 2 * (isSmall ? 14 : 22)
  const shares = row.of.kids.map((kid: any) => kid.of.flex_grow[0])
  const each = (all - row.of.gap[0] * (shares.length - 1)) / shares.reduce((a: number, b: number) => a + b)
  for (const [i, kid] of row.of.kids.entries()) {
    const { h } = lay(kid, each * shares[i]!, over)
    if (h > row.of.h[0] + 1) over.push(`${kid.of.id?.[0]} is ${Math.round(h)} high in ${row.of.h[0]}`)
  }
  for (const [id, of] of parts) {
    const says = of.accessibility_label?.[0]
    if (says !== undefined && (!says.trim() || /undefined|null|NaN/.test(says))) over.push(`${id} says ${says}`)
  }
  return over.map(text => `${size}: ${text}`)
}
/** All that can be read, heard or pointed at. */
const told = ({ texts, parts }: Page) => [
  ...texts,
  ...[...parts.values()].flatMap(of => [of.accessibility_label?.[0], of.tooltip?.[0]].filter(Boolean)),
]
const first = (list: string[]) => [list.length, list.slice(0, 12)]

const LOOKS: [name: string, save: (it: Member) => Partial<Save>, view: 'party' | 'box'][] = [
  ['nothing in the Bag, nothing seen', it => ({ bag: {}, dex: {}, party: [it] }), 'party'],
  ['all in the Bag, all seen', it => ({ bag: EVERYTHING, dex: ALL_SEEN, party: [it, SAVES.kanto.party[1]!] }), 'party'],
  ['held back', it => ({ bag: {}, dex: ALL_SEEN, party: [{ ...it, heldItem: 'everstone' }] }), 'party'],
  ['on the side, nothing seen', it => ({ bag: {}, dex: {}, party: [it] }), 'box'],
  ['on the side, with all', it => ({ bag: EVERYTHING, dex: ALL_SEEN, party: [it] }), 'box'],
  ['in the box', it => ({ bag: EVERYTHING, dex: {}, box: [{ ...it, heldItem: 'lucky-egg' }] }), 'box'],
]
for (const [name, saveOf, view] of LOOKS)
  test(`every species and form, ${name}: its tiles fit, say what they do, and name nobody who wasn't seen`, () => {
    const wrong: string[] = []
    let count = 0
    KINDS.forEach(([species, form], i) => {
      count++
      const it = inParty('it', species, i % 3 ? 60 : 5, { form, isShiny: i % 2 === 0 })
      // One that has only one gender keeps it, and so has none.
      if (i % 2 && it.gender === 'male' && inParty('it', species, 5, { form }).gender) it.gender = 'female'
      const desk = deskFor({ ...SAVES.kanto, ...saveOf(it) })
      const size = [SIZES[i % 4]!, SIZES[(i + 1) % 4]!]
      const others = new Set([...desk.party, ...desk.box].map(m => m.kind))
      const unseen = desk.detail('it')!.next.filter(n => n.into.name === null)
      for (const at of size) {
        const drawing = page(view, desk, 'it', at)
        const what = `${species} ${form}`
        wrong.push(...wrongs(drawing, at, view).map(text => `${what} at ${text}`))
        const words = told(drawing)
        for (const { into } of unseen) {
          const other = speciesName(Object.keys(SPECIES)[into.number - 1]!)
          if (!others.has(other) && words.some(text => new RegExp(`(^|[^\\w-])${other}($|[^\\w-])`).test(text)))
            wrong.push(`${what} names ${other}`)
        }
      }
    })
    assert.equal(count, 905 + 424)
    assert.deepEqual(first(wrong), [0, []])
  })

test('every species that has several ways shows and says each of them, in its tile or behind it', () => {
  const wrong: string[] = []
  let several = 0
  for (const [species, form] of KINDS)
    for (const gender of ['male', 'female'] as const) {
      const it = inParty('it', species, 5, { form, gender })
      const desk = deskFor({ ...SAVES.kanto, dex: ALL_SEEN, bag: {}, party: [it] })
      const { next } = desk.detail('it')!
      if (next.length < 2) continue
      several++
      for (const view of ['party', 'box'] as const)
        for (const size of SIZES) {
          let one = page(view, desk, 'it', size)
          if (one.ids.includes('ways')) one = page(view, desk, 'it', size, { edit: 'evo' })
          const ways = [...one.parts].filter(([id]) => /^(way|grow|lack)-/.test(id))
          const says = ways.map(([, of]) => of.accessibility_label[0])
          if (ways.length !== next.length || next.some(n => !says.some(text => text.includes(n.into.name!))))
            wrong.push(`${species} ${form} ${gender} in ${view} at ${size}: ${says}`)
          for (const [id, of] of ways) {
            const over: string[] = []
            lay({ of }, of.w[0], over)
            if (over.length || of.w[0] < 28 || of.h[0] < 28)
              wrong.push(`${species} ${view} ${size} ${id}: ${over} ${of.w}x${of.h}`)
          }
        }
    }
  assert.ok(several >= 20, `${several}`)
  assert.deepEqual(first(wrong), [0, []])
})

test('every species and form in the party fits its small card in the Box, and its Swap says whom the boxed one takes the place of', () => {
  const wrong: string[] = []
  const NICKS = [undefined, 'WWWWWWWWWWWW', 'Bob']
  for (let i = 0; i < KINDS.length; i += 3) {
    const three = KINDS.slice(i, i + 3)
    const members = three.map(([species, form], n) =>
      inParty(`p${n}`, species, 100, {
        form,
        ...(NICKS[(i / 3 + n) % 3] ? { nickname: `${NICKS[(i / 3 + n) % 3]}`.slice(n) } : {}),
      }),
    )
    const desk = deskFor({ ...SAVES.kanto, party: members, box: [boxed('it', 'pidgey', 100)] })
    const { parts, ui } = page('box', desk, 'it', SIZES[(i / 3) % 4]!)
    for (const [n, m] of desk.party.entries()) {
      const { accessibility_label: says } = parts.get(`swap-p${n}`)
      // And its card holds its picture, name and level.
      const card = parts.get(`p${n}`)
      const { h } = lay(card.kids[0], (ui.sideWidth - (ui.size.isSmall ? 28 : 44) - 16) / 3, [])
      if (h > card.h[0]) wrong.push(`${m.name}: ${h} high in ${card.h[0]}`)
      if (!says[0].startsWith(`Swap with ${m.name}, Lv\u00a0100`)) wrong.push(`${m.species}: ${says}`)
    }
  }
  assert.deepEqual(first(wrong), [0, []])
})

// What one is told of in each situation: on its tiles, and by the act behind them.
const says = (it: Page, id: string): string => it.parts.get(id)?.accessibility_label?.[0] ?? `no ${id}`
const words = (it: Page, id: string): string[] => {
  const read = (el: any): string[] => (typeof el === 'string' ? [el] : el.of.kids.flatMap(read))
  return read({ of: it.parts.get(id) })
}
const lead = (species: string, level: number, more: Partial<Member> = {}, save: Partial<Save> = {}) =>
  deskFor({
    ...SAVES.kanto,
    bag: {},
    dex: ALL_SEEN,
    party: [inParty('it', species, level, more), ...SAVES.kanto.party.slice(1)],
    ...save,
  })
const BIG = [1180, 797]
for (const view of ['party', 'box'] as const) {
  const of = (desk: Desk, more: Partial<BoxPlace> = {}) => page(view, desk, 'it', BIG, more)
  test(`${view}: how it evolves, now, later, by what it takes and never`, () => {
    const cases: [string, Desk, id: string, label: RegExp, word: string, told: unknown][] = [
      [
        'later',
        lead('charmeleon', 29),
        'way-0',
        /^Evolves into Charizard\. Evolves at Lv\s36\.$/,
        'Charizard',
        undefined,
      ],
      [
        'ready',
        lead('charmeleon', 36),
        'grow-6-regular',
        /^Evolve into Charizard$/,
        'Evolve',
        { set: { ask: 'evolve 6 regular' } },
      ],
      [
        'a stone in the Bag',
        lead('pikachu', 20, {}, { bag: { 'thunder-stone': 1 } }),
        'grow-26-regular-thunder-stone',
        /^Evolve into Raichu\. Uses your Thunder Stone$/,
        'Evolve',
        { set: { ask: 'evolve 26 regular thunder-stone' } },
      ],
      [
        'no stone',
        lead('pikachu', 20),
        'lack-thunder-stone',
        /^Buy Thunder Stone in the Mart\. .+ into Raichu$/,
        view === 'party' ? 'Buy Thunder Stone' : 'Buy',
        { go: { to: 'mart', at: 'thunder-stone' } },
      ],
      [
        'a trade',
        lead('machoke', 38),
        'lack-linking-cord',
        /^Buy Linking Cord in the Mart\. .+ into Machamp$/,
        view === 'party' ? 'Buy Linking Cord' : 'Buy',
        { go: { to: 'mart', at: 'linking-cord' } },
      ],
      [
        'friendship, not seen',
        lead('golbat', 30, { togetherMs: 1 }, { dex: {} }),
        'way-0',
        /^Evolves into one you haven't seen, No\. 169\. .*friendship/,
        '???',
        undefined,
      ],
      ['fully evolved', lead('charizard', 100), 'grown', /^Fully evolved$/, 'Fully evolved', undefined],
      ['never', lead('tauros', 30), 'grown', /^Doesn't evolve$/, "Doesn't evolve", undefined],
      [
        'switched off',
        lead('charmeleon', 36, { heldItem: 'everstone' }),
        'still',
        /^Let it evolve$/,
        'Let it evolve',
        { act: { do: 'take', id: 'it', item: 'everstone' } },
      ],
    ]
    for (const [name, desk, id, label, word, act] of cases) {
      const it = of(desk)
      assert.match(says(it, id), label, name)
      assert.ok(words(it, id).includes(word), `${name}: ${words(it, id)}`)
      if (act) assert.deepEqual(it.press(id), act, name)
      // Text at rest is words, not sentences.
      const long = [...it.parts.keys()].flatMap(id =>
        /^(way|grow|lack|grown|still|item|candy)/.test(id) ? words(it, id) : [],
      )
      assert.deepEqual(
        long.filter(text => /[.!]$/.test(text) || text.length > 24),
        [],
        name,
      )
    }
  })
  test(`${view}: what it holds and the Rare Candy`, () => {
    const egg = of(lead('charmeleon', 29, { heldItem: 'lucky-egg' }, { bag: { 'rare-candy': 3 } }))
    assert.match(says(egg, 'item'), /^Take Lucky Egg\. .+XP/)
    assert.deepEqual(words(egg, 'item'), ['Lucky Egg', 'Take'])
    assert.deepEqual(egg.press('item'), { act: { do: 'take', id: 'it', item: 'lucky-egg' } })
    assert.deepEqual(words(egg, 'candy'), ['3', 'Rare Candy', 'Use'])
    const none = of(lead('charmeleon', 29))
    assert.deepEqual([words(none, 'item'), says(none, 'item')], [['Give item'], 'Give item'])
    assert.deepEqual(words(none, 'candy'), [view === 'box' ? 'No candy' : 'No Rare Candy'])
    assert.equal(says(none, 'candy'), 'Use Rare Candy. You have no Rare Candy.')
    const top = of(lead('charizard', 100, {}, { bag: { 'rare-candy': 999 } }))
    assert.deepEqual(words(top, 'candy'), ['999', 'Rare Candy', 'Max level'])
    const giving = of(lead('charmeleon', 29), { edit: 'item' })
    assert.ok(giving.texts.includes('Nothing in your Bag can be held.') && giving.texts.includes('Buy one'))
  })
  test(`${view}: who leads, and the last one, are told why not`, () => {
    const desk = lead('charmeleon', 29)
    assert.equal(says(of(desk), 'lead'), 'Leads now. It leads now.')
    assert.equal(says(page(view, desk, 'p1', BIG), 'lead'), 'Make lead')
    const one = lead('charmeleon', 29, {}, { party: [inParty('it', 'charmeleon', 29)] })
    assert.equal(says(of(one), 'tobox'), 'Move to box. Your party needs at least one.')
    const { ui } = of(one)
    ui.open = 'more'
    const open = drawn(
      VIEWS[view],
      one,
      { ...VIEWS[view].start(one), at: 'it' } as BoxPlace,
      BIG as [number, number],
      null,
      undefined,
      ui,
    )
    const rows = [0, 1, 2, 3, 4].map(i => says(open, `more-${i}`))
    assert.match(rows[0]!, /^Friendship \d+%\. Together for .+, \d+ xp to Lv 30$/)
    assert.deepEqual(rows.slice(1), [
      'Give nickname',
      'Stop it evolving',
      'Open in Pokédex',
      'Release…. Your party needs at least one.',
    ])
  })
}

test('the shape of one not seen can be told on the yellow of a tile that is ready, in light and dark', () => {
  const inks = new Set<string>()
  const desk = lead('golbat', 30, {}, { dex: {} })
  const s = { ...party.start(desk), at: 'it' }
  drawn(party, desk, s, BIG as [number, number], null, (_, { ink }) => (ink && inks.add(ink), null))
  assert.equal(inks.size, 1)
  for (const ink of inks)
    for (const ground of ['#101010', '#ffffff'])
      assert.ok(contrast(ink, paletteFor(ground).family.party.fill) >= 3, ink)
})

test('the signs in place of pictures still on their way have the ink of a tile that is ready', () => {
  const wrong = new Set<string>()
  let count = 0
  const read = (el: any, { fill, ink }: { fill: string; ink: string }, isOn = false): void => {
    if (!el?.of) return
    const { svg, bg, text_color, kids } = el.of
    const isReady = bg ? bg[0] === fill : isOn
    if (svg && isReady && ++count && text_color[0] !== ink) wrong.add(`${svg} ${text_color[0]}`)
    for (const kid of kids) read(kid, { fill, ink }, isReady)
  }
  for (const species of ['golbat', 'pikachu', 'eevee', 'kirlia'])
    for (const view of ['party', 'box'] as const)
      for (const more of [{}, { edit: 'evo' }] as Partial<BoxPlace>[]) {
        const { ui, whole } = page(view, lead(species, 40, {}, { dex: {}, bag: EVERYTHING }), 'it', BIG, more)
        for (const el of whole) read(el, ui.p.family[ui.family])
      }
  assert.ok(count > 8, `${count}`)
  assert.deepEqual([...wrong], [])
})

test('in the PC Box the one of the party that is chosen has its frame, and no other', () => {
  const desk = lead('golbat', 40)
  const isFramed = (el: any, ink: string): boolean =>
    Boolean(el?.of) &&
    ((el.of.border?.[0] > 0 && el.of.border_color?.[0] === ink) || el.of.kids.some((kid: any) => isFramed(kid, ink)))
  for (const at of [...desk.party, desk.box[0]!].map(m => m.id)) {
    const { ui, parts } = page('box', desk, at, BIG)
    const framed = desk.party.filter(m => isFramed({ of: parts.get(m.id) }, ui.p.ink)).map(m => m.id)
    assert.deepEqual(framed, desk.party.some(m => m.id === at) ? [at] : [])
  }
})

test('a friendship still to be made is told as so much of 100%, or in the old words where that has no room', () => {
  const wrong: string[] = []
  const told = new Map<string, Set<string>>()
  let kinds = 0
  for (const [species, form] of KINDS)
    for (const gender of ['male', 'female'] as const) {
      const ways = stagesOf(species, form, gender).filter(({ way }) => way.kind === 'friendship')
      if (!ways.length) continue
      kinds++
      for (const percent of [0, 50, 100]) {
        const more = { form, gender, togetherMs: (FRIENDSHIP_MS * percent) / 100 }
        const desk = deskFor({ ...SAVES.kanto, dex: ALL_SEEN, bag: {}, party: [inParty('it', species, 5, more)] })
        for (const view of ['party', 'box'] as const)
          for (const size of [...WINDOWS, ...SIZES]) {
            let one = page(view, desk, 'it', size)
            const isBehind = one.ids.includes('ways')
            if (isBehind) one = page(view, desk, 'it', size, { edit: 'evo' })
            const who = `${species}/${form} ${gender} ${percent}% ${view} ${size}`
            if (!isBehind) wrong.push(...wrongs(one, size, view).map(it => `${who}: ${it}`))
            for (const [id, of] of one.parts) {
              if (!/^(way|grow|lack)-/.test(id) || !of.w) continue
              const over: string[] = []
              lay({ of }, of.w[0], over)
              if (over.length) wrong.push(`${who} ${id}: ${over}`)
            }
            const hearts = one.texts.filter(it => it.startsWith('♥'))
            for (const it of hearts) {
              // Whole with the 100, or as it was: never a part of each.
              // Whole with the 100, or as it was; a narrow tile says 'day' without its 'by', and no number.
              const either = `^♥(\\u00a0${percent}(\\u00a0of\\u00a0100%$|%|$| )|\\s(day|night)$)`
              if (!new RegExp(either).test(it)) wrong.push(`${who}: ${it}`)
              // A heart and its number alone have the whole under them.
              if (/\d$/.test(it) && one.texts[one.texts.indexOf(it) + 1] !== 'of\u00a0100%')
                wrong.push(`${who}: ${it} alone`)
            }
            told.set(`${view} ${size}`, new Set([...(told.get(`${view} ${size}`) ?? []), ...hearts]))
          }
      }
    }
  assert.ok(kinds >= 18, `${kinds}`)
  assert.deepEqual(first(wrong), [0, []])
  const large = told.get(`party ${BIG}`)!
  for (const it of ['♥\u00a00\u00a0of\u00a0100%', '♥\u00a050']) assert.ok(large.has(it), [...large].join(' | '))
})

test('Riolu says how far it is of 100%, and under it when', () => {
  const desk = deskFor({ ...SAVES.kanto, bag: {}, party: [inParty('it', 'riolu', 12, { togetherMs: 0 })] })
  const { texts } = page('party', desk, 'it', BIG)
  const at = texts.indexOf('♥\u00a00\u00a0of\u00a0100%')
  assert.deepEqual(texts.slice(at, at + 2), ['♥\u00a00\u00a0of\u00a0100%', 'by day'])
})
