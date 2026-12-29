// The pages and the typed commands at once, over one save: whatever crosses whatever, a wild one out, an evolution on
// the screen, a page opened or shut, everything paid for is there or was used, and used once.
import { expect, test } from 'claude-code/testing'

import { ITEMS } from '../../src/game/items'
import { balanceOf, callOf, emptySave, level, xpForLevel } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import { CHAIN_OF, CHAINS, GENDER_RATES, LIST } from './fixtures/evolutions'
import { evolutionPaths } from './paths'
import { begin, cmd, member, mountBand } from './world'

const PRICE = new Map(ITEMS.map(i => [i.id, i.price]))
const paths = evolutionPaths()
const isSame = (a: (typeof paths)[number], b: (typeof paths)[number]) =>
  a.from === b.from && a.fromForm === b.fromForm && a.to === b.to
// By an item from the Bag, where nothing else leads to the same species.
const BY_ITEM = paths.filter(p => p.kind === 'item' && !paths.some(q => isSame(p, q) && q.kind !== 'item'))
// What an evolution used up, by what it went from and to.
const USED = new Map(
  BY_ITEM.map(p => [`${p.from}|${p.fromForm}>${p.to}`, p.stage.way.kind === 'item' ? p.stage.way.item : '']),
)
const KINDS = [...new Map(BY_ITEM.map(p => [`${p.from}|${p.fromForm}|${p.gender ?? ''}`, p])).values()]
const chains = Object.fromEntries(LIST.map(s => [s.name, CHAINS[CHAIN_OF[s.name] ?? -1]]).filter(([, c]) => c))
// More of them: SEEDS=1-150, no more at once, for each keeps its own copy of the game in memory.
const [first, last] = (process.env.SEEDS ?? '1-15').split('-').map(Number) as [number, number]

for (let seed = first; seed <= last; seed++)
  test(`goods add up while everything happens at once: ${seed}`, { timeoutMs: 120_000 }, async ($: any, on: any) => {
    let state = seed * 7919
    const random = () => (state = (state * 48271) % 2147483647) / 2147483647
    const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!
    const HELD = ['lucky-egg', 'soothe-bell', 'everstone']
    const mons = Array.from({ length: 9 }, (_, i): Member => {
      const p = KINDS[(seed * 9 + i) % KINDS.length]!
      return member(p.from, {
        id: `m${i}`,
        form: p.fromForm,
        gender: p.gender ?? (GENDER_RATES[p.from] === -1 ? null : 'male'),
        xp: xpForLevel(pick([5, 50, 98, 100])),
        ...(random() < 0.4 ? { heldItem: pick(HELD) } : {}),
      })
    })
    const items = [
      ...new Set(
        BY_ITEM.filter(p => mons.some(m => m.species === p.from)).map(p =>
          USED.get(`${p.from}|${p.fromForm}>${p.to}`)!,
        ),
      ),
    ]
    const saved: Save = {
      ...emptySave(),
      evolution: seed % 2 ? 'auto' : 'manual',
      earned: 60_000,
      party: mons.slice(0, 3),
      box: mons.slice(3),
      bag: { 'rare-candy': 3, 'soothe-bell': 1, ...Object.fromEntries(items.map(i => [i, 2])) },
    }
    const everyone = (s: Save) => [...s.party, ...(s.box ?? [])]
    let isBegun = false
    const seen = new Map<string, Member>()
    // As each stood in the last save it was in.
    const look = () => everyone(w.saveNow()).forEach(m => seen.set(m.id, m))
    const w = await begin($, on, saved, undefined, undefined, {
      beforeSet: () => void (isBegun && look()),
      isOnline: true,
      list: JSON.stringify(LIST),
      chains,
      genderRates: GENDER_RATES,
    })
    const band = await mountBand($, 30, 140)
    // An old save's are lifted to a level that fits their kind first.
    const begun = everyone(w.saveNow())
    const start = new Map(begun.map(m => [m.id, m]))
    // What it took to make `m` of what it was, by its level and by each species on the way (Porygon has two).
    const evolved = ({ species, form }: Member, to: string): number | null => {
      if (species === to) return 0
      for (const p of paths) {
        if (p.from !== species || p.fromForm !== form) continue
        const rest = evolved({ species: p.to, form: p.toForm } as Member, to)
        if (rest !== null) return rest + (PRICE.get(USED.get(`${species}|${form}>${p.to}`) ?? '') ?? 0)
      }
      return null
    }
    const spentOn = (m: Member) => {
      const was = start.get(m.id)!
      const by = evolved(was, m.species)
      if (by === null) throw new Error(`${was.species} became ${m.species}`)
      return by + (level(m.xp) - level(was.xp)) * PRICE.get('rare-candy')!
    }
    const gone = new Map<string, number>()
    isBegun = true
    look()
    const worth = (s: Save) =>
      balanceOf(s, 0) +
      Object.entries(s.bag ?? {}).reduce((sum, [id, n]) => sum + PRICE.get(id)! * n, 0) +
      everyone(s).reduce((sum, m) => sum + (m.heldItem ? PRICE.get(m.heldItem)! : 0) + spentOn(m), 0) +
      [...gone.values()].reduce((sum, n) => sum + n, 0)
    const whole = worth(w.saveNow())
    const log: string[] = []
    const act = (released: Set<string>): Promise<unknown> | null => {
      const s = w.saveNow()
      const m = pick(everyone(s))
      const inParty = s.party.some(p => p.id === m.id)
      const goods = [...items, 'rare-candy', 'lucky-egg', 'everstone', 'soothe-bell']
      const item = pick(goods)
      const run = (args: string) => (log.push(args), cmd($, 'pokemon', args))
      const press = (a: any) => {
        log.push(JSON.stringify(a))
        return $.desk.do({ act: a }).then((said: any) => {
          log.push(`= ${said.isDone} ${said.text}`)
          if (said.undo && random() < 0.4) return press(said.undo)
        })
      }
      const roll = Math.floor(random() * 20)
      if (roll < 3) return run(`give ${item} id ${m.id}`)
      if (roll === 3) return run(`take id ${m.id}`)
      if (roll === 4) return run(`${inParty ? 'deposit' : 'withdraw'} id ${m.id}`)
      if (roll === 5) return run(`evolve id ${m.id}`)
      if (roll === 6) return run(`buy ${item} ${pick([1, 2, 5, -1, 0, 1.5, 999, 1000])}`)
      if (roll === 7) return cmd($, 'pokemon-play', 'wild')
      if (roll === 8) return $.desk.open({ isOpen: random() < 0.5 })
      if (roll === 9) return press({ do: 'take', id: m.id })
      if (roll === 10) return press({ do: 'give', id: m.id, item: pick(['lucky-egg', 'everstone', 'soothe-bell']) })
      if (roll === 11) return press({ do: 'move', id: m.id, to: inParty ? 'box' : 'party' })
      if (roll === 12 && s.box?.length) return press({ do: 'swap', out: pick(s.party).id, in: pick(s.box).id })
      if (roll === 13) return press({ do: 'buy', id: item, qty: pick([1, 2, 5, 0, -1, 1.5, 999]) })
      if (roll === 14 && released.size === 0 && everyone(s).length > 6) {
        released.add(m.id)
        const place = inParty ? 'party' : 'box'
        return press({ do: 'release', id: m.id, as: `${m.species}|${m.form}`, name: callOf(m), place })
      }
      if (roll === 15 && !released.size) return press({ do: 'candy', id: m.id, level: level(m.xp) + 1 })
      const ways = BY_ITEM.filter(p => p.from === m.species && p.fromForm === m.form)
      if (!ways.length) return null
      return $.desk.look({}).then((desk: any) => {
        const grow = desk.detail(m.id)?.growth?.filter((g: any) => g.item && g.item.count)
        if (!grow?.length) return
        const g = pick<any>(grow)
        const { number, form } = g.into
        return press({ do: 'evolve', id: m.id, into: { number, form }, item: g.item.id, as: `${m.species}|${m.form}` })
      })
    }
    for (let round = 0; round < 25; round++) {
      log.push(`-- ${round}`)
      const released = new Set<string>()
      const under = Array.from({ length: 1 + Math.floor(random() * 3) }, () => act(released)).filter(Boolean)
      let isDone = false
      const all = Promise.all(under).finally(() => (isDone = true))
      for (let i = 0; i < 400 && !isDone; i++) await w.clock.advance(100)
      expect(isDone).toBe(true)
      await all
      if (random() < 0.5) await w.clock.advance(pick([300, 3000, 9000]))
      if (random() < 0.3) await band.redraw()
      const s = w.saveNow()
      const ids = everyone(s).map(m => m.id)
      for (const [id, m] of seen) if (!ids.includes(id) && !gone.has(id)) gone.set(id, start.has(id) ? spentOn(m) : 0)
      for (const m of everyone(s)) if (!start.has(m.id)) start.set(m.id, m)
      look()
      const where = `seed ${seed}, round ${round}: ${worth(s) - whole}\n${log.slice(-16).join('\n')}\n${w.toasts.slice(-3)}`
      if (worth(s) !== whole) throw new Error(where)
      if (new Set(ids).size !== ids.length || !s.party.length) throw new Error(`twice or none: ${where}`)
      if (Object.values(s.bag ?? {}).some(n => !Number.isInteger(n) || n < 1 || n > 999))
        throw new Error(`bag: ${where}`)
    }
  })
