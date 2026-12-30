// Every change the windows ask for, on a save alone: made once however often it is asked for, or refused in words.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import type { Act } from '../../src/game/desk'
import { changeOf } from '../../src/game/desk-do'
import { growthOf, MAX_FORM_PICKS } from '../../src/game/desk-read'
import { evolvedForm } from '../../src/game/evolution'
import { evolvers } from '../../src/game/evolutions'
import { ITEMS } from '../../src/game/items'
import type { Made } from '../../src/game/desk-do'
import { callOf, loadSave, MAX_BOX, emptySave, xpForLevel } from '../../src/game/save'
import type { Ledger, Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { DEX_INDEX, TRAVEL_REGIONS, speciesIn } from '../../src/game/travel-regions'

const mon = (id: string, species = 'eevee', more: Partial<Member> = {}): Member => ({
  id,
  species,
  form: 'regular',
  isShiny: false,
  xp: 0,
  evolutions: 0,
  ...more,
})
const box = (n: number) => Array.from({ length: n }, (_, i) => mon(`b${i}`, 'rattata'))
const saveOf = (party: string, boxed: Member[] = [], more: Partial<Save> = {}): Save => ({
  ...emptySave(),
  party: [...party].map(id => mon(id)),
  ...(boxed.length ? { box: boxed } : {}),
  ...more,
})
const make = (s: Save, act: Act, ledgers: Record<string, Ledger> = {}): Made =>
  changeOf(act, {
    standingOf: save => ({ save, cash: 0, now: { landscape: 'lake', phase: 'day' }, isFullMoon: false }),
    now: 1,
  })(s, ledgers)
const places = (s: Save) => [s.party.map(m => m.id).join(), (s.box ?? []).map(m => m.id).join()]
const refused = (s: Save, act: Act, why: RegExp | string, ledgers = {}) => {
  const before = JSON.stringify(s)
  const it = make(s, act, ledgers)
  assert.equal(it.isError, true, `${JSON.stringify(act)}: ${it.text}`)
  typeof why === 'string' ? assert.equal(it.text, why) : assert.match(it.text, why)
  assert.equal(it.save, s)
  assert.equal(it.undo, undefined)
  assert.equal(JSON.stringify(s), before)
}
const did = (s: Save, act: Act, ledgers = {}) => {
  const before = JSON.stringify(s)
  const it = make(s, act, ledgers)
  assert.equal(it.isError, false, it.text)
  assert.equal(JSON.stringify(s), before, 'the save it was made on is as it was')
  // Stored and read back it is the same: no list is left empty, no field lost.
  // Only the Pokédex gains whoever it had missed.
  const read = loadSave(JSON.parse(JSON.stringify(it.save)))
  assert.deepEqual(read, { ...it.save, dex: { ...read.dex, ...it.save.dex } })
  return it
}
const undone = (s: Save, act: Act) => {
  const it = did(s, act)
  assert.deepEqual(did(it.save, it.undo!).save, s)
  return it
}
// As the desk shows it.
const release = (s: Save, id: string): Act => {
  const place = s.party.some(m => m.id === id) ? 'party' : 'box'
  const m = s[place]!.find(m => m.id === id)!
  return { do: 'release', id, as: `${m.species}|${m.form}`, name: callOf(m), place }
}
const GONE = 'That Pokémon is no longer there.'
const CHANGED = 'It has changed since: look again. Nothing was done.'

describe('places', () => {
  test('a swap takes the exact slot and place, whatever the box holds, and undoes exactly', () => {
    for (const n of [1, 5, MAX_BOX])
      for (const out of 'abc') {
        const s = saveOf('abc', box(n), { bag: { 'fire-stone': 2 } })
        const it = undone(s, { do: 'swap', out, in: `b${n - 1}` })
        assert.equal(it.save.party['abc'.indexOf(out)]!.id, `b${n - 1}`)
        assert.equal(it.save.box!.at(-1)!.id, out)
        // Pressed again: they have changed places already.
        refused(it.save, { do: 'swap', out, in: `b${n - 1}` }, GONE)
      }
  })
  test('a swap or its undo with one of the two gone changes nothing', () => {
    const s = saveOf('ab', box(2))
    refused(s, { do: 'swap', out: 'zz', in: 'b0' }, GONE)
    refused(s, { do: 'swap', out: 'a', in: 'zz' }, GONE)
    const it = did(s, { do: 'swap', out: 'a', in: 'b0' })
    const released = did(it.save, release(it.save, 'a')).save
    refused(released, it.undo!, "Can't undo: that Pokémon has moved since.")
    const boxed = did(it.save, { do: 'swap', out: 'b0', in: 'b1' }).save
    refused(boxed, it.undo!, "Can't undo: Rattata has moved since.")
    const shiny = { ...boxed, box: boxed.box!.map(m => ({ ...m, isShiny: true })) }
    refused(shiny, it.undo!, "Can't undo: Shiny Rattata has moved since.")
  })
  test('two of a party change places, twins too: the others stay, who leads then is told, and an undo gives it all back', () => {
    for (const party of ['ab', 'abc'])
      for (const down of party)
        for (const up of party.slice(party.indexOf(down) + 1)) {
          const s = saveOf(party, box(2))
          const act: Act = { do: 'switch', up, down }
          const { save, text } = undone(s, act)
          const wanted = [...party].map(id => (id === up ? down : id === down ? up : id)).join()
          assert.deepEqual(places(save), [wanted, 'b0,b1'])
          const leads = down === 'a' ? ' Eevee leads the party now.' : ''
          assert.equal(text, `Eevee and Eevee changed places.${leads}`)
          // Asked for again, or done by another computer already.
          refused(save, act, 'Eevee is there already.')
        }
  })
  test('one of the two gone, or both back in their places, neither the change nor its undo does anything', () => {
    const s = saveOf('abc', box(1))
    const it = did(s, { do: 'switch', up: 'c', down: 'a' })
    refused(s, { do: 'switch', up: 'zz', down: 'a' }, GONE)
    refused(s, { do: 'switch', up: 'b0', down: 'a' }, GONE)
    refused(s, it.undo!, "Can't undo: Eevee has moved since.")
    const swapped = did(it.save, { do: 'swap', out: 'a', in: 'b0' }).save
    refused(swapped, it.undo!, "Can't undo: Eevee has moved since.")
    // Another one made lead meanwhile stays so: the two alone go back.
    const led = did(it.save, { do: 'move', id: 'b', to: 'party', at: 0 }).save
    assert.equal(places(did(led, it.undo!).save)[0], 'b,a,c')
  })
  test('every move of every party and box size loses no one, and its undo gives back the exact order', () => {
    let moves = 0
    for (const party of ['a', 'ab', 'abc'])
      for (const n of [0, 1, 5, MAX_BOX - 1, MAX_BOX]) {
        const s = saveOf(party, box(n))
        const ids = [...s.party, ...(s.box ?? [])].map(m => m.id)
        for (const id of [...party, 'b0', `b${n - 1}`])
          for (const to of ['party', 'box'] as const)
            for (const at of [undefined, 0, 1, 2, n, -1]) {
              const act: Act = { do: 'move', id, to, ...(at === undefined ? {} : { at }) }
              if (make(s, act).isError) continue
              moves++
              const { save } = undone(s, act)
              assert.deepEqual([...save.party, ...(save.box ?? [])].map(m => m.id).sort(), [...ids].sort())
              assert.ok(save.party.length >= 1 && save.party.length <= 3 && (save.box?.length ?? 0) <= MAX_BOX)
            }
      }
    assert.ok(moves > 100, `${moves}`)
  })
  test('an undo puts it behind the neighbour it had, and without that one at the nearest place', () => {
    const s = saveOf('ab', box(5))
    const it = did(s, { do: 'move', id: 'b3', to: 'party' })
    const after = (...gone: string[]) => {
      const box = it.save.box!.filter(m => !gone.includes(m.id))
      return places(did({ ...it.save, box }, it.undo!).save)[1]
    }
    assert.equal(after('b0', 'b1'), 'b2,b3,b4')
    assert.equal(after('b4'), 'b0,b1,b2,b3')
    assert.equal(after('b2'), 'b0,b1,b3,b4')
    assert.equal(after('b0', 'b1', 'b2', 'b4'), 'b3')
    const first = did(s, { do: 'move', id: 'b0', to: 'party' })
    assert.equal(places(did({ ...first.save, box: first.save.box!.slice(2) }, first.undo!).save)[1], 'b0,b3,b4')
  })
  test('a move that has no place is refused in words, and so is one made already', () => {
    refused(saveOf('a'), { do: 'move', id: 'a', to: 'box' }, 'Your party needs at least one.')
    refused(saveOf('ab', box(MAX_BOX)), { do: 'move', id: 'a', to: 'box' }, /no more room in your PC Box! Release one/)
    refused(saveOf('abc', box(1)), { do: 'move', id: 'b0', to: 'party' }, /^Your party is full \(3\)/)
    refused(saveOf('a'), { do: 'move', id: 'zz', to: 'party', at: 0 }, GONE)
    for (const [s, act] of [
      [saveOf('ab'), { do: 'move', id: 'a', to: 'box' }],
      [saveOf('a', box(2)), { do: 'move', id: 'b0', to: 'party' }],
      [saveOf('abc'), { do: 'move', id: 'c', to: 'party', at: 0 }],
    ] as [Save, Act][])
      refused(did(s, act).save, act, /is there already/)
  })
  test('the lead put in the box and back leads again, and each says who leads', () => {
    const s = saveOf('ab', [], {})
    s.party[1]!.nickname = 'Volt'
    const it = did(s, { do: 'move', id: 'a', to: 'box' })
    assert.equal(it.text, 'Eevee went to the PC Box. Volt leads the party now.')
    assert.deepEqual(places(did(it.save, it.undo!).save), ['a,b', ''])
    assert.equal(did(s, { do: 'move', id: 'b', to: 'party', at: 0 }).text, 'Volt leads the party now.')
  })
  test('an undo is refused once its Pokémon is somewhere else, and works on one that grew, evolved or got a name', () => {
    const moved = /^Can't undo: (Eevee|that Pokémon) has moved since\.$/
    const it = did(saveOf('ab', box(1)), { do: 'move', id: 'a', to: 'box' })
    refused(did(it.save, { do: 'swap', out: 'b', in: 'a' }).save, it.undo!, moved)
    refused(did(it.save, release(it.save, 'a')).save, it.undo!, moved)
    refused(did(it.save, it.undo!).save, it.undo!, moved)
    const full = did(did(it.save, { do: 'move', id: 'b0', to: 'party' }).save, { do: 'move', id: 'a', to: 'party' })
    refused(
      did(full.save, { do: 'move', id: 'a', to: 'box' }).save,
      { do: 'move', id: 'zz', to: 'box', was: 'box' },
      moved,
    )
    const grown = { ...it.save, box: it.save.box!.map(m => (m.id === 'a' ? { ...m, species: 'vaporeon', xp: 90 } : m)) }
    assert.deepEqual(did(grown, it.undo!).save.party[0], mon('a', 'vaporeon', { xp: 90 }))
  })
})

describe('a name', () => {
  const s = saveOf('ab', [mon('c', 'eevee', { nickname: 'Mochi' })])
  const nameOf = (id: string, name: string) => make(s, { do: 'name', id, name })
  test('is set, taken in plain letters and without spaces around it, and cleared', () => {
    assert.equal(nameOf('a', ' Ｖｏｌｔ ').save.party[0]!.nickname, 'Volt')
    assert.equal(nameOf('c', 'Abcdefghijkl').save.box![0]!.nickname, 'Abcdefghijkl')
    assert.ok(!('nickname' in nameOf('c', '').save.box![0]!))
  })
  test('that no one may have is refused', () => {
    for (const [name, why] of [
      ['Abcdefghijklm', /at most 12/],
      ['Flabébé', /letters and digits/],
      ['two words', /one word/],
      ['yes', /command word/],
      ['Mew', /species name/],
      ['potion', null],
      ['mochi', /already called/],
      ['oran-berry', /one word/],
      ['12', /needs a letter/],
    ] as const) {
      const it = nameOf('a', name)
      assert.equal(it.isError, why !== null, name)
      if (why) assert.match(it.text, why)
    }
    assert.equal(nameOf('zz', 'Volt').text, GONE)
  })
})

describe('items', () => {
  const bag = { 'lucky-egg': 1, 'soothe-bell': 999, 'fire-stone': 1, 'rare-candy': 1 }
  test('one given comes out of the Bag once, and what was held goes back', () => {
    const s = saveOf('ab', box(1), { bag })
    const give: Act = { do: 'give', id: 'b', item: 'lucky-egg' }
    const it = did(s, give)
    assert.deepEqual([it.save.party[1]!.heldItem, it.save.bag!['lucky-egg']], ['lucky-egg', undefined])
    refused(it.save, give, /You don't have a Lucky Egg/)
    const bell = did(it.save, { do: 'give', id: 'b', item: 'soothe-bell' }).save
    assert.deepEqual([bell.bag!['lucky-egg'], bell.bag!['soothe-bell']], [1, 998])
    const free = did(bell, { do: 'give', id: 'b', item: 'everstone' }).save
    assert.deepEqual([free.party[1]!.heldItem, free.bag!['soothe-bell']], ['everstone', 999])
    const dropped = did(free, { do: 'take', id: 'b' }).save
    assert.deepEqual(dropped.bag, { ...bag })
  })
  test('the Everstone is said to hold back only what comes by itself: no stone, and none that is done evolving', () => {
    const still = (species: string, more: Partial<Member> = {}) => {
      const given = did(saveOf('', [], { party: [mon('m', species, more)] }), {
        do: 'give',
        id: 'm',
        item: 'everstone',
      })
      return [given.text, did(given.save, { do: 'take', id: 'm' }).text]
    }
    const holds = (name: string) => [
      `${name} holds an Everstone: it won't evolve by itself.`,
      `${name} dropped its Everstone and can evolve again.`,
    ]
    const done = (name: string) => [`${name} is now holding an Everstone.`, `${name} dropped its Everstone.`]
    assert.deepEqual(still('eevee'), holds('Eevee'))
    assert.deepEqual(still('combee', { gender: 'female' }), holds('Combee'))
    // One evolves with a stone alone, one never did, two are the last or have no way.
    assert.deepEqual(still('pikachu'), done('Pikachu'))
    assert.deepEqual(still('mew'), done('Mew'))
    assert.deepEqual(still('vaporeon'), done('Vaporeon'))
    assert.deepEqual(still('combee', { gender: 'male' }), done('Combee'))
    const swapped = (species: string) =>
      did(saveOf('', [], { party: [mon('m', species, { heldItem: 'everstone' })], bag: { 'lucky-egg': 1 } }), {
        do: 'give',
        id: 'm',
        item: 'lucky-egg',
      }).text
    assert.equal(swapped('eevee'), 'Eevee is now holding a Lucky Egg. It dropped its Everstone and can evolve again.')
    assert.equal(swapped('mew'), 'Mew is now holding a Lucky Egg. It dropped its Everstone.')
  })

  test("nothing goes over 999, to a boxed one, or into a hand that isn't for it", () => {
    const holder = mon('h', 'eevee', { heldItem: 'soothe-bell' })
    const s = { ...saveOf('a', [holder], { bag }), party: [mon('a'), { ...holder, id: 'p' }] }
    refused(s, { do: 'give', id: 'p', item: 'lucky-egg' }, /can't hold another Soothe Bell/)
    refused(s, { do: 'take', id: 'h' }, /can't hold another Soothe Bell/)
    refused(s, release(s, 'h'), /can't hold another Soothe Bell/)
    refused(s, { do: 'give', id: 'h', item: 'lucky-egg' }, /^Only a Pokémon in your party/)
    refused(s, { do: 'give', id: 'zz', item: 'lucky-egg' }, GONE)
    refused(s, { do: 'take', id: 'a' }, "Eevee isn't holding anything.")
    for (const item of ['fire-stone', 'rare-candy', 'nothing'])
      refused(s, { do: 'give', id: 'a', item }, "That isn't something to hold.")
  })
  test('one held in the box is taken there', () => {
    const it = did(saveOf('a', [mon('h', 'eevee', { heldItem: 'lucky-egg' })]), { do: 'take', id: 'h' })
    assert.deepEqual([it.save.bag, it.save.box![0]!.heldItem], [{ 'lucky-egg': 1 }, undefined])
  })
  test('what another computer gave it meanwhile is not taken in the place of what was shown', () => {
    const things = ITEMS.filter(i => i.kind === 'hold').map(i => i.id)
    for (const shown of things)
      for (const now of things) {
        const s = saveOf('a', [mon('h', 'eevee', { heldItem: now })])
        const act: Act = { do: 'take', id: 'h', item: shown }
        if (now === shown) assert.equal(did(s, act).save.box![0]!.heldItem, undefined)
        else refused(s, act, CHANGED)
      }
    refused(saveOf('a'), { do: 'take', id: 'a', item: 'everstone' }, "Eevee isn't holding anything.")
  })
  test('a Rare Candy is one level, counts what the ledgers hold, and is eaten once', () => {
    const s = saveOf('a', box(1), { bag: { 'rare-candy': 5 } })
    s.party[0]!.xp = xpForLevel(5)
    const ledgers = { 'xp:1': { at: 1, xp: { a: xpForLevel(8) - xpForLevel(5) + 3 }, money: 0 } }
    const act: Act = { do: 'candy', id: 'a', level: 9 }
    refused(s, { ...act, level: 6 }, CHANGED, ledgers)
    const it = did(s, act, ledgers)
    assert.deepEqual([it.text, it.save.bag], ['Eevee grew to Lv 9!', { 'rare-candy': 4 }])
    refused(it.save, act, CHANGED, ledgers)
    refused({ ...s, isOff: true }, act, /resting/, ledgers)
    refused(s, { do: 'candy', id: 'b0', level: 2 }, /^Only a Pokémon in your party/)
    s.party[0]!.xp = xpForLevel(100)
    refused(s, { do: 'candy', id: 'a', level: 101 }, 'Eevee is already Lv 100.')
    // The last one eaten, its answer lost: told that it has changed, not that there is none.
    const last = did(saveOf('a', [], { bag: { 'rare-candy': 1 } }), { do: 'candy', id: 'a', level: 2 }).save
    refused(last, { do: 'candy', id: 'a', level: 2 }, CHANGED)
  })
})

describe('a release', () => {
  test('lets go of the one that was asked about, as it was then, and keeps what it held', () => {
    const s = saveOf('a', [mon('h', 'eevee', { heldItem: 'lucky-egg' }), mon('i')])
    const act = release(s, 'h')
    for (const more of [{ as: 'vaporeon|regular' }, { as: 'eevee|gmax' }, { name: 'Volt' }, { place: 'party' }])
      refused(s, { ...act, ...more } as Act, 'Eevee has changed since. Look again.')
    const it = did(s, act)
    assert.deepEqual([places(it.save), it.save.bag, it.undo], [['a', 'i'], { 'lucky-egg': 1 }, undefined])
    refused(it.save, act, GONE)
    refused(s, release(s, 'a'), 'Pick a new lead first.')
    assert.deepEqual(places(did(saveOf('ab'), release(saveOf('ab'), 'a')).save), ['b', ''])
  })
  test('names the level it has with what the ledgers hold', () => {
    const it = did(saveOf('a', [mon('i')]), release(saveOf('a', [mon('i')]), 'i'), {
      'xp:1': { at: 1, xp: { i: xpForLevel(7) }, money: 0 },
    })
    assert.match(it.text, /Eevee \(Lv 7, PC Box\)/)
  })
})

describe('money', () => {
  const rich = (more: Partial<Save> = {}) => saveOf('a', [], { earned: 300_000, ...more })
  test('is spent once for what goes into the Bag, to the last ₽, and never below nothing', () => {
    const s = saveOf('a')
    const it = did(s, { do: 'buy', id: 'fire-stone', qty: 1 })
    assert.deepEqual([it.save.spent, it.save.bag], [3000, { 'fire-stone': 1 }])
    refused(it.save, { do: 'buy', id: 'fire-stone', qty: 1 }, 'Not enough ₽: ₽3,000 more to go.')
    refused(
      rich({ bag: { 'fire-stone': 998 } }),
      { do: 'buy', id: 'fire-stone', qty: 2 },
      'Your Bag has room for 1 more.',
    )
    refused(rich({ bag: { 'fire-stone': 999 } }), { do: 'buy', id: 'fire-stone', qty: 1 }, /can't hold another/)
    for (const qty of [0, -1, 1.5, NaN, 1000]) refused(rich(), { do: 'buy', id: 'fire-stone', qty }, /quantity/)
    for (const id of ['everstone', 'nothing', 'ticket-mars', '']) refused(rich(), { do: 'buy', id, qty: 1 }, /for sale/)
  })
  test('a ticket is bought once and sailed with once', () => {
    const dex = Object.fromEntries(speciesIn(TRAVEL_REGIONS[0]!).map(n => [n, { seen: 1, shiny: 0, first: 1 }]))
    const buyIt: Act = { do: 'buy', id: 'ticket-johto', qty: 1 }
    refused(rich(), buyIt, 'See more Pokémon first.')
    refused(rich({ dex }), { ...buyIt, qty: 2 }, /quantity/)
    refused(rich({ dex }), { do: 'sail', to: 'johto' }, 'You have no Johto ferry ticket.')
    const own = did(rich({ dex }), buyIt).save
    assert.equal(own.spent, 150_000)
    refused(own, buyIt, 'You already own the Johto ferry ticket.')
    const there = did(own, { do: 'sail', to: 'johto' }).save
    assert.equal(there.journey.current, 'johto')
    refused(there, { do: 'sail', to: 'johto' }, "You're already in Johto.")
    const partner: Act = { do: 'partner', region: 'johto', species: 'totodile' }
    refused(there, { ...partner, species: 'mew' }, /isn't one of Johto's first partners/)
    const chosen = did(there, partner).save
    assert.deepEqual(
      chosen.party.map(m => [m.species, m.isCaught]),
      [
        ['eevee', undefined],
        ['totodile', true],
      ],
    )
    refused(chosen, partner, /You already chose Totodile/)
    refused({ ...there, party: saveOf('abc').party, box: box(MAX_BOX) }, partner, /no more room/)
  })
  test('an old save is kept or started afresh once', () => {
    const s = { ...rich(), journey: { ...emptySave().journey, isUndecided: true as const } }
    refused(s, { do: 'buy', id: 'ticket-johto', qty: 1 }, /Choose to keep your save/)
    const kept = did(s, { do: 'keep' }).save
    assert.deepEqual(kept.party, s.party)
    for (const how of ['keep', 'fresh'] as const) refused(kept, { do: how }, 'Your save was already chosen.')
    const fresh = did(s, { do: 'fresh' }).save
    assert.deepEqual([fresh.party, fresh.journey.starters], [[], { kanto: 'due' }])
    refused(fresh, { do: 'fresh' }, 'Your save was already chosen.')
  })
})

test("one from an old save and one this version doesn't know go through every action", () => {
  const { party, box: boxed } = loadSave({
    party: [
      { species: 'eevee', form: 'regular' },
      { species: 'pikachu', form: 'regular' },
    ],
    box: [{ species: 'futuremon', form: 'odd' }],
  })
  const s: Save = { ...emptySave(), party, box: boxed!, bag: { 'lucky-egg': 1, 'rare-candy': 1 } }
  const old = '0-eevee-regular'
  assert.deepEqual([party[0]!.id, boxed![0]!.id], [old, '0-futuremon-odd'])
  undone(s, { do: 'swap', out: old, in: '0-futuremon-odd' })
  undone(s, { do: 'move', id: old, to: 'box' })
  undone(s, { do: 'move', id: '0-futuremon-odd', to: 'party', at: 0 })
  did(s, { do: 'name', id: old, name: 'Volt' })
  did(s, { do: 'name', id: '0-futuremon-odd', name: 'Volt' })
  did(s, { do: 'candy', id: old, level: 2 })
  did(did(s, { do: 'give', id: old, item: 'lucky-egg' }).save, { do: 'take', id: old })
  did(s, release(s, old))
  did(s, release(s, '0-futuremon-odd'))
})

describe('evolving', () => {
  const STONE = { do: 'evolve', id: 'a', into: { number: 134, form: 'regular' }, item: 'water-stone' } as const
  const act = { ...STONE, as: 'eevee|regular' } as const
  const bag = { 'water-stone': 1 }
  test('it uses up one stone, keeps the place, name, item and XP, and counts as caught', () => {
    const s = saveOf('ba', [], {
      bag,
      party: [mon('b'), mon('a', 'eevee', { nickname: 'Vee', heldItem: 'lucky-egg', xp: 9 })],
    })
    const { save } = did(s, act)
    assert.deepEqual(save.party[1], {
      ...mon('a', 'vaporeon', { nickname: 'Vee', heldItem: 'lucky-egg', xp: 9, evolutions: 1, evolvedAt: 1 }),
    })
    assert.deepEqual([save.bag, save.dex.vaporeon!.caught], [undefined, 1])
    refused(save, act, CHANGED)
  })
  test('an Everstone holds back no stone, and stays held; a level it does hold back', () => {
    const at = (species: string) => ({
      ...saveOf('', [], { bag }),
      party: [mon('a', species, { heldItem: 'everstone', xp: xpForLevel(20) })],
    })
    const { save } = did(at('eevee'), act)
    assert.deepEqual([save.party[0]!.species, save.party[0]!.heldItem, save.bag], ['vaporeon', 'everstone', undefined])
    const byLevel = { do: 'evolve', id: 'a', into: { number: 5, form: 'regular' }, as: 'charmander|regular' } as const
    refused(at('charmander'), byLevel, /Everstone/)
  })
  test('without the stone, resting, in the box or into another one it changes nothing', () => {
    refused(saveOf('a'), act, /^You don't have a Water Stone/)
    refused(saveOf('a', [], { bag, isOff: true }), act, /resting/)
    refused(saveOf('b', [mon('a')], { bag }), act, 'Only a Pokémon in your party can evolve.')
    refused(saveOf('a', [], { bag }), { ...act, into: { number: 135, form: 'regular' } }, /can't evolve like that/)
    refused(saveOf('a', [], { bag }), { ...act, id: 'zz' }, GONE)
  })
  test('whatever the desk offers for any species, form, gender and hour is what is made', () => {
    const all = Object.fromEntries(ITEMS.map(i => [i.id, 2]))
    let made = 0
    for (const { species, form } of evolvers())
      for (const gender of ['female', 'male', undefined] as const)
        for (const phase of ['day', 'night'] as const) {
          const m = mon('a', species, { form, xp: xpForLevel(60), togetherMs: 1e12, ...(gender ? { gender } : {}) })
          const s = { ...saveOf('', [], { bag: all }), party: [m] }
          const around = {
            standingOf: (save: Save) =>
              ({ save, cash: 0, now: { landscape: 'lake', phase }, isFullMoon: true }) as const,
            now: 1,
          }
          for (const { into, item, off } of growthOf(around.standingOf(s), 'a')!) {
            const to = { number: into.number, form: into.form }
            const as = `${species}|${form}` as const
            const it = changeOf({ do: 'evolve', id: 'a', into: to, as, ...(item ? { item: item.id } : {}) }, around)(
              s,
              {},
            )
            const where = `${species} ${form} ${gender} ${phase} ${item?.id}: ${it.text}`
            assert.equal(it.isError, Boolean(off), where)
            if (off) continue
            made++
            const [now] = it.save.party
            assert.equal(DEX_INDEX.get(now!.species)! + 1, into.number, where)
            if (into.form !== 'regular') assert.equal(now!.form, into.form, where)
            if (item) assert.equal(it.save.bag![item.id], 1, where)
          }
        }
    assert.ok(made > 1500, `${made} made`)
  })
  test('of many looks each Pokémon gets its own, and every look comes to somebody', () => {
    let kinds = 0
    for (const { species, form, stages } of evolvers()) {
      const looks = (to: string) =>
        new Set(stages.filter(s => s.species === to).map(s => evolvedForm(s, form, Object.keys(SPECIES[to]!.forms))))
      for (const to of new Set(stages.map(s => s.species))) {
        if (looks(to).size <= MAX_FORM_PICKS) continue
        kinds++
        const got = new Set<string>()
        const hold = stages.flatMap(({ way }) => (way.kind === 'hold' ? [way.item] : []))[0]
        for (const phase of ['day', 'dusk', 'night'] as const)
          for (let i = 0; i < 400; i++) {
            const m = mon(`x${i}`, species, { form, xp: xpForLevel(60), ...(hold ? { heldItem: hold } : {}) })
            const standingOf = (save: Save) =>
              ({ save, cash: 0, now: { landscape: 'lake', phase }, isFullMoon: false }) as const
            const into = { number: DEX_INDEX.get(to)! + 1, form: 'regular' }
            const act = { do: 'evolve', id: m.id, into, as: `${species}|${form}` } as const
            const it = changeOf(act, { standingOf, now: 1 })({ ...saveOf(''), party: [m] }, {})
            assert.equal(it.isError, false, it.text)
            got.add(it.save.party[0]!.form)
          }
        assert.deepEqual([...got].sort(), [...looks(to)].sort(), `${species} ${form}`)
      }
    }
    assert.ok(kinds >= 2, `${kinds}`)
  })
  test('a held item that made it evolve is used up', () => {
    const s = { ...saveOf(''), party: [mon('a', 'happiny', { heldItem: 'oval-stone' })] }
    const { save, text } = did(s, {
      do: 'evolve',
      id: 'a',
      into: { number: 113, form: 'regular' },
      as: 'happiny|regular',
    })
    assert.deepEqual([save.party[0]!.species, save.party[0]!.heldItem], ['chansey', undefined])
    assert.equal(text, 'Happiny evolved into Chansey! It used up its Oval Stone.')
  })
})
