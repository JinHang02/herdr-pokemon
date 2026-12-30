// The Party window: what it tells of the three and what it lets a person do, on every sample save.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Desk } from '../../src/game/desk'
import { ITEMS } from '../../src/game/items'
import { MAX_PARTY, titleCase, xpForLevel } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { widthOf } from '../../src/herdr/look'
import type { BoxPlace } from '../../src/herdr/view-box'
import { deskFor, inParty, SAVES, SCENES } from '../desk-sample'
import { boxOf, linesOf, overOf } from './box-of'
import { drawn, WINDOWS } from './stand-in'

const { actsOf, party, progressOf } = await import('../../src/herdr/view-party')
const { box } = await import('../../src/herdr/view-box')
const { region } = await import('../../src/herdr/view-region')

const DESKS = Object.entries(SCENES).flatMap(([name, { desk }]) => (desk ? [[name, desk] as const] : []))
const at = (desk: Desk, more: Partial<BoxPlace> = {}): BoxPlace => ({ ...party.start(desk), ...more })
const kanto = SCENES.kanto.desk!

test('every save at every size shows who is there, and free places for the rest', () => {
  for (const [name, desk] of DESKS)
    for (const size of WINDOWS) {
      const { texts, ids, parts } = drawn(party, desk, at(desk), size)
      const what = `${name} at ${size}`
      for (const m of desk.party) {
        assert.ok(texts.includes(m.name) && texts.includes(`Lv ${m.level}`), what)
        assert.ok(ids.includes(m.id), what)
        // In a small one its bar shows it, and the ⋯ says it.
        if (size[0]! > 800) assert.ok(texts.includes(desk.detail(m.id)!.toNext), what)
        assert.ok(parts.get(m.id).accessibility_label[0].includes(desk.detail(m.id)!.toNext), what)
      }
      const free = texts.filter(text => text === 'Free place').length
      assert.equal(free, desk.party.length ? MAX_PARTY - desk.party.length : 0, what)
      if (desk.party.length) assert.equal(texts.filter(text => text === 'Lead').length, 1, what)
    }
})

test('while nothing can be changed, what is spoken has one full stop before the reason', () => {
  for (const [name, desk] of DESKS)
    for (const m of desk.party)
      for (const [id, { accessibility_label: says }] of drawn(party, desk, at(desk, { at: m.id }), undefined, 'Away.')
        .parts)
        assert.doesNotMatch(says?.[0] ?? '', /\.\./, `${name}: ${id}`)
})

test('why an item can not be taken is told on its tile in short, and in full to a pointer and a screen reader', () => {
  const full = deskFor({ ...SAVES.kanto, bag: { ...SAVES.kanto.bag, 'lucky-egg': 999 } })
  const { id } = full.party.find(m => m.held?.id === 'lucky-egg')!
  const why = "Your Bag can't hold another Lucky Egg (999 already)."
  for (const size of WINDOWS) {
    const { texts, parts } = drawn(party, full, at(full, { at: id }), size)
    assert.equal(texts.filter(text => /^(Bag: 999|Held, 999 in Bag)$/.test(text)).length, 1, `${size}`)
    const { tooltip, accessibility_label: says } = parts.get('item')
    assert.equal(tooltip[0], why)
    assert.ok(says[0].startsWith('Take Lucky Egg. ') && says[0].endsWith(why), says[0])
  }
})

test('no card is lower than its words, with some room under them, at any size', () => {
  for (const [name, desk] of DESKS)
    for (const size of [...WINDOWS, [810, 560], [891, 562], [1060, 700]] as [number, number][])
      for (const m of desk.party) {
        const card = drawn(party, desk, at(desk), size).parts.get(m.id)
        const [picture, words] = card.kids
        const left = card.h[0] - boxOf(picture).h - boxOf(words, card.w[0]).h
        assert.ok(left >= 8, `${name}, ${m.name} at ${size}: ${left} left`)
      }
})

test('the picture is high enough for all the marks beside it, at any size', () => {
  const marked = deskFor({
    ...SAVES.kanto,
    party: [inParty('p0', 'charmander', 30, { isShiny: true, gender: 'female', heldItem: 'lucky-egg' })],
  })
  for (const size of [...WINDOWS, [616, 376], [650, 408], [810, 560], [891, 562], [1060, 700]] as [number, number][]) {
    const card = drawn(party, marked, at(marked), size).parts.get('p0')
    const [picture] = card.kids
    const beside = picture.of.kids.filter((kid: any) => kid.of.right)
    // The words Lead, Shiny and Can evolve, and the signs of what it is and holds.
    assert.deepEqual(
      beside.map((kid: any) => kid.of.kids.length),
      [3, 2],
    )
    for (const { of: marks } of beside) {
      const room = marks.left ? card.w[0] - marks.left[0] - marks.right[0] : Infinity
      // A word has its edge as well, which isn't counted there.
      const low = marks.top[0] + boxOf({ of: marks }, room).h + (marks.left ? 2 * marks.kids.length : 0)
      assert.ok(low <= picture.of.h[0], `${size}: they end at ${low} in ${picture.of.h[0]}`)
    }
  }
})

test('of a nicknamed one from a newer version the card says so in one sentence', () => {
  const says = (nickname?: string) => {
    const desk = deskFor({ ...SAVES.kanto, party: [inParty('p0', 'futuremon', 5, nickname ? { nickname } : {})] })
    return drawn(party, desk, at(desk)).texts
  }
  assert.ok(says().includes('From a newer version'))
  assert.ok(says('Bob').includes('Futuremon, from a newer version'))
})

test('on a low card the picture stands beside the words, none of which covers it, and on a higher one in the middle', () => {
  const all = { isShiny: true, gender: 'female', heldItem: 'lucky-egg' } as const
  // All three words; Lead and Can evolve; Shiny alone; none.
  const three = [inParty('p0', 'charmander', 30, all), inParty('p1', 'charizard', 100, { form: 'mega-x', ...all })]
  const others = [inParty('p0', 'charmander', 30), inParty('p1', 'wailord', 100)]
  let low = 0
  for (const members of [three, others]) {
    const desk = deskFor({ ...SAVES.kanto, party: members })
    const sizes: [number, number][] = [[777, 489]]
    for (let width = 480; width <= 1180; width += 20)
      for (let height = 360; height <= 780; height += 20) sizes.push([width, height])
    for (const [width, height] of sizes) {
      const { parts } = drawn(party, desk, at(desk), [width, height])
      for (const { id, name } of members.map(m => desk.party.find(it => it.id === m.id)!)) {
        const card = parts.get(id)
        const [disc, picture, words] = card.kids[0].of.kids
        const what = `${name} at ${width} by ${height}`
        const [room, side, left] = [card.w[0], boxOf(picture).w, picture.of.left[0]]
        const middle = left + side / 2
        assert.ok(Math.abs(disc.of.left[0] + boxOf(disc).w / 2 - middle) <= 1, `${what}: the disc is behind it`)
        if (words.of.isRow || !words.of.kids.length) {
          assert.ok(Math.abs(middle - room / 2) <= 0.5, `${what}: in the middle`)
          const { h } = boxOf({ of: words.of }, room - words.of.left[0] - words.of.right[0])
          const top = card.kids[0].of.h[0] - picture.of.bottom[0] - side
          // Over a face: where Charmander's begins.
          if (words.of.kids.length) assert.ok(words.of.top[0] + h - top <= side * 0.22, `${what}: ${h} high over it`)
          continue
        }
        low++
        // The widest pictures, a Mega's and Wailord's, go to their very edge. A word has its own edge, not counted there.
        const end = words.of.left[0] + boxOf(words).w + 2
        assert.ok(left >= end, `${what}: the words end at ${end}, the picture begins at ${left}`)
        assert.ok(left + side <= room && side >= 30, `${what}: ${side} wide from ${left} in ${room}`)
      }
    }
  }
  assert.ok(low > 100, `${low}`)
})

test('the name of a species or form is never cut on a Party card, alone or under a nickname, in any window', () => {
  const low = new Map<string, string>()
  const forms = {
    crabominable: 'regular',
    exeggutor: 'alola',
    gallade: 'mega',
    basculin: 'white-striped',
    vivillon: 'archipelago',
    alcremie: 'rainbow-swirl-strawberry',
  }
  for (const [species, form] of Object.entries(forms))
    for (const nickname of [undefined, 'Bob', 'WWWW WWWW WW']) {
      const members = [inParty('p0', species, 100, { form, ...(nickname ? { nickname } : {}) })]
      const desk = deskFor({ ...SAVES.kanto, party: members })
      const m = desk.party[0]!
      for (let width = 586; width <= 1180; width += 6) {
        const card = drawn(party, desk, at(desk), [width, 480]).parts.get('p0')
        const [picture, words] = card.kids
        const room = card.w[0] - 2 * words.of.px[0]
        const kinds = m.types.map(titleCase).join(', ')
        const what = nickname ? `${m.kind} · ${kinds}` : kinds
        for (const name of [m.name, what]) {
          const over = overOf(linesOf(words, name), room)
          if (over > 0) low.set(`${width} ${name}`, `${over.toFixed()} too wide`)
        }
        const [high, all] = [boxOf(words, card.w[0]).h, card.h[0] - picture.of.h[0]]
        if (high > all) low.set(`${width} ${m.name} high`, `${high.toFixed()} of ${all}`)
        // Each line with what is beside it.
        for (const line of words.of.kids.filter((kid: any) => kid.of.isRow))
          if (boxOf(line).w > room) low.set(`${width} ${m.name} beside`, `${boxOf(line).w.toFixed()} in ${room}`)
      }
    }
  assert.deepEqual([low.size, [...low].slice(0, 20)], [0, []])
})

test('each of the three can be chosen, and all there is to do with it is there and asks for just that', () => {
  for (const [name, desk] of DESKS)
    for (const m of desk.party)
      for (const size of [WINDOWS[0]!, WINDOWS.at(-1)!]) {
        const s = at(desk, { at: m.id })
        const page = drawn(party, desk, s, size)
        const what = `${name}, ${m.name} at ${size}`
        for (const it of desk.party) assert.equal((page.press(it.id) as BoxPlace).at, it.id, what)
        const a = actsOf(s, desk)
        for (const id of ['lead', 'aim', 'tobox', 'more', ...(a.item ? ['item'] : [])])
          assert.ok(page.ids.includes(id), `${what}: ${id}`)
        const grows = page.ids.filter(id => id.startsWith('grow-')).length
        // Many are behind one tile where there is no room; one held back by its Everstone is let go first.
        assert.ok(grows === a.grow.length || page.ids.includes('ways') || page.ids.includes('still'), what)
        assert.equal(page.ids.includes('candy'), a.candy !== undefined && a.candy !== null, what)
        // A right click offers the same, and nothing that the PC Box doesn't.
        const labels = party.menu!(s, desk).map(c => c.label)
        assert.deepEqual(
          labels,
          box.menu!(s, desk).map(c => c.label),
          what,
        )
      }
})

test('Evolve names what it leads to, whatever a stone could do too', () => {
  const save = SAVES.kanto
  const seen = { slowbro: { seen: 1, first: 1 }, slowking: { seen: 1, first: 1 } }
  const three = [inParty('p0', 'slowpoke', 37), ...save.party.slice(1)]
  const desk = deskFor({ ...save, party: three, dex: { ...save.dex, ...seen } })
  const { parts, press } = drawn(party, desk, at(desk))
  assert.deepEqual(parts.get('grow-80-regular').accessibility_label, ['Evolve into Slowbro'])
  assert.deepEqual(press('grow-80-regular'), { set: { ask: 'evolve 80 regular' } })
})

test('the keyboard is with the one chosen once the part that had it is gone', () => {
  const s = at(kanto, { at: 'p1' })
  const { ui } = drawn(party, kanto, s)
  ui.at = 'aim'
  ui.stops = ui.stops.filter(stop => stop.id !== 'aim')
  ui.settle(null)
  drawn(party, kanto, s, undefined, null, undefined, ui)
  assert.equal(ui.at, 'p1')
})

test('while they rest the candy says so in a word, and no sentence is on the page', () => {
  const desk = SCENES.resting.desk!
  for (const size of WINDOWS) {
    const { texts, lines, parts } = drawn(party, desk, at(desk, { at: 'p1' }), size)
    assert.equal(texts.filter(text => text === 'Resting').length, 1, `${size}`)
    assert.match(parts.get('candy').accessibility_label[0], /\. Your Pokémon are resting\.$/)
    // The line itself says that they rest.
    assert.deepEqual(lines, [''], `${size}`)
  }
})

test('that a Rare Candy is gone for good is told on its tile before it is used, and is no text on the page', () => {
  const told = "Becomes Lv 25. You have 3. This can't be undone."
  for (const size of WINDOWS) {
    const { texts, parts, lines } = drawn(party, kanto, at(kanto), size)
    assert.deepEqual(parts.get('candy').accessibility_label, [`Use Rare Candy. ${told}`])
    assert.ok(![...texts, ...lines].some(text => text.includes('undone')), `${size}`)
  }
})

test('who takes its place is picked in the PC Box, which waits for that one', () => {
  const s = at(kanto, { at: 'p2' })
  const { go } = drawn(party, kanto, s).press('aim') as { go: { to: 'box'; at: string; isAim: true } }
  assert.deepEqual(go, { to: 'box', at: 'p2', isAim: true })
  const there = box.arrive!(box.start(kanto), go, kanto)
  assert.deepEqual([there.at, there.aim], ['p2', 'p2'])
})

test('one who has left the party is not found here, nor anyone in the box', () => {
  assert.equal(party.nameOf('p0', kanto), 'Charmeleon')
  assert.equal(party.nameOf(kanto.box[0]!.id, kanto), null)
  assert.equal(party.nameOf('nobody', kanto), null)
})

test('the bar of its level runs from none to all, and stays full at the highest', () => {
  const [from, to] = [xpForLevel(12), xpForLevel(13)]
  assert.equal(progressOf({ level: 12, xp: from }), 0)
  assert.equal(progressOf({ level: 12, xp: (from + to) / 2 }), 0.5)
  assert.ok(progressOf({ level: 12, xp: to - 1 }) < 1)
  assert.equal(progressOf({ level: 100, xp: xpForLevel(100) + 5000 }), 1)
})

test('with nobody yet, the first partner is chosen here, and asked about in the words of the Region window', () => {
  const desk = SCENES.newPlayer.desk!
  for (const { species } of desk.partner!.choices) {
    const asked = party.question!(at(desk, { partner: species, ask: 'partner' }), desk)
    assert.ok(asked)
    const pick = { at: desk.partner!.region, q: '', pick: species, ask: 'partner' }
    assert.deepEqual(asked, region.question!(pick, desk))
  }
  assert.equal(party.question!(at(desk, { ask: 'partner' }), desk), null)
  const { ids, texts } = drawn(party, desk, at(desk))
  assert.ok(ids.some(id => id.startsWith('partner-')))
  assert.ok(!texts.some(text => /^\d of 3$/.test(text)))
})

test('a shiny one says so in a word on its card, once and at every size, the lead that can evolve too', () => {
  const [lead, ...others] = SAVES.kanto.party
  const party3 = [{ ...lead!, species: 'charmander', xp: 1e4, isShiny: true }, ...others]
  const desk = deskFor({ ...SAVES.kanto, party: party3 })
  const said = (of: Desk, size: number[]) =>
    drawn(party, of, at(of), size as [number, number]).texts.filter(text => text === 'Shiny').length
  for (const size of WINDOWS) assert.deepEqual([said(desk, size), said(kanto, size)], [1, 0], `${size}`)
})

// Tab goes through them in this order, and the page scrolls only to a stop that says which of its parts it is in.
test('in a small window every button says which part to scroll to for it', () => {
  const { ui } = drawn(party, kanto, at(kanto), [650, 408])
  // Without the three cards, which are always in sight, and the page itself.
  const stops = ui.stops.filter(stop => stop.id !== 'side' && !kanto.party.some(m => m.id === stop.id))
  assert.deepEqual(
    stops.filter(stop => stop.child === undefined).map(stop => stop.id),
    [],
  )
})

test('the tile of what one holds names it whole, and has the room for it, for every item at any size', () => {
  const rowOf = (els: any[]): any =>
    els.reduce(
      (found, el) =>
        found ?? (el.of?.kids.some((kid: any) => kid.of?.id?.[0] === 'item') ? el.of : el.of && rowOf(el.of.kids)),
      undefined,
    )
  for (const { id, name } of ITEMS)
    for (const [view, place] of [
      [party, 'party'],
      [box, 'party'],
      [box, 'box'],
    ] as const) {
      const desk = deskFor({ ...SAVES.kanto, [place]: [inParty('h', 'charmander', 30, { heldItem: id })] })
      for (const size of [...WINDOWS, [533, 341], [616, 376], [650, 408]] as [number, number][]) {
        const { parts, whole } = drawn(view, desk, { ...view.start(desk), at: 'h' }, size)
        const what = `${name} in the ${place} at ${size}`
        const tile = parts.get('item')
        assert.doesNotThrow(() => linesOf({ of: tile }, name), what)
        const over = boxOf({ of: tile }).h - rowOf(whole).h[0]
        assert.ok(over <= 0, `${what}: ${over} too high`)
      }
    }
})

// Two lines of them over the item's picture make the tile higher than its row in the lowest window.
test('in the smallest window how one evolves with an item is one line, for every species and form', () => {
  const wrapped: string[] = []
  let kinds = 0
  const arrows = (el: any): any[] =>
    typeof el === 'string'
      ? []
      : el.of.max_w && el.of.kids.some((k: any) => k.of?.image)
        ? [el]
        : el.of.kids.flatMap(arrows)
  for (const [species, { forms }] of Object.entries(SPECIES))
    for (const form of ['regular', ...Object.keys(forms)]) {
      kinds++
      const desk = deskFor({ ...SAVES.kanto, party: [inParty('p0', species, 30, { form, gender: 'female' })] })
      // Several ways are one button there, or small tiles with room of their own.
      if (desk.detail('p0')!.next.length !== 1) continue
      const [arrow] = drawn(party, desk, at(desk), [480, 360]).whole.flatMap(arrows)
      for (const text of arrow?.of.kids.filter((k: any) => typeof k === 'string') ?? [])
        if (widthOf(text) * 12 * 0.88 > arrow.of.max_w[0]) wrapped.push(`${species} ${form}: ${text}`)
    }
  assert.equal(kinds, 905 + 424)
  assert.deepEqual(wrapped, [])
})

test('with nobody chosen the page says so, not that the party is empty, and has room for what was told', () => {
  for (const [name, desk] of DESKS)
    for (const size of WINDOWS) {
      // Another computer took the chosen one away: nobody is, so that no press is for the wrong one.
      const { texts, lines } = drawn(party, desk, at(desk, { at: '' }), size)
      const what = `${name} at ${size}`
      if (!desk.party.length) continue
      assert.ok(!texts.includes('Your party is empty'), what)
      assert.ok(texts.includes('Pick a Pokémon'), what)
      assert.equal(lines.length, 1, `${what}: the line with what was told, and with Undo`)
    }
})
