// The Region window: what it says of each region in every sample save, its questions, and a map whose labels never lie
// on an island.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Desk } from '../../src/game/desk'
import { TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { deskFor, SAVES, SCENES } from '../desk-sample'
import { boxOf } from './box-of'
import { drawn, WINDOWS } from './stand-in'

const { finished, labelOf, mapOf, panelOf, partnersOf, region } = await import('../../src/herdr/view-region')
const { mart } = await import('../../src/herdr/view-mart')
const { widthOf } = await import('../../src/herdr/look')

const DESKS = Object.entries(SCENES).flatMap(([name, { desk }]) => (desk ? [[name, desk] as const] : []))
const { newPlayer, kanto, sinnoh, allRegions, undecided } = Object.fromEntries(DESKS) as Record<string, Desk>
const on = (desk: Desk, at: string, more = {}) => ({ ...region.start(desk), at, ...more })
const panel = (desk: Desk, at: string, more = {}, off: string | null = null) => panelOf(on(desk, at, more), desk, off)!
const IDS = TRAVEL_REGIONS.map(r => r.id)

const partsIn = (el: any): any[] => (el?.of ? [el.of, ...el.of.kids.flatMap(partsIn)] : [])

test('it opens on what comes next, or where there is something to choose', () => {
  assert.deepEqual(
    [newPlayer, kanto, sinnoh, allRegions, undecided].map(d => region.start(d!).at),
    ['kanto', 'johto', 'unova', 'galar', 'kanto'],
  )
  assert.equal(region.arrive(region.start(kanto!), { to: 'region', at: 'alola' }, kanto!).at, 'alola')
  assert.deepEqual(region.list(region.start(kanto!), kanto!), [{ keys: IDS }])
})

for (const [name, desk] of DESKS)
  test(`${name}: each region says how it stands, and has one main button that leads on`, () => {
    for (const { id } of desk.regions) {
      const it = panel(desk, id)
      assert.ok(it.main.label, id)
      assert.equal(it.main.off === undefined || it.kind === 'partner', true, id)
      const row = desk.regions.find(r => r.id === id)!
      const kind = desk.isUndecided
        ? 'old'
        : desk.partner?.region === id
          ? 'partner'
          : row.ticket === 'owned'
            ? 'mine'
            : id === desk.next
              ? 'next'
              : 'far'
      assert.equal(it.kind, kind, id)
    }
  })

test('the road to the next one, tile by tile, with the right button at each', () => {
  const says = (desk: Desk, at: string) => panel(desk, at).steps!.map(s => s.says)
  assert.deepEqual(says(kanto!, 'johto'), [
    'See 30 more Pokémon in Kanto.',
    'Buy the ticket for ₽150,000 in the Mart. You need ₽132,000 more.',
    'Then you can sail to Johto.',
  ])
  const [first, second, third] = panel(kanto!, 'johto').steps!
  assert.deepEqual(first!.bar, { total: 91, seen: 61 })
  assert.deepEqual(first!.go, { to: 'dex', region: 'kanto', isUnseen: true })
  assert.deepEqual(second!.go, { to: 'mart', at: 'ticket-johto' })
  assert.equal(third!.go, undefined)
  // How to earn it only once the ticket is all that is missing, and money is short.
  assert.equal(panel(kanto!, 'johto').text, undefined)
  assert.deepEqual(panel(kanto!, 'johto').sign, { label: 'Next', icon: 'lock' })
  assert.deepEqual(panel(kanto!, 'johto').main, {
    label: 'Find them in Kanto',
    go: { to: 'dex', region: 'kanto', isUnseen: true },
  })
  assert.deepEqual(says(sinnoh!, 'unova'), [
    "You've seen enough in Sinnoh.",
    'Buy the ticket for ₽150,000 in the Mart.',
    'Then you can sail to Unova.',
  ])
  assert.equal(panel(sinnoh!, 'unova').text, undefined)
  assert.match(panel({ ...sinnoh!, money: 250 }, 'unova').text!, /^You need ₽149,750 more\. Your agents earn ₽/)
  assert.deepEqual(panel(sinnoh!, 'unova').main, { label: 'Get the ticket', go: { to: 'mart', at: 'ticket-unova' } })
  // Bought, not sailed yet.
  const bought = deskFor({
    ...SAVES.sinnoh,
    journey: { ...SAVES.sinnoh.journey, tickets: ['johto', 'hoenn', 'sinnoh', 'unova'] },
  })
  assert.deepEqual(panel(bought, 'unova').main, { label: 'Sail to Unova', act: { do: 'sail', to: 'unova' } })
  assert.deepEqual(panel(sinnoh!, 'galar').sign, { label: 'After Alola', icon: 'lock' })
  assert.deepEqual(panel(sinnoh!, 'galar').main, { label: 'Show Unova', set: { at: 'unova' } })
})

test('what each tile on the road stands for is told to the pointer too', () => {
  const { parts } = drawn(region, kanto!, { at: 'johto', q: '' })
  for (const [i, { says }] of panel(kanto!, 'johto').steps!.entries())
    assert.deepEqual([parts.get(`step-${i}`).tooltip, parts.get(`step-${i}`).accessibility_label], [[says], [says]])
})

test('sailing back and forth, here, and why it is off', () => {
  assert.deepEqual(panel(sinnoh!, 'kanto').main, { label: 'Sail to Kanto', act: { do: 'sail', to: 'kanto' } })
  assert.deepEqual(panel(sinnoh!, 'kanto').more, { label: 'Pokédex', go: { to: 'dex', region: 'kanto' } })
  assert.deepEqual(panel(sinnoh!, 'sinnoh').main, {
    label: 'Open the Pokédex',
    go: { to: 'dex', region: 'sinnoh' },
  })
  assert.equal(panel(sinnoh!, 'kanto', {}, 'Waiting for studio.').why, 'Waiting for studio.')
  // A link still works then.
  assert.equal(panel(sinnoh!, 'sinnoh', {}, 'Waiting for studio.').why, undefined)
})

test('a finished region is something to be proud of', () => {
  assert.deepEqual(panel(allRegions!, 'kanto').medal, { label: 'Complete', says: 'All 151 caught.' })
  assert.equal(panel(allRegions!, 'galar').medal, undefined)
  assert.equal(finished(allRegions!), '2 of 8 complete')
  assert.equal(finished(kanto!), null)
  const seen = { ...sinnoh!, regions: sinnoh!.regions.map(r => ({ ...r, seen: r.total })) }
  assert.deepEqual(panel(seen, 'johto').medal, { label: 'All seen', says: 'All 100 seen, 52 left to catch.' })
  assert.equal(finished(seen), '8 of 8 all seen')
})

test('the first partner: one is picked, then asked for by name; nothing before that', () => {
  const before = panel(newPlayer!, 'kanto')
  assert.deepEqual(before.main, { label: 'Pick one above', off: 'None is picked yet.', set: {} })
  assert.equal(region.question!(on(newPlayer!, 'kanto', { ask: 'partner' }), newPlayer!), null)
  const picked = on(newPlayer!, 'kanto', { pick: 'charmander' })
  assert.deepEqual(panelOf(picked, newPlayer!)!.main, { label: 'Choose Charmander…', set: { ask: 'partner' } })
  assert.deepEqual(region.question!({ ...picked, ask: 'partner' }, newPlayer!), {
    title: 'Choose Charmander?',
    text: 'You choose once. The other two can still turn up in the wild.',
    keep: 'Not yet',
    yes: 'Choose Charmander',
    act: { do: 'partner', region: 'kanto', species: 'charmander' },
  })
  // Not one of another region's, or once it is chosen.
  assert.equal(region.question!({ ...picked, pick: 'totodile', ask: 'partner' }, newPlayer!), null)
  assert.equal(region.question!({ ...picked, ask: 'partner' }, kanto!), null)
  assert.equal(region.choose!(picked, 'johto').pick, undefined)
  // On a later region its partner can wait, and one can sail there for it.
  const due = deskFor({
    ...SAVES.sinnoh,
    journey: { ...SAVES.sinnoh.journey, starters: { sinnoh: 'due' }, current: 'kanto' },
  })
  assert.equal(region.start(due).at, 'sinnoh')
  assert.deepEqual(panel(due, 'sinnoh').more, { label: 'Sail to Sinnoh', act: { do: 'sail', to: 'sinnoh' } })
})

test('with no room for a partner it leads to PC Box, where one is released', () => {
  const journey = { ...SAVES.sinnoh.journey, starters: { sinnoh: 'due' as const } }
  const due = deskFor({ ...SAVES.sinnoh, journey })
  const s = on(due, 'sinnoh', { pick: 'piplup', ask: 'partner' })
  const it = panelOf(s, due)!
  assert.equal(it.why, 'Your party and PC Box are full. Release one in PC Box first.')
  assert.deepEqual(it.main, { label: 'Open PC Box', go: { to: 'box' } })
  assert.equal(region.question!(s, due), null)
  assert.equal(panelOf(s, due, 'Waiting for studio.')!.why, 'Waiting for studio.')
  // Room in one of them is enough.
  for (const some of [{ party: SAVES.sinnoh.party.slice(1) }, { box: SAVES.sinnoh.box!.slice(1) }]) {
    const desk = deskFor({ ...SAVES.sinnoh, ...some, journey })
    assert.equal(panelOf(s, desk)!.main.label, 'Choose Piplup…')
    assert.ok(region.question!(s, desk))
  }
})

test('an old save: kept at once, wiped only after a question that says what goes', () => {
  const it = panel(undecided!, 'galar')
  assert.deepEqual(it.main, { label: 'Keep my save', act: { do: 'keep' } })
  assert.deepEqual(it.more, { label: 'Start fresh…', isBad: true, set: { ask: 'fresh' } })
  assert.deepEqual(region.question!(on(undecided!, 'kanto', { ask: 'fresh' }), undecided!), {
    title: 'Start fresh?',
    text: "This wipes your party, box, Pokédex, ₽, items, XP, stats and ferry tickets. You start again in Kanto with ₽3,000 and a new first partner. This can't be undone.",
    keep: 'Keep my save',
    yes: 'Wipe and start',
    isBad: true,
    act: { do: 'fresh' },
  })
  assert.equal(region.question!(on(kanto!, 'kanto', { ask: 'fresh' }), kanto!), null)
})

test('the map names where one is and what is next, never by colour alone', () => {
  const told = (desk: Desk) => desk.regions.map(r => labelOf(r, desk)).map(l => `${l.icon} ${l.name}${l.more}`)
  assert.deepEqual(told(sinnoh!).slice(2), [
    'ok Hoenn',
    'pin Sinnoh, you are here',
    'mart Unova, on sale',
    'lock Kalos',
    'lock Alola',
    'lock Galar',
  ])
  assert.deepEqual(told(kanto!).slice(0, 3), ['pin Kanto, you are here', 'lock Johto, next', 'lock Hoenn'])
  assert.deepEqual(told(allRegions!).slice(0, 3), ['medal Kanto', 'medal Johto', 'ok Hoenn'])
})

test('how a region stands is beside its number, square as a badge, clear of the close button, and among no types', () => {
  for (const [name, desk] of DESKS)
    for (const size of WINDOWS)
      for (const { id, name: called } of desk.regions) {
        const it = panel(desk, id)
        if (!it.sign || it.kind === 'mine') continue
        const { ui, whole } = drawn(region, desk, { at: id, q: '' }, size)
        const what = `${name}, ${called} at ${size}`
        const rows: any[] = []
        const walk = (el: any) => el?.of && (rows.push(el.of), el.of.kids.forEach(walk))
        whole.forEach(walk)
        const says = (of: any): string[] =>
          of.kids.flatMap((kid: any) => (typeof kid === 'string' ? kid : says(kid.of)))
        const badge = rows.find(of => of.id?.[0]?.startsWith('tag-'))
        assert.deepEqual([badge.rounded, badge.tooltip], [[7], [it.sign.label]], what)
        const row = rows.find(of => of.kids.some((kid: any) => kid.of === badge))
        assert.match(says(row)[0]!, /^No\. /, what)
        const { size: s } = ui
        const [over, label] = says(row) as [string, string]
        const wide = widthOf(over) * s.text.strong + 8 + widthOf(label) * s.text.label + 15 + 26
        assert.ok(wide <= ui.sideWidth - (s.isSmall ? 14 : 24) - 44, `${what}: ${wide} of ${ui.sideWidth}`)
      }
})

test('no word, chip or sign lies on the island or under the close button, for any region in a window of any size', () => {
  const low = new Set<string>()
  for (const [name, desk] of DESKS)
    for (let width = 480; width <= 1180; width += 10)
      for (const height of [width * 0.62, width * 0.7])
        for (const { id } of desk.regions) {
          const { ui, whole } = drawn(region, desk, { at: id, q: '' }, [width, height])
          const art = partsIn(whole.at(-1)).find(of => of.overflow_hidden && of.h && of.kids[1]?.of.right)!
          const [, place, words] = art.kids.map((it: any) => it.of)
          const side = place.kids[0].of.size[0]
          const [left, top] = [ui.sideWidth - place.right[0] - side * 0.85, art.h[0] - place.bottom[0] - side * 0.512]
          const what = `${name}, ${id} at ${width} x ${Math.round(height)}`
          if (top < 44) low.add(`${what}: the close button`)
          if (side < 64) low.add(`${what}: only ${side}`)
          const pad = words.px[0]
          const room = ui.sideWidth - 2 * pad
          // A line in Herdr is narrower than `widthOf` says, so more of them stand in the first row.
          for (const share of [0.9, 1]) {
            let y = words.pt[0]
            for (const kid of words.kids) {
              if (kid.of.flex_1) break
              y += kid.of.mt?.[0] ?? 0
              let [x, high] = [0, 0]
              for (const it of kid.of.flex_wrap ? kid.of.kids : [kid]) {
                const { w: wide, h } = boxOf(it, room)
                const w = wide * share
                if (x && x + w > room) [x, y, high] = [0, y + high + kid.of.gap[0], 0]
                high = Math.max(high, h)
                if (pad + x + w > left && y + h > top)
                  low.add(
                    `${what}: ${JSON.stringify(it.of.accessibility_label ?? it.of.kids.filter((k: any) => typeof k === 'string'))}`,
                  )
                x += w + (kid.of.gap?.[0] ?? 0)
              }
              y += high
            }
          }
        }
  assert.deepEqual([low.size, [...low].slice(0, 12)], [0, []])
})

test('a screen reader hears how each region stands, which on the map is a sign, in the narrowest window too', () => {
  for (const size of WINDOWS) {
    const { parts } = drawn(region, sinnoh!, { at: 'galar', q: '' }, size)
    const says = sinnoh!.regions.map(r => parts.get(`island-${r.id}`).accessibility_label[0].split('.')[0])
    assert.deepEqual(says, [
      'Kanto, ticket owned',
      'Johto, ticket owned',
      'Hoenn, ticket owned',
      'Sinnoh, you are here',
      'Unova, on sale',
      'Kalos, after Unova',
      'Alola, after Kalos',
      'Galar, after Alola',
    ])
    // Also while a save from before the regions, or the first partner there, waits for a choice.
    const undecided = drawn(region, deskFor(SAVES.undecided), { at: 'kanto', q: '' }, size)
    assert.match(undecided.parts.get('island-kanto').accessibility_label[0], /^Kanto, you are here\./)
  }
})

test('labels never lie on an island or on each other, and all stay inside, at any size', () => {
  type Box = { x: number; y: number; width: number; height: number }
  const meet = (a: Box, b: Box) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  for (const [name, desk] of DESKS)
    // Of the map alone: from a window of 480 by 360 up to the largest.
    for (let width = 180; width <= 760; width += 20)
      for (let height = 240; height <= 760; height += 20) {
        const spots = mapOf(desk, width, height)
        const what = `${name} at ${width} by ${height}`
        for (const [i, { label, island }] of spots.entries()) {
          for (const box of [label, island])
            assert.ok(
              box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
              `${IDS[i]} inside, ${what}`,
            )
          for (const [j, other] of spots.entries())
            if (i !== j) {
              assert.ok(!meet(label, other.island), `${IDS[i]}'s label on ${IDS[j]}, ${what}`)
              assert.ok(!meet(label, other.label), `the labels of ${IDS[i]} and ${IDS[j]}, ${what}`)
            }
        }
      }
})

test('every region is drawn in every save and size, with its button', () => {
  for (const [name, desk] of DESKS)
    for (const size of WINDOWS)
      for (const { id } of desk.regions)
        for (const off of [null, 'Waiting for studio.']) {
          const { texts, ids, parts } = drawn(region, desk, on(desk, id), size, off)
          const it = panel(desk, id, {}, off)
          assert.ok(ids.includes('main') && ids.includes('list') && texts.includes(it.main.label), `${name} ${id}`)
          if (it.why) assert.ok(texts.includes(it.why), `${name} ${id}`)
          // In a small one it is told in short, and whole to the pointer.
          const told = parts.get('tag-Closed')?.tooltip[0]
          if (it.sign) assert.ok([...texts, told].includes(it.sign.label), `${name} ${id}`)
        }
})

test('pressed as drawn: the map by its keys, a partner, a species on the way to the Pokédex', () => {
  const s = on(kanto!, 'johto')
  assert.deepEqual(drawn(region, kanto!, s).key('list', 'right'), { at: 'hoenn', pick: undefined })
  assert.deepEqual(drawn(region, kanto!, s).key('list', 'home'), { at: 'kanto', pick: undefined })
  assert.deepEqual(drawn(region, kanto!, s).press('partner-totodile'), { to: 'dex', at: '158' })
  assert.deepEqual(drawn(region, newPlayer!, on(newPlayer!, 'kanto')).press('partner-charmander'), {
    pick: 'charmander',
  })
})

test('the first partners of a region stay unnamed and mere shapes until they are seen', () => {
  const shapes: boolean[] = []
  const picture = (_: string, { ink }: { ink?: string }) => (shapes.push(Boolean(ink)), null)
  const { texts } = drawn(region, newPlayer!, on(newPlayer!, 'galar'), undefined, null, picture)
  assert.deepEqual(shapes, [true, true, true])
  drawn(region, kanto!, on(kanto!, 'johto'), undefined, null, picture)
  assert.deepEqual(
    shapes.slice(3),
    partnersOf(kanto!.regions.find(r => r.id === 'johto')!).map(of => !of.name),
  )
  assert.equal(texts.filter(text => text === '???').length, 3)
  assert.ok(!texts.includes('Fire'), 'its type tells too much')
  const choice = drawn(region, newPlayer!, on(newPlayer!, 'kanto')).texts
  assert.deepEqual(
    ['Grass, Poison', 'Fire', 'Water'].filter(types => !choice.includes(types)),
    [],
  )
  assert.deepEqual(newPlayer!.regions[0]!.types, ['poison', 'water', 'normal'])
})

test('any set of tickets can be looked at, one with gaps too, here and in the Mart', () => {
  for (let set = 0; set < 256; set++) {
    const tickets = IDS.filter((_, i) => set & (1 << i))
    const desk = deskFor({ ...SAVES.kanto, journey: { ...SAVES.kanto.journey, tickets } })
    for (const at of IDS) {
      drawn(region, desk, on(desk, at))
      drawn(mart, desk, { ...mart.start(desk), tab: 'Tickets', at: `ticket-${at}` })
      const { sign, main } = panel(desk, at)
      const owned = sign?.label.match(/^After (\w+)/)?.[1]?.toLowerCase()
      assert.ok(
        main.label && !(owned && ['kanto', ...tickets].includes(owned)),
        `${at} with ${tickets}: ${sign?.label}`,
      )
    }
  }
})
