// Random walks through the Mart, the Party, the PC Box and the Pokédex: each step takes something one of the pages
// offers, in saves at the borders (999 of an item, one ₽ short, a full box, Lv 99 and 100), with any species and form.
// What the page says before is what happens; what is off is refused; no item, ₽ or Pokémon is made or lost.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Act, Desk } from '../../src/game/desk'
import { deskOf } from '../../src/game/desk-read'
import { changeOf } from '../../src/game/desk-do'
import { forSale, itemById, itemName, MAX_BAG } from '../../src/game/items'
import { displayName, level, loadSave, MAX_BOX, xpForLevel } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { TICKET_PRICE, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { boxed, saveOf } from '../desk-sample'
import './stand-in'
import { seeded } from './world'

const { mart, wareOf } = await import('../../src/herdr/view-mart')
const { party: partyView } = await import('../../src/herdr/view-party')
const { box: boxView, actionsOf } = await import('../../src/herdr/view-box')
const { dex: dexView } = await import('../../src/herdr/view-dex')

const KINDS = Object.entries(SPECIES).flatMap(([species, { forms }]) =>
  ['regular', ...Object.keys(forms)].map(form => ({ species, form })),
)
const GOODS = forSale()
const HOLD = [...GOODS.filter(i => i.kind === 'hold').map(i => i.id), 'everstone']
const PHASES = ['dawn', 'day', 'dusk', 'night'] as const
const HOURS = 10 * 3_600_000

type Offer = { by: string; label: string; act: Act; off?: string; says: string }
/** All that the pages offer now, with what they say of it. */
function offers(desk: Desk): Offer[] {
  const all: Offer[] = []
  const take = (by: string, view: any, s: any, says = '') => {
    for (const c of view.menu(s, desk)) {
      if ('act' in c) all.push({ by, label: c.label, act: c.act, off: c.off, says: `${says} ${c.says ?? ''}` })
      if (!('set' in c) || !c.set.ask) continue
      const q = view.question({ ...s, ...c.set }, desk)
      if (c.off) assert.equal(q, null, `${by} "${c.label}" is off (${c.off}) and asks all the same`)
      else {
        assert.ok(q, `${by} "${c.label}" asks nothing`)
        all.push({ by, label: c.label, act: q.act, says: q.text })
      }
    }
  }
  for (const { id } of desk.shelf()) {
    const s = mart.arrive(mart.start(desk), { to: 'mart', at: id }, desk)
    for (const count of [1, 5, 10_000]) {
      const at = { ...s, count, had: desk.shelf().find(i => i.id === id)!.owned }
      take('mart', mart, at, wareOf(at, desk)!.why)
    }
  }
  const mons = [...desk.party, ...desk.box.slice(0, 3), ...desk.box.slice(-2)]
  for (const m of mons) {
    const s = { ...(boxView.start(desk) as any), at: m.id }
    take('box', boxView, s)
    if (m.place === 'party') take('party', partyView, s)
    const a = actionsOf(s, desk)
    // What to give is only asked of one that holds nothing.
    for (const c of [...(m.held ? [] : a.gifts), a.item, a.still, a.toBox, a.lead, a.candy?.choice])
      if (c && 'act' in c)
        all.push({ by: 'box', label: c.label, act: c.act, off: c.off, says: c.act.do === 'candy' ? a.candy!.text : '' })
    if (m.number) take('dex', dexView, { ...(dexView.start(desk) as any), at: `${m.number}` })
  }
  return all
}

const itemsIn = (s: Save) => {
  const all: Record<string, number> = { ...s.bag }
  for (const { heldItem: it } of [...s.party, ...(s.box ?? [])])
    if (it && it !== 'everstone') all[it] = (all[it] ?? 0) + 1
  return all
}
const moneyIn = (s: Save) => 3000 + (s.earned ?? 0) - (s.spent ?? 0)
const mons = (s: Save) => [...s.party, ...(s.box ?? [])]
const apart = (a: Record<string, number>, b: Record<string, number>) =>
  Object.fromEntries(
    [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(id => {
      const n = (b[id] ?? 0) - (a[id] ?? 0)
      return n ? [[id, n]] : []
    }),
  )

function start(random: () => number, at: { n: number }): Save {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
  const one = (id: string): Member => {
    // One after the other, so that every kind has its turn.
    const { species, form } = KINDS[at.n++ % KINDS.length]!
    const gender = pick(['female', 'male', null, undefined] as const)
    return boxed(id, species, 1, {
      form,
      isShiny: random() < 0.2,
      xp: xpForLevel(pick([1, 15, 19, 24, 35, 49, 98, 99, 100])) + pick([0, 0, 3]),
      togetherMs: pick([0, HOURS - 1, HOURS]),
      ...(gender === undefined ? {} : { gender }),
      ...(random() < 0.4 ? { heldItem: pick(HOLD) } : {}),
      ...(random() < 0.2 ? { nickname: `Nick${id.toUpperCase()}` } : {}),
    })
  }
  const boxes = random() < 0.05 ? MAX_BOX - pick([0, 1]) : pick([0, 1, 5])
  const save = saveOf({
    money: pick([0, 299, 300, 2999, 3000, 4799, 4800, 24_000, 149_999, 150_000, 999_999, 1_000_001, 4_995_000, 2e9]),
    party: Array.from({ length: pick([1, 2, 3, 3]) }, (_, i) => one(`p${i}`)),
    box: Array.from({ length: boxes }, (_, i) => one(`b${i}`)),
    bag: Object.fromEntries(
      GOODS.flatMap(i => {
        const n = pick([0, 0, 1, 2, 998, 999])
        return n ? [[i.id, n]] : []
      }),
    ),
    ...(random() < 0.3 ? { evolution: 'auto' as const } : {}),
    ...(random() < 0.1 ? { isOff: true } : {}),
    ...(random() < 0.4 ? { region: pick(['alola', 'galar', 'hisui'] as const) } : {}),
  })
  if (!save.box?.length) delete save.box
  return save
}

const [from = 1, to = from] = (process.env.SEEDS ?? '1-30').split('-').map(Number)
test('whatever the pages offer is what happens, and nothing is made or lost', { timeout: 600_000 }, () => {
  const at = { n: (from - 1) * 57 }
  const done: Record<string, number> = {}
  const wrong = new Map<string, string>()
  for (let seed = from; seed <= to; seed++) {
    const random = seeded(seed * 7919)
    const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
    let save = start(random, at)
    let undo: { act: Act; to: Save } | undefined
    for (let step = 0; step < 12; step++) {
      const now = { landscape: 'lake', phase: pick(PHASES) } as const
      const isFullMoon = random() < 0.2
      const standingOf = (s: Save) => ({ save: s, cash: 0, now, isFullMoon })
      const make = (act: Act, s = save) => changeOf(act as any, { standingOf, now: 5 })(s, {})
      const desk = deskOf(standingOf(save))
      const all = offers(desk)
      const told = (o: Offer, why: string) => {
        const key = `${o.act.do}: ${why.replace(/\d+/g, 'N').slice(0, 40)}`
        if (!wrong.has(key))
          wrong.set(key, `seed ${seed} step ${step} ${o.by} "${o.label}" ${JSON.stringify(o.act)}: ${why}`)
      }
      // Each is tried on the save as it stands, and one of them taken.
      for (const o of all) {
        if (o.act.do === 'ball') continue
        const it = make(o.act)
        const say = (why: string) => told(o, `${why} · says "${o.says}" · answer "${it.text}"`)
        if (o.off) {
          if (!it.isError) say(`off because "${o.off}", and is done all the same`)
          continue
        }
        if (it.isError) {
          say('offered and refused')
          continue
        }
        done[o.act.do] = (done[o.act.do] ?? 0) + 1
        const next = it.save
        const read = loadSave(JSON.parse(JSON.stringify(next)))
        try {
          const strip = (s: Save) => mons(s).map(({ togetherMs: _, next: __, ...m }) => m)
          assert.deepEqual(strip(read), strip(JSON.parse(JSON.stringify(next))))
          assert.deepEqual(read.bag, next.bag)
        } catch (err) {
          say(`reads as another: ${err}`)
        }
        const items = apart(itemsIn(save), itemsIn(next))
        const paid = moneyIn(save) - moneyIn(next)
        const [was, are] = [mons(save).length, mons(next).length]
        for (const n of Object.values(next.bag ?? {})) if (n < 1 || n > MAX_BAG) say(`${n} in the Bag`)
        if (moneyIn(next) < 0) say('₽ below 0')
        const { act } = o
        const m = 'id' in act ? mons(save).find(p => p.id === act.id) : undefined
        const after = 'id' in act ? mons(next).find(p => p.id === act.id) : undefined
        const isOnly = (want: Record<string, number>) => {
          if (JSON.stringify(items) !== JSON.stringify(want)) say(`items ${JSON.stringify(items)}`)
        }
        if (act.do === 'buy') {
          const ticket = TRAVEL_REGIONS.some(r => `ticket-${r.id}` === act.id)
          isOnly(ticket ? {} : { [act.id]: act.qty })
          if (paid !== (ticket ? TICKET_PRICE : itemById(act.id)!.price * act.qty)) say(`paid ${paid}`)
          const left = desk.money - paid
          const says = left < 1e9 ? `₽${left.toLocaleString('en-US')} left` : ' left'
          if (!o.says.includes(says)) say(`${left} are left`)
        } else if (paid) say(`paid ${paid}`)
        if (act.do === 'candy') {
          isOnly({ 'rare-candy': -1 })
          const lv = level(m!.xp)
          if (level(after!.xp) !== lv + 1) say(`Lv ${level(after!.xp)}`)
          // The menu of a right click says it nowhere.
          const isTold = o.says.trim() !== ''
          if (isTold && !o.says.includes(`Becomes Lv ${lv + 1}`)) say('tells another level')
          const [before, then] = [save, next].map(s => {
            const ways = deskOf(standingOf(s)).detail(act.id)!.growth
            return ways ? ways.filter(g => !g.item && !g.off).map(g => g.into.name ?? '') : []
          })
          const isNew = !before!.length && then!.length > 0
          if (isTold && isNew !== /evolve/.test(o.says.replace(/^.*?Becomes/, '')))
            say(`ready then for ${then}, before ${before}`)
          for (const name of isTold && isNew ? then! : [])
            if (name && !o.says.includes(name)) say(`doesn't tell of ${name}`)
        }
        if (['give', 'take', 'swap', 'move', 'name'].includes(act.do)) isOnly({})
        if (act.do === 'give' && after!.heldItem !== act.item) say('does not hold it')
        if (act.do === 'take' && after!.heldItem) say('still holds it')
        if (act.do === 'release') {
          isOnly({})
          if (are !== was - 1 || after) say('is not gone')
          const held = m!.heldItem && m!.heldItem !== 'everstone' ? itemName(m!.heldItem) : ''
          if (/goes back to your Bag/.test(o.says) !== Boolean(held) || !o.says.includes(held)) say(`it held ${held}`)
        } else if (act.do === 'evolve') {
          const isByHeld = m!.heldItem !== undefined && !after!.heldItem
          isOnly(act.item ? { [act.item]: -1 } : isByHeld ? { [m!.heldItem!]: -1 } : {})
          const uses = act.item ? `one ${itemName(act.item)}` : isByHeld ? `its ${itemName(m!.heldItem!)}` : undefined
          if (uses ? !o.says.includes(`This uses ${uses}.`) : o.says.includes('This uses')) say(`it used ${uses}`)
          const became = displayName(after!.species, after!.form)
          const seen = Object.hasOwn(save.dex, after!.species)
          // Of many looks the game picks one, and the page tells of none.
          const isLook = after!.form !== 'regular' && act.into.form === 'regular'
          const promised = isLook ? displayName(after!.species, 'regular') : became
          if (seen && !o.says.includes(`It becomes ${promised}.`)) say(`it became ${became}`)
          if (!seen && o.says.includes(became)) say(`it tells of ${became}`)
          const same = (p: Member) => [p.id, p.xp, p.isShiny, p.nickname, p.gender, p.isCaught, act.item && p.heldItem]
          assert.deepEqual(same(after!), same(m!))
          const comes = mons(next).filter(p => !mons(save).some(o => o.id === p.id))
          const isShed = m!.species === 'nincada' && after!.species === 'ninjask'
          if (comes.length !== (isShed && (save.party.length < 3 || (save.box?.length ?? 0) < MAX_BOX) ? 1 : 0))
            say(`${comes.length} came along`)
          if (isShed && !comes.length && !/no more room/.test(it.text)) say('Shedinja is lost without a word')
        } else if (are !== was) say(`${was} Pokémon, then ${are}`)
        if (it.undo) {
          const back = make(it.undo, next)
          if (
            back.isError ||
            JSON.stringify([back.save.party, back.save.box, back.save.bag]) !==
              JSON.stringify([save.party, save.box, save.bag])
          )
            say(`undone it is another: ${back.text}`)
        }
        // A second press of the same: never twice, but for what can be done twice.
        const twice = make(act, next)
        if (!twice.isError && !['buy'].includes(act.do)) say(`done twice: ${twice.text}`)
      }
      const open = all.filter(o => !o.off && o.act.do !== 'ball')
      if (!open.length) break
      const kinds = [...new Set(open.map(o => o.act.do))]
      const kind = pick(kinds)
      const o = pick(open.filter(o => o.act.do === kind))
      if (undo && random() < 0.3) {
        const back = make(undo.act)
        if (!back.isError) save = back.save
        undo = undefined
      } else {
        const it = make(o.act)
        undo = it.undo && { act: it.undo, to: save }
        if (!it.isError) save = it.save
      }
    }
  }
  // As many Pokémon as there are kinds, and each thing done.
  assert.ok(process.env.SEEDS || (at.n >= KINDS.length && Object.keys(done).length === 8), JSON.stringify([at.n, done]))
  assert.deepEqual([...wrong.values()], [], `${wrong.size} wrong`)
})
