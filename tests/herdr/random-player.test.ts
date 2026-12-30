// A player who presses anything, on the five windows as they are: random saves, sizes and steps, every change really made
// by the game's own code. Always the same games: a failure names its seed and the fewest steps that still lead to it.
// More of them: SEEDS=1-2000 STEPS=200.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { setImmediate as soon } from 'node:timers/promises'

import type { Act, Answer, Desk } from '../../src/game/desk'
import { changeOf } from '../../src/game/desk-do'
import { deskOf } from '../../src/game/desk-read'
import { stagesOf } from '../../src/game/evolutions'
import { forSale, itemById, itemName, MAX_BAG } from '../../src/game/items'
import { displayName, level, loadSave, MAX_BOX, MAX_PARTY, xpForLevel } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { speciesIn, TICKET_PRICE, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import type { Goal } from '../../src/herdr/window'
import { boxed, saveOf, SAVES } from '../desk-sample'
import { seeded } from './world'

// ── Herdr, as far as a hand and a keyboard reach ──

const herdr = {
  background: '#101010',
  opened: [] as any[],
  closed: [] as string[],
  shared: {} as Record<string, unknown>,
  // The list: how far down it is, and how high its rows are.
  y: 0,
  rows: [] as number[],
  // The row to bring into sight as it is drawn next.
  to: null as number | null,
  typing: null as any,
}
Object.assign(globalThis, { herdrs: herdr })
const KIT = `
  const h = globalThis.herdrs
  const el = of => new Proxy(of, { get: (_, k) => k === 'of' ? of : (...a) => {
    if (k === 'when') return a[0] ? a[1](el(of)) : el(of)
    if (k === 'child' || k === 'children' || k === 'content') of.kids.push(...a.flat(9))
    else if (/^on_(mouse_down|window_mouse_up|action)$/.test(k)) of[k + ':' + a[0]] = a[1]
    else of[k] = a
    return el(of)
  } })
  export const div = () => el({ kids: [] }), h_flex = div, v_flex = div, image = div, svg = div
  export class View {}
  export const Input = { new: div }, Button = Input, Scrollbar = { vertical: div }, Popup = { new: (_id, trigger) => div().child(trigger) }
  export const v_virtual_list = (_id, count, sizes, key, rows) => {
    h.rows = sizes
    const over = row => sizes.slice(0, row).reduce((sum, n) => sum + n, 0)
    // By the least scrolling.
    if (h.to !== null) h.y = Math.max(Math.min(h.y, over(h.to)), over(h.to + 1) - 400)
    h.to = null
    h.y = Math.max(0, Math.min(h.y, over(count) - 400))
    const start = Math.max(0, sizes.findIndex((_, i) => over(i + 1) > h.y))
    const end = sizes.findIndex((_, i) => over(i + 1) >= h.y + 400)
    return div().children(rows({ start, end: end < 0 ? count : end + 1 }))
  }
  const handle = more => ({ offset: () => ({ x: 0, y: 0 }), content_size: () => ({ height: 900 }), viewport_size: () => ({ height: 300 }), scroll_to_item() {}, release() {}, ...more })
  export const ScrollHandle = { new: handle }
  export const VirtualListScrollHandle = { new: () => handle({ offset: () => ({ x: 0, y: h.y }), scroll_to_item: row => void (h.to = row) }) }
  const cx = { notify() {} }
  export const InputState = { new() {
    let text = '', isAll = false
    const on = {}
    const it = {
      on: (e, fn) => (on[e] = fn), tell: e => on[e]?.({}, cx), release() {}, value: () => text,
      focus() { if (h.typing !== it) { h.typing?.tell('blur'); h.typing = it; it.tell('focus') } },
      set_value: t => { text = t; isAll = false }, set_selected_range: ({ start, end }) => void (isAll = end > start),
      replace(t) { text = isAll ? t : text + t; isAll = false; it.tell('change') },
      rub() { text = isAll ? '' : text.slice(0, -1); isAll = false; it.tell('change') },
    }
    return it
  } }
  export const settings = () => ({ zoom: 1 }), theme = () => ({ background: h.background }), window = () => ({ platform: 'macos', visible: true })
  export const focused = () => null, run = () => {}
  export const closeOverlay = id => void h.closed.push(id), openOverlay = spec => (h.opened.push(spec), 'o' + h.opened.length)
  const path = () => new Proxy({}, { get: () => path })
  export const PathBuilder = { stroke: path }
  export const fonts = () => [], notify = () => {}
  export const shared = key => h.shared[key], setShared = (key, value) => void (h.shared[key] = value)`
registerHooks({
  resolve: (name, context, next) =>
    /^gpui-|^herdr$/.test(name)
      ? { url: `data:text/javascript,${encodeURIComponent(KIT)}`, format: 'module', shortCircuit: true }
      : next(name, context),
})
const { div } = await import('gpui-kit')
const { openDesk, Shell, windows } = await import('../../src/herdr/shell')
const { game } = await import('../../src/herdr/game')

let clock = 0
let size = { width: 0, height: 0 }
const stored = new Map<string, string>()
Object.assign(globalThis, {
  window: { viewport_size: () => size, paint_path: () => div() },
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, text: string) => void stored.set(key, text),
  },
})

// ── The saves ──

type Random = () => number
const KINDS = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
  ['regular', ...Object.keys(forms)].map(form => ({ species, form })),
)
const HOLD = [
  ...forSale()
    .filter(i => i.kind === 'hold')
    .map(i => i.id),
  'everstone',
]
const PHASES = ['dawn', 'day', 'dusk', 'night'] as const
const LANDS = ['meadow', 'hills', 'mountains', 'lake', 'forest'] as const
const PRICE = (id: string) => (id.startsWith('ticket-') ? TICKET_PRICE : itemById(id)!.price)
const picker =
  (random: Random) =>
  <T>(list: readonly T[]) =>
    list[Math.floor(random() * list.length)]!

function saveBy(random: Random): Save {
  const pick = picker(random)
  if (random() < 0.15) return pick(Object.values(SAVES))
  // One region's alone makes many of one family.
  const far = pick([1, 2, 4, 8])
  const from = random() < 0.4 ? Array.from({ length: 6 }, () => pick(KINDS)) : KINDS
  const one = (id: string): Member => {
    const { species, form } = pick(from)
    const gender = pick(['female', 'male', null, undefined] as const)
    return boxed(id, species, 1, {
      form,
      isShiny: random() < 0.15,
      xp: xpForLevel(pick([1, 5, 15, 19, 24, 35, 49, 98, 99, 100])) + pick([0, 0, 3]),
      togetherMs: pick([0, 35_999_999, 36_000_000]),
      ...(gender === undefined ? {} : { gender }),
      ...(random() < 0.4 ? { heldItem: pick(HOLD) } : {}),
      ...(random() < 0.2 ? { nickname: `Nick${id}` } : {}),
    })
  }
  const party = Array.from({ length: pick([1, 2, 3, 3, 3]) }, (_, i) => one(`p${i}`))
  const needs = party.flatMap(m => stagesOf(m.species, m.form).flatMap(({ way }) => ('item' in way ? [way.item!] : [])))
  const count = pick([0, 0, 1, 2, 5, 13, 40, random() < 0.2 ? MAX_BOX - pick([0, 0, 1]) : 3])
  const save = saveOf({
    money: pick([0, 299, 300, 3000, 4800, 24_000, 149_999, 150_000, 999_999, 4_995_000, 2e9]),
    party,
    box: Array.from({ length: count }, (_, i) => one(`b${i}`)),
    bag: Object.fromEntries(
      forSale().flatMap(i => {
        const n = pick([needs.includes(i.id) ? 1 : 0, 0, 1, 2, 998, 999])
        return n ? [[i.id, n]] : []
      }),
    ),
    sighted: TRAVEL_REGIONS.slice(0, far).flatMap(r => speciesIn(r).filter(() => random() < 0.8)),
    tickets: TRAVEL_REGIONS.slice(1, far).map(r => r.id),
    ...(random() < 0.3 ? { evolution: 'auto' as const } : {}),
    ...(random() < 0.1 ? { isOff: true } : {}),
    ...(random() < 0.4 ? { region: pick(['alola', 'galar', 'hisui'] as const) } : {}),
  })
  if (!save.box?.length) delete save.box
  return save
}

// ── What a save holds, read by the rules and not by the mod ──

const everyone = (s: Save) => [...s.party, ...(s.box ?? [])]
const moneyIn = (s: Save) => 3000 + (s.earned ?? 0) - (s.spent ?? 0)
const itemsIn = (s: Save) => {
  const all: Record<string, number> = { ...s.bag }
  for (const { heldItem: it } of everyone(s)) if (it && it !== 'everstone') all[it] = (all[it] ?? 0) + 1
  return all
}
const changed = (a: Record<string, number>, b: Record<string, number>) =>
  Object.fromEntries(
    [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(id => {
      const n = (b[id] ?? 0) - (a[id] ?? 0)
      return n ? [[id, n]] : []
    }),
  )
const nameOf = (m: Member) => m.nickname ?? displayName(m.species, m.form)
// Whatever the order of its keys.
const plain = (it: unknown) =>
  JSON.stringify(it, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v,
  )
// Names of one word, which are no other word, and which the games don't tell of an item.
const told = forSale()
  .map(i => i.text)
  .join()
const HIDDEN = new Map(
  Object.keys(SPECIES)
    .map(n => [displayName(n), n] as const)
    .filter(([name]) => /^[\p{L}]+$/u.test(name) && name !== 'Mew' && !told.includes(name)),
)
const goods = (s: Save) => plain([s.party, s.box ?? [], s.bag ?? {}, moneyIn(s)])
const digits = (text: string) => Number(text.replace(/,/g, ''))

class Wrong extends Error {}
const holds = (is: unknown, what: string) => {
  if (!is) throw new Wrong(what)
}

/** Whether `act`, made of `was`, may have led to `now`: nothing out of nothing, nothing lost, nobody twice. */
function judge(act: Act, was: Save, now: Save) {
  const [before, after] = [everyone(was), everyone(now)]
  holds(new Set(after.map(m => m.id)).size === after.length, `${act.do}: somebody is there twice`)
  holds(now.party.length <= MAX_PARTY, `${act.do}: ${now.party.length} in the party`)
  holds(now.party.length || !was.party.length || act.do === 'fresh', `${act.do}: nobody is left in the party`)
  holds((now.box?.length ?? 0) <= MAX_BOX, `${act.do}: ${now.box?.length} in the box`)
  holds(moneyIn(now) >= 0, `${act.do}: less than no money`)
  for (const [id, n] of Object.entries(now.bag ?? {}))
    holds(Number.isInteger(n) && n >= 0 && n <= MAX_BAG, `${act.do}: ${n} of ${id} in the Bag`)
  if (act.do === 'fresh') return
  const items = JSON.stringify(changed(itemsIn(was), itemsIn(now)))
  const paid = moneyIn(was) - moneyIn(now)
  const m = 'id' in act ? before.find(o => o.id === act.id) : undefined
  const isOnly = (want: Record<string, number>) =>
    holds(items === JSON.stringify(want), `${act.do}: items ${items}, not ${JSON.stringify(want)}`)
  if (act.do === 'buy') isOnly(act.id.startsWith('ticket-') ? {} : { [act.id]: act.qty })
  else if (act.do === 'candy') isOnly({ 'rare-candy': -1 })
  else if (act.do === 'evolve') {
    const isUsed = m!.heldItem && !after.find(o => o.id === m!.id)!.heldItem
    isOnly(act.item ? { [act.item]: -1 } : isUsed ? { [m!.heldItem!]: -1 } : {})
  } else isOnly({})
  holds(paid === (act.do === 'buy' ? PRICE(act.id) * act.qty : 0), `${act.do}: paid ${paid}`)
  const touched = new Set(act.do === 'swap' ? [] : 'id' in act && act.do !== 'move' ? [act.id] : [])
  const gone = before.filter(o => !after.some(p => p.id === o.id)).map(o => o.id)
  holds(gone.join() === (act.do === 'release' ? act.id : ''), `${act.do}: ${gone} gone`)
  const come = after.filter(o => !before.some(p => p.id === o.id)).length
  holds(come === 0 || act.do === 'partner' || (act.do === 'evolve' && m!.species === 'nincada'), `${act.do}: one came`)
  for (const o of after) {
    const old = before.find(p => p.id === o.id)
    if (old && !touched.has(o.id)) holds(plain(old) === plain(o), `${act.do}: ${o.id} is another by now`)
  }
}

/** What the words on what was pressed promise of the change that came of it. */
function kept(label: string, act: Act, was: Save, now: Save) {
  const [m, then] = [was, now].map(s => everyone(s).find(o => 'id' in act && o.id === act.id))
  const says = (what: string) => holds(label.includes(what), `“${label}” was pressed, and it is ${what}`)
  if (act.do === 'buy') return says(`Buy for ${`₽${(PRICE(act.id) * act.qty).toLocaleString('en-US')}`}`.slice(0, 14))
  if (act.do === 'candy') {
    holds(/Candy|^Use on/.test(label), `“${label}” fed one`)
    if (label.includes('Becomes')) says(`Becomes Lv ${level(then!.xp)}`)
    if (label.includes('You have')) says(`You have ${was.bag!['rare-candy']}.`)
    if (label.startsWith('Use on')) says(nameOf(m!))
    return
  }
  if (act.do === 'give')
    return act.item === 'everstone'
      ? says('Stop it evolving')
      : says(label.startsWith('Give to') ? nameOf(m!) : `Give ${itemName(act.item)}, ${was.bag?.[act.item]} in Bag`)
  if (act.do === 'take')
    return holds(
      m!.heldItem === 'everstone'
        ? /^(Let it evolve|Take Everstone)/.test(label)
        : label.startsWith(`Take ${itemName(m!.heldItem!)}`),
      `“${label}” took ${m!.heldItem}`,
    )
  if (act.do === 'release') return says(`Release ${nameOf(m!)}`)
  if (act.do === 'evolve') return says(`Evolve ${nameOf(m!)}`)
  if (act.do === 'sail') return says(`Sail to ${TRAVEL_REGIONS.find(r => r.id === now.journey.current)!.name}`)
  if (act.do === 'partner') return says(`Choose ${displayName(act.species)}`)
  if (act.do === 'swap') {
    const out = was.party.find(o => o.id === act.out)!
    says(`Swap with ${out.isShiny ? 'Shiny ' : ''}${nameOf(out)}, Lv\u00a0${level(out.xp)}`)
    return holds(now.party.some(o => o.id === act.in) && now.box!.some(o => o.id === act.out), 'not swapped')
  }
  if (act.do === 'move') {
    if (act.to === 'box') return holds(/^(Move )?to box/i.test(label) && now.box!.some(o => o.id === act.id), label)
    if (act.at === 0) return holds(/^Make lead/.test(label) && now.party[0]!.id === act.id, label)
    return holds(/^Move to party/.test(label) && now.party.some(o => o.id === act.id), label)
  }
  if (act.do === 'keep') return says('Keep my save')
  if (act.do === 'fresh') return says('Wipe and start')
  if (act.do === 'ball') return says('Use this ball')
}

// ── What is drawn ──

type Of = Record<string, any> & { kids: any[]; up?: Of }
type Drawn = { all: Of[]; ids: Map<string, Of>; texts: string[] }
function read(root: any): Drawn {
  const drawn: Drawn = { all: [], ids: new Map(), texts: [] }
  // Herdr tells two of one id apart by what they are in.
  const paths = new Set<string>()
  const walk = (el: any, up?: Of, path = '') => {
    if (typeof el === 'string') return void drawn.texts.push(el)
    const of: Of | undefined = el?.of
    if (!of) return
    of.up = up
    drawn.all.push(of)
    if (of.id) {
      path += ` ${of.id[0]}`
      holds(!paths.has(path), `two parts are called${path}`)
      paths.add(path)
      drawn.ids.set(of.id[0], of)
    }
    for (const kid of of.kids) walk(kid, of, path)
  }
  walk(root)
  return drawn
}
const labelOf = (of: Of | undefined): string => of?.accessibility_label?.[0] ?? ''
const isIn = (of: Of | undefined, id: string): boolean => Boolean(of && (of.id?.[0] === id || isIn(of.up, id)))

// ── A game ──

type Step = { do: string; a: number; b: number; c: number }
const DOES: [string, number][] = [
  ['press', 46],
  ['row', 12],
  ['right', 6],
  ['key', 26],
  ['type', 5],
  ['drag', 5],
  ['undo', 8],
  ['open', 2],
  ['size', 2],
  ['light', 1],
  ['close', 1],
  ['outside', 3],
  ['answer', 4],
  ['trouble', 1],
  ['wait', 2],
]
const BAG = DOES.flatMap(([what, n]) => Array<string>(n).fill(what))
const KEYS = [
  ...[
    'tab',
    'tab',
    'tab',
    'tab',
    'shift-tab',
    'enter',
    'enter',
    'enter',
    'space',
    'up',
    'down',
    'left',
    'right',
    'home',
  ],
  ...['end', 'pageup', 'pagedown', 'escape', 'escape', 'backspace', 'cmd-z', 'e', '1', '/'],
]
const SIZES = [
  [420, 300],
  [480, 360],
  [640, 480],
  [900, 700],
  [1280, 820],
  [1900, 1200],
] as const

const met = new Map<string, number>()
const count = (what: string) => void met.set(what, (met.get(what) ?? 0) + 1)

/** Plays `steps` from `seed`'s save. Answers what went wrong, and at which step. */
async function play(seed: number, steps: Step[], log: string[] = []): Promise<{ what: string; at: number } | null> {
  const random = seeded(seed * 7919)
  const pick = picker(random)
  let save = loadSave(JSON.parse(JSON.stringify(saveBy(random))))
  let where = { now: { landscape: pick(LANDS), phase: pick(PHASES) }, isFullMoon: random() < 0.2 }
  let ball: string | undefined
  let desk: Desk | null = null
  const standingOf = (s: Save) => ({ save: s, cash: 0, ...where, ...(ball ? { ball } : {}) })
  const made = new Set<string>()
  const lost = new Set<string>()
  let trouble: any = null
  // How the next change is answered, and those that wait for it.
  let mode = 'ok'
  let late: (() => void)[] = []
  let lateAt = 0
  // What was pressed, until the step is over; whether the window may not know yet what changed elsewhere.
  let pressed: { label: string; isStale: boolean } | null = null
  let isStale = false
  let isActing = false
  let undoes: { to: string; from: string } | null = null
  let wrong: unknown = null
  let acts = 0
  let asked = 0
  // Every kind there has been: who has gone is still told of by name.
  const had = new Set<string>()
  // What was typed as whose nickname.
  const typed = new Map<string, Set<string>>()

  const put = (next: Save) => {
    for (const m of everyone(save)) had.add(m.species)
    save = loadSave(JSON.parse(JSON.stringify(next)))
    desk = null
  }
  const answerTo = (act: Act, id: string, from: typeof pressed): Answer => {
    acts++
    if (act.do === 'ball') {
      const has = act.id === 'poke-ball' || (save.bag?.[act.id] ?? 0) > 0
      holds(has, `a ball there is none of: ${act.id}`)
      ball = act.id
      desk = null
      return { text: 'In use.', isDone: true }
    }
    if (lost.has(id)) return { text: 'It came too late, and was not done.', isDone: false }
    if (act.do === 'name')
      holds(typed.get(act.id)?.has(act.name), `${act.id} is to be called “${act.name}”, which nobody typed for it`)
    const was = save
    const it = changeOf(act, { standingOf, now: clock })(save, {})
    const how = mode
    mode = 'ok'
    log.push(`    ${JSON.stringify(act)} -> ${how}, ${it.isError ? 'refused: ' : ''}${it.text}`)
    if (how === 'full') return { text: 'Nothing was changed: No space left on device', isDone: false }
    if (it.isError) {
      // A question is answered as it was asked, whatever came since.
      holds(
        !from || from.isStale || it.text.endsWith('Look again.'),
        `“${from?.label}” was offered and refused: ${it.text}`,
      )
      return { text: it.text, isDone: false }
    }
    if (how === 'gone') return { text: 'It may have been saved.', isDone: false, isUnsure: true }
    judge(act, was, it.save)
    count(act.do)
    const before = goods(was)
    if (it.undo) {
      const back = changeOf(it.undo as any, { standingOf, now: clock })(it.save, {})
      holds(!back.isError && goods(back.save) === before, `undone, ${act.do} is another: ${back.text}`)
    }
    if (undoes && goods(was) === undoes.from && from?.label.startsWith('Undo') && act.do !== 'name') {
      holds(goods(it.save) === undoes.to, 'Undo gives back another')
      count('undone')
    } else if (from && !from.label.startsWith('Undo') && act.do !== 'name' && !from.isStale)
      kept(from.label, act, was, it.save)
    put(it.save)
    holds(goods(save) === goods(it.save), `${act.do}: read again it is another`)
    undoes = it.undo ? { to: before, from: goods(save) } : null
    made.add(id)
    if (how === 'lost') return { text: 'It may have been saved.', isDone: false, isUnsure: true }
    return { text: it.text, isDone: true, ...(it.undo ? { undo: it.undo } : {}) }
  }

  // ── The mod in it ──
  clock = 1_800_000_000_000 + seed * 100_000_000
  size = { width: 1280, height: 820 }
  stored.clear()
  Object.assign(herdr, { opened: [], closed: [], shared: {}, y: 0, rows: [], to: null, typing: null })
  herdr.background = pick(['#101010', '#fafafa'])
  const [w, h] = pick(SIZES)
  size = { width: w, height: h }
  const fresh = new (windows.constructor as any)(windows.views, windows.around)
  for (const key of Object.keys(windows)) if (!(key in fresh)) delete (windows as any)[key]
  Object.assign(windows, fresh)
  // It may be asked for later, when the change before it is saved.
  const pressedFor = new Map<Act, typeof pressed>()
  windows.act = function (act, ...more) {
    if (!pressedFor.has(act)) {
      asked++
      pressedFor.set(act, pressed)
    }
    return Object.getPrototypeOf(this).act.call(this, act, ...more)
  }
  Object.assign(game, {
    desk: () => (desk ??= deskOf(standingOf(save) as any)),
    trouble: () => trouble,
    party: () => 'here',
    opened() {},
    toast: (text: string) => void log.push(`    toast: ${text}`),
    isCrossing: () => false,
    command: async () => (put({ ...save, isOff: undefined } as any), 'They are out again.'),
    tryAgain: () => void (trouble = null),
    async settle(id: string) {
      if (trouble) throw new Error(trouble.text)
      if (!made.has(id)) lost.add(id)
      return made.has(id)
    },
    async act(act: Act, id: string) {
      if (trouble) return { text: trouble.text, isDone: false }
      if (isActing) return null
      isActing = true
      try {
        const by = pressedFor.get(act) ?? null
        pressedFor.delete(act)
        // One that waited its turn finds another save than the one it was asked of.
        const from = by && { ...by, isStale: by.isStale || mode === 'late' || by !== pressed }
        if (mode === 'late') {
          mode = 'ok'
          lateAt = clock
          await new Promise<void>(done => late.push(done))
        } else await soon()
        return answerTo(act, id, from)
      } catch (err) {
        wrong ??= err
        return { text: 'wrong', isDone: false }
      } finally {
        isActing = false
      }
    },
  })

  let shell: InstanceType<typeof Shell> | null = null
  let drawn: Drawn = read(null)
  let isDirty = false
  let beat = () => {}
  let afters: ((cx: any) => void)[] = []
  let isStopped = false
  const cx = { notify: () => void (isDirty = true), stop_propagation: () => void (isStopped = true) } as any
  const draw = () => {
    isDirty = false
    if (!shell) return
    drawn = read(shell.render())
    const ids = shell.ui.stops.map(s => s.id)
    holds(new Set(ids).size === ids.length, `two stops of one id in ${ids}`)
    const { at, menu, open } = shell.ui
    const isMenu = menu !== null || open === 'more'
    if (!isMenu) menuFor = null
    else if (menuFor?.menu !== menu || !menuFor) menuFor = { menu, at: windows.s.at, desk: menu ? clickedOn : desk }
    const now = isMenu && windows.s.at
    holds(!now || menuFor!.at === now, `a menu for ${menuFor?.at} is open over ${now}`)
    holds(!at || ids.includes(at) || /^(keep|yes)$/.test(at), `the keyboard is on ${at}, which isn't there`)
  }
  // A right click's menu is made as it is pressed, perhaps a moment before a change is taken in.
  let clickedOn: Desk | null = null
  let menuFor: { menu: unknown; at: string; desk: Desk | null } | null = null
  let mounted = 0
  const mount = () => {
    const old = shell
    mounted = herdr.opened.length
    shell = new Shell({ ...herdr.opened.at(-1).props, overlay: `o${mounted}` }, {
      ...cx,
      bind_keys() {},
      new: () => ({ set_props() {}, release() {} }),
      focus_handle: () => ({
        focus() {
          herdr.typing?.tell('blur')
          herdr.typing = null
        },
        is_focused: () => true,
        release() {},
      }),
      timer: {
        every: (_ms: number, fn: any) => (beat = () => fn(cx)),
        after: (_ms: number, fn: any) => afters.push(fn),
      },
    } as any)
    old?.close()
    draw()
  }
  const heed = () => {
    const { at, name } = (windows.desk ? windows.s : {}) as { at: string; name?: string }
    if (name === undefined) return
    if (!typed.has(at)) typed.set(at, new Set())
    typed.get(at)!.add(name.normalize('NFKC').trim())
  }
  const wait = async (ms: number) => {
    for (; ms > 0; ms -= 50) {
      clock += 50
      for (const fn of afters.splice(0)) fn(cx)
      if (herdr.closed.length) {
        herdr.closed.length = 0
        shell?.close()
        shell = null
      }
      // The game waits no longer.
      if (clock - lateAt > 38_000) for (const done of late.splice(0)) done()
      if (shell) beat()
      if (herdr.opened.length > mounted) mount()
      if (isDirty) draw()
      await soon()
      if (wrong) throw wrong
    }
  }
  const bubble = (from: Of | undefined, what: string, e: object) => {
    isStopped = false
    for (let of = from; of && !isStopped; of = of.up) of[what]?.(e, cx)
  }
  const down = (of: Of, button: string, e: object) => {
    for (const it of drawn.all) if (it.on_mouse_down_out && !within(of, it)) it.on_mouse_down_out[0](e, cx)
    bubble(of, `on_mouse_down:${button}`, e)
  }
  /** From one part to another, `local` being where the first was taken. */
  const drags = (from: Of, to: string, local: object = { x: 9, y: 9 }) => {
    down(from, 'left', { position: { x: 0, y: 0 }, local_position: local, click_count: 1 })
    const move = (on: string | null) => {
      draw()
      for (const it of drawn.all)
        if (it.on_window_mouse_move) {
          const isOver = on !== null && it.id?.[0] === on
          it.on_window_mouse_move[0](
            {
              position: { x: 90, y: 90 },
              pressed_button: 'left',
              local_position: isOver ? { x: 20, y: 20 } : { x: -5, y: -5 },
              bounds: { width: 400, height: 400 },
            },
            cx,
          )
        }
    }
    move(null)
    move(to)
    draw()
    drawn.all[0]!['on_window_mouse_up:left']({}, cx)
  }
  let presses = 0
  /** The button goes down on a part and up again; Herdr may draw in between. */
  const click = (of: Of, { button = 'left', more = {}, slow = false } = {}) => {
    const at = { x: ++presses, y: 7 }
    const e = { position: at, local_position: { x: 200, y: 100 }, click_count: 1, pressed_button: button, ...more }
    const id = of.id?.[0]
    clickedOn = windows.desk
    // Undo alone asks where the pointer is, but for a drag.
    for (const it of drawn.all)
      if (it.id?.[0] === 'undo')
        it.on_window_mouse_move?.[0](
          { local_position: { x: of === it ? 1 : -1, y: 1 }, bounds: { width: 9, height: 9 } },
          cx,
        )
    down(of, button, e)
    if (slow) draw()
    drawn.all[0]?.['on_window_mouse_up:left']?.(e, cx)
    const now = id && drawn.ids.get(id)
    if (button === 'left' && now) now.on_click?.[0](e, cx)
    return Boolean(button === 'left' && now && now.cursor_pointer)
  }
  const within = (of: Of | undefined, it: Of): boolean => Boolean(of && (of === it || within(of.up, it)))
  // Under a question or a menu nothing else can be reached.
  const reached = () => {
    const over = ['question', 'menu-sheet'].find(id => drawn.ids.has(id))
    return drawn.all.filter(of => of.on_click && of.id && (!over || isIn(of, over)))
  }
  const looks = () =>
    JSON.stringify([
      windows.tab,
      windows.desk && windows.s,
      windows.steps.length,
      shell?.ui.open,
      windows.line(),
      acts,
      [...drawn.ids].map(([id, of]) => id + labelOf(of) + of.text_color),
      drawn.texts,
      herdr.closed.length,
    ])
  const isTold = () => shell && windows.desk === game.desk() && !windows.isTakingIn && !windows.doing && !windows.off

  /** What stands there is what the save holds. */
  const truth = () => {
    if (!isTold()) return
    isStale = false
    for (const [place, list] of [
      ['party', save.party],
      ['box', save.box ?? []],
    ] as const)
      list.forEach((m, i) => {
        for (const id of [m.id, `list-${m.id}`, `mine-${m.id}`, `twin-${m.id}`]) {
          const said = labelOf(drawn.ids.get(id))
          if (!said) continue
          const has = (part: string) => holds(`, ${said},`.includes(`, ${part},`), `${id} is “${said}”, not ${part}`)
          has(nameOf(m))
          has(`level ${level(m.xp)}`)
          has(place === 'box' ? `in the box, number ${i + 1}` : i ? 'in your party' : 'leads your party')
          if (m.gender) has(m.gender)
          holds(m.isShiny === /, shiny,/.test(`${said},`), `${id}: shiny is ${m.isShiny}, “${said}”`)
          if (m.heldItem) has(`holding ${itemName(m.heldItem)}`)
          else holds(!said.includes('holding'), `${id} holds nothing, “${said}”`)
        }
      })
    const texts = drawn.texts
    const has = (...want: string[]) =>
      holds(
        texts.some((_, i) => want.every((text, k) => texts[i + k] === text)),
        `${windows.tab} doesn't say ${want.join(' ')}`,
      )
    const money = moneyIn(save)
    const s = windows.s as any
    if (windows.tab === 'party' && save.party.length) has(`${save.party.length}`, `of ${MAX_PARTY}`)
    if (windows.tab === 'mart') {
      const yen = `₽${money.toLocaleString('en-US')}`
      if (money < 1e9) holds(labelOf(drawn.ids.get('money')) === `You have ${yen}`, `the purse has not ${yen}`)
      for (const i of forSale()) {
        const said = labelOf(drawn.ids.get(`list-${i.id}`))
        const n = save.bag?.[i.id] ?? 0
        if (!said) continue
        holds(said.includes(`₽${i.price.toLocaleString('en-US')}`), `${i.id} costs ${i.price}: “${said}”`)
        holds(n ? said.includes(`, ${n} in your Bag`) : !said.includes('in your Bag'), `${n} of ${i.id}: “${said}”`)
      }
      if (itemById(s.at)) {
        has(`${save.bag?.[s.at] ?? 0}`, 'In your Bag')
        const main = drawn.ids.get('main')
        const cost = digits(/^Buy for ₽([\d,]+)/.exec(labelOf(main))?.[1] ?? '0')
        if (main?.cursor_pointer && cost) {
          holds(cost <= money && cost % PRICE(s.at) === 0, `${s.at} for ${cost} of ${money}`)
          if (money - cost < 1e9) has(`₽${(money - cost).toLocaleString('en-US')} left`)
        }
      }
    }
    if (windows.tab === 'box') {
      const box = (save.box ?? []).filter(
        m =>
          (!s.type || (SPECIES[m.species]?.forms[m.form]?.types ?? SPECIES[m.species]?.types)?.includes(s.type)) &&
          (!s.only || (s.only === 'shiny' ? m.isShiny : m.heldItem)) &&
          (!s.region || speciesIn(TRAVEL_REGIONS.find(r => r.id === s.region)!).includes(m.species)),
      )
      const q = s.q.trim()
      const want = !q && s.species ? (save.box ?? []).filter(m => m.species === s.species) : box
      const keys = windows.groups.at(-1)?.keys.filter(Boolean) ?? []
      if (!q)
        holds(
          [...keys].sort().join() ===
            want
              .map(m => m.id)
              .sort()
              .join(),
          `the box lists ${keys.length}, not ${want.length}`,
        )
      if (!q && !s.species && box.length === save.box?.length && !s.type && !s.only && !s.region)
        has(`${box.length}`, `of ${MAX_BOX}`)
    }
    if (windows.tab === 'dex' && !s.q.trim() && !s.isPicking) {
      const all = s.region === 'all' ? Object.keys(SPECIES) : speciesIn(TRAVEL_REGIONS.find(r => r.id === s.region)!)
      const seen = all.filter(n => save.dex[n])
      const caught = seen.filter(n => save.dex[n]!.caught).length
      const told = (id: string, n: number) =>
        holds(
          labelOf(drawn.ids.get(`show-${id}`)).startsWith(`${n} `),
          `${id} is ${n}: “${labelOf(drawn.ids.get(`show-${id}`))}”`,
        )
      told('all', all.length)
      told('unseen', all.length - seen.length)
      told('seen', seen.length - caught)
      told('caught', caught)
    }
    if (windows.tab === 'dex' && s.at) {
      const it = save.dex[Object.keys(SPECIES)[s.at - 1]!]
      if (it) {
        has(`${it.seen}`, 'Seen')
        has(`${it.caught ?? 0}`, 'Caught')
      } else has('Not seen yet')
    }
    // What isn't seen yet has no name anywhere, but for the first partners on offer.
    const offered = windows.desk!.partner?.choices.map(c => c.species) ?? []
    for (const text of [...texts, ...drawn.all.map(labelOf)])
      for (const word of text.match(/(?<![\p{L}\d])\p{Lu}[\p{L}\d'’-]+/gu) ?? [])
        if (
          HIDDEN.has(word) &&
          !/is a species name/.test(text) &&
          !(s.q && text.includes(s.q.trim())) &&
          !save.dex[HIDDEN.get(word)!] &&
          !(/ is no longer here\b/.test(text) && had.has(HIDDEN.get(word)!)) &&
          !offered.includes(HIDDEN.get(word)!)
        )
          holds(
            everyone(save).some(m => m.species === HIDDEN.get(word)),
            `${word} isn't seen yet: “${text}”`,
          )
    const { keys, open } = {
      keys: windows.groups.flatMap(g => g.keys).filter(Boolean),
      open: windows.view.list(s, windows.desk!),
    }
    holds(
      plain([...keys].sort()) === plain(open.flatMap(g => g.keys).sort()),
      `${windows.tab} lists others than there are`,
    )
    for (const r of TRAVEL_REGIONS) {
      const said = labelOf(drawn.ids.get(`island-${r.id}`))
      if (!said) continue
      const seen = speciesIn(r).filter(n => save.dex[n])
      const caught = seen.filter(n => save.dex[n]!.caught).length
      holds(said.endsWith(`${seen.length} of ${speciesIn(r).length} seen, ${caught} caught`), `${r.id}: “${said}”`)
      holds(said.includes('you are here') === (save.journey.current === r.id), `${r.id}: “${said}”`)
    }
  }

  /** Whether a link led to what it names. */
  const led = (id: string, label: string) => {
    if (!shell || !windows.desk) return
    const { tab, s } = windows
    const isAt = (to: string, at?: string) =>
      holds(tab === to && (at === undefined || s.at === at), `${id} “${label}” led to ${tab} ${s.at}, not ${to} ${at}`)
    const who = /^(?:mine|whose)-(.+)/.exec(id)?.[1]
    if (who) isAt('box', who)
    const ware = /^(?:Buy )?(.+?),? in the Mart/.exec(label)?.[1]
    if (ware && id !== 'tohold') isAt('mart', forSale().find(i => i.name === ware)?.id)
    if (id === 'over' && /^No\. \d/.test(label)) isAt('dex', `${Number(label.slice(4))}`)
    if (id.startsWith('tab-')) isAt(id.slice(4))
    const all = /^See (?:all )?(\d+) in the box/.exec(label)?.[1]
    if (all) {
      isAt('box')
      const { species } = s as any
      const n = (id === 'twins' ? everyone(save) : save.box!).filter(m => m.species === species).length
      holds(n === Number(all), `“${label}”, and there are ${n}`)
    }
    const back = /^Back to (.+)/.exec(label)?.[1]
    if (back) holds(drawn.texts.includes(back), `“${label}” led to ${tab}`)
    count('link')
  }

  const goals = (a: number, b: number): Goal => {
    const all = everyone(save)
    const at = (list: readonly any[], x = b) => list[Math.floor(x * list.length)]
    const own = at(all)?.id
    const goals: Goal[] = [
      { to: 'party' },
      { to: 'dex' },
      { to: 'box' },
      { to: 'mart' },
      { to: 'region' },
      ...(own ? [{ to: 'box', at: own }] : []),
      { to: 'dex', at: `${1 + Math.floor(b * 905)}` },
      { to: 'mart', at: at(forSale()).id },
    ]
    return at(goals, a)
  }

  const step = async ({ do: what, a, b, c }: Step) => {
    const at = <T>(list: readonly T[], x = a) => list[Math.floor(x * list.length)]
    if (!shell) {
      openDesk(goals(a, b))
      return wait(800)
    }
    const press = async (of: Of, how = {}) => {
      const id = of.id[0]
      const label = labelOf(of)
      const [was, before, isFull] = [looks(), asked, isTold()]
      const isOn = Boolean(of.cursor_pointer)
      const isNaming = windows.desk && (windows.s as any).name !== undefined
      // The one shown: a card of yours, or a step of the family.
      const s = windows.s as any
      const here = s?.at
      const isChosen =
        [here, `twin-${here}`].includes(id) ||
        [s?.pick, s?.partner].some(it => id === `partner-${it}`) ||
        new RegExp(`^step-\\d+-${here}-`).test(id)
      log.push(`  ${windows.tab}: press ${id} “${label}”${isOn ? '' : ' (off)'}`)
      // So soon after another it is taken for the same press.
      const isAgain = clock - (shell!.ui as any).pressedAt < 500
      // A menu from before a change, and an Undo with others in between, may be refused, and say so.
      const isOld = id === 'undo' ? !undoes : /^menu-/.test(id) && desk !== menuFor!.desk
      pressed = { label: label || id, isStale: isStale || !isFull || isOld }
      const isOnNow = click(of, how)
      await wait(600)
      count(isOn ? 'pressed' : 'pressed, off')
      if (isOn && isFull && !trouble && !isChosen && !/^tab-/.test(id) && shell && !/, (on|shown)$/.test(label))
        holds(looks() !== was || shell.ui.at !== id || isAgain, `nothing answers ${id} “${label}”`)
      if (isOn && isFull && !trouble && !isAgain) led(id, label)
      // The change before can be saved between the press and the click.
      if (!isOn && !isOnNow && !isNaming) holds(asked === before, `${id} is off, and does it: “${label}”`)
    }
    // A nickname takes a hand that types while its line is open.
    const naming = shell.ui.stops.find(s => s.id === 'name' && s.field)
    if (what === 'type' || (naming && what === 'press' && c < 0.3)) {
      const field = naming ?? shell.ui.stops.find(s => s.field)
      if (!field) return
      const m = at(everyone(save), b)
      const words = [
        m && nameOf(m).slice(0, 4),
        'Zed',
        'Zed',
        '25',
        'pi',
        'x!y',
        'Eevee',
        'rare',
        'stone',
        '#001',
        ' ',
        `N${Math.floor(b * 99)}`,
      ]
      const word = at(words) ?? 'a'
      log.push(`  type ${word} in ${field.id}`)
      pressed = null
      shell.ui.go(field.id, cx)
      for (const char of word) {
        field.field!.input.replace(char)
        if (field.id === 'name') heed()
      }
      isDirty = true
      await wait(b < 0.5 ? 600 : 50)
    } else if (what === 'press') {
      const all = reached()
      // What changes something is a small part of what there is to press.
      const some = all.filter(of => !/^(tab|show|only|shelves|step|island|region|sort|type)\b|^shut$/.test(of.id![0]))
      const of = at(c < 0.6 && some.length ? some : all)
      if (of) await press(of, { slow: b < 0.3 })
    } else if (what === 'right') {
      const of = at(
        drawn.all.filter(of => of['on_mouse_down:right'] && of.id && !/^(scrim|window|list-box)$/.test(of.id[0])),
      )
      if (!of || drawn.ids.has('question')) return
      log.push(`  right click on ${of.id[0]}`)
      click(of, { button: 'right' })
      await wait(100)
    } else if (what === 'drag' && windows.tab === 'party') {
      if (drawn.ids.has('question') || drawn.ids.has('menu-sheet')) return
      const [mover, to] = [at(save.party)?.id, at(save.party, b)?.id]
      if (!mover || !to || !drawn.ids.has(mover)) return
      log.push(`  party: drag ${mover} to ${to}`)
      const was = save
      const isPlain = isTold() && !isStale && (windows.s as any).name === undefined
      pressed = null
      drags(drawn.ids.get(mover)!, to)
      await wait(600)
      if (!isPlain || goods(save) === goods(was)) return
      count('dragged in the party')
      const wanted = was.party.map(m => (m.id === mover ? to : m.id === to ? mover : m.id))
      holds(`${save.party.map(m => m.id)}` === `${wanted}`, `${mover} and ${to} did not change places`)
    } else if (what === 'row' || what === 'drag') {
      if (drawn.ids.has('question') || drawn.ids.has('menu-sheet') || !drawn.ids.has('list-box')) return
      if (c < 0.5) herdr.y = Math.floor(b * herdr.rows.reduce((sum, n) => sum + n, 0))
      draw()
      const cells = drawn.all.filter(of => /^list-./.test(of.id?.[0] ?? '') && of.role?.[0] === 'grid_cell')
      const of = at(cells)
      if (!of) return
      // Its middle, by its place among its row's and the rows over it.
      const { size: z } = shell.ui
      const row = of.up!
      const rows = row.up!.kids.map((kid: any) => kid.of)
      let first = 0
      for (let top = 0; first < herdr.rows.length - 1 && top + herdr.rows[first]! <= herdr.y; first++)
        top += herdr.rows[first]!
      const over = herdr.rows.slice(0, first + rows.indexOf(row)).reduce((sum, n) => sum + n, 0) - herdr.y
      const wide = of.w[0] + z.gap
      const x = z.pad + wide * row.kids.findIndex((kid: any) => kid.of === of) + of.w[0] / 2
      const local = { x, y: over + 30 }
      const key = of.id[0].slice(5)
      const box = drawn.ids.get('list-box')!
      const isNaming = (windows.s as any).name !== undefined
      if (what === 'row') {
        const button = b < 0.2 ? 'right' : 'left'
        const click_count = b > 0.8 ? 2 : 1
        log.push(`  ${windows.tab}: ${button} click ${click_count} on ${key}`)
        pressed = null
        click(box, { button, more: { local_position: local, click_count } })
        await wait(b > 0.6 ? 600 : 100)
        if (!isNaming && click_count === 1)
          holds(windows.s.at === key || isStale, `a click on ${key} chose ${windows.s.at}`)
        return
      }
      const [from, to] = c < 0.7 ? [box, at(save.party, b)?.id] : [drawn.ids.get(at(save.party)?.id ?? ''), 'list-box']
      if (!from || !to) return
      const mover = from === box ? key : from.id[0]
      log.push(`  ${windows.tab}: drag ${mover} to ${to}`)
      const was = save
      const isFull = isTold() && !isStale
      pressed = null
      drags(from, to, local)
      await wait(600)
      if (isFull && goods(save) !== goods(was) && !isNaming) {
        count('dragged')
        const place = (id: string) => (save.party.some(m => m.id === id) ? 'party' : 'box')
        if (to === 'list-box') holds(place(mover) === 'box', `${mover} dragged to the box is not there`)
        else
          holds(
            place(mover) === 'party' &&
              save.party.findIndex(m => m.id === mover) === was.party.findIndex(m => m.id === to),
            `${mover} was not dropped on ${to}`,
          )
      }
    } else if (what === 'key') {
      const key = at(KEYS)!
      const { ui } = shell
      const stop = ui.stops.find(s => s.id === ui.at)
      log.push(`  ${windows.tab}: key ${key} on ${ui.at}`)
      const isPress = key === 'enter' || (key === 'space' && !stop?.field)
      // In a list that is open a key takes what it points at.
      const of = ui.menu
        ? drawn.ids.get(`menu-${ui.row}`)
        : ui.open && ui.at === ui.open
          ? drawn.ids.get(`${ui.open}-${ui.row}`)
          : drawn.ids.get(ui.at)
      const isUndo = key === 'cmd-z' && !stop?.field
      pressed = isUndo
        ? { label: 'Undo', isStale: true }
        : isPress && !stop?.field && ui.at !== 'list'
          ? { label: labelOf(of), isStale: isStale || !isTold() || (ui.menu !== null && desk !== menuFor?.desk) }
          : null
      if (key === 'tab' || key === 'shift-tab') ui.step(key === 'tab' ? 1 : -1, cx)
      else if (stop?.field && key.length === 1) (stop.field.input as any).replace(key)
      else if (stop?.field && key === 'backspace') (stop.field.input as any).rub()
      else {
        const modifiers = { shift: false, control: false, alt: false, platform: key === 'cmd-z', function: false }
        ui.press(
          {
            key: key === 'cmd-z' ? 'z' : key,
            keystroke: key,
            key_char: key.length === 1 ? key : '',
            is_held: false,
            modifiers,
          } as any,
          cx,
        )
      }
      if (stop?.id === 'name') heed()
      isDirty = true
      await wait(b < 0.5 ? 600 : 100)
      if (
        shell &&
        windows.tab !== 'region' &&
        stop?.id === 'list' &&
        ui.at === 'list' &&
        !ui.menu &&
        /^(up|down|left|right|home|end|page.*)$/.test(key)
      )
        holds(
          !windows.s.at ||
            !windows.groups.some(g => g.keys.includes(windows.s.at)) ||
            drawn.ids.has(`list-${windows.s.at}`),
          `${key} went to ${windows.s.at}, out of sight`,
        )
      count('key')
    } else if (what === 'undo') {
      const of = drawn.ids.get('undo')
      if (of && !drawn.ids.has('question')) await press(of)
    } else if (what === 'open') {
      const goal = goals(a, b)
      log.push(`  open ${JSON.stringify(goal)}`)
      pressed = null
      openDesk(goal)
      await wait(600)
    } else if (what === 'size') {
      const [width, height] = at(SIZES)!
      size = { width, height }
      log.push(`  size ${width} ${height}`)
      await wait(900)
      if (shell) holds(shell.ui.size.width <= width, `the window is wider than the app`)
    } else if (what === 'light') {
      herdr.background = herdr.background === '#101010' ? '#fafafa' : '#101010'
      isDirty = true
      await wait(100)
    } else if (what === 'close') {
      log.push('  close')
      pressed = null
      shell.close()
      shell = null
    } else if (what === 'answer') {
      mode = at(['full', 'lost', 'gone', 'late', 'late'])!
      log.push(`  the next change: ${mode}`)
    } else if (what === 'trouble') {
      trouble = trouble ? null : { text: "Can't reach the party.", isAsking: false, isAway: true }
      log.push(`  trouble ${Boolean(trouble)}`)
      await wait(400)
    } else if (what === 'wait') {
      log.push('  wait')
      pressed = null
      for (const done of late.splice(0)) done()
      await wait(at([300, 6000, 11_000])!)
    } else if (what === 'outside') {
      const m = at(everyone(save), b)
      if (!m) return
      const by = at(['xp', 'money', 'catch', 'swap', 'release', 'time', 'evolve', 'evolve'])
      log.push(`  outside: ${by} ${m.id}`)
      const own = (act: any) => {
        const it = changeOf(act, { standingOf, now: clock })(save, {})
        if (!it.isError) put(it.save)
      }
      isStale = true
      undoes = null
      if (by === 'xp') put({ ...save, party: save.party.map((p, i) => (i ? p : { ...p, xp: p.xp + 40 })) })
      else if (by === 'money') put({ ...save, earned: (save.earned ?? 0) + 500 })
      else if (by === 'catch' && (save.box?.length ?? 0) < MAX_BOX && save.party.length === MAX_PARTY)
        put({ ...save, box: [...(save.box ?? []), boxed(`c${clock}`, 'eevee', 5)] })
      else if (by === 'swap' && save.box?.length) own({ do: 'swap', out: save.party[0]?.id, in: at(save.box, b)!.id })
      else if (by === 'release')
        own({
          do: 'release',
          id: m.id,
          as: `${m.species}|${m.form}`,
          name: nameOf(m),
          place: save.party.includes(m) ? 'party' : 'box',
        })
      else if (by === 'evolve') {
        const g = game
          .desk()!
          .detail(m.id)
          ?.growth?.find(g => !g.off && g.item?.count !== 0)
        const { number, form } = g?.into ?? {}
        if (g) own({ do: 'evolve', id: m.id, into: { number, form }, item: g.item?.id, as: `${m.species}|${m.form}` })
      } else if (by === 'time') {
        where = { ...where, now: { landscape: at(LANDS, b)!, phase: at(PHASES, c)! } }
        desk = null
      }
      await wait(c < 0.5 ? 50 : 700)
    }
  }

  let i = 0
  try {
    openDesk(goals(pick([0, 0.13, 0.26, 0.39, 0.51]), 0))
    await wait(800)
    truth()
    for (; i < steps.length; i++) {
      log.push(`${i} ${steps[i]!.do}`)
      await step(steps[i]!)
      if (isDirty) draw()
      truth()
      pressed = null
    }
    // Tab comes to every part there is, and Escape leads out of whatever is open.
    if (shell) {
      log.push('the end')
      const { ui } = shell as any
      ui.shutMenus()
      const all = ui.stops.filter(s => !s.group && !s.isIdle?.()).map(s => s.id)
      const been = new Set<string>()
      for (let n = ui.stops.length + 1; n; n--) {
        ui.step(1, cx)
        been.add(ui.at)
      }
      const missed = all.filter(id => !been.has(id))
      holds(!missed.length, `Tab never comes to ${missed}`)
      for (let n = windows.steps.length * 4 + 8; n && shell; n--) {
        if (shell as any) ui.press({ key: 'escape', keystroke: 'escape', modifiers: {} } as any, cx)
        await wait(600)
      }
      holds(!shell, 'Escape never closes it')
    }
    return null
  } catch (err) {
    const what =
      err instanceof Wrong ? err.message : `it throws: ${(err as Error)?.stack?.split('\n').slice(0, 4).join(' ')}`
    log.push(`    WRONG ${what}`)
    return { what, at: i }
  } finally {
    ;(shell as any)?.close()
    // What waits for its turn is not to be asked of the next game.
    for (let n = 0; n < 50; n++) {
      for (const done of late.splice(0)) done()
      await soon()
    }
  }
}

/** Of one kind, whatever the names and numbers. */
const kindOf = (what: string) =>
  what
    .replace(/“[^”]*”/g, '“”')
    .replace(/\b[a-z]\d+\b/g, 'ID')
    .replace(/\d+/g, 'N')
    .slice(0, 120)

/** The fewest steps that still go wrong the same way. */
async function shrink(seed: number, steps: Step[], kind: string): Promise<Step[]> {
  for (let part = Math.ceil(steps.length / 2); part >= 1; part = part === 1 ? 0 : Math.ceil(part / 2))
    for (let from = 0; from < steps.length;) {
      const less = steps.toSpliced(from, part)
      const it = await play(seed, less)
      if (it && kindOf(it.what) === kind) steps = less.slice(0, it.at + 1)
      else from += part
    }
  return steps
}

const [from = 1, to = from] = (process.env.SEEDS ?? '1-20').split('-').map(Number)
const STEPS = Number(process.env.STEPS ?? 60)
test(
  'whatever is pressed, the five windows say what is so, and nothing is made or lost',
  { timeout: 3_600_000 },
  async t => {
    // No mock of the test runner's: it keeps every call.
    const { now } = Date
    t.after(() => void (Date.now = now))
    Date.now = () => clock
    const found = new Map<string, { n: number; told: string }>()
    for (let seed = from; seed <= to; seed++) {
      const random = seeded(seed * 104_729)
      const steps = Array.from({ length: STEPS }, (): Step => {
        const what = BAG[Math.floor(random() * BAG.length)]!
        return { do: what, a: random(), b: random(), c: random() }
      })
      const it = await play(seed, steps)
      if (!it) continue
      const kind = kindOf(it.what)
      const known = found.get(kind)
      if (known) {
        known.n++
        continue
      }
      const least = await shrink(seed, steps.slice(0, it.at + 1), kind)
      const log: string[] = []
      const again = await play(seed, least, log)
      found.set(kind, {
        n: 1,
        told: `seed ${seed}: ${it.what}${again ? '' : ' (only in the whole game)'}\n${log.join('\n')}`,
      })
    }
    if (process.env.SEEDS) console.log(Object.fromEntries(met))
    assert.ok(!found.size, [...found.values()].map(({ n, told }) => `${n} times, ${told}`).join('\n\n'))
  },
)
