// What a person does in one window as the others then show it, and what Undo gives back once something else has changed.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import type { Act, Desk } from '../../src/game/desk'
import { changeOf } from '../../src/game/desk-do'
import type { Made } from '../../src/game/desk-do'
import { deskOf } from '../../src/game/desk-read'
import type { Standing } from '../../src/game/desk-read'
import { callOf, emptySave, MAX_BOX, MAX_PARTY, storeCaught } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { newJourney } from '../../src/game/travel-regions'
import { SAVES } from '../desk-sample'
import { member } from './world'

const standingOf = (save: Save): Standing => ({
  save,
  cash: 0,
  now: { landscape: 'lake', phase: 'day' },
  isFullMoon: false,
})
const make = (s: Save, act: Act): Made => changeOf(act, { standingOf, now: 1 })(s, {})
const did = (s: Save, act: Act): Made => {
  const it = make(s, act)
  assert.ok(!it.isError, `${JSON.stringify(act)}: ${it.text}`)
  return it
}
const mon = (id: string, species = 'eevee', more: Partial<Member> = {}): Member =>
  member(species, { id, gender: 'male', ...more })
const ids = (s: Save) => [s.party.map(m => m.id), (s.box ?? []).map(m => m.id)]
const everyone = (s: Save) => [...s.party, ...(s.box ?? [])]
const release = (s: Save, id: string): Act => {
  const place = s.party.some(m => m.id === id) ? 'party' : 'box'
  const m = everyone(s).find(m => m.id === id)!
  return { do: 'release', id, as: `${m.species}|${m.form}`, name: callOf(m), place }
}

// ── One story in five windows ──

// Whatever two windows both tell must be the same in each.
function agrees(desk: Desk, where: string) {
  const mine = [...desk.party, ...desk.box]
  const rows = desk.dex()
  const owned = new Map(desk.bag.map(i => [i.id, i.count]))
  for (const r of desk.regions) {
    const its = rows.filter(row => row.region === r.id)
    const count = (...states: string[]) => its.filter(row => states.includes(row.state)).length
    assert.deepEqual([r.total, r.seen, r.caught], [its.length, count('seen', 'caught'), count('caught')], where)
  }
  for (const i of desk.shelf()) {
    if (i.ticket) {
      const { region, state } = i.ticket
      assert.equal(state, desk.regions.find(r => r.id === region)!.ticket, where)
      continue
    }
    assert.equal(i.owned, owned.get(i.id) ?? 0, `${where}: ${i.id}`)
    assert.ok(i.most * i.price <= Math.max(0, desk.money), `${where}: ${i.id}`)
    for (const { id } of i.fits)
      assert.ok(
        mine.some(m => m.id === id),
        `${where}: ${i.id} fits nobody of yours`,
      )
  }
  for (const m of mine) {
    const detail = desk.detail(m.id)!
    assert.deepEqual([detail.place, detail.at, detail.name, detail.level], [m.place, m.at, m.name, m.level], where)
    for (const { item } of detail.growth ?? [])
      if (item) assert.equal(item.count, owned.get(item.id) ?? 0, `${where}: ${m.id}`)
    if (m.number === null) continue
    const page = desk.page(m.number)!
    assert.notEqual(page.state, 'unseen', `${where}: ${m.id} is yours`)
    assert.ok(
      page.yours.some(y => y.id === m.id && y.place === m.place && y.level === m.level),
      `${where}: ${m.id}`,
    )
  }
}

test('seen, caught, evolved with what the Mart sold: every window tells the same after each step', () => {
  let save: Save = {
    ...emptySave(),
    journey: newJourney(),
  }
  const step = (act: Act) => {
    save = did(save, act).save
    const desk = deskOf(standingOf(save))
    agrees(desk, act.do)
    return desk
  }
  // The first minute: nobody, and one to choose.
  let desk = deskOf(standingOf(save))
  agrees(desk, 'nobody yet')
  assert.deepEqual([desk.party, desk.box, desk.detail('')], [[], [], null])
  desk = step({ do: 'partner', region: 'kanto', species: 'charmander' })
  assert.deepEqual([desk.partner, desk.page(4)!.state, desk.party.length], [null, 'caught', 1])
  save = storeCaught(save, mon('e')).save
  save = { ...save, dex: { ...save.dex, eevee: { seen: 1, shiny: 0, first: 1, caught: 1 } } }
  assert.equal(desk.money, 3000)
  const before = deskOf(standingOf(save))
  assert.equal(before.detail('e')!.growth!.find(g => g.item?.id === 'fire-stone')!.item!.count, 0)
  desk = step({ do: 'buy', id: 'fire-stone', qty: 1 })
  assert.deepEqual([desk.money, desk.detail('e')!.growth!.find(g => g.item?.id === 'fire-stone')!.item!.count], [0, 1])
  assert.equal(desk.shelf().find(i => i.id === 'water-stone')!.most, 0)
  desk = step({
    do: 'evolve',
    id: 'e',
    as: 'eevee|regular',
    into: { number: 136, form: 'regular' },
    item: 'fire-stone',
  })
  assert.deepEqual(
    [desk.page(136)!.state, desk.page(136)!.yours.map(m => m.id), desk.bag, desk.page(133)!.yours],
    ['caught', ['e'], [], []],
  )
  assert.equal(desk.regions[0]!.caught - before.regions[0]!.caught, 1)
  desk = step({ do: 'move', id: 'e', to: 'box' })
  assert.equal(desk.page(136)!.yours[0]!.place, 'box')
  desk = step(release(save, 'e'))
  assert.deepEqual([desk.page(136)!.state, desk.page(136)!.yours], ['caught', []])
})

for (const [name, sample] of Object.entries(SAVES))
  test(`"${name}": the windows agree before and after each thing that can be done`, () => {
    agrees(deskOf(standingOf(sample)), name)
    const [first, last] = [sample.party[0], sample.party.at(-1)]
    const boxed = sample.box?.[0]
    const acts: Act[] = [
      ...(last && boxed ? [{ do: 'swap', out: last.id, in: boxed.id } as const, release(sample, boxed.id)] : []),
      ...(last && last !== first ? [{ do: 'move', id: last.id, to: 'party', at: 0 } as const] : []),
      ...(first ? [{ do: 'name', id: first.id, name: 'Rex' } as const] : []),
      { do: 'buy', id: 'fire-stone', qty: 1 },
      { do: 'buy', id: 'ticket-unova', qty: 1 },
      { do: 'sail', to: 'johto' },
      { do: 'keep' },
      { do: 'fresh' },
    ]
    let made = 0
    for (const act of acts) {
      const it = make(sample, act)
      if (it.isError) assert.equal(it.save, sample)
      else made++
      agrees(deskOf(standingOf(it.save)), `${name}, ${act.do}`)
    }
    assert.ok(made || name === 'newPlayer', name)
  })

// ── Undo ──

const crowd = (n: number) => Array.from({ length: n }, (_, i) => mon(`x${i}`, 'rattata'))
const start = (party: number, box: number): Save => ({
  ...emptySave(),
  party: ['a', 'b', 'c'].slice(0, party).map(id => mon(id)),
  ...(box ? { box: crowd(box) } : {}),
  bag: { 'water-stone': 1, 'lucky-egg': 1, 'rare-candy': 1 },
  earned: 1e6,
})
// What the other computer, or the game, may do before the Undo is pressed.
const since: [string, (s: Save) => Save | null][] = [
  ['a catch', s => storeCaught(s, mon('new', 'mew')).save],
  ...(['a', 'b', 'c', 'x0', 'x1', 'x2'] as const).flatMap((id): [string, (s: Save) => Save | null][] => {
    const by = (act: (s: Save) => Act) => (s: Save) => {
      if (!everyone(s).some(m => m.id === id)) return null
      const it = make(s, act(s))
      return it.isError ? null : it.save
    }
    return [
      [`${id} released`, by(s => release(s, id))],
      [`${id} to the box`, by(() => ({ do: 'move', id, to: 'box' }))],
      [`${id} to the party`, by(() => ({ do: 'move', id, to: 'party' }))],
      [`${id} leads`, by(() => ({ do: 'move', id, to: 'party', at: 0 }))],
      [`${id} named`, by(() => ({ do: 'name', id, name: 'Rex' }))],
      [`${id} fed`, by(() => ({ do: 'candy', id, level: 2 }))],
      [
        `${id} evolved`,
        by(() => ({
          do: 'evolve',
          id,
          as: 'eevee|regular',
          into: { number: 134, form: 'regular' },
          item: 'water-stone',
        })),
      ],
      [`${id} swapped`, by(s => ({ do: 'swap', out: id, in: s.box?.at(-1)?.id ?? '' }))],
    ]
  }),
  ['started over', s => ({ ...emptySave(), journey: newJourney(), folded: s.folded })],
]

describe('Undo after something else has changed', () => {
  test('nobody is lost or doubled, and what else was done stays done; or nothing changes, with the reason', () => {
    let [back, refused] = [0, 0]
    for (const party of [1, 2, 3])
      for (const box of [0, 1, 3, MAX_BOX - 1, MAX_BOX]) {
        const s = start(party, box)
        const both = [...s.party, ...(s.box ?? []).slice(0, 3)].map(m => m.id)
        const acts: Act[] = [
          ...both.flatMap(id => (['party', 'box'] as const).map((to): Act => ({ do: 'move', id, to }))),
          ...both.map((id): Act => ({ do: 'move', id, to: 'party', at: 0 })),
          ...s.party.flatMap(m => (s.box ?? []).slice(0, 3).map((x): Act => ({ do: 'swap', out: m.id, in: x.id }))),
        ]
        for (const act of acts) {
          const it = make(s, act)
          if (it.isError) continue
          for (const [what, other] of since) {
            const now = other(it.save)
            if (!now) continue
            const where = `party ${party}, box ${box}, ${JSON.stringify(act)}, then ${what}`
            const undone = make(now, it.undo!)
            if (undone.isError) {
              refused++
              assert.equal(undone.save, now, where)
              assert.match(undone.text, /^(Can't undo|Your party|There's no more room|.+ is there already)/, where)
              continue
            }
            back++
            assert.ok(undone.save.party.length >= 1 && undone.save.party.length <= MAX_PARTY, where)
            // Each as it was a moment ago, name, level and species, but for its place.
            const by = (all: Save) => everyone(all).sort((a, b) => (a.id < b.id ? -1 : 1))
            assert.deepEqual(by(undone.save), by(now), where)
            assert.deepEqual({ ...undone.save, party: 0, box: 0 }, { ...now, party: 0, box: 0 }, where)
            // Those neither Undo nor the other change was about are where they were at first.
            const moved = new Set([
              ...('id' in act ? [act.id] : act.do === 'swap' ? [act.out, act.in] : []),
              what.split(' ')[0],
            ])
            const rest = (list: string[]) => list.filter(id => !moved.has(id) && id !== 'new')
            if (!what.endsWith('swapped')) assert.deepEqual(ids(undone.save).map(rest), ids(s).map(rest), where)
          }
        }
      }
    assert.ok(back > 1000 && refused > 100, `${back} given back, ${refused} refused`)
  })

  test('one caught, named, fed or evolved meanwhile leaves the places exactly as they were', () => {
    for (const party of [2, 3])
      for (const box of [1, 3]) {
        const s = start(party, box)
        for (const act of [
          { do: 'swap', out: 'a', in: 'x0' },
          { do: 'move', id: 'b', to: 'box' },
          { do: 'move', id: 'b', to: 'party', at: 0 },
        ] as const) {
          const it = did(s, act)
          for (const [what, other] of since.filter(([what]) => /named|fed|evolved/.test(what))) {
            const now = other(it.save)
            if (now) assert.deepEqual(ids(did(now, it.undo!).save), ids(s), `${JSON.stringify(act)}, then ${what}`)
          }
        }
      }
  })

  test('a catch that took the free place is not pushed out: the Undo is refused', () => {
    const s = start(3, 2)
    const it = did(s, { do: 'move', id: 'b', to: 'box' })
    const now = storeCaught(it.save, mon('new', 'mew')).save
    const undone = make(now, it.undo!)
    assert.deepEqual(
      [undone.isError, ids(undone.save)],
      [
        true,
        [
          ['a', 'c', 'new'],
          ['x0', 'x1', 'b'],
        ],
      ],
    )
    assert.match(undone.text, /^Your party is full/)
  })
})

// ── The edges ──

test('with ₽0 everything can still be looked at and moved, and nothing is bought', () => {
  const s: Save = { ...start(2, 2), earned: 0, spent: 3000 }
  const desk = deskOf(standingOf(s))
  assert.equal(desk.money, 0)
  for (const i of desk.shelf()) {
    assert.ok(i.most === 0 && i.off, i.id)
    const it = make(s, { do: 'buy', id: i.id, qty: 1 })
    assert.deepEqual([it.isError, it.save], [true, s], i.id)
  }
  did(s, { do: 'swap', out: 'a', in: 'x0' })
})

test('a full box, or one an old save filled past its end: a swap works, in or out by itself says why', () => {
  for (const n of [MAX_BOX, MAX_BOX + 5]) {
    const s = start(3, n)
    const it = did(s, { do: 'swap', out: 'c', in: 'x9' })
    assert.deepEqual([it.save.box!.length, did(it.save, it.undo!).save], [n, s])
    assert.match(make(s, { do: 'move', id: 'c', to: 'box' }).text, /^There's no more room/)
    assert.match(make(s, { do: 'move', id: 'x9', to: 'party' }).text, /^Your party is full/)
    const desk = deskOf(standingOf(s))
    assert.ok(desk.detail('c')!.off.toBox && desk.detail('x9')!.off.toParty)
    assert.equal(desk.detail('c')!.off.swap, undefined)
  }
})
