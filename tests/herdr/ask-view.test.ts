// How the game's own dialogs are drawn: the older save, the wipe, the restart and the first partner, on the game's own
// lines and controls, without a screen.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { TestContext } from 'node:test'

import type { Desk } from '../../src/game/desk'
import { dialogView, WIPED } from '../../src/game/dialogs'
import type { Dialog, DialogAct } from '../../src/game/dialogs'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { SPECIES } from '../../src/game/species-data'
import './stand-in'

const { game } = await import('../../src/herdr/game')
const { Screen } = await import('../../src/herdr/screen')
const { askSize } = await import('../../src/herdr/ask-view')
const { region } = await import('../../src/herdr/view-region')
const { reread } = await import('../../src/herdr/cells')
const { contrast } = await import('../../src/herdr/kit')

const summary = { owned: 1234, seen: 905, balance: 3000 }
let clock = 0
let isFocused = true
let sent: { type: string; act: DialogAct | undefined }[] = []
let closed = 0
let now: ReturnType<typeof dialogView>
beforeEach(t => {
  const { mock } = t as TestContext
  mock.method(Date, 'now', () => (clock += 10_000))
  mock.method(game, 'desk', () => null)
  mock.method(game, 'close', () => void closed++)
  mock.method(game, 'view', () => ({ kind: 'cells', element: 'dialog', ...now }))
  mock.method(game, 'input', (_: string, { type, x, y }: any) => {
    const hit = now.hits.find(h => h.y === y && x >= h.x0 && x < h.x1)
    sent.push({ type, act: hit?.act })
  })
  ;[isFocused, sent, closed] = [true, [], 0]
})

const KANTO = TRAVEL_REGIONS[0]!
const typesOf = (species: string): string[] => (SPECIES as any)[species].types
const cardsOf = ({ starters }: { starters: readonly string[] }) =>
  starters.map(species => ({ species, name: species[0]!.toUpperCase() + species.slice(1), types: typesOf(species) }))
const show = (d: Dialog, of = KANTO, [columns, rows] = [100, 24]) => {
  now = dialogView(d, { columns: columns!, rows: rows!, region: of, cards: cardsOf(of), summary })
  const cx = {
    focus_handle: () => ({ focus() {}, is_focused: () => isFocused }),
    timer: { every() {} },
  }
  const view = new Screen({ view: 'screen', hasKeys: isFocused }, cx as any)
  const root = view.render() as any
  const texts: string[] = []
  const parts = new Map<string, any>()
  const walk = (el: any): void => {
    if (typeof el === 'string') return void texts.push(el)
    if (el.of.id) parts.set(el.of.id[0], el.of)
    el.of.kids.forEach(walk)
  }
  walk(root)
  const press = (id: string, clicks = 1) => {
    parts.get('ask')['on_mouse_down:left'][1]({ click_count: clicks }, { stop_propagation() {} })
    parts.get(id).on_click[0]()
  }
  return { root: root.of, texts, parts, press }
}
const starter = (region: string, sel: 0 | 1 | 2, isAsking: boolean) =>
  ({ kind: 'starter', region, sel, isAsking }) as Dialog

test('the first partner of every region: each by its name and types, asked for by its name, and only then taken', () => {
  let shown = 0
  for (const of of TRAVEL_REGIONS)
    for (const sel of [0, 1, 2] as const) {
      const cards = cardsOf(of)
      const look = show(starter(of.id, sel, false), of)
      assert.ok(look.texts.includes(`Choose your first partner in ${of.name}`))
      assert.ok(look.texts.includes('You choose once. The other two can still turn up in the wild.'))
      cards.forEach(({ species, name, types }, i) => {
        const card = look.parts.get(`ask-${species}`)
        assert.ok(look.texts.includes(name))
        for (const word of [name, ...types])
          assert.match(card.accessibility_label[0], new RegExp(word, 'i'), 'also for a screen reader')
        assert.equal('aria_active_descendant' in card, i === sel)
      })
      look.press(`ask-${of.starters[sel]}`)
      assert.deepEqual(sent.pop(), { type: 'down', act: { pick: sel } })
      look.parts.get(`ask-${of.starters[(sel + 1) % 3]}`).on_mouse_move[0]()
      assert.deepEqual(sent.pop(), { type: 'move', act: { pick: (sel + 1) % 3 } })

      const ask = show(starter(of.id, sel, true), of)
      const { name, species } = cards[sel]!
      const { title, text, keep, yes } = region.question({ at: of.id, q: '', ask: 'partner', pick: species }, {
        partner: { region: of.id, choices: cards },
        regions: [{ id: of.id, name: of.name }],
        party: [],
        box: [],
      } as unknown as Desk)!
      for (const words of [title, text, keep, yes])
        assert.ok(ask.texts.join('\n').includes(words), `as in the Region window: ${words}`)
      assert.match(ask.root.accessibility_label[0], new RegExp(`Choose ${name}\\?.*${of.name}.*You choose once`))
      assert.deepEqual(
        [...ask.parts.keys()].filter(id => /^ask-(yes|no)$/.test(id)),
        ['ask-no', 'ask-yes'],
      )
      ask.press('ask-no')
      ask.press('ask-yes')
      assert.deepEqual(
        sent.splice(0).map(s => s.act),
        ['no', 'yes'],
      )
      shown++
    }
  assert.equal(shown, 24)
})

test('an older save: what it holds, what keeping and starting afresh do; a wipe says all it takes, with No first', () => {
  const look = show({ kind: 'fresh', isConfirming: false, isRestart: false })
  assert.ok(look.texts.includes('Your save: 1,234 Pokémon, 905 seen, ₽3,000.'))
  assert.ok(look.texts.some(text => /^Keeps everything.*start in Kanto.*later regions locked/.test(text)))
  assert.ok(look.texts.some(text => /^Wipes your progress/.test(text)))
  look.press('ask-keep')
  look.press('ask-fresh')
  assert.deepEqual(
    sent.splice(0).map(s => s.act),
    [{ pick: 0 }, { pick: 1 }],
  )

  const asked = region.question({ at: 'kanto', q: '', ask: 'fresh' }, { isUndecided: true } as Desk)!
  for (const isRestart of [false, true]) {
    const ask = show({ kind: 'fresh', isConfirming: true, isRestart })
    const words = isRestart ? ['Restart your journey from scratch?', 'Keep playing'] : [asked.title, asked.keep]
    for (const text of [...words, asked.text, asked.yes]) assert.ok(ask.texts.includes(text), text)
    assert.ok(asked.text.startsWith(WIPED))
    assert.match(asked.text, /can't be undone/)
    assert.match(ask.root.accessibility_label[0], /party, box, Pokédex, ₽, items, XP, stats and ferry tickets/)
    assert.ok(
      ask.texts.some(text => text.includes(`${isRestart ? 'restart' : 'fresh'} yes`)),
      'by the keys too',
    )
    assert.deepEqual(
      [...ask.parts.keys()].filter(id => /^ask-(yes|no)$/.test(id)),
      ['ask-no', 'ask-yes'],
    )
    ask.press('ask-no')
    ask.press('ask-yes')
    assert.deepEqual(
      sent.splice(0).map(s => s.act),
      ['no', 'yes'],
    )
  }
})

test("a double click's second press answers nothing, ✕ puts it off, and without the keys none are named", () => {
  const look = show({ kind: 'fresh', isConfirming: false, isRestart: false })
  look.press('ask-fresh')
  const ask = show({ kind: 'fresh', isConfirming: true, isRestart: false })
  sent = []
  ask.press('ask-yes', 2)
  assert.deepEqual(sent, [])
  ask.press('ask-close')
  assert.equal(closed, 1)
  isFocused = false
  for (const d of [
    { kind: 'fresh', isConfirming: false, isRestart: false },
    { kind: 'fresh', isConfirming: true, isRestart: false },
    starter('kanto', 0, false),
    starter('kanto', 0, true),
  ] as Dialog[]) {
    const { texts, parts } = show(d)
    assert.ok(!texts.some(text => /Enter|← →|n is no/.test(text)))
    assert.ok(![...parts.values()].some(of => 'aria_active_descendant' in of))
  }
})

test('it is whole in every window at every zoom, offers all it asks, and can be read in the dark and in light', t => {
  const { window } = globalThis
  let zoom = 1
  t.after(() => (reread(), Object.assign(globalThis, { window }), void delete (globalThis as any).background))
  for (const [width, height] of [
    [1281, 819],
    [1000, 700],
    [640, 400],
    [480, 360],
  ] as const) {
    Object.assign(globalThis, { window: { viewport_size: () => ({ width, height }) } })
    const size = askSize()
    assert.ok(size.width <= width / zoom && size.height <= height / zoom && size.scale > 0.6, `${width} x ${height}`)
  }
  // The least and the most cells that the game gets.
  for (const cells of [
    [60, 14],
    [100, 24],
  ])
    for (const background of ['#101010', '#ffffff']) {
      Object.assign(globalThis, { background })
      reread()
      for (const [d, ids] of [
        [{ kind: 'fresh', isConfirming: false, isRestart: false }, ['keep', 'fresh']],
        [{ kind: 'fresh', isConfirming: true, isRestart: false }, ['no', 'yes']],
        [{ kind: 'fresh', isConfirming: true, isRestart: true }, ['no', 'yes']],
        [starter('kanto', 1, false), [...KANTO.starters]],
        [starter('kanto', 1, true), ['no', 'yes']],
      ] as [Dialog, string[]][]) {
        const { parts, press } = show(d, KANTO, cells)
        for (const id of ids) {
          press(`ask-${id}`)
          assert.ok(sent.pop()?.act, `${id} in ${cells}`)
          const { bg, text_color } = parts.get(`ask-${id}`)
          const ink = text_color?.[0] ?? parts.get('ask').text_color[0]
          assert.ok(contrast(bg[0], ink) >= 4.5, `${id} on ${background}`)
        }
      }
    }
})
