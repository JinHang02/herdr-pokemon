// The fight as it goes, on computers that share a party over a slow line: hits both ways, who may do what meanwhile, XP
// paid once, and nothing that stays stuck. The numbers are in tests/game/fight.test.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { FLEE_ODDS } from '../../src/game/catch'
import { startFresh } from '../../src/game/journey'
import { emptySave, SAVE_VERSION, xpForLevel } from '../../src/game/save'
import type { Member } from '../../src/game/save'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { LEAD, seeded, world } from './far'

const CATCHES = () => 0
const STAYS = () => 0.999
// It breaks free, and runs.
const FLEES = () => {
  let n = 0
  return () => (n++ ? 0 : 0.999)
}
const mon = (species: string, level: number, extra: Partial<Member> = {}) =>
  member(species, { id: species, gender: 'male', next: [], xp: xpForLevel(level), ...extra })

async function shared(t: TestContext, party: Member[], extra: object = {}, { seed = 1, ids = ['a'] } = {}) {
  const random = seeded(seed)
  t.mock.method(Math, 'random', random)
  const w = world(random, new Date(2026, 11, 23, 12).getTime())
  t.mock.method(Date, 'now', w.now)
  const { cores, advance, until } = w
  const save = {
    ...emptySave(),
    version: SAVE_VERSION,
    party,
    journey: {
      current: 'kanto',
      tickets: ['johto'],
      starters: { kanto: { species: 'charmander' }, johto: { species: 'chikorita' } },
    },
    ...extra,
  }
  cores.put('a', { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save }) })
  const saved = () => JSON.parse(cores.get('a').value.store).save
  const all = []
  for (const id of ids) all.push(await w.player(id))
  type Player = (typeof all)[number]
  const calls = async (it: Player, name: string) => {
    it.wild(name)
    await until(() => it.glance().wild?.isOut, `${name} is out`)
  }
  // One that nobody called. The party would doze off.
  const comes = async (it: Player) => {
    for (let n = 0; n < 1500 && !it.glance().wild?.isOut; n++) {
      if (n % 60 === 0) await it.press({ shut: true })
      await advance(1000)
    }
    assert.ok(it.glance().wild?.isOut, 'one comes by itself')
  }
  const idle = (it: Player) =>
    until(() => !it.glance().plays && !it.glance().ball && !it.fight()?.words, 'all of it has played')
  const opens = async (it: Player, at = 0) => {
    await idle(it)
    if (it.fight()?.moves?.actor !== at) await it.press({ moves: at })
    await advance(450)
    return it.fight()!.moves!
  }
  // The strongest move that does something; a shiny or legendary one asks.
  const hits = async (it: Player, at = 0, place = 0) => {
    const { rows } = await opens(it, at)
    const { id } = rows.slice(place).find(r => r.note !== 'no effect')!
    await it.press({ move: id })
    if (it.fight()?.moves?.rows.some(r => r.isAsking)) (await advance(750), await it.press({ move: id }))
  }
  const fells = async (it: Player) => {
    for (let n = 0; n < 30 && it.glance().wild && it.glance().plays !== 'wild-faint'; n++) {
      await hits(it)
      await until(() => !it.glance().plays || it.glance().plays === 'wild-faint', 'the hits have played')
    }
  }
  const throws = async (it: Player, roll: () => number = CATCHES) => {
    for (let tries = 0; tries < 400 && it.glance().ball !== 'shrink'; tries++) {
      if (!it.glance().ball) await it.click(roll)
      await advance(50)
    }
    assert.equal(it.glance().ball, 'shrink', 'it hits')
  }
  const xpOf = (id: string) => saved().party.find((m: Member) => m.id === id)?.xp
  return { ...w, all, saved, calls, comes, idle, opens, hits, fells, throws, xpOf }
}
const strong = () => [mon('charizard', 90), mon('eevee', 20, { heldItem: 'lucky-egg' })]
const XP = [xpForLevel(90), xpForLevel(20)]
// Eevee has a Lucky Egg.
const paid = (level: number) => [XP[0]! + level, XP[1]! + Math.floor(level * 1.5)]
const news = (it: { toasts: string[] }) => it.toasts.splice(0)
const told = (it: { toasts: string[] }, start: string) => it.toasts.filter(text => text.includes(start))

test('one that came by itself pays each as many XP as its level once it is defeated, half again with a Lucky Egg, and no ₽', async t => {
  const levels = new Set<number>()
  for (const seed of [1, 2, 3]) {
    const { all, comes, fells, idle, advance, xpOf, saved } = await shared(t, strong(), {}, { seed })
    const [it] = all as any
    const { balance } = it.glance()
    await comes(it)
    const { name, level } = it.glance().wild
    levels.add(level)
    await fells(it)
    await idle(it)
    await advance(5000)
    assert.deepEqual([xpOf('charizard'), xpOf('eevee')], paid(level))
    assert.equal(told(it, `Wild ${name} fainted: +${level} XP.`).length, 1)
    assert.equal(it.glance().balance, balance)
    assert.deepEqual([it.glance().wild, it.glance().fight, it.fight(), saved().box ?? []], [null, null, null, []])
    t.mock.restoreAll()
  }
  assert.ok(levels.size > 1, 'of several levels')
})

test('what agents earned is counted into the save once, a day later, between two fights that pay', async t => {
  const { all, comes, fells, idle, advance, xpOf, saved, cores, now } = await shared(t, strong())
  const [it] = all as any
  const { value } = cores.get('a')
  const xp = { charizard: 400, eevee: 600 }
  const at = now() - 23 * 60 * 60_000
  cores.put('a', { ...value, store: JSON.stringify({ ...JSON.parse(value.store), 'xp:old': { at, xp, money: 4000 } }) })
  const sum = [...XP] as [number, number]
  const wins = async () => {
    await comes(it)
    const { level } = it.glance().wild
    sum[0] += level
    sum[1] += Math.floor(level * 1.5)
    await fells(it)
    await idle(it)
    await advance(5000)
    assert.deepEqual([xpOf('charizard'), xpOf('eevee')], sum)
  }
  await wins()
  assert.equal(saved().folded, undefined)
  await advance(70 * 60_000)
  sum[0] += xp.charizard
  sum[1] += xp.eevee
  assert.deepEqual([xpOf('charizard'), xpOf('eevee'), saved().earned], [...sum, 4000])
  await wins()
})

test('one called by a command pays nothing, with its name or without, and it is said why', async t => {
  for (const name of ['caterpie', '']) {
    const { all, calls, fells, idle, advance, xpOf } = await shared(t, strong())
    const [it] = all as any
    await calls(it, name)
    await fells(it)
    await idle(it)
    await advance(5000)
    assert.deepEqual([xpOf('charizard'), xpOf('eevee')], XP)
    assert.equal(told(it, 'fainted. No XP: a command called it.').length, 1)
    t.mock.restoreAll()
  }
})

test('one called while a window is open, which the clock brings later, pays nothing either', async t => {
  const { all, fells, idle, until, advance, xpOf } = await shared(t, strong())
  const [it] = all as any
  await it.window(true)
  it.wild('')
  await advance(3000)
  assert.equal(it.glance().wild, null)
  await it.window(false)
  await until(() => it.glance().wild?.isOut, 'it comes')
  await fells(it)
  await idle(it)
  await advance(5000)
  assert.equal(told(it, 'fainted.').length, 1)
  assert.deepEqual([xpOf('charizard'), xpOf('eevee')], XP)
})

test('a catch leaves the XP of all as they were, whoever called it, also after a hit, and nothing is said of any', async t => {
  for (const isCalled of [false, true]) {
    // One hit leaves enough of it, and each is one XP short of a level.
    const party = [mon('caterpie', 9, { xp: xpForLevel(10) - 1 }), mon('eevee', 20, { xp: xpForLevel(21) - 1 })]
    const { all, calls, comes, hits, throws, idle, until, advance, saved } = await shared(t, party)
    const [it] = all as any
    await (isCalled ? calls(it, 'duskull') : comes(it))
    await hits(it)
    await idle(it)
    const { level } = it.glance().wild
    await throws(it)
    let isXp = false
    await until(() => ((isXp ||= it.glance().plays === 'xp'), !it.glance().wild), 'it is caught')
    for (let n = 0; n < 300; n++) (await advance(50), (isXp ||= it.glance().plays === 'xp'))
    assert.equal(isXp, false, 'no sign of any')
    assert.deepEqual(
      saved().party.map((m: Member) => m.xp),
      [xpForLevel(10) - 1, xpForLevel(21) - 1, xpForLevel(level)],
    )
    assert.match(told(it, 'Gotcha!')[0]!, / joined your party\.$/)
    assert.deepEqual(told(it, 'XP'), [])
    t.mock.restoreAll()
  }
})

for (const [what, drop] of [
  ['whose answer is lost', 0.5],
  ['on a line that is away for a while', 1],
] as const)
  test(`XP are paid once by a write ${what}, also when the game starts again in it`, async t => {
    for (let seed = 1; seed <= 4; seed++) {
      const { all, line, comes, hits, until, advance, xpOf } = await shared(t, strong(), {}, { seed })
      const [it] = all as any
      await comes(it)
      const { level } = it.glance().wild
      Object.assign(line, { drops: drop, cutMs: drop === 1 ? 20_000 : 0 })
      for (let n = 0; n < 30 && it.glance().plays !== 'wild-faint'; n++) {
        await hits(it)
        await until(() => !it.glance().plays || it.glance().plays === 'wild-faint', 'it plays')
      }
      await advance(1500)
      if (seed % 2) it.again()
      await advance(30_000)
      Object.assign(line, { drops: 0, cutMs: 0 })
      await until(() => told(it, ' fainted').length, `seed ${seed}: told`)
      await advance(20_000)
      const isPaid = told(it, `+${level} XP`).length + told(it, 'The XP follow').length
      assert.ok(isPaid <= 1, 'told once')
      assert.deepEqual([xpOf('charizard'), xpOf('eevee')], isPaid ? paid(level) : XP, `seed ${seed}`)
      t.mock.restoreAll()
    }
  })

for (const [why, change] of [
  ['the core refuses the write', null],
  ['the party there is no longer shared', { state: 'stopped' }],
  ['the party there is from a newer mod', { format: FORMAT + 1 }],
  ['the party there is damaged', { store: '{' }],
] as const)
  test(`no XP, and it is said so at once, where ${why}; and the game goes on`, async t => {
    const { all, cores, comes, opens, hits, until, idle, advance, calls, xpOf } = await shared(
      t,
      strong(),
      {},
      { ids: ['b'] },
    )
    const [it] = all as any
    await comes(it)
    await opens(it)
    const kept = cores.get('a').value
    if (change) cores.put('a', { ...kept, ...change })
    else cores.isRefusing = true
    // What was read last is no longer good.
    await advance(5500)
    for (let n = 0; n < 30 && it.glance().plays !== 'wild-faint'; n++) {
      await hits(it)
      await until(() => !it.glance().plays || it.glance().plays === 'wild-faint', 'the hits have played')
    }
    await until(() => !it.glance().wild, 'it is gone')
    await idle(it)
    await advance(3000)
    const no = "fainted. No XP: the save can't be written now."
    assert.deepEqual([told(it, 'fainted').length, told(it, no).length], [1, 1])
    cores.isRefusing = false
    if (change) cores.put('a', kept)
    await advance(30_000)
    assert.deepEqual([xpOf('charizard'), xpOf('eevee'), told(it, 'fainted').length], [...XP, 1])
    await calls(it, 'caterpie')
    assert.equal(it.fight()!.foe!.hp, 100)
  })

for (const how of ['refused', 'silent'] as const)
  test(`a line that is already down as it is defeated, and ${how}: the XP come once it is back`, async t => {
    for (let seed = 1; seed <= 4; seed++) {
      const { all, cores, line, comes, opens, fells, until, advance, xpOf } = await shared(
        t,
        strong(),
        {},
        { ids: ['b'], seed },
      )
      const [it] = all as any
      await comes(it)
      const { level } = it.glance().wild
      await opens(it)
      if (how === 'refused') cores.isDown = true
      else line.cut.b = Infinity
      // What was read last is good for 5 s: before and after that.
      await advance(seed * 3000 - 2500)
      await fells(it)
      await until(() => !it.glance().wild, 'it is gone')
      await advance(20_000)
      assert.deepEqual([told(it, 'The XP follow').length, told(it, 'No XP').length, xpOf('charizard')], [1, 0, XP[0]])
      cores.isDown = false
      line.cut.b = 0
      await advance(60_000)
      assert.deepEqual([xpOf('charizard'), xpOf('eevee')], paid(level), `seed ${seed}`)
      assert.equal(told(it, 'fainted').length, 1)
      t.mock.restoreAll()
    }
  })

test('XP that were to follow, and the party there is no longer shared: it is said that none come', async t => {
  const { all, cores, comes, opens, fells, until, advance, xpOf } = await shared(t, strong(), {}, { ids: ['b'] })
  const [it] = all as any
  await comes(it)
  await opens(it)
  cores.isDown = true
  await advance(5500)
  await fells(it)
  await until(() => !it.glance().wild, 'it is gone')
  await advance(5000)
  assert.equal(told(it, 'The XP follow').length, 1)
  cores.put('a', { ...cores.get('a').value, state: 'stopped' })
  cores.isDown = false
  await advance(20_000)
  assert.deepEqual([told(it, "No XP: the save can't be written now.").length, xpOf('charizard')], [1, XP[0]])
})

for (const when of ['before that is told', 'after it is told', 'and the game starts again'] as const)
  test(`the party's computer starts a new game while the XP wait, ${when}: its partner gets none, nor is it said`, async t => {
    const { all, cores, saved, comes, opens, fells, until, advance, xpOf } = await shared(
      t,
      strong(),
      {},
      { ids: ['b'] },
    )
    const [it] = all as any
    await comes(it)
    const { name } = it.glance().wild
    await opens(it)
    cores.isDown = true
    await advance(5500)
    await fells(it)
    const isLate = when !== 'before that is told'
    if (isLate) {
      await until(() => !it.glance().wild, 'it is gone')
      await advance(5000)
      // XP that come unseen are told in a message.
      await it.hide()
    }
    assert.equal(told(it, 'The XP follow').length, Number(isLate))
    const { save } = startFresh(saved(), {})
    const party = [mon('bulbasaur', 12)]
    cores.put('a', {
      ...cores.get('a').value,
      store: JSON.stringify({ save: { ...save, version: SAVE_VERSION, party } }),
    })
    news(it)
    cores.isDown = false
    if (when === 'and the game starts again') it.again()
    await advance(30_000)
    assert.equal(xpOf('bulbasaur'), xpForLevel(12))
    assert.deepEqual([told(it, 'XP'), told(it, 'fainted')], [[], isLate ? [] : [`The wild ${name} fainted.`]])
  })

test('it is never said that the XP follow once they are there', async t => {
  for (const [ms, isLate] of [
    [1500, 0],
    [5000, 1],
  ] as const) {
    const party = [mon('mewtwo', 100), mon('caterpie', 1)]
    const { all, cores, comes, hits, until, idle, advance, xpOf } = await shared(t, party, {}, { ids: ['b'], seed: 3 })
    const [it] = all as any
    await comes(it)
    const { level } = it.glance().wild
    for (let n = 0; n < 12 && !it.glance().fight?.party[1]?.isDown; n++) (await hits(it, 1, 1), await idle(it))
    assert.ok(it.glance().fight.party[1].isDown, 'it has to get up')
    let lands = () => {}
    cores.beforeSet = () => new Promise<void>(resolve => (lands = resolve))
    await hits(it, 0)
    await until(() => it.glance().plays === 'wild-faint', 'it faints')
    await until(() => !it.glance().wild, 'it is gone')
    await advance(ms)
    cores.beforeSet = async () => {}
    lands()
    await advance(20_000)
    assert.equal(xpOf('mewtwo'), xpForLevel(100) + level)
    assert.deepEqual(
      [told(it, 'The XP follow').length, told(it, `+${level} XP`).length],
      [isLate, 1 - isLate],
      `${ms} ms`,
    )
    t.mock.restoreAll()
  }
})

test('it is defeated while another computer changes the party: those of the party then are paid, once', async t => {
  const { all, comes, fells, idle, advance, saved, until } = await shared(t, strong(), {}, { ids: ['a', 'b'] })
  const [it, other] = all as any
  await comes(it)
  const { level } = it.glance().wild
  await fells(it)
  void other.act({ do: 'move', id: 'eevee', to: 'box' })
  await until(() => saved().box?.length, 'it has moved')
  await idle(it)
  await advance(15_000)
  const everyone = [...saved().party, ...saved().box]
  const xp = (id: string) => everyone.find(m => m.id === id).xp
  assert.equal(xp('charizard'), paid(level)[0])
  assert.ok([XP[1]!, paid(level)[1]].includes(xp('eevee')))
})

test('it hits back once at who attacked, the same each time, and is easier to catch', async t => {
  const { all, calls, hits, idle } = await shared(t, [mon('charmander', 12), mon('eevee', 14)])
  const [it] = all as any
  await calls(it, 'mr-mime')
  assert.deepEqual([it.fight().foe.hp, it.fight().party, it.glance().fight], [100, [], null])
  const seen: number[][] = []
  for (let n = 0; n < 2; n++) {
    await hits(it, 0, 1)
    await idle(it)
    seen.push([it.glance().fight.wild, ...it.glance().fight.party.map((p: any) => p.hp)])
  }
  const [[wild = 0, mine = 0, other], second] = seen
  assert.ok(wild < 100 && mine < 100 && other === 100)
  assert.deepEqual(second, [100 - 2 * (100 - wild), 100 - 2 * (100 - mine), 100], 'no luck in it')
  assert.ok(it.fight().moves, 'the row stays open')
})

test('a move without effect costs nothing: no health, no hit back, no longer stay, and it still says that you can fight', async t => {
  const { all, calls, opens, advance } = await shared(t, [mon('eevee', 14)])
  const [it] = all as any
  await calls(it, 'duskull')
  const { rows } = await opens(it)
  assert.deepEqual(
    rows.map((r: any) => [r.name, r.note]),
    [
      ['Take Down', 'no effect'],
      ['Bite', 'super effective'],
    ],
  )
  await it.press({ move: 'take-down' })
  assert.deepEqual(it.fight().words, { actor: 0, text: "It doesn't affect Duskull." })
  const { plays, stays, fight } = it.glance()
  assert.deepEqual([plays, stays, fight], [null, 0, { party: [{ hp: 100, isDown: false }], wild: 100 }])
  await advance(1600)
  await it.press({ shut: true })
  assert.equal(it.fight().hint, 'Fight with Eevee')
})

for (const at of ['wild-faint', 'hit', 'faint', 'escape', 'get-up', 'xp'])
  test(`nothing is stuck when a window opens, the strip hides, the party changes or sails in the middle of "${at}"`, async t => {
    for (const cut of ['window', 'hide', 'swap', 'sail', 'restart'] as const) {
      const isWon = at === 'wild-faint' || at === 'xp'
      const party = isWon ? strong() : [mon('caterpie', 5), mon('caterpie', 5, { id: 'second' })]
      const w = await shared(t, party, { box: [mon('rattata', 8)] })
      const { all, calls, comes, hits, until, advance, saved } = w
      const [it] = all as any
      await (isWon ? comes(it) : calls(it, 'mewtwo'))
      const { level } = it.glance().wild
      for (let n = 0; n < 60 && it.glance().plays !== at; n++) {
        const { fight, plays } = it.glance()
        const next = fight ? fight.party.findIndex((p: any) => !p.isDown) : 0
        if (!plays && it.glance().wild && next >= 0) {
          await until(() => !it.fight()?.words, 'the words have gone')
          await hits(it, next)
        }
        await advance(50)
        for (let i = 0; i < 100 && it.glance().plays && it.glance().plays !== at; i++) await advance(50)
      }
      assert.equal(it.glance().plays, at)
      if (cut === 'window') {
        await it.window(true)
        assert.equal(it.glance().plays, null, 'at once')
        await advance(3000)
        await it.window(false)
      } else if (cut === 'hide') {
        await it.hide()
        assert.equal(it.glance().plays, null, 'at once')
        await advance(3000)
        await it.draw()
      } else if (cut === 'restart') it.again()
      else void it.act(cut === 'swap' ? { do: 'swap', out: party[0]!.id, in: 'rattata' } : { do: 'sail', to: 'johto' })
      await advance(4000)
      await it.draw()
      await until(() => (void it.draw(), !it.glance().plays && !it.glance().ball), `${cut}: it ends`)
      await advance(12_000)
      const { fight, wild } = it.glance()
      assert.ok(wild || !fight, `${cut}: all are well once it is gone`)
      const xp = saved().party.find((m: Member) => m.id === party[1]!.id).xp
      assert.equal(xp, isWon ? paid(level)[1] : party[1]!.xp, `${cut}: paid once, or not at all`)
      t.mock.restoreAll()
    }
  })

test('all have fainted: no ball flies, also not one clicked in that hit, it escapes, and all are well again', async t => {
  const { all, calls, hits, until, advance, saved, idle, xpOf } = await shared(t, [mon('caterpie', 5)], {
    bag: { 'great-ball': 2 },
  })
  const [it] = all as any
  it.use('great-ball')
  await calls(it, 'mewtwo')
  news(it)
  for (let last = 100, hp = 100; hp > 0;) {
    await idle(it)
    await hits(it)
    // This one fells it: as much as the one before.
    if (hp <= last - hp) await it.click(CATCHES)
    await until(() => !it.glance().plays || it.glance().plays === 'faint', 'the hits have played')
    ;[last, hp] = [hp, it.glance().fight.party[0].hp]
  }
  await until(() => it.glance().plays === 'escape', 'it escapes')
  assert.equal(it.sign(), null)
  await it.click(CATCHES)
  await until(() => it.fight()?.words?.text.startsWith('Too late'), 'the strip says why no ball flew')
  assert.equal(it.fight().words.text, 'Too late for your Great Ball! Mewtwo runs away.')
  await until(() => !it.glance().wild, 'it is gone')
  assert.equal(it.glance().ball, null)
  assert.equal(it.glance().plays, 'get-up')
  await idle(it)
  await advance(5000)
  assert.deepEqual([it.glance().fight, saved().bag, xpOf('caterpie')], [null, { 'great-ball': 2 }, xpForLevel(5)])
  assert.deepEqual(it.toasts, [], 'the strip says it all')
})

test('once the last that stands has left the party no ball flies either, however soon it is clicked', async t => {
  for (const gap of [0, 50, 100, 150]) {
    const { all, calls, hits, until, advance } = await shared(t, [mon('caterpie', 5), mon('eevee', 5)], {
      box: [mon('rattata', 8)],
    })
    const [it] = all as any
    await calls(it, 'mewtwo')
    for (let n = 0; n < 20 && !it.glance().fight?.party[0].isDown; n++) {
      await until(() => !it.fight()?.words, 'the words have gone')
      await hits(it)
      await until(() => !it.glance().plays, 'the hits have played')
    }
    await until(() => !it.fight()?.words, 'the words have gone')
    const done = it.act({ do: 'move', id: 'eevee', to: 'box' })
    for (let n = 0; n < 100 && it.glance().party.length > 1; n++) await advance(10)
    assert.equal(it.glance().party.length, 1)
    await it.draw()
    await advance(gap)
    await it.click(CATCHES)
    assert.equal(it.glance().ball, null, `${gap} ms after`)
    await until(() => !it.glance().wild, 'it escapes')
    await done
    t.mock.restoreAll()
  }
})

test('one swapped in still stands, though its picture is not there yet: the wild one stays', async t => {
  const w = await shared(t, [mon('caterpie', 5), mon('eevee', 5)], { box: [mon('charmander', 8)] })
  const { all, calls, hits, until, advance, line } = w
  const [it] = all as any
  await calls(it, 'mewtwo')
  for (let n = 0; n < 20 && !it.glance().fight?.party[0].isDown; n++) {
    await until(() => !it.fight()?.words, 'the words have gone')
    await hits(it)
    await until(() => !it.glance().plays, 'the hits have played')
  }
  line.artMs = 300
  void it.act({ do: 'swap', out: 'eevee', in: 'charmander' })
  for (let n = 0; n < 60; n++) {
    await advance(50)
    await it.draw()
    assert.notEqual(it.glance().plays, 'escape')
  }
  assert.deepEqual([it.glance().fight.party.length, told(it, 'got away')], [2, []])
})

test('its moves go with the one that leaves the party: the next click beside throws', async t => {
  const { all, calls, opens, until } = await shared(t, [mon('charizard', 40), mon('eevee', 5)])
  const [it] = all as any
  await calls(it, 'mewtwo')
  await opens(it, 1)
  void it.act({ do: 'move', id: 'eevee', to: 'box' })
  await until(() => it.glance().party.length === 1, 'it has left')
  await it.draw()
  assert.equal(it.fight().hint, 'Fight with Charizard')
  await it.click(undefined, false)
  assert.equal(it.glance().ball, 'fly')
})

test('a defeat that cannot be written yet is told at once, without XP; they come, once, when it is', async t => {
  const { all, cores, comes, fells, idle, advance, xpOf, line } = await shared(t, strong(), {}, { ids: ['b'] })
  const [it] = all as any
  await comes(it)
  const { name, level } = it.glance().wild
  // The answer to the payment is lost, and the line with it.
  cores.dropNext = 'before'
  line.cutMs = Infinity
  await fells(it)
  await idle(it)
  await advance(2000)
  const late = `The wild ${name} fainted. The XP follow as soon as your party can be reached.`
  assert.deepEqual([told(it, 'fainted').length, told(it, late).length, xpOf('charizard')], [1, 1, XP[0]])
  await advance(30_000)
  line.cut.b = 0
  let pops = 0
  for (let n = 0; n < 100; n++) (await advance(100), (pops ||= Number(it.glance().plays === 'xp')))
  assert.deepEqual([pops, told(it, 'fainted').length, xpOf('charizard')], [1, 1, paid(level)[0]])
})

test('XP that come late while nobody can see the strip are told in a message, once', async t => {
  // Eevee is one XP short of a level.
  const party = [mon('charizard', 90), mon('eevee', 20, { xp: xpForLevel(21) - 1 })]
  const { all, cores, comes, fells, idle, advance, xpOf, line } = await shared(t, party, {}, { ids: ['b'] })
  const [it] = all as any
  await comes(it)
  const { name, level } = it.glance().wild
  cores.dropNext = 'before'
  line.cutMs = Infinity
  await fells(it)
  await idle(it)
  await advance(2000)
  await it.hide()
  assert.equal(told(it, 'The XP follow').length, 1)
  line.cut.b = 0
  await advance(20_000)
  assert.equal(xpOf('charizard'), XP[0]! + level)
  const late = `The XP for the wild ${name} are here: +${level}. Eevee is Lv 21 now.`
  assert.deepEqual([it.toasts.at(-1), told(it, `the wild ${name}`).length], [late, 1])
})

test('the end of a visit is told once: when all has played, or in one message where nobody could see it', async t => {
  for (const cut of ['', 'window', 'hide'] as const) {
    // Eevee is one XP short of a level.
    const party = [mon('charizard', 90), mon('eevee', 20, { xp: xpForLevel(21) - 1 })]
    const { all, comes, fells, idle, until, advance } = await shared(t, party)
    const [it] = all as any
    await comes(it)
    const { name, level } = it.glance().wild
    news(it)
    await fells(it)
    if (cut === 'window') await it.window(true)
    if (cut === 'hide') await it.hide()
    const end = `Wild ${name} fainted: +${level} XP.`
    if (!cut) {
      await until(() => it.glance().plays === 'xp', 'the XP play')
      await until(() => it.glance().plays !== 'xp' || assert.deepEqual(it.toasts, []), 'they have played')
    }
    await idle(it)
    await advance(5000)
    assert.deepEqual(it.toasts, [cut ? `${end} Eevee is Lv 21 now.` : end], cut)
    t.mock.restoreAll()
  }
})

test('one that gets away with nobody looking is told, once', async t => {
  const { all, calls, hits, until, advance } = await shared(t, [mon('caterpie', 5)])
  const [it] = all as any
  await calls(it, 'mewtwo')
  news(it)
  for (let n = 0; n < 60 && it.glance().plays !== 'faint'; n++) {
    await until(() => !it.fight()?.words, 'the words have gone')
    await hits(it)
    await until(() => !it.glance().plays || it.glance().plays === 'faint', 'the hits have played')
  }
  await it.window(true)
  await advance(5000)
  assert.deepEqual(it.toasts, ['Mewtwo got away. Your party is fine.'])
})

test('a ball that breaks open in a fight: 1 in 10 flees, whatever its health, and all are well again without XP', async t => {
  const { all, comes, hits, idle, throws, until, advance, xpOf } = await shared(t, [
    mon('eevee', 14),
    mon('pikachu', 14),
  ])
  const [it] = all as any
  await comes(it)
  await hits(it, 0, 1)
  await idle(it)
  const { stays, fight } = it.glance()
  assert.ok(stays > 0 && fight.party[0].hp < 100)
  await throws(it, STAYS)
  await idle(it)
  assert.ok(it.glance().wild.isOut, 'nine times of ten it stays')
  assert.deepEqual(it.glance().fight, fight, 'no hit back for a ball')
  await throws(it, FLEES())
  await until(() => !it.glance().ball, 'the ball has opened')
  // Soon: when its 30 s are over it would walk off by itself.
  await advance(5000)
  assert.equal(it.glance().wild, null, 'it has fled')
  assert.equal(FLEE_ODDS, 1 / 10)
  await idle(it)
  assert.deepEqual([it.glance().fight, xpOf('eevee')], [null, xpForLevel(14)])
  assert.deepEqual(told(it, 'XP'), [])
})

test('the same throw that fails at full health catches one that was hit, whose sign is gone in the ball', async t => {
  const { all, calls, hits, idle, throws, until } = await shared(t, [mon('eevee', 5)])
  const [it] = all as any
  await calls(it, 'caterpie')
  // Each of the three wobbles holds with 0.69 at full health, and with 0.75 from 87 on down.
  const roll = () => 0.75
  await throws(it, roll)
  assert.equal(it.fight()?.foe ?? null, null, 'no sign over a ball')
  await idle(it)
  assert.ok(it.glance().wild, 'it broke free')
  assert.ok(it.glance().stays > 20 * 20, 'and stays for another 30 s')
  assert.ok(it.fight().foe)
  await hits(it, 0, 1)
  await idle(it)
  assert.ok(it.glance().fight.wild < 87)
  await throws(it, roll)
  await until(() => told(it, 'Gotcha!').length, 'it is caught')
})

test('a click on its name throws at it wherever it walks, behind one of yours too', async t => {
  const { all, calls, hits, until } = await shared(t, [mon('charmander', 12)])
  const [it] = all as any
  await calls(it, 'mr-mime')
  await it.press({ foe: true })
  assert.equal(it.glance().ball, 'fly')
  await until(() => it.glance().ball === 'shrink', 'it hits')
  t.mock.method(Math, 'random', STAYS)
  await until(() => !it.glance().ball, 'it is out again')
  // Right after the hits here too, and never twice at once.
  await hits(it, 0, 1)
  await it.press({ foe: true })
  await it.press({ foe: true })
  assert.equal(it.glance().ball, null)
  await until(() => it.glance().ball === 'fly', 'it flies')
})

test('two presses at once on its name throw one ball; one with a move does what came first, then what still can be', async t => {
  const bag = { 'great-ball': 3 }
  const { all, calls, opens, until, saved } = await shared(t, [mon('charmander', 12)], { bag })
  const [it] = all as any
  it.use('great-ball')
  await calls(it, 'mr-mime')
  const foe = () => it.press({ foe: true })
  const isBack = async () => {
    await until(() => !it.glance().ball, 'the throw is over')
    assert.ok(it.glance().wild, 'it is out again')
  }
  await Promise.all([foe(), foe()])
  await until(() => it.glance().ball === 'shrink', 'it hits')
  await isBack()
  await until(() => saved().bag['great-ball'] === 2, 'one is used up')

  const [, light] = (await opens(it)).rows
  await Promise.all([foe(), it.press({ move: light.id })])
  assert.deepEqual([it.glance().ball, it.glance().plays, it.glance().fight.wild], ['fly', null, 100])
  await isBack()
  await until(() => saved().bag['great-ball'] === 1, 'one more is')

  await opens(it)
  await Promise.all([it.press({ move: light.id }), foe()])
  assert.deepEqual([it.glance().ball, it.glance().plays], [null, 'hit'])
  await until(() => it.glance().ball === 'fly', 'it flies after the hits')
  assert.ok(it.glance().fight.wild < 100)
  await until(() => !saved().bag?.['great-ball'], 'and the last')
})

test('a press on its name as it goes, or once it is gone, throws nothing, then or at the next one', async t => {
  const { all, calls, fells, idle, until, advance, saved } = await shared(t, strong(), { bag: { 'great-ball': 3 } })
  const [it] = all as any
  it.use('great-ball')
  const foe = async () => {
    await it.press({ foe: true })
    assert.equal(it.glance().ball, null)
  }
  await calls(it, 'caterpie')
  await fells(it)
  assert.equal(it.glance().plays, 'wild-faint')
  await foe()
  await until(() => !it.glance().wild, 'it is gone')
  await foe()
  await idle(it)
  await foe()
  // The next one is still in the grass.
  it.wild('caterpie')
  await until(() => it.glance().wild, 'the next one')
  assert.equal(it.glance().wild.isOut, false)
  await foe()
  await until(() => it.glance().wild.isOut, 'it steps out')
  await advance(1000)
  assert.equal(it.glance().ball, null)
  // It breaks free, and runs.
  await it.click(FLEES())
  await until(() => it.glance().ball === 'burst', 'it is out')
  await until(() => !it.glance().ball, 'the ball is gone')
  assert.ok(it.glance().wild)
  await foe()
  await until(() => !it.glance().wild, 'it ran')
  await advance(3000)
  assert.deepEqual([it.glance().ball, saved().bag], [null, { 'great-ball': 2 }])
})

for (const what of ['another one is called', 'the strip is hidden'])
  test(`one comes while a change is being saved, and ${what}: one visitor comes, and nothing goes wrong`, async t => {
    for (let seed = 1; seed <= 12; seed++) {
      // Of no gender yet: finding it out is one more change in the queue.
      const { all, advance, line } = await shared(t, [mon('charmander', 30, { gender: undefined })], {}, { seed })
      const [it] = all as any
      news(it)
      // Its picture takes longer than the first look at the save, and ends in the middle of the change.
      line.artMs = 600
      it.wild('')
      await advance(100)
      if (what.startsWith('another')) it.wild('')
      await advance(400)
      void it.command('pokemon', 'nickname charmander Zap')
      await advance(120 + 10 * seed)
      if (what.startsWith('the strip')) await it.hide()
      await advance(4000)
      assert.deepEqual(told(it, 'Pokémon: '), [])
      // One that came too late waits until the strip is there again.
      await it.draw()
      await advance(1000)
      assert.equal(told(it, 'Wild ').length, 1, it.toasts.join(' / '))
      t.mock.restoreAll()
    }
  })

test('a ball clicked during a hit flies right after it, and a Pokémon clicked during a throw opens its moves after', async t => {
  const { all, calls, hits, until, idle, advance } = await shared(t, [mon('charmander', 12)])
  const [it] = all as any
  await calls(it, 'mr-mime')
  await hits(it, 0, 1)
  await it.click(STAYS)
  assert.equal(it.glance().ball, null)
  await until(() => it.glance().ball, 'it flies')
  assert.equal(it.fight().moves, null)
  await it.press({ moves: 0 })
  t.mock.method(Math, 'random', STAYS)
  await until(() => !it.glance().ball, 'the throw is over')
  await advance(100)
  if (it.glance().wild) assert.ok(it.fight().moves)
  await idle(it)
})

test('a shiny or legendary one that would faint is asked about, and two quick clicks are one', async t => {
  const { all, calls, opens, advance, until } = await shared(t, [mon('charizard', 90)])
  const [it] = all as any
  await calls(it, 'shiny caterpie')
  const [{ id, isAsking }] = (await opens(it)).rows
  assert.equal(isAsking, false)
  await it.press({ move: id })
  await it.press({ move: id })
  assert.deepEqual([it.fight().moves.rows[0].isAsking, it.glance().plays], [true, null])
  await advance(5500)
  assert.equal(it.fight().moves.rows[0].isAsking, false, 'it no longer asks')
  await it.press({ move: id })
  await advance(750)
  await it.press({ move: id })
  assert.equal(it.glance().plays, 'hit')
  await until(() => !it.glance().wild, 'it is gone')
})

test('a hit that would take exactly the health that is left asks too', async t => {
  const { all, calls, opens, until } = await shared(t, [mon('charmander', 15)])
  const [it] = all as any
  // One of which each Scratch takes exactly a fifth.
  await calls(it, 'shiny caterpie')
  let scratch = (await opens(it)).rows[1]!
  for (let n = 0; n < 4; n++) {
    await it.press({ move: scratch.id })
    await until(() => !it.glance().plays, 'the hits have played')
    scratch = (await opens(it)).rows[1]!
  }
  await it.press({ move: scratch.id })
  assert.deepEqual([it.fight().moves.rows[1].isAsking, it.glance().plays], [true, null])
})

test('a legendary one asks as well before it faints', async t => {
  const { all, calls, opens, until } = await shared(t, [mon('charizard', 90)])
  const [it] = all as any
  await calls(it, 'mewtwo')
  let [row] = (await opens(it)).rows
  for (let n = 0; n < 9 && row.isAsking === undefined && it.glance().wild; n++) {
    await it.press({ move: row.id })
    await until(() => !it.glance().plays, 'the hits have played')
    if (it.glance().wild) [row] = (await opens(it)).rows
  }
  assert.equal(row.isAsking, false)
  await it.press({ move: row.id })
  assert.deepEqual([it.fight().moves.rows[0].isAsking, it.glance().plays], [true, null])
})

test('a click on one of yours opens its moves, again closes them, one beside closes them without a ball', async t => {
  const { all, calls, advance } = await shared(t, [mon('charizard', 40)])
  const [it] = all as any
  const taps = () => it.click(undefined, true, LEAD)
  await calls(it, 'caterpie')
  await advance(3000)
  await taps()
  await taps()
  assert.deepEqual(
    [it.fight().moves?.of, it.fight().party.length, it.glance().menu],
    ['Charizard', 1, null],
    'twice is once',
  )
  await advance(500)
  await taps()
  assert.equal(it.fight().moves, null)
  await taps()
  await it.click(undefined, false)
  assert.deepEqual([it.fight().moves, it.glance().ball], [null, null])
  await it.press({ more: 0 })
  await it.draw()
  assert.equal(it.glance().menu, 'charizard')
  await it.click(undefined, false)
  assert.deepEqual([it.glance().menu, it.glance().ball], [null, null])
  await it.click(undefined, false)
  assert.equal(it.glance().ball, 'fly')
})

test('the first time a sign and the message say that you can fight, on this computer never again', async t => {
  const { all, calls, hits, until, advance, player } = await shared(t, [mon('charizard', 90), mon('eevee', 5)])
  const [it] = all as any
  await calls(it, 'mewtwo')
  assert.equal(it.fight().hint, 'Fight with Charizard')
  assert.match(news(it).at(-1)!, /Click it to throw a ball, or Charizard to weaken it\.$/)
  await hits(it)
  const tip = 'Mewtwo is easier to catch now: click it to throw!'
  await until(() => it.fight().words?.text === tip, 'it is said after the hit back')
  assert.equal(it.glance().plays, null)
  // A click on the one that fought brings its moves back.
  await it.press({ moves: 0 })
  assert.deepEqual([it.fight().words, it.fight().moves?.actor, it.toasts], [null, 0, []])
  await hits(it)
  await until(() => (assert.notEqual(it.fight()?.words?.text, tip), !it.glance().plays), 'the next hits have played')
  await advance(3000)
  it.close()
  const next: any = await player('a', it.files)
  await calls(next, 'caterpie')
  assert.equal(next.fight().hint, null)
  assert.match(next.toasts.at(-1), /Click it to throw a ball\.$/)
})

test('health belongs to the Pokémon, not to the place: one that was swapped out comes back as it was', async t => {
  const party = [mon('charmander', 12), mon('eevee', 14)]
  const { all, calls, hits, idle, advance } = await shared(t, party, { box: [mon('rattata', 8)] })
  const [it] = all as any
  await calls(it, 'mr-mime')
  await hits(it, 0, 1)
  await idle(it)
  const { hp } = it.glance().fight.party[0]
  assert.ok(hp < 100)
  const swaps = async (out: string, into: string) => {
    void it.act({ do: 'swap', out, in: into })
    await advance(3000)
    await it.draw()
  }
  await swaps('charmander', 'rattata')
  assert.equal(it.glance().fight.party[0].hp, 100)
  await swaps('rattata', 'charmander')
  assert.equal(it.glance().fight.party[0].hp, hp)
})

test('others in the party in the middle of a hit: the hit is over at once, and counts', async t => {
  let cuts = 0
  for (let wait = 0; wait < 40; wait += 2) {
    const party = [mon('charmander', 12), mon('eevee', 14)]
    const { all, calls, opens, advance } = await shared(t, party, { box: [mon('rattata', 8)] })
    const [it] = all as any
    await calls(it, 'mr-mime')
    const { id } = (await opens(it)).rows[1]
    void it.act({ do: 'swap', out: 'eevee', in: 'rattata' })
    const isIn = () => it.glance().party.some((m: any) => m.id === 'rattata')
    for (let n = 0; n < 200 && !isIn(); n++) {
      if (n === wait) await it.press({ move: id })
      const { plays } = it.glance()
      await advance(50)
      if (!isIn() || !plays) continue
      await it.draw()
      cuts++
      assert.equal(it.glance().plays, null)
      assert.ok(it.glance().fight.wild < 100 && it.glance().fight.party[0].hp < 100)
    }
    t.mock.restoreAll()
  }
  assert.ok(cuts > 0)
})

test('a wild one whose moves can not hurt yours hits back with a weak Struggle', async t => {
  const { all, calls, hits, idle, until } = await shared(t, [mon('duskull', 14)])
  const [it] = all as any
  await calls(it, 'pancham')
  await hits(it)
  await until(() => it.fight()?.words?.text === 'Pancham hits back with Struggle!', 'it answers')
  await idle(it)
  const { hp } = it.glance().fight.party[0]
  assert.ok(hp < 100 && hp > 95, `${hp}`)
})

test('where neither of its moves can hurt the wild one, the second is a weak Struggle that does', async t => {
  const { all, calls, opens, hits, idle } = await shared(t, [mon('machop', 30)])
  const [it] = all as any
  await calls(it, 'duskull')
  const { rows } = await opens(it)
  assert.deepEqual(
    rows.map((r: any) => [r.id, r.name, r.type, r.note]),
    [
      [rows[0].id, rows[0].name, rows[0].type, 'no effect'],
      ['struggle', 'Struggle', null, undefined],
    ],
  )
  await hits(it, 0, 1)
  await idle(it)
  const { wild } = it.glance().fight
  assert.ok(wild > 90 && wild < 100, `${wild}`)
})

for (const when of ['a crossing', 'an evolution'] as const)
  test(`the XP that play while ${when} is over the strip are told, levels and all, once`, async t => {
    // One XP short of a level.
    const party = [mon('eevee', 90, { xp: xpForLevel(91) - 1 })]
    const isLate = when === 'an evolution'
    const { all, cores, line, comes, fells, idle, until, advance } = await shared(t, party, {}, { ids: ['b'] })
    const [it] = all as any
    await comes(it)
    const { name, level } = it.glance().wild
    news(it)
    if (isLate) {
      cores.dropNext = 'before'
      line.cutMs = Infinity
    }
    await fells(it)
    if (isLate) {
      await idle(it)
      await advance(2000)
      void it.command('pokemon-play', 'evolve')
      await until(() => it.glance().film, 'it plays')
      line.cut.b = 0
    } else {
      await until(() => it.glance().plays === 'xp', 'the XP play')
      void it.act({ do: 'sail', to: 'johto' })
    }
    await advance(15_000)
    assert.equal(told(it, isLate ? `are here: +${level}` : `Wild ${name} fainted: +${level} XP.`).length, 1)
    assert.equal(told(it, 'Eevee is Lv 91 now.').length, 1)
  })

test('one held back while a window is open still comes after another that a command called meanwhile', async t => {
  const { all, calls, throws, until, advance } = await shared(t, strong())
  const [it] = all as any
  await it.window(true)
  const own = Math.random
  // The rare one.
  Math.random = () => 0
  it.wild('')
  await advance(3000)
  Math.random = own
  assert.equal(it.glance().wild, null)
  await calls(it, 'caterpie')
  await it.window(false)
  await throws(it)
  await until(() => !it.glance().wild, 'it is caught')
  news(it)
  await until(() => it.glance().wild?.isOut, 'one comes')
  assert.equal(told(it, 'Shiny!').length, 1)
})

test('a second click right after opening its moves attacks nothing: the two are one', async t => {
  const { all, calls, advance } = await shared(t, strong())
  const [it] = all as any
  await calls(it, 'caterpie')
  await it.press({ moves: 0 })
  await advance(100)
  await it.press({ move: it.fight().moves.rows[0].id })
  assert.equal(it.glance().plays, null)
})

test('a ball clicked during a hit is dropped when a window opens before it has flown', async t => {
  const bag = { 'great-ball': 2 }
  const { all, calls, hits, advance, saved } = await shared(t, [mon('caterpie', 5)], { bag })
  const [it] = all as any
  it.use('great-ball')
  await calls(it, 'mewtwo')
  await hits(it)
  await it.click(CATCHES)
  await it.window(true)
  await advance(5000)
  assert.deepEqual([it.glance().ball, saved().bag], [null, bag])
})

test("a commit's XP owed by a closed terminal is paid though the game is off by then", async t => {
  const { all, advance, cores } = await shared(t, [mon('eevee', 20)])
  const [it] = all as any
  const off = it.command('pokemon', 'off')
  await advance(3000)
  assert.match(await off, /resting/)
  it.agent('pay', { by: 'gone', n: 1, xp: 5, work: 0 })
  await advance(5000)
  assert.equal(JSON.parse(cores.get('a').value.store)['xp:gone']?.xp.eevee, 5)
})

test('no wild one comes by itself to a party with no one in it, and closing a window brings none early', async t => {
  for (const party of [[], strong()]) {
    const { all, advance } = await shared(t, party)
    const [it] = all as any
    await advance(5000)
    // Past the longest wait for one, where there is no one for it to come to.
    if (!party.length)
      for (let n = 0; n < 25; n++) (await it.window(true), await it.window(false), await advance(60_000))
    else {
      await it.window(true)
      await it.window(false)
      await advance(30_000)
    }
    assert.deepEqual([it.glance().wild, told(it, 'Wild ')], [null, []])
    t.mock.restoreAll()
  }
})

test('one held back while a window is open does not follow the party to another region', async t => {
  const { all, until, advance } = await shared(t, strong())
  const [it] = all as any
  await it.window(true)
  const own = Math.random
  // The rare one.
  Math.random = () => 0
  it.wild('')
  await advance(3000)
  Math.random = own
  const sailed = it.act({ do: 'sail', to: 'johto' })
  await advance(3000)
  assert.equal((await sailed).isDone, true)
  await it.window(false)
  await until(() => it.glance().wild?.isOut, 'one comes')
  assert.deepEqual(told(it, 'Shiny!'), [])
})

test('the party sails as the ball holds one already kept: it is not said to have run off', async t => {
  const { all, comes, throws, until, advance, saved } = await shared(t, strong())
  const [it] = all as any
  await comes(it)
  news(it)
  await throws(it)
  for (let n = 0; n < 200 && saved().party.length < 3; n++) await advance(20)
  assert.equal(saved().party.length, 3, 'kept')
  assert.ok(it.glance().wild, 'the ball has not shut')
  void it.act({ do: 'sail', to: 'johto' })
  await until(() => !it.glance().wild, 'it is caught')
  assert.deepEqual([told(it, 'ran off'), told(it, 'Gotcha!').length], [[], 1])
})
