// The Pokédex window: what it lists, finds, says and leads to, on every sample save; and its drawing, on a stand-in for
// Herdr that keeps what elements were told.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

import type { Desk } from '../../src/game/desk'
import { deskOf, familyOf } from '../../src/game/desk-read'
import { LANDSCAPES, PHASES } from '../../src/game/backdrop'
import { drawWild, isWildForm, typesOf, weightOf } from '../../src/game/encounter'
import { evolvers, stagesOf } from '../../src/game/evolutions'
import { itemName, ITEMS } from '../../src/game/items'
import { DUSK_VISITORS, FULL_MOON } from '../../src/game/moon'
import { RARITIES, rarityOf } from '../../src/game/rarity'
import { displayName, MAX_BOX, speciesName, titleCase, xpForLevel } from '../../src/game/save'
import type { Member } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { regionOf, speciesIn, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import type { Choice, Goal, Hands } from '../../src/herdr/window'
import type { DexPlace } from '../../src/herdr/view-dex'
import { boxed, deskFor, SAVES, saveOf, SCENES } from '../desk-sample'
import { boxOf } from './box-of'

const HERDR = `
  const el = of => new Proxy(of, { get: (_, k) => k === 'of' ? of : (...a) => {
    if (k === 'when') return a[0] ? a[1](el(of)) : el(of)
    if (k === 'child' || k === 'children' || k === 'content') of.kids.push(...a.flat(9))
    else of[k] = a
    return el(of)
  } })
  export const div = () => el({ kids: [] }), h_flex = () => el({ kids: [], isRow: true }), v_flex = div
  export const image = path => div().colour(path), svg = path => div().line(path)
  export class View {}
  export const Input = { new: div }, Scrollbar = { vertical: div }, Popup = { new: (_id, trigger) => div().child(trigger) }
  export const v_virtual_list = div
  const handle = () => ({ offset: () => ({ x: 0, y: 0 }), content_size: () => ({ height: 900 }), viewport_size: () => ({ height: 300 }), scroll_to_item() {}, release() {} })
  export const ScrollHandle = { new: handle }, VirtualListScrollHandle = { new: handle }
  export const InputState = { new: () => ({ on() {}, focus() {}, release() {}, value: () => '', set_value() {} }) }
  export const settings = () => ({ zoom: 1 }), theme = () => ({ background: '#101010' }), window = () => ({ platform: 'macos', viewport: { width: 1000, height: 800 } })`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(HERDR)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})
const { dex, standingOf, countsOf, whereOf, chainsOf, ownChains, roomIn, looked } =
  await import('../../src/herdr/view-dex')
const { Field, paintOf, typeIcon, Ui, widthOf } = await import('../../src/herdr/kit')
const { iconFiles } = await import('../../src/herdr/icons')

const NAMES = Object.keys(SPECIES)
const DAY = 86_400_000
const desks = Object.fromEntries(Object.entries(SAVES).map(([name, save]) => [name, deskFor(save)])) as Record<
  keyof typeof SAVES,
  Desk
>
const all = Object.entries(desks)
const everything = (caught: boolean) =>
  deskFor(saveOf({ [caught ? 'released' : 'sighted']: NAMES, tickets: TRAVEL_REGIONS.slice(1).map(r => r.id) }))
const at = (more: Partial<DexPlace> = {}): DexPlace => ({ at: '', q: '', region: 'kanto', show: 'all', ...more })
const keys = (s: DexPlace, desk: Desk) => dex.list(s, desk).flatMap(g => g.keys)
const page = (desk: Desk, number: number) => desk.page(number)!

// ── Drawing, without a screen ──

type Drawn = { ui: InstanceType<typeof Ui>; texts: string[]; speech: string[]; went: Goal[]; set: Partial<DexPlace>[] }
const cx = {
  notify() {},
  new: () => ({ set_props() {} }),
  focus_handle: () => ({ focus() {}, is_focused: () => true }),
  bind_keys() {},
} as any
function draw(
  s: DexPlace,
  desk: Desk,
  { off = null as string | null, size = [960, 640], back = undefined as any } = {},
) {
  const ui = new Ui(cx, size[0]!, size[1]!)
  ui.begin('dex')
  const [went, set]: [Goal[], Partial<DexPlace>[]] = [[], []]
  const asked: [string, number, string | undefined][] = []
  const hands: Hands<DexPlace> = {
    desk,
    s,
    ui,
    off,
    set: next => void set.push(next),
    act: () => assert.fail('nothing final without its question'),
    go: goal => void went.push(goal),
    deal: (choice: Choice<DexPlace>) => ({
      label: choice.label,
      ...(choice.off ? { off: choice.off } : {}),
      onPress: () =>
        void ('go' in choice ? went.push(choice.go) : 'set' in choice ? set.push(choice.set) : assert.fail()),
    }),
    isLinked: false,
    unlink() {},
    family: number => familyOf(desk, number),
    picture: (species, { size, form, ink }) => (
      asked.push([species, size, form, ink]),
      ink ? `${ink} ${species}` : species
    ),
    back,
    list: () => ({ of: { kids: ['<list>'] } }) as any,
    line: () => assert.fail('no line here'),
    field: () => new Field('', () => {}),
  }
  const { children, side } = dex.draw(hands)
  const isShape = (path: string) => [ui.p.silhouette, ui.p.shade].some(ink => path.startsWith(`${ink} `))
  const [texts, speech, coloured]: string[][] = [[], [], []] as [string[], string[], string[]]
  const read = (it: any): void => {
    if (typeof it === 'string') return void (it && texts!.push(it))
    if (!it?.of) return
    coloured!.push(...(it.of.colour ?? []).filter((path: string) => !isShape(path)))
    speech!.push(...(it.of.accessibility_label ?? []), ...(it.of.tooltip ?? []))
    it.of.kids.forEach(read)
  }
  ;[...children, side].forEach(read)
  return { ui, texts: texts!, speech: speech!, coloured: coloured!, went, set, hands, asked } satisfies Drawn & {
    hands: unknown
    asked: unknown
    coloured: unknown
  }
}
const press = ({ ui }: Drawn, id: string) => {
  const stop = ui.stops.find(s => s.id === id)
  assert.ok(stop, `${id} is not among ${ui.stops.map(s => s.id).join(' ')}`)
  // A click of its own.
  ui.heard('click', 1)
  stop.press!(cx)
}

// All that is drawn, and the words on one of them.
const drawn = (it: any): any[] => (it?.of ? [it.of, ...it.of.kids.flatMap(drawn)] : [])
const wordsOn = (it: any): string => (typeof it === 'string' ? it : ((it.of ?? it).kids ?? []).map(wordsOn).join(''))
const buttonsOf = ({ hands }: ReturnType<typeof draw>, id: RegExp) =>
  drawn(dex.draw(hands).side)
    .filter(of => id.test(of.id?.[0]))
    .map(wordsOn)

// ── Where it starts, and the list ──

test('the list of regions has a bar that always shows: in a zoomed window not all nine are in sight', () => {
  const { hands } = draw(at({ isPicking: true }), desks.sinnoh, { size: [650, 408] })
  const bars = dex
    .draw(hands)
    .children.flatMap(drawn)
    .filter(of => of.mode?.[0] === 'always')
  assert.equal(bars.length, 1)
})

test('it opens in the region you are in, on the first one caught there', () => {
  for (const [name, desk] of all) {
    const s = dex.start(desk)
    const here = desk.regions.find(r => r.isHere)!
    assert.equal(s.region, here.id, name)
    const rows = desk.dex(here.id)
    assert.equal(s.at, `${(rows.find(r => r.state === 'caught') ?? rows[0]!).number}`, name)
    assert.ok(keys(s, desk).includes(s.at))
  }
})

test('both lines of every region fit its row, at every size', () => {
  const [high, tight]: [(of: any, name: string) => number, string[]] = [(of, name) => of[name]?.[0] ?? 0, []]
  for (let [width, height] of [
    [616, 376],
    [640, 480],
    [800, 640],
    [801, 460],
    [960, 640],
    [1180, 780],
  ] as [number, number][]) {
    const { hands } = draw(at({ isPicking: true }), desks.sinnoh, { size: [width, height] })
    const rows = dex
      .draw(hands)
      .children.flatMap(drawn)
      .filter(of => /^region-/.test(of.id?.[0]))
    assert.equal(rows.length, 9)
    for (const of of rows) {
      const lines = of.kids.map(({ of: line }: any) => {
        const size = Math.max(...drawn({ of: line }).map(it => high(it, 'text_size')), 0) || high(of, 'text_size')
        return Math.max(16, size * (high(of, 'line_height') || 1.618))
      })
      const needs = lines.reduce((sum: number, it: number) => sum + it, 0) + high(of, 'gap') + 2 * high(of, 'border')
      if (needs > high(of, 'h')) tight.push(`${width}x${height} ${of.id[0]}: ${needs} in ${high(of, 'h')}`)
    }
  }
  assert.deepEqual(tight, [])
})

test('every region lists its own numbers in order, and All lists the 905 under their regions', () => {
  for (const [, desk] of all) {
    for (const r of desk.regions) {
      const [group, ...more] = dex.list(at({ region: r.id }), desk)
      assert.deepEqual([group!.title, more.length], [undefined, 0])
      assert.deepEqual(
        group!.keys,
        Array.from({ length: r.total }, (_, i) => `${r.first + i}`),
      )
    }
    const groups = dex.list(at({ region: 'all' }), desk)
    assert.equal(groups.flatMap(g => g.keys).length, 905)
    assert.equal(groups.length, 8)
    assert.equal(groups[0]!.title, 'Kanto')
  }
  const titles = dex.list(at({ region: 'all' }), desks.sinnoh).map(g => g.title)
  assert.deepEqual(titles.slice(3, 5), ['Sinnoh', 'Unova, not reached yet'])
})

test('the filters split a region without a rest, and their counts are what they leave', () => {
  for (const [name, desk] of all)
    for (const region of ['all', 'kanto', 'galar'] as const) {
      const counts = countsOf(at({ region }), desk)
      assert.equal(counts.unseen + counts.seen + counts.caught, counts.all, name)
      for (const show of ['all', 'unseen', 'seen', 'caught'] as const) {
        const left = keys(at({ region, show }), desk)
        assert.equal(left.length, counts[show])
        if (show !== 'all') assert.ok(left.every(n => page(desk, +n).state === show))
      }
    }
})

// ── Search ──

test('a search goes through every region, the one shown first, and says which', () => {
  const desk = desks.sinnoh
  const groups = dex.list(at({ region: 'johto', q: 'an' }), desk)
  assert.ok(groups.length > 2)
  assert.equal(groups[0]!.title, 'Johto')
  assert.equal(groups[1]!.title, 'Kanto')
  assert.ok(groups.every(g => g.keys.length))
  assert.deepEqual(dex.list(at({ q: 'greninja' }), desk), [{ title: 'Kalos, not reached yet', keys: ['658'] }])
})

test('a number with or without its #, a name, a nickname; one not seen only by its number or whole name', () => {
  const desk = desks.kanto
  assert.deepEqual(keys(at({ q: '#025' }), desk), ['25'])
  assert.ok(keys(at({ q: '25' }), desk).includes('25'))
  assert.deepEqual(keys(at({ q: 'volt' }), desk).includes('25'), true)
  assert.deepEqual(keys(at({ q: 'mochi' }), desk), ['133'])
  const unseen = desk.dex('kanto').find(r => r.state === 'unseen')!
  const name = NAMES[unseen.number - 1]!
  assert.ok(keys(at({ q: name }), desk).includes(`${unseen.number}`))
  assert.ok(!keys(at({ q: name.slice(0, -1) }), desk).includes(`${unseen.number}`))
  for (const q of ['No. 25', 'No.025', 'no 025', '#25', '# 025'])
    assert.equal(keys(at({ q }), desk)[0], '25', `“${q}”, as the window writes it`)
  assert.ok(draw(at({ q: 'No. 906' }), desk).texts.includes('No Pokémon has number “906”'))
  assert.deepEqual(keys(at({ q: 'nidoran' }), desks.newPlayer), ['29', '32'])
  // Nothing typed yet.
  for (const q of ['', '  ', '#']) assert.equal(keys(at({ q }), desk).length, 151)
})

test('a number is found with any count of leading zeros up to four digits, and as the window writes it', () => {
  const desk = everything(false)
  const found = (q: string) => desk.search(q).rows.map(r => r.number)
  for (let n = 1; n <= NAMES.length; n++)
    for (const digits of [1, 2, 3, 4].map(width => `${n}`.padStart(width, '0')))
      for (const q of [digits, `#${digits}`, `No. ${digits}`]) assert.ok(found(q).includes(n), `“${q}”`)
  // Four digits name one, and no more.
  assert.deepEqual(found('0025'), [25])
  assert.deepEqual([found('0'), found('0906'), found('00025')], [found('0').filter(n => n < 100), [], []])
})

test('a search and a filter work together', () => {
  const desk = desks.kanto
  const counts = countsOf(at({ q: 'a' }), desk)
  assert.ok(counts.seen && counts.caught)
  assert.equal(keys(at({ q: 'a', show: 'caught' }), desk).length, counts.caught)
})

// ── Links ──

test('a link shows what it leads to, in a clean list', () => {
  const desk = desks.sinnoh
  const mine = at({ at: '5', q: 'char', show: 'caught', isPicking: true })
  const to = (goal: Omit<Extract<Goal, { to: 'dex' }>, 'to'>, s = mine) => dex.arrive(s, { to: 'dex', ...goal }, desk)
  const eevee = to({ at: '470' })
  assert.deepEqual(
    [eevee.at, eevee.region, eevee.show, eevee.q, eevee.isPicking],
    ['470', 'sinnoh', 'all', '', undefined],
  )
  assert.equal(to({ at: '470' }, at({ region: 'all' })).region, 'all', 'All shows it too')
  const left = to({ region: 'sinnoh', isUnseen: true })
  assert.deepEqual([left.region, left.show], ['sinnoh', 'unseen'])
  assert.equal(left.at, keys(left, desk)[0])
  assert.equal(page(desk, +left.at).state, 'unseen')
  const johto = to({ region: 'johto' })
  assert.equal(johto.region, 'johto')
  assert.ok(keys(johto, desk).includes(johto.at))
  // From a Pokémon of a newer version.
  assert.ok(keys(to({ at: 'null' }), desk).includes(to({ at: 'null' }).at))
  assert.deepEqual(mine, at({ at: '5', q: 'char', show: 'caught', isPicking: true }), 'what it was given is as it was')
})

test('a link to those not seen, where all are seen, chooses nobody', () => {
  assert.equal(dex.arrive(at(), { to: 'dex', region: 'kanto', isUnseen: true }, everything(false)).at, '')
})

test('Escape shuts the regions, and coming back finds them shut', () => {
  const open = at({ isPicking: true })
  assert.equal({ ...open, ...dex.escape!(open) }.isPicking, false)
  assert.equal(dex.escape!(at({ q: 'a' })), null)
  assert.deepEqual(dex.leave!(at({ isPicking: true, at: '4' })), at({ at: '4' }))
})

test('what one is called, and nobody for what is no number', () => {
  assert.equal(dex.nameOf('25', desks.kanto), 'Pikachu')
  assert.equal(dex.nameOf('658', desks.kanto), 'No. 658')
  for (const key of ['0', '906', 'x', '1.5', '']) assert.equal(dex.nameOf(key, desks.kanto), null, key)
})

// ── How far, and what comes next ──

test('how far a region is agrees with its cards, and says what opens the next one', () => {
  for (const [name, desk] of all)
    for (const r of desk.regions) {
      const { seen, caught, total } = standingOf(r.id, desk)
      const counts = countsOf(at({ region: r.id }), desk)
      assert.deepEqual([total, seen, caught], [counts.all, counts.seen + counts.caught, counts.caught], name)
    }
  const kanto = standingOf('kanto', desks.kanto)
  assert.equal(kanto.goal, 91)
  assert.deepEqual(kanto.link, {
    label: `${91 - kanto.seen} more to see opens Johto`,
    go: { to: 'region', at: 'johto' },
  })
  assert.deepEqual(standingOf('sinnoh', desks.sinnoh).link, {
    label: 'The Unova ticket is on sale',
    go: { to: 'region', at: 'unova' },
  })
  // Behind you, nothing is asked any more.
  assert.deepEqual(
    [standingOf('johto', desks.sinnoh).link, standingOf('johto', desks.sinnoh).goal],
    [undefined, undefined],
  )
  assert.deepEqual(standingOf('kalos', desks.sinnoh).link, {
    label: 'How to open Kalos',
    go: { to: 'region', at: 'kalos' },
    isLocked: true,
  })
  assert.equal(standingOf('kanto', desks.undecided).link, undefined, 'an old save chooses first')
  assert.equal(standingOf('galar', desks.allRegions).link, undefined)
})

test('a region or all of them complete says so, and all is the sum of the eight', () => {
  assert.equal(standingOf('kanto', desks.allRegions).done, 'All caught')
  assert.equal(standingOf('hoenn', desks.allRegions).done, undefined)
  assert.equal(standingOf('all', everything(false)).done, 'All seen')
  assert.equal(standingOf('all', everything(true)).done, 'All caught')
  for (const [, desk] of all) {
    const { seen, caught, total, link } = standingOf('all', desk)
    assert.deepEqual([seen, total, link], [desk.regions.reduce((n, r) => n + r.seen, 0), 905, undefined])
    assert.equal(caught, desk.dex().filter(r => r.state === 'caught').length)
  }
})

// ── A species' page ──

test('where to look: only what the odds of the game back', () => {
  const desk = desks.kanto
  assert.equal(whereOf(page(desk, 4), desk).text, 'Lives in Kanto. Most often in the hills, by day.')
  assert.equal(
    whereOf(page(desks.allRegions, 150), desks.allRegions).text,
    'Lives in Kanto. Turns up anywhere, at dusk, night or dawn.',
  )
  assert.equal(whereOf(page(desk, 4), desk).now, 'Now: by the lake, by day.')
  assert.deepEqual(whereOf(page(desk, 4), desk).sign, { text: 'Can come now', icon: 'clock' })
  assert.deepEqual(whereOf(page(desk, 129), desk).sign, { text: 'Best time now', icon: 'ok', isGood: true })
  assert.equal(whereOf(page(desk, 4), desk).link, undefined)
  assert.deepEqual(whereOf(page(desk, 658), desk), {
    text: whereOf(page(desk, 658), desk).text,
    sign: { text: 'Not yet', icon: 'lock' },
    link: { label: 'How to open Kalos', go: { to: 'region', at: 'kalos' } },
  })
  assert.deepEqual(whereOf(page(desks.sinnoh, 4), desks.sinnoh).link, {
    label: 'You are in Sinnoh. Sail to Kanto',
    go: { to: 'region', at: 'kanto' },
  })
  for (let n = 1; n <= 905; n++)
    assert.match(whereOf(page(desk, n), desk).text, /^Lives in \w+\. (Most often|Turns up) [\w ,]+\.$/)
})

const LIST = NAMES.map(name => ({ name, forms: ['regular', ...Object.keys(SPECIES[name]!.forms)] }))
const KINDS = LIST.flatMap(({ name, forms }, i) => forms.map(form => ({ species: name, form, number: i + 1 })))

test('where, when and whether each comes now is what the game draws by: every kind, landscape, time and moon', () => {
  assert.equal(KINDS.length, 905 + 424)
  const save = saveOf({ sighted: NAMES, party: SAVES.kanto.party, tickets: TRAVEL_REGIONS.slice(1).map(r => r.id) })
  const moments = LANDSCAPES.flatMap(landscape => PHASES.map(phase => ({ landscape, phase })))
  const wrong: string[] = []
  const drawnOnce = new Set<string>()
  for (const { id: current } of TRAVEL_REGIONS) {
    const its = KINDS.filter(it => regionOf(it.species)!.id === current)
    const others = KINDS.filter(it => regionOf(it.species)!.id !== current)
    const desks = moments.map(now =>
      deskOf({ save: { ...save, journey: { ...save.journey, current } }, cash: 0, now, isFullMoon: false }),
    )
    const wheres = moments.map(now => ({ ...now, dex: {}, region: current }))
    const odds = new Map(its.map(it => [it, wheres.map(where => weightOf(it.species, it.form, where))]))
    const visits = (it: (typeof its)[number], phase: string) =>
      phase === 'dusk' && it.form === 'regular' && DUSK_VISITORS.includes(it.species)
    wheres.forEach((where, m) => {
      // Who the game's own draw answers with, from the middle of each one's share: past the moon's visitor, then rare or
      // common.
      const sums = { true: 0, false: 0 }
      const isRare = (species: string) => SPECIES[species]!.tier !== 'common'
      const total = (rare: boolean) =>
        its.reduce((n, it) => n + (isRare(it.species) === rare ? odds.get(it)![m]! : 0), 0)
      const totals = { true: total(true), false: total(false) }
      for (const it of its) {
        const rare = `${isRare(it.species)}` as 'true' | 'false'
        const w = odds.get(it)![m]!
        const share = (sums[rare] + w / 2) / totals[rare]
        sums[rare] += w
        const page = desks[m]!.page(it.number, it.form)!
        const { sign, link } = whereOf(page, desks[m]!)
        const name = `${it.species}:${it.form} ${where.landscape} ${where.phase}`
        if (link || page.isWild !== w > 0 || (sign.text === 'Never in the wild') === w > 0) wrong.push(name)
        if (!w) continue
        for (let moon = 0; moon < 8; moon++) {
          const isAsked = where.phase === 'dusk' || (where.phase === 'night' && moon === FULL_MOON)
          const rolls = [...(isAsked ? [0.999] : []), rare === 'true' ? 0 : 0.5, share]
          const pick = drawWild(LIST, { ...where, moon }, () => rolls.shift()!)
          if (pick?.species !== it.species || pick.form !== it.form) wrong.push(`${name}, moon ${moon}: never drawn`)
          else drawnOnce.add(`${it.species}:${it.form}`)
        }
        // The best is where and when nothing else beats it; the few that come at dusk before all others, then.
        const most = Math.max(...odds.get(it)!)
        const isBest =
          DUSK_VISITORS.includes(it.species) && it.form === 'regular'
            ? visits(it, where.phase) &&
              w === Math.max(...wheres.flatMap((o, k) => (o.phase === 'dusk' ? odds.get(it)![k]! : [])))
            : w === most
        if (sign.text !== (isBest ? 'Best time now' : 'Can come now')) wrong.push(`${name}: ${sign.text}`)
        // Each landscape and time shown, held against each that is not.
        const at = (o: object) => weightOf(it.species, it.form, { ...where, ...o })
        const good = page.places.map(landscape => at({ landscape }))
        const rest = LANDSCAPES.filter(l => !page.places.includes(l)).map(landscape => at({ landscape }))
        if (Math.min(...good) <= Math.max(...rest) || new Set(good).size > 1) wrong.push(`${name}: its landscapes`)
        if (!good.length && new Set(rest).size > 1) wrong.push(`${name}: has a landscape`)
        const time = (phase: string) => (visits(it, phase) ? Infinity : at({ phase }))
        const [times, no] = [page.times.map(time), PHASES.filter(p => !page.times.includes(p)).map(time)]
        if (Math.min(...times) <= Math.max(...no) || new Set(times).size > 1) wrong.push(`${name}: its times`)
        if (!times.length && new Set(no).size > 1) wrong.push(`${name}: has a time`)
      }
    })
    // Of another region nobody is drawn, and nobody is said to come.
    for (const it of others) {
      const { sign, link } = whereOf(desks[0]!.page(it.number, it.form)!, desks[0]!)
      if (isWildForm(it.species, it.form) ? sign.text !== 'Not here' || !link : sign.text !== 'Never in the wild')
        wrong.push(`${it.species}:${it.form} from ${current}: ${sign.text}`)
    }
  }
  assert.deepEqual([wrong.length, wrong.slice(0, 12)], [0, []])
  assert.equal(drawnOnce.size, KINDS.filter(it => isWildForm(it.species, it.form)).length)
})

test('nobody is said to come while they rest, before there is a partner, or where no ticket leads', () => {
  const signs = (desk: Desk) => new Set(KINDS.map(it => whereOf(desk.page(it.number, it.form)!, desk).sign.text))
  assert.deepEqual([...signs(deskFor({ ...SAVES.kanto, isOff: true }))].sort(), [
    'Never in the wild',
    'Not now',
    'Not yet',
  ])
  assert.deepEqual([...signs(desks.newPlayer)], ['Not yet'])
  const its = whereOf(page(desks.newPlayer, 4), desks.newPlayer)
  assert.equal(its.now, 'Wild Pokémon come once you have a partner.')
})

const partOf = (of: any, id: string): any => drawn(of).find(it => it.id?.[0] === id)
const sizes = [
  [1180, 780],
  [960, 640],
  [640, 480],
  [616, 376],
]
test('the page of every kind tells its own rarity, types, picture, evolutions and places, and all of it fits', () => {
  const desk = everything(true)
  const wrong: string[] = []
  let steps = 0
  for (const { species, form, number } of KINDS) {
    const name = `${species}:${form}`
    const shown = desk.page(number, form)!
    const { chains } = ownChains(shown, familyOf(desk, number), desk)
    // What the game's own table makes of this very form, and by what: no less and no more.
    const all = chains.flatMap(c => c.stages)
    const isIt = (s: { number: number; form: string }) => s.number === number && s.form === form
    const isPlain = !all.flat().some(isIt)
    const after = chains.flatMap(({ stages }) => {
      const at = stages.findIndex(stage =>
        stage.some(s => s.number === number && (isPlain ? s.form === 'regular' : s.form === form)),
      )
      return at < 0 ? [] : (stages[at + 1] ?? [])
    })
    const table = stagesOf(species, form)
    const [told, true_] = [after.map(s => NAMES[s.number - 1]!), table.map(s => s.species)].map(l =>
      [...new Set(l)].sort(),
    )
    if (told!.join() !== true_!.join()) wrong.push(`${name}: becomes ${told}, not ${true_}`)
    for (const s of after)
      for (const { way } of table.filter(it => it.species === NAMES[s.number - 1])) {
        const words = s.ways.flatMap(w => [w.words, w.item ?? '', ...w.marks.map(m => m.says)]).join(' | ')
        if (
          way.kind === 'level' &&
          !after.filter(o => o.number === s.number).some(o => o.ways.some(w => w.words.includes(`Lv ${way.level}`)))
        )
          wrong.push(`${name}: ${words}, not level ${way.level}`)
        if ('item' in way && !after.some(o => o.ways.some(w => w.item === way.item)))
          wrong.push(`${name}: ${words}, not ${way.item}`)
        if (way.kind === 'friendship' && !words.includes('Friendship')) wrong.push(`${name}: ${words}, not friendship`)
        steps++
      }
    for (const size of sizes) {
      const it = draw(at({ at: `${number}`, form: `${number}-${form}`, region: 'all' }), desk, { size })
      const { side } = dex.draw(it.hands)
      const { ui } = it
      const room = roomIn(ui)
      const home = partOf(side, 'home')
      const types = typesOf(species, form).map(type => type[0]!.toUpperCase() + type.slice(1))
      const { name: word, hint } = RARITIES[rarityOf(species)!]
      const facts = [
        it.ui.showing.name === displayName(species, form),
        it.speech.includes(`${word}. ${hint}`) && it.texts.includes(word),
        types.every(type => it.texts.includes(type)),
        it.asked[0]![0] === species && it.asked[0]![2] === form,
        paintOf(typesOf(species, form), ui.p.isDark).field === (side as any).of.bg[0],
        home.accessibility_label[0].startsWith(whereOf(shown, desk).text),
        drawn({ of: home }).filter(of => of.id?.[0].startsWith('scene-')).length ===
          (shown.isWild ? shown.places.length : 0),
      ]
      facts.forEach((isSo, i) => isSo || wrong.push(`${name} ${size}: fact ${i}`))
      // Every row of the two tiles, as wide as it is drawn at the most.
      const wide = (el: any): number => {
        const { of } = el
        const own = of?.w?.[0] ?? of?.size?.[0]
        if (typeof own === 'number') return own
        if (of?.max_w?.[0] && typeof of.max_w[0] === 'number') return Math.min(of.max_w[0], boxOf(el).w)
        const kids = (of?.kids ?? []).filter((k: any) => k.of)
        if (!kids.length) return boxOf(el).w
        const pad = 2 * (of.p?.[0] ?? 0) + 2 * (of.border?.[0] ?? 0) + (of.pl?.[0] ?? 0) + (of.pr?.[0] ?? 0)
        return of.isRow && !of.flex_wrap
          ? kids.reduce((n: number, k: any) => n + wide(k) + (of.gap?.[0] ?? 0), pad - (of.gap?.[0] ?? 0))
          : Math.max(...kids.map(wide)) + pad
      }
      for (const [id, most] of [
        ['evolution', room],
        ['home', room + (ui.size.isSmall ? -6 : -8)],
      ] as const)
        // A sentence is broken into lines.
        for (const row of partOf(side, id).kids.filter((it: any) => it.of.kids.some((k: any) => k.of)))
          if (wide(row) > most) wrong.push(`${name} ${size} ${id}: ${wide(row)} in ${most}`)
      // Herdr breaks a line between words only: none is wider than its arrow or its step.
      for (const of of drawn({ of: partOf(side, 'evolution') })) {
        const most = of.w?.[0] ?? of.max_w?.[0]
        if (typeof most !== 'number') continue
        for (const text of [of, ...of.kids.map((k: any) => k.of)].flatMap(
          (o: any) => o?.kids.filter((k: any) => typeof k === 'string') ?? [],
        )) {
          const font = of.text_size?.[0] ?? 0
          for (const word of text.split(' '))
            if (widthOf(word) * font > most) wrong.push(`${name} ${size}: ${word} in ${most}`)
        }
      }
    }
  }
  assert.deepEqual([wrong.length, wrong.slice(0, 20)], [0, []])
  assert.ok(steps > 450, `${steps}`)
})

test('the card of every one seen has the sign of its rarity from Uncommon up, and of one not seen nothing', () => {
  for (const desk of [everything(true), everything(false), desks.newPlayer])
    for (const { number, state } of desk.dex()) {
      const { hands } = draw(at({ at: '1' }), desk)
      const rarity = rarityOf(NAMES[number - 1]!)!
      const says = drawn(dex.cell!(`${number}`, hands, {})).flatMap(of => of.accessibility_label ?? [])
      const { name, hint } = RARITIES[rarity]
      const has = state !== 'unseen' && rarity !== 'common'
      assert.deepEqual(says, has ? [`${name}. ${hint}`] : [], NAMES[number - 1])
      const spoken = dex.speech!(`${number}`, desk)
      assert.equal(
        new RegExp(
          `, (${Object.values(RARITIES)
            .map(r => r.name)
            .join('|')})\\b`,
          'i',
        ).test(spoken),
        has,
        spoken,
      )
      if (has) assert.ok(spoken.includes(`, ${name.toLowerCase()}`), spoken)
    }
})

test('yours of every species: its level, gender and shine are signs, and all of it is said', () => {
  const kinds = [{ gender: 'female' }, { gender: 'male', isShiny: true }, { gender: null, isShiny: true }] as const
  const box = NAMES.map((name, i) => boxed(`b${i}`, name, 1 + (i % 100), kinds[i % 3]!))
  const desk = deskFor(saveOf({ box }))
  for (const [i, name] of NAMES.entries()) {
    const { side } = dex.draw(draw(at({ at: `${i + 1}`, region: 'all' }), desk).hands)
    const chip = partOf(side, `mine-b${i}`)
    const { gender, isShiny } = { isShiny: false, ...kinds[i % 3]! }
    const signs = drawn({ of: chip })
      .slice(1)
      .flatMap(of => of.tooltip ?? [])
    assert.deepEqual(signs, [...(isShiny ? ['Shiny'] : []), ...(gender ? [titleCase(gender)] : [])], name)
    const [said] = chip.accessibility_label
    for (const it of [speciesName(name), `level ${1 + (i % 100)}`, gender ?? '', isShiny ? 'shiny' : ''])
      assert.ok(said.includes(it), `${name}: ${said}`)
  }
})

const steps = (desk: Desk, number: number) =>
  chainsOf(page(desk, number), familyOf(desk, number), desk).map(chain => ({
    title: chain.title,
    stages: chain.stages.map(stage =>
      stage.map(s => {
        const ways = s.ways.map(w =>
          [w.item && `[${itemName(w.item)}]`, w.words, ...w.marks.map(m => `<${m.says}>`), w.region && `{${w.region}}`]
            .filter(Boolean)
            .join(' '),
        )
        return [s.name, ways.join(' or ')].filter(Boolean).join(': ')
      }),
    ),
  }))

test('a chain with every way in the words of the window', () => {
  const desk = everything(true)
  assert.deepEqual(steps(desk, 5), [
    { title: 'Evolution', stages: [['Charmander'], ['Charmeleon: Lv 16'], ['Charizard: Lv 36']] },
  ])
  assert.deepEqual(steps(desk, 133)[0]!.stages, [
    ['Eevee'],
    [
      'Vaporeon: [Water Stone]',
      'Jolteon: [Thunder Stone]',
      'Flareon: [Fire Stone]',
      'Espeon: <Friendship> <By day>',
      'Umbreon: <Friendship> <At night>',
      'Leafeon: [Leaf Stone]',
      'Glaceon: [Ice Stone]',
      'Sylveon: Lv 30',
    ],
  ])
  assert.deepEqual(steps(desk, 265), [
    { title: 'Evolution', stages: [['Wurmple'], ['Silcoon: Lv 7'], ['Beautifly: Lv 10']] },
    { title: 'Evolution', stages: [['Wurmple'], ['Cascoon: Lv 7'], ['Dustox: Lv 10']] },
  ])
  assert.deepEqual(steps(desk, 869)[0]!.stages[1], ['Alcremie: [Strawberry Sweet] Held'])
  assert.deepEqual(steps(desk, 25)[0]!.stages[2], [
    'Raichu: [Thunder Stone]',
    'Raichu (Alola): [Thunder Stone] {alola}',
  ])
  assert.deepEqual(steps(desk, 292)[0]!.stages[1], ['Ninjask: Lv 20', 'Shedinja: Comes along'])
  assert.deepEqual(steps(desk, 226)[0]!.stages[1], ['Mantine: With Remoraid in the party'])
  assert.deepEqual(steps(desk, 675)[0]!.stages[1], ['Pangoro: Lv 32, with a Dark-type in the party'])
  assert.deepEqual(steps(desk, 415)[0]!.stages[1], ['Vespiquen: Lv 21 <Only a female one>'])
  assert.deepEqual(steps(desk, 280)[0]!.stages[2], ['Gardevoir: Lv 30', 'Gallade: [Dawn Stone] <Only a male one>'])
  assert.deepEqual(steps(desk, 855)[0]!.stages[1], ['Polteageist: [Cracked Pot] or [Chipped Pot]'])
  assert.deepEqual(steps(desk, 901)[0]!.stages[2], ['Ursaluna: [Peat Block] Full moon'])
})

test('a form with a family of its own has a chain of its own, on the pages it leads to', () => {
  const desk = everything(true)
  assert.deepEqual(
    steps(desk, 52).map(c => [c.title, c.stages.at(-1)]),
    [
      ['Evolution', ['Persian: Lv 28']],
      ['Evolution, Alola form', ['Persian (Alola): <Friendship>']],
      ['Evolution, Galar form', ['Perrserker: Lv 28']],
    ],
  )
  assert.deepEqual(steps(desk, 863), [{ title: 'Evolution', stages: [['Meowth (Galar)'], ['Perrserker: Lv 28']] }])
  assert.deepEqual(
    steps(desk, 83).map(c => c.title),
    ['Evolution, Galar form'],
    'the plain one evolves into nothing',
  )
  assert.deepEqual(steps(desk, 128), [], 'Tauros')
})

test('every arrow is an evolution that can happen, from the very form it is drawn from', () => {
  const desk = everything(true)
  const mime = { title: 'Evolution', stages: [['Mime Jr.'], ['Mr. Mime: Lv 30']] }
  const rime = [['Mime Jr.'], ['Mr. Mime (Galar): Lv 30 {galar}'], ['Mr. Rime: Lv 42']]
  for (const n of [122, 439]) assert.deepEqual(steps(desk, n), [mime, { title: 'Evolution, Galar form', stages: rime }])
  assert.deepEqual(steps(desk, 866), [{ title: 'Evolution', stages: rime }])
  // The table's own lines: from which form, into which.
  const lines = new Map([...evolvers()].map(l => [`${l.species}:${l.form}`, l.stages]))
  let arrows = 0
  for (let n = 1; n <= 905; n++)
    for (const { stages } of chainsOf(page(desk, n), familyOf(desk, n), desk))
      stages.slice(1).forEach((stage, i) => {
        assert.equal(stages[i]!.length, 1, `${n}: one arrow, from one`)
        const { number, form } = stages[i]![0]!
        const from = NAMES[number - 1]!
        const can = lines.get(`${from}:${form}`) ?? lines.get(`${from}:regular`)
        for (const to of stage) {
          const into = NAMES[to.number - 1]!
          const its = can?.filter(s => s.species === into) ?? []
          // A form the table doesn't name is the plain one, or stays the one it was.
          const isIt = its.some(s =>
            s.form
              ? s.form.startsWith(`${into}-${to.form.replace(/-gmax$/, '')}`)
              : ['regular', form].includes(to.form),
          )
          assert.ok(
            isIt || (its.length && to.form === 'regular'),
            `${from} (${form}) never becomes ${into} (${to.form})`,
          )
          arrows++
        }
      })
  assert.ok(arrows > 900, `${arrows}`)
})

test('every step leads somewhere, is told apart, and tells nothing of one not seen', () => {
  for (const desk of [desks.newPlayer, desks.kanto, desks.sinnoh, everything(true)])
    for (let n = 1; n <= 905; n++) {
      const it = page(desk, n)
      const chains = chainsOf(it, familyOf(desk, n), desk)
      const all = chains.flatMap(c => c.stages.flat())
      assert.equal(new Set(all.map(s => s.id)).size, all.length, `${n}`)
      const here = all.filter(s => s.isHere)
      // The plain Farfetch'd evolves into nothing, so no step is the one shown.
      assert.deepEqual(
        here,
        all.filter(s => s.number === n && s.form === 'regular'),
        `${n}`,
      )
      for (const c of chains) {
        assert.ok(c.stages.length > 1 && c.stages.flat().some(s => s.number === n), `${n}`)
        if (it.state === 'unseen') assert.match(c.title, /^Evolution(, another form)?$/)
      }
      for (const s of all) {
        const { state, region } = page(desk, s.number)
        if (state === 'unseen') assert.equal(s.name, '???')
        assert.equal(s.region?.name, region === it.region ? undefined : desk.regions.find(r => r.id === region)!.name)
        assert.ok(
          s.ways.every(w => w.text && (w.item || w.words || w.marks.length) && !/undefined|region/.test(w.words)),
          JSON.stringify(s.ways),
        )
      }
    }
})

test("an unseen species' page tells its number, where to look and how it evolves, and nothing more", () => {
  for (const desk of [desks.newPlayer, desks.kanto, desks.sinnoh])
    for (const { number, state, region } of desk.dex()) {
      if (state !== 'unseen') continue
      const it = draw(at({ at: `${number}`, region }), desk)
      const text = it.texts.join(' | ')
      const name = NAMES[number - 1]!
      const said = [...it.texts, ...it.speech, ...it.ui.stops.map(s => s.id)]
      assert.ok(
        text.includes('Not seen yet') && text.includes('???') && text.includes(`No. ${`${number}`.padStart(3, '0')}`),
      )
      const own = new RegExp(`(^|[^\\w-])(${name}|${speciesName(name)})($|[^\\w-])`, 'i')
      assert.deepEqual(
        said.filter(words => own.test(words)),
        [],
        name,
      )
      assert.doesNotMatch(text, /Seen \||Rarity|Other forms|You have|rare|doesn't evolve/)
      const type = SPECIES[name]!.types[0]!
      assert.ok(!it.texts.includes(type[0]!.toUpperCase() + type.slice(1)), `${name}: its type`)
    }
})

test('times seen, times caught and how many you have are three facts', () => {
  const desk = desks.kanto
  const mochi = draw(at({ at: '133' }), desk).texts
  const eevee = page(desk, 133)
  assert.deepEqual(mochi.slice(mochi.indexOf('Seen') - 1, mochi.indexOf('Caught', mochi.indexOf('Seen')) + 1), [
    `${eevee.seen}`,
    'Seen',
    `${eevee.caught}`,
    'Caught',
  ])
  const told = (s: DexPlace, desk: Desk) => draw(s, desk).speech.find(words => words.startsWith('You have'))
  assert.deepEqual([eevee.yours.length, eevee.caught], [1, 0])
  assert.equal(told(at({ at: '133' }), desk), 'You have 1. It joined you without being caught.')
  const two = deskFor({ ...SAVES.kanto, box: [boxed('a', 'eevee', 5), boxed('b', 'eevee', 5)] })
  assert.equal(told(at({ at: '133' }), two), 'You have 2. Some joined you without being caught.')
  // Let go, or never caught.
  for (const caught of [true, false]) assert.equal(told(at({ at: '1' }), everything(caught)), undefined)
})

test('yours: the highest levels first, three at most and two in a small window, each a way into the Box', () => {
  const desk = desks.kanto
  const n = desk.dex('kanto').find(r => page(desk, r.number).yours.length > 1)!.number
  const { yours, species } = page(desk, n)
  const it = draw(at({ at: `${n}` }), desk)
  const levels = buttonsOf(it, /^mine-/).map(t => +t.slice(3))
  assert.deepEqual(
    levels,
    yours
      .map(m => m.level)
      .sort((a, b) => b - a)
      .slice(0, 3),
  )
  assert.equal(buttonsOf(draw(at({ at: `${n}` }), desk, { size: [640, 480] }), /^mine-/).length, 2)
  press(it, `mine-${yours[0]!.id}`)
  assert.deepEqual(it.went, [{ to: 'box', at: yours[0]!.id }])
  press(it, 'see-box')
  assert.deepEqual(it.went[1], { to: 'box', species })
  const many = deskFor({
    ...SAVES.kanto,
    box: Array.from({ length: 30 }, (_, i) => ({ ...SAVES.kanto.box![0]!, id: `z${i}`, species: species! })),
  })
  const crowd = draw(at({ at: `${n}` }), many)
  assert.ok(crowd.texts.includes('+27') && crowd.texts.includes('See 30 in the box'))
  assert.ok(crowd.speech.some(words => words.endsWith('; 24 more')))
})

// ── Evolving from here ──

test('one of yours in the party that a stone works on has its button, and the question says all', () => {
  const desk = desks.kanto
  const it = draw(at({ at: '25' }), desk)
  assert.ok(it.texts.includes('Use Thunder Stone on Volt'))
  press(it, 'evolve-p2-26-regular-thunder-stone')
  const ask = it.set[0]!.ask!
  const s = at({ at: '25', ask })
  const seen = page(desk, 26).state !== 'unseen'
  assert.deepEqual(dex.question!(s, desk), {
    title: 'Evolve Volt?',
    text: `${seen ? 'It becomes Raichu.' : "You haven't seen what it becomes yet."} It can't change back. This uses one Thunder Stone.`,
    keep: 'Not now',
    yes: 'Evolve Volt',
    act: {
      do: 'evolve',
      id: 'p2',
      into: { number: 26, form: 'regular' },
      item: 'thunder-stone',
      as: 'pikachu|regular',
    },
  })
  const without = deskFor({ ...SAVES.kanto, bag: {} })
  assert.equal(dex.question!(s, without), null, 'the stone went elsewhere')
  assert.equal(dex.question!(s, deskFor({ ...SAVES.kanto, party: SAVES.kanto.party.slice(0, 2) })), null)
  assert.ok(
    !draw(at({ at: '25' }), without)
      .texts.join()
      .includes('on Volt'),
  )
})

test('one that is ready evolves; resting or offline the button stays, off, with its reason', () => {
  const ready = { ...SAVES.kanto, party: [{ ...SAVES.kanto.party[1]!, xp: 1_000_000 }, SAVES.kanto.party[2]!] }
  const it = draw(at({ at: '14' }), deskFor(ready))
  assert.ok(it.texts.includes('Evolve Kakuna'))
  const off = draw(at({ at: '25' }), deskFor({ ...SAVES.kanto, isOff: true }))
  assert.ok(off.texts.includes('Use Thunder Stone on Volt') && off.texts.includes('Your Pokémon are resting.'))
  press(off, 'evolve-p2-26-regular-thunder-stone')
  assert.deepEqual(off.set, [])
  const away = draw(at({ at: '25' }), desks.kanto, { off: "Can't reach studio." })
  press(away, 'evolve-p2-26-regular-thunder-stone')
  assert.deepEqual(away.set, [])
  assert.ok(away.texts.includes("Can't reach studio."))
})

const EVERY = saveOf({ sighted: NAMES }).dex
// With all it takes: the level, the time together, every item, who has to be there, and the moon.
const ready = (species: string, form: string, phase: 'day' | 'night' | 'dusk', sighted: string[]) => {
  const mon = (id: string, species: string, more: Partial<Member> = {}): Member => ({
    ...{ id, species, form: 'regular', isShiny: false, xp: xpForLevel(100), togetherMs: 1e12, evolutions: 0 },
    ...more,
  })
  const others = ['remoraid', 'umbreon'].filter(it => it !== species).map(it => mon(it, it))
  const party = [mon('a', species, { form }), ...others]
  const dex = sighted.length === NAMES.length ? EVERY : saveOf({ sighted }).dex
  const save = saveOf({ party, dex, bag: Object.fromEntries(ITEMS.map(i => [i.id, 1])) })
  return deskOf({ save, cash: 0, now: { landscape: 'lake', phase }, isFullMoon: true })
}
const evolving = (s: DexPlace, desk: Desk) => dex.menu!(s, desk).filter(c => 'set' in c)

test('no two ways to evolve on a page have the same words: in the menu, on the buttons, in the question', () => {
  let several = 0
  for (const { species, form } of evolvers())
    for (const sighted of [[], NAMES])
      for (const phase of ['day', 'night', 'dusk'] as const) {
        const desk = ready(species, form, phase, sighted)
        const s = at({ at: `${NAMES.indexOf(species) + 1}` })
        const menu = evolving(s, desk)
        if (menu.length < 2) continue
        several++
        const questions = menu.map(c => {
          const { title, text } = dex.question!({ ...s, ...('set' in c ? c.set : {}) }, desk)!
          return `${title} ${text}`
        })
        const buttons = [
          [1280, 800],
          [960, 640],
          [640, 480],
        ].map(size => buttonsOf(draw(s, desk, { size }), /^evolve-/))
        for (const words of [menu.map(c => c.label), questions, ...buttons]) {
          assert.equal(words.length, menu.length)
          assert.equal(new Set(words).size, words.length, `${species} (${form}): ${words.join(' | ')}`)
          assert.doesNotMatch(words.join(), /\?\?\?/)
        }
      }
  assert.ok(several > 20, `${several}`)
})

test('of several it can become, one not seen is told by its number', () => {
  const s = at({ at: '133' })
  const eevee = ready('eevee', 'regular', 'day', [])
  const [espeon] = evolving(s, eevee)
  assert.equal(espeon!.label, 'Evolve Eevee into No. 196')
  assert.deepEqual(buttonsOf(draw(s, eevee), /^evolve-.+-(196|700)-/), [
    'Evolve Eevee into No. 196',
    'Evolve Eevee into No. 700',
  ])
  const asked = dex.question!({ ...s, ...('set' in espeon! ? espeon!.set : {}) }, eevee)!
  assert.equal(asked.title, 'Evolve Eevee into No. 196?')
  assert.equal(asked.text, "It becomes No. 196, which you haven't seen yet. It can't change back.")
  const small = { size: [640, 480] }
  const hitmon = draw(at({ at: '236' }), ready('tyrogue', 'regular', 'day', ['hitmonlee', 'hitmontop']), small)
  assert.deepEqual(buttonsOf(hitmon, /^evolve-/), ['Into Hitmonlee', 'Into No. 107', 'Into Hitmontop'])
  assert.ok(hitmon.speech.includes('Evolve Tyrogue into Hitmonlee'))
  // The same number twice.
  const toxel = evolving(at({ at: '848' }), ready('toxel', 'regular', 'day', []))
  assert.deepEqual(
    toxel.map(c => c.label),
    ['Evolve Toxel into No. 849', 'Evolve Toxel into No. 849, other form'],
  )
  // One way: nothing to tell apart.
  assert.equal(evolving(at({ at: '16' }), ready('pidgey', 'regular', 'day', []))[0]!.label, 'Evolve Pidgey')
})

test('two of one name are told apart by their level, two of one level as well by their place', () => {
  const mine = (more: Partial<Member>[]) => {
    const party = more.map((it, i) => ({ ...SAVES.kanto.party[2]!, id: `t${i}`, nickname: undefined, ...it }) as Member)
    return deskFor({ ...SAVES.kanto, party })
  }
  const s = at({ at: '25' })
  const labels = (desk: Desk) => evolving(s, desk).map(c => c.label.replace('Use Thunder Stone on ', ''))
  const [low, high] = [{ xp: xpForLevel(12) }, { xp: xpForLevel(14) }]
  assert.deepEqual(labels(mine([low, high])), ['Pikachu, Lv\u00a012', 'Pikachu, Lv\u00a014'])
  assert.deepEqual(labels(mine([low, { ...low, nickname: 'Volt' }])), ['Pikachu', 'Volt'])
  const twins = mine([low, low, high])
  assert.deepEqual(labels(twins), [
    'Pikachu, Lv\u00a012 (Party, no.\u00a01)',
    'Pikachu, Lv\u00a012 (Party, no.\u00a02)',
    'Pikachu, Lv\u00a014',
  ])
  for (const size of [
    [1280, 800],
    [640, 480],
  ]) {
    const { texts, speech } = draw(s, twins, { size })
    // Whose it is stands over a button too narrow for all its words.
    const first = texts.indexOf('Pikachu, Lv\u00a012 (Party, no.\u00a01)')
    assert.deepEqual(texts.slice(first, first + 4), [
      ...[
        'Pikachu, Lv\u00a012 (Party, no.\u00a01)',
        'Use Thunder Stone',
        'Pikachu, Lv\u00a012 (Party, no.\u00a02)',
        'Use Thunder Stone',
      ],
    ])
    assert.ok(speech.includes('Use Thunder Stone on Pikachu, Lv\u00a012 (Party, no.\u00a02)'))
  }
  const [, second] = evolving(s, twins)
  const asked = dex.question!({ ...s, ...('set' in second! ? second!.set : {}) }, twins)!
  assert.equal(asked.title, 'Evolve Pikachu, Lv\u00a012 (Party, no.\u00a02)?')
})

test('one in the box only: a stone that works on it says what to do first', () => {
  const [volt] = SAVES.kanto.party.slice(2)
  const desk = deskFor({ ...SAVES.kanto, party: SAVES.kanto.party.slice(0, 1), box: [volt!] })
  const { texts } = draw(at({ at: '25' }), desk)
  assert.ok(texts.includes('Your Thunder Stone works on this one. Put one in your party first.'))
  // One caught straight into the box: its gender isn't known yet.
  const kirlia = { ...volt!, id: 'k', species: 'kirlia', gender: undefined }
  const unsure = saveOf({ party: SAVES.kanto.party, box: [kirlia], bag: { 'dawn-stone': 1 } })
  const words = draw(at({ at: '281', region: 'hoenn' }), deskFor(unsure)).texts
  assert.ok(words.includes('Your Dawn Stone works on this one if it is male. Put one in your party first.'))
  // Another form's stone is not this one's, and every boxed one is asked.
  const vulpix = (form: string) => ({ ...volt!, id: form, species: 'vulpix', form, nickname: undefined })
  const ice = deskFor(saveOf({ box: [vulpix('regular'), vulpix('alola')], bag: { 'ice-stone': 1 } }))
  const said = 'Your Ice Stone works on Vulpix (Alola). Put one in your party first.'
  assert.ok(draw(at({ at: '37' }), ice).texts.includes(said))
  const page = draw(at({ at: '37', form: '37-alola' }), ice)
  assert.ok(page.texts.includes('Your Ice Stone works on this one. Put one in your party first.'))
  // Each has a stone: the one of the form looked at is told of, though the other comes first.
  const both = deskFor(saveOf({ box: [vulpix('regular'), vulpix('alola')], bag: { 'fire-stone': 1, 'ice-stone': 1 } }))
  for (const [form, stone] of [
    ['regular', 'Fire'],
    ['alola', 'Ice'],
    ['regular', 'Fire'],
  ]) {
    const { texts } = draw(at({ at: '37', form: `37-${form}` }), both)
    const told = texts.filter(text => / works on /.test(text))
    assert.deepEqual(told, [`Your ${stone} Stone works on this one. Put one in your party first.`])
  }
})

test('a box full of one kind is asked for one of each form and gender, not for each of them', () => {
  const box = Array.from({ length: MAX_BOX }, (_, i) =>
    boxed(`b${i}`, 'vulpix', 1 + (i % 100), {
      form: i % 2 ? 'alola' : 'regular',
      gender: i % 3 ? (i % 3 === 1 ? 'female' : 'male') : undefined,
      nickname: `V${i}`,
    }),
  )
  const desk = deskFor(saveOf({ box, bag: { 'ice-stone': 1 } }))
  const asked: string[] = []
  const { texts } = draw(at({ at: '37' }), { ...desk, detail: id => (asked.push(id), desk.detail(id)) })
  assert.ok(texts.includes('Your Ice Stone works on Vulpix (Alola). Put one in your party first.'))
  assert.ok(asked.length <= 6, `${asked.length}`)
})

test('a right click has the same words as the buttons', () => {
  const labels = (n: number, desk: Desk) => dex.menu!(at({ at: `${n}` }), desk).map(c => c.label)
  const { texts } = draw(at({ at: '25' }), desks.kanto)
  const menu = labels(25, desks.kanto)
  assert.ok(menu.length >= 1 && menu.every(label => texts.includes(label)), menu.join())
  assert.deepEqual(labels(658, desks.kanto), ['How to open Kalos'])
  assert.deepEqual(dex.menu!(at(), desks.kanto), [])
})

// ── The rest of the window ──

test('a step of the chain: in the list it is chosen, hidden by a filter it is a link with a way back', () => {
  const desk = desks.kanto
  const it = draw(at({ at: '4' }), desk)
  press(it, 'step-0-5-regular')
  assert.deepEqual(it.set, [{ at: '5', form: '5-regular' }])
  const hidden = draw(at({ at: '4', q: 'charmander' }), desk)
  press(hidden, 'step-0-5-regular')
  assert.deepEqual([hidden.set, hidden.went], [[], [{ to: 'dex', at: '5', form: '5-regular' }]])
  const pikachu = draw(at({ at: '25' }), desk)
  press(pikachu, 'way-0-26-regular-0')
  press(pikachu, 'step-0-172-regular')
  assert.deepEqual(pikachu.went, [
    { to: 'mart', at: 'thunder-stone' },
    { to: 'dex', at: '172', form: '172-regular' },
  ])
})

test('a press on another form shows that one: its picture, name, types and places, and the way back', () => {
  const desk = everything(true)
  const plain = draw(at({ at: '38' }), desk)
  assert.ok(plain.texts.includes('Fire') && !plain.texts.includes('Ice'))
  press(plain, 'form-alola')
  assert.deepEqual(plain.set, [{ at: '38', form: '38-alola' }])
  const alola = draw(at({ at: '38', ...plain.set[0] }), desk)
  assert.deepEqual([alola.asked[0]![0], alola.asked[0]![2]], ['ninetales', 'alola'])
  assert.ok(alola.asked[0]![1] > 200, 'the large picture')
  assert.ok(alola.texts.includes('Ice') && !alola.texts.includes('Fire'))
  assert.equal(alola.ui.showing.name, 'Ninetales (Alola)')
  const where = (form?: string) => whereOf(desk.page(38, form)!, desk).text
  assert.notEqual(where('alola'), where())
  press(alola, 'step-1-38-alola')
  assert.deepEqual(alola.set, [], 'it is shown already')
  assert.ok(!alola.ui.stops.some(s => s.id === 'step-0-38-regular'), 'the chain is that of the form shown')
  press(alola, 'form-regular')
  assert.deepEqual(alola.set, [{ at: '38', form: '38-regular' }])
  // Another species chosen in the list is shown as the plain one.
  assert.equal(draw(at({ at: '37', form: '38-alola' }), desk).ui.showing.name, 'Vulpix')
  press(alola, 'step-1-37-alola')
  assert.deepEqual(alola.set.at(-1), { at: '37', form: '37-alola' })
  // Also in one chain: Alolan Raichu beside the other.
  const raichu = draw(at({ at: '26' }), desk)
  press(raichu, 'step-0-26-alola')
  assert.deepEqual(raichu.set, [{ at: '26', form: '26-alola' }])
})

test('every step and every form that has a picture leads to a page that shows it', () => {
  const desk = everything(true)
  let forms = 0
  for (let n = 1; n <= 905; n++) {
    const it = draw(at({ at: `${n}`, region: 'all' }), desk)
    const ids = it.ui.stops.map(s => s.id).filter(id => /^(step|form)-/.test(id))
    for (const id of ids) {
      it.set.length = 0
      press(it, id)
      const [to] = it.set
      if (!to) continue
      const s = at({ region: 'all', ...to })
      const shown = draw(s, desk)
      const form = to.form!.slice(to.at!.length + 1)
      assert.deepEqual([shown.asked[0]![0], shown.asked[0]![2]], [NAMES[+to.at! - 1], form], id)
      assert.equal(shown.ui.showing.name, displayName(NAMES[+to.at! - 1]!, form), id)
      if (+to.at! === n) forms++
    }
  }
  assert.ok(forms > 400, `${forms}`)
})

test('every type has an icon, also the ??? of Arceus', () => {
  const files = Object.keys(iconFiles())
  const types = Object.values(SPECIES).flatMap(s => [s, ...Object.values(s.forms)].flatMap(it => it.types))
  assert.deepEqual(
    [...new Set(types)].filter(type => !files.includes(`${typeIcon(type)}.svg`)),
    [],
  )
})

test('a form has one name: on its button, on its page and in the names of those that have it', () => {
  const desk = everything(true)
  let count = 0
  for (const [i, [species, { forms }]] of Object.entries(SPECIES).entries()) {
    const names = Object.keys(forms).map(form => displayName(species, form))
    for (const form of Object.keys(forms)) {
      const it = draw(at({ at: `${i + 1}`, form: `${i + 1}-${form}` }), desk)
      for (const says of buttonsOf(it, /^form-/).filter(says => says !== 'Regular')) {
        assert.ok(names.includes(`${speciesName(species)} (${says})`), `${species}: ${says}`)
        count++
      }
      assert.doesNotMatch([...it.texts, ...it.speech].join(' | '), /Alolan|Galarian|Hisuian|Gigantamax/)
    }
  }
  assert.ok(count > 424, String(count))
})

test('forms: each with a picture of its own is a chip, the one shown is on, and one that is never wild says so', () => {
  const desk = everything(true)
  const chips = (s: Partial<DexPlace>) => buttonsOf(draw(at(s), desk), /^form-/)
  assert.deepEqual(chips({ at: '6' }), ['Regular', 'Gmax', 'Mega X', 'Mega Y'])
  assert.deepEqual(chips({ at: '144' }), ['Regular', 'Galar'])
  assert.deepEqual(chips({ at: '741' }), ['Regular', "Pa'u", 'Pom-Pom', 'Sensu'])
  assert.deepEqual(chips({ at: '1' }), [])
  assert.deepEqual(chips({ at: '249' }), [], 'Shadow Lugia has no picture of its own')
  // One look under two names is one chip, on for both.
  const colours = ['Regular', 'Blue', 'Green', 'Indigo', 'Orange', 'Red', 'Violet', 'Yellow']
  assert.deepEqual(chips({ at: '774' }), colours)
  assert.deepEqual(chips({ at: '59' }), ['Regular', 'Hisui'])
  assert.ok(draw(at({ at: '774', form: '774-blue-gen7' }), desk).speech.includes('Blue, on'))
  const mega = draw(at({ at: '6', form: '6-mega-x' }), desk)
  assert.ok(mega.speech.includes('Mega X, on') && mega.speech.includes('Regular'))
  assert.equal(whereOf(desk.page(6, 'mega-x')!, desk).text, 'This form never comes by in the wild.')
  assert.equal(desk.page(6, 'constructor')!.form, 'regular')
  // Nothing of one not seen: neither which forms it has, nor of which type they are.
  const unseen = draw(at({ at: '38', form: '38-alola' }), desks.newPlayer)
  assert.deepEqual(
    unseen.coloured.filter(it => NAMES.includes(it)),
    [],
  )
  assert.ok(!unseen.texts.some(t => /^(Ice|Fire)$|Alola/.test(t)))
  assert.deepEqual(buttonsOf(unseen, /^form-/), [])
  // The longest fits its row, in the narrowest window.
  for (const n of [869, 25, 201])
    for (const size of [
      [960, 640],
      [640, 480],
    ]) {
      const { ui } = draw(at({ at: `${n}` }), desk, { size })
      for (const label of chips({ at: `${n}` }))
        assert.ok(widthOf(label) * ui.size.text.label + 22 <= ui.sideWidth - (ui.size.isSmall ? 28 : 44), label)
    }
})

test('a link to one of a form shows that form, and one without a form the plain one', () => {
  const desk = everything(true)
  const to = (goal: object) => dex.arrive(at({ at: '1' }), { to: 'dex', ...goal } as any, desk)
  assert.equal(draw(to({ at: '38', form: '38-alola' }), desk).ui.showing.name, 'Ninetales (Alola)')
  const back = dex.arrive(at({ at: '38', form: '38-alola' }), { to: 'dex', at: '38' }, desk)
  assert.equal(draw(back, desk).ui.showing.name, 'Ninetales')
})

test('Enter leads to the button at the foot, or else to the first thing on the page', () => {
  const at133 = draw(at({ at: '133' }), desks.kanto)
  dex.enter!(at133.hands)
  assert.equal(at133.ui.at, 'see-box')
  const unseen = draw(at({ at: '4' }), desks.newPlayer)
  dex.enter!(unseen.hands)
  assert.equal(unseen.ui.at, unseen.ui.stops.find(s => s.child !== undefined)?.id)
})

test('all eight regions and All, each with how far it is; one press goes there, to a clean list', () => {
  const desk = desks.sinnoh
  const it = draw(at({ at: '4', isPicking: true, q: '' }), desk)
  for (const r of desk.regions)
    assert.ok(it.texts.includes(r.name) && it.texts.includes(`${r.seen} of ${r.total} seen`), r.name)
  assert.ok(it.texts.includes('All regions') && it.texts.includes('You are here') && it.texts.includes('Closed'))
  press(it, 'region-johto')
  const [to] = it.set as [DexPlace]
  assert.deepEqual([to.region, to.show, to.q, to.isPicking], ['johto', 'all', '', false])
  assert.ok(keys(at(to), desk).includes(to.at))
  assert.equal(it.ui.at, 'list', 'the arrows go on in the list')
  press(it, 'region-all')
  assert.equal((it.set[1] as DexPlace).at, '4', 'who is shown there too stays chosen')
  const shut = draw(at({ at: '4' }), desk)
  press(shut, 'region')
  assert.deepEqual(shut.set, [{ isPicking: true }])
  assert.equal(shut.ui.at, 'region-kanto', 'the keyboard goes along')
})

test('a filter that hides everyone, or a search, is named and undone with one press', () => {
  const none = (s: Partial<DexPlace>, desk = desks.kanto) => {
    const it = draw(at(s), desk)
    assert.ok(!it.texts.includes('<list>'))
    press(it, 'empty')
    return [it.texts.join(' | '), it.set[0]] as const
  }
  const [zzz, all] = none({ q: 'zzz' })
  assert.match(
    zzz,
    /No Pokémon you've seen is called “zzz” \| One you haven't seen can be found by its number or its whole name\./,
  )
  assert.match(zzz, /Pick a Pokémon/)
  assert.deepEqual([all!.q, all!.show], ['', 'all'])
  assert.match(none({ q: '9999' })[0], /No Pokémon has number “9999”/)
  const [hidden, back] = none({ q: 'mochi', show: 'unseen' })
  assert.match(hidden, /Nothing for “mochi” under Not seen/)
  assert.deepEqual([back!.q, back!.show, back!.at], [undefined, 'all', '133'], 'what was typed stays')
  assert.match(none({ show: 'unseen' }, everything(true))[0], /You've seen every one in Kanto/)
  assert.match(none({ show: 'unseen', region: 'all' }, everything(true))[0], /You've seen every one \|/)
  assert.match(none({ show: 'caught' }, desks.newPlayer)[0], /Nothing here yet/)
})

test('a chip chooses somebody it shows', () => {
  const desk = desks.kanto
  const it = draw(at({ at: '4' }), desk)
  press(it, 'show-unseen')
  const s = at(it.set[0] as DexPlace)
  assert.equal(s.show, 'unseen')
  assert.equal(s.at, keys(s, desk)[0])
})

test('the first minute leads to the first partner, the first day says how it goes on', () => {
  const first = draw(dex.start(desks.newPlayer), desks.newPlayer)
  assert.ok(first.texts.includes('Your Pokédex starts with your first partner.'))
  press(first, 'partner')
  assert.deepEqual(first.went, [{ to: 'region', at: 'kanto' }])
  assert.ok(first.texts.includes('<list>'), 'the silhouettes are there')
  const day = draw(dex.start(desks.onePokemon), desks.onePokemon).texts.join(' ')
  assert.match(day, /Your Pokédex starts here\. Wild Pokémon turn up by themselves while you work\./)
  assert.doesNotMatch(draw(dex.start(desks.kanto), desks.kanto).texts.join(' '), /starts/)
  const narrowed = draw({ ...dex.start(desks.onePokemon), show: 'caught' }, desks.onePokemon)
  assert.doesNotMatch(narrowed.texts.join(' '), /starts here/)
  const later = { ...desks.kanto, partner: { ...desks.newPlayer.partner!, region: 'johto' as const } }
  assert.ok(draw(dex.start(later), later).texts.includes('A partner waits for you in Johto.'))
})

test('a nickname says whose it is, and leads there', () => {
  const it = draw(at({ q: 'mochi', at: '133' }), desks.kanto)
  assert.ok(it.texts.includes('Mochi is in your PC Box'))
  press(it, 'whose-b93')
  assert.deepEqual(it.went, [{ to: 'box', at: 'b93' }])
  assert.ok(draw(at({ q: 'volt', at: '25' }), desks.kanto).texts.includes('Volt is in your party'))
})

test('New for a day, until its page was open; never one without a date', t => {
  const desk = deskFor(SAVES.kanto)
  const row = desk.dex().find(r => r.firstSeen !== null && r.number !== 4)!
  t.mock.method(Date, 'now', () => row.firstSeen! + DAY / 2)
  looked.clear()
  const { hands } = draw(at({ at: '4' }), desk)
  const has = (n: number) => {
    const texts: string[] = []
    const read = (it: any): void => (typeof it === 'string' ? void texts.push(it) : it?.of?.kids.forEach(read))
    read(dex.cell!(`${n}`, hands, {}))
    return texts.includes('New')
  }
  assert.ok(has(row.number))
  assert.ok(!has(desk.dex().find(r => r.state === 'unseen')!.number))
  draw(at({ at: `${row.number}` }), desk)
  assert.ok(!has(row.number))
  looked.clear()
  t.mock.method(Date, 'now', () => row.firstSeen! + 2 * DAY)
  assert.ok(!has(row.number))
  // Met while the clock was fast, and set right since.
  t.mock.method(Date, 'now', () => row.firstSeen! - 2 * DAY)
  assert.ok(!has(row.number))
})

test('one looked at as a silhouette is New once it was met', t => {
  const [before, after] = [deskFor(SAVES.newPlayer), deskFor(SAVES.onePokemon)]
  looked.clear()
  t.mock.method(Date, 'now', () => after.page(4)!.firstSeen! + 1000)
  draw(at({ at: '4' }), before)
  assert.ok(!looked.has(4))
  draw(at({ at: '4' }), after)
  assert.ok(looked.has(4))
})

test('every species can be drawn on every save, large and small, with every part named once', () => {
  for (const [name, desk] of [...all, ['everything', everything(true)] as const])
    for (const size of [
      [960, 640],
      [640, 480],
    ])
      for (let n = 1; n <= 905; n += 1) {
        const { ui, texts } = draw(at({ at: `${n}`, region: 'all' }), desk, { size })
        const ids = ui.stops.map(s => s.id)
        assert.equal(new Set(ids).size, ids.length, `${name} ${n}: ${ids.join(' ')}`)
        assert.doesNotMatch(texts.join(' '), /undefined|null|NaN|\[object/, `${name} ${n}`)
      }
})

test('the regions of the game are the regions here', () => {
  assert.equal(TRAVEL_REGIONS.flatMap(r => speciesIn(r)).length, 905)
})

test('pictures: each step has the one of its own form, and there are two sizes in all', () => {
  const { asked, hands } = draw(at({ at: '53', form: '53-alola' }), everything(true))
  assert.ok(asked.some(([species, , form]) => species === 'persian' && form === 'alola'))
  dex.cell!('1', hands, {} as any)
  assert.deepEqual(asked.at(-1)!.slice(0, 1), ['bulbasaur'])
  assert.equal(new Set(asked.map(([, size]) => size)).size, 2, 'each size is a file of its own')
})

test('one not seen yet is never in colour: not on its page, in a chain, or in the list', () => {
  const desk = desks.kanto
  for (const number of [1, 2, 25, 133, 151, 700]) {
    const { coloured: all, hands } = draw(at({ at: `${number}` }), desk)
    const coloured = all.filter(it => NAMES.includes(it))
    const seen = coloured.filter(species => desk.page(NAMES.indexOf(species) + 1)!.state !== 'unseen')
    assert.deepEqual(coloured, seen, `on page ${number}`)
    assert.equal(coloured.includes(NAMES[number - 1]!), desk.page(number)!.state !== 'unseen')
    const card = dex.cell!(`${number}`, hands, {} as any) as any
    const paths = (it: any): string[] => (it?.of ? [...(it.of.colour ?? []), ...it.of.kids.flatMap(paths)] : [])
    const ink = desk.page(number)!.state === 'unseen' ? `${hands.ui.p.silhouette} ` : ''
    assert.deepEqual(paths(card), [`${ink}${NAMES[number - 1]}`])
  }
})

test("while a form's picture is missing its mark is of that form's type", () => {
  const markOf = (id: string) => {
    const form = id.split('-').at(-1)
    const { hands } = draw(at({ at: '53', form: `53-${form}` }), everything(true))
    const { side } = dex.draw({ ...hands, picture: () => null })
    return drawn({ of: drawn(side).find(of => of.id?.[0] === id) }).flatMap(of => of.line?.[0]?.match(/type_\w+/) ?? [])
  }
  assert.deepEqual([markOf('step-0-53-regular'), markOf('step-1-53-alola')], [['type_normal'], ['type_dark']])
})

test('in the chain the sign of the one shown has the ink of its field, whatever its type is', () => {
  const kinds = new Set<string>()
  for (const [i, { types }] of Object.values(SPECIES).entries()) {
    if (kinds.has(types[0]!) || stagesOf(NAMES[i]!, 'regular').length < 2) continue
    const { hands } = draw(at({ at: `${i + 1}` }), everything(true))
    const { side } = dex.draw({ ...hands, picture: () => null })
    const step = drawn(side).find(of => new RegExp(`^step-\\d+-${i + 1}-regular$`).test(of.id?.[0]))
    // Of a family of many branches the first is not shown on its own page.
    if (!step) continue
    kinds.add(types[0]!)
    const { ink } = paintOf(types, true)
    assert.deepEqual(
      [step.bg[0], drawn({ of: step }).find(of => of.line)?.text_color[0]],
      [paintOf(types, true).field, ink],
    )
  }
  assert.ok(kinds.size > 12, `${kinds.size}`)
})

test('every species not seen is the darker shape on the grey of its own page, and the usual one beside it', () => {
  const desk = desks.newPlayer
  const rows = desk.dex()
  assert.equal(rows.length, NAMES.length)
  for (const { number, region } of rows) {
    const { asked, hands } = draw(at({ at: `${number}`, region }), desk)
    const { silhouette, shade } = hands.ui.p
    const wrong = (asked as [string, number, string, string][]).filter(
      ([species, , , ink]) => NAMES.includes(species) && ink !== (species === NAMES[number - 1] ? shade : silhouette),
    )
    assert.deepEqual(wrong, [], `page ${number}`)
  }
})
