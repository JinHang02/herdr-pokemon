// The fight played at random, always the same games: whatever is pressed, and whatever the strip, the windows, the line
// and the other computer do meanwhile, its rules hold at every tick. A failure names its seed and its last steps.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { emptySave, SAVE_VERSION, xpForLevel } from '../../src/game/save'
import type { Member } from '../../src/game/save'
import { FORMAT } from '../../src/herdr/shared'
import { member } from '../game/world'
import { LEAD, seeded, world } from './far'

const SEEDS = process.env.SEEDS?.split(',').map(Number) ?? [1, 3, 5, 7, 9, 16, 18, 20, 25, 39, 42, 52, 181, 222]
const STEPS = Number(process.env.STEPS ?? 250)
const mon = (id: string, species: string, level: number, extra: Partial<Member> = {}) =>
  member(species, { id, gender: 'male', next: [], xp: xpForLevel(level), ...extra })
const PARTIES = [
  () => [mon('a', 'charizard', 60), mon('b', 'eevee', 20, { heldItem: 'lucky-egg' }), mon('c', 'pikachu', 30)],
  () => [mon('a', 'caterpie', 5), mon('b', 'eevee', 5), mon('c', 'charmander', 5)],
  () => [mon('a', 'caterpie', 5)],
  () => [mon('a', 'mewtwo', 90), mon('b', 'caterpie', 5, { heldItem: 'lucky-egg' })],
]
const CALLED = ['', 'caterpie', 'mewtwo', 'shiny caterpie', 'duskull', 'mr-mime']
// No chance and no number of what a hit takes.
const ODDS = /%|\bodds\b|probab|\d+ in \d+|\d+ (damage|health|HP)\b/i

// Which plays and balls there were at all: a game in which nothing happens breaks no rule.
const met = new Set<string>()

for (const seed of SEEDS)
  test(`the rules hold in a fight at random, seed ${seed}`, async t => {
    const random = seeded(seed)
    t.mock.method(Math, 'random', random)
    const w = world(random, new Date(2026, 11, 23, 12).getTime())
    t.mock.method(Date, 'now', w.now)
    const { cores, line, advance } = w
    const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
    // Every other game all are called by a command, and it is over before the clock brings one; else none is.
    const isCalled = seed % 2 === 1
    const save = {
      ...emptySave(),
      version: SAVE_VERSION,
      party: PARTIES[Math.floor(seed / 2) % PARTIES.length]!(),
      box: [mon('d', 'rattata', 8), mon('e', 'duskull', 40)],
      bag: { 'great-ball': 5, 'timer-ball': 5, 'net-ball': 3 },
      journey: {
        current: 'kanto',
        tickets: ['johto'],
        starters: { kanto: { species: 'charmander' }, johto: { species: 'chikorita' } },
      },
    }
    cores.put('a', { format: FORMAT, state: 'live', writers: {}, store: JSON.stringify({ save }) })
    const saved = () => JSON.parse(cores.get('a').value.store).save
    const log: string[] = []
    const holds = (is: unknown, what: string) => assert.ok(is, `seed ${seed}: ${what}\n${log.slice(-25).join('\n')}`)

    let it = await w.player('a')
    const other = seed % 3 === 0 ? await w.player('b') : null
    // The game would take what is thrown in a write for a line that is down: it is told at the next look.
    let wrong = ''
    const writes = (is: unknown, what: string) => void (is || (wrong ||= `${what}, after ${log.at(-1)}`))
    // XP comes only with a defeated one's own write: its level to each, half again with a Lucky Egg, and once by each.
    const everyone = (s: any): Member[] => [...s.party, ...(s.box ?? [])]
    let paid = 0
    const levels = new Set<number>()
    const known = new Set<string>()
    const { put } = cores
    cores.put = (id: string, value: any) => {
      const was = saved()
      put(id, value)
      const now = saved()
      writes(value.format === 1 && now.version === 3, 'the format of the save stays')
      const got = everyone(now).flatMap(m => {
        const before = everyone(was).find(o => o.id === m.id)
        // What agents earned is counted in after a day.
        const counted = Object.entries<Record<string, number>>(now.foldedXp ?? {})
          .map(([key, xp]) => (xp[m.id] ?? 0) - (was.foldedXp?.[key]?.[m.id] ?? 0))
          .reduce((sum, xp) => sum + xp, 0)
        const xp = before ? m.xp - before.xp - counted : 0
        return before && xp ? [{ xp, hasEgg: before.heldItem === 'lucky-egg' }] : []
      })
      const fresh = (now.acts ?? []).filter((a: string) => !known.has(a))
      for (const a of now.acts ?? []) known.add(a)
      if (!got.length) return
      paid++
      writes(!isCalled, 'one called by a command paid')
      const isOf = (level: number) => got.every(({ xp, hasEgg }) => xp === (hasEgg ? Math.floor(level * 1.5) : level))
      writes(
        got.length === was.party.length && [...levels].some(isOf),
        `XP to each of the party: ${JSON.stringify(got)}`,
      )
      writes(everyone(now).length === everyone(was).length, 'a catch paid')
      writes(fresh.length === 1, 'XP with an act of its own')
    }

    let [isOpen, isHidden, seen, toasts, hasAsked] = [false, false, 0, 0, false]
    let last = { sign: '', since: 0, x: NaN, xSince: 0, wild: false, ball: null as string | null, down: 0 }
    let full = 0
    const isFit = () => !it.glance().isOff && !isOpen && !isHidden && !cores.isDown && !line.drops

    async function look() {
      holds(!wrong, wrong)
      if (!isHidden) await it.draw()
      const now = w.now()
      const { wild, fight, plays, ball, stays } = it.glance() as any
      const scene = isHidden
        ? null
        : (await it.draw())?.props.children.find((c: any) => c.type === 'Raster')?.props.scene
      if (!wild) hasAsked = false
      else levels.add(wild.level)
      if (wild && !last.wild) seen++
      for (const { hp } of [...(fight?.party ?? []), ...(fight ? [{ hp: fight.wild }] : [])])
        holds(Number.isInteger(hp) && hp >= 0 && hp <= 100, `health ${hp}`)
      if (isHidden || isOpen) holds(!plays, `${plays} plays where nobody sees it`)

      const sign = `${plays} ${ball}`
      met.add(String(plays)).add(String(ball))
      if (sign !== last.sign || !isFit()) Object.assign(last, { sign, since: now })
      holds(sign === 'null null' || now - last.since < 15_000, `stuck: ${sign}`)

      const isAllDown = Boolean(fight?.party.length) && fight.party.every((p: any) => p.isDown)
      if (ball === 'fly' && !last.ball) holds(!isAllDown, 'a ball flies though all have fainted')
      if (!isAllDown || !wild || plays || ball || !isFit()) last.down = now
      holds(now - last.down < 1000, 'all have fainted and it stays')
      if (!plays)
        for (const { hp, isDown } of fight?.party ?? []) holds(isDown === (hp === 0), `down ${isDown} at ${hp}`)
      // A ball may still be in the air as it walks off.
      if (!wild && !plays && !ball) holds(!fight, 'a fight without a wild one')
      if (ball === 'drop') holds(stays > 0, 'a ball that hit keeps it there')

      // It walks on, and only looks about for a moment where nobody fights.
      if (!wild?.isOut || plays || ball || !isFit() || wild.x !== last.x)
        Object.assign(last, { x: wild?.x, xSince: now })
      holds(now - last.xSince < (fight ? 1000 : 3500), 'it stands still')

      const signs = it.fight()
      if (scene && signs) {
        const has = (who: number) => scene.layers.some((l: any) => l.who === who)
        if (signs.foe) holds(wild && has(1), `a sign over no wild one`)
        signs.party.forEach((p, i) => holds(!p.name || has(LEAD + i), `a sign at the feet of nobody: ${i} ${p.name}`))
        for (const { actor } of [signs.moves, signs.words].filter(s => s !== null))
          holds(has(LEAD + actor), `a row over nobody: ${actor}`)
        holds(
          !signs.moves || (wild && !fight.party[signs.moves.actor].isDown),
          'moves of one that has fainted, or against nobody',
        )
      }
      hasAsked ||= Boolean(signs?.moves?.rows.some(row => row.isAsking))
      if (plays === 'wild-faint' && (signs?.foe?.isShiny || wild?.name === 'Mewtwo')) holds(hasAsked, 'it never asked')
      const balls = it.sign()
      // The lower its health, the easier it is to catch: a third of its own chance while it has all.
      if (balls && !ball) {
        const { chance } = balls.rows[0]!
        const hp = fight?.wild ?? 100
        if (hp === 100) full = chance!
        else if (wild && full)
          holds(Math.abs(chance! - Math.min(1, full * (3 - hp / 50))) < 1e-9, `chance ${chance} at ${hp}`)
      }
      if (!wild) full = 0
      const texts = [
        ...it.toasts.slice(toasts),
        signs?.words?.text,
        signs?.hint,
        ...(balls?.rows.flatMap((r: any) => [r.on, r.off]) ?? []),
      ]
      toasts = it.toasts.length
      for (const text of texts) {
        holds(!ODDS.test(text ?? ''), `odds told: ${text}`)
        holds(!/undefined|\bNaN\b|\bnull\b|Cannot read/.test(text ?? ''), `no words for anybody: ${text}`)
      }
      Object.assign(last, { wild: Boolean(wild), ball })
    }
    const wait = async (ms: number) => {
      for (let n = 0; n < ms; n += 50) (await advance(50), await look())
    }

    const strip = {
      hide: async () => ((isHidden = true), await it.hide()),
      // Herdr draws it as it comes back, and only then does the game go on.
      show: async () => ((isHidden = false), await it.draw()),
      window: async () => await it.window((isOpen = !isOpen)),
      resize: () => it.resize(pick([12, 30, 60, 200, 200])),
    }
    const acts: [weight: number, name: string, () => unknown][] = [
      [
        30,
        'move',
        async () => {
          const rows = it.fight()?.moves?.rows
          if (rows) await it.press({ move: pick(rows).id })
          else await it.press({ moves: Math.floor(random() * 3) })
        },
      ],
      [6, 'moves', () => it.press({ moves: Math.floor(random() * 4) })],
      [2, 'more', () => it.press({ more: Math.floor(random() * 4) })],
      [2, 'shut', () => it.press({ shut: true })],
      [5, 'throw', () => isHidden || it.click(random)],
      [3, 'miss', () => isHidden || it.click(random, false)],
      [5, 'click one of mine', () => isHidden || it.click(random, true, LEAD + Math.floor(random() * 3))],
      [2, 'ball', () => it.use(pick(['great-ball', 'timer-ball', 'net-ball', 'poke-ball']))],
      [2, 'window', strip.window],
      [2, 'hide', strip.hide],
      [2, 'resize', strip.resize],
      [
        3,
        'swap',
        () => {
          const { party, box = [] } = saved()
          if (party.length && box.length)
            void (other && random() < 0.5 ? other : it).act({
              do: 'swap',
              out: pick<Member>(party).id,
              in: pick<Member>(box).id,
            })
        },
      ],
      [1, 'to the box', () => void it.act({ do: 'move', id: pick<Member>(saved().party)?.id, to: 'box' })],
      [1, 'to the party', () => void it.act({ do: 'move', id: pick<Member>(saved().box ?? [])?.id, to: 'party' })],
      [1, 'sail', () => void it.act({ do: 'sail', to: pick(['johto', 'kanto']) })],
      [1, 'call', () => it.wild(pick(CALLED))],
      [1, 'lead', () => void it.command('pokemon', pick(['1', '2', '3', 'eevee']))],
      [2, 'agent', () => it.agent('mood', { mood: pick(['turn-start', 'turn-end', 'blocked', 'turn-answer']) })],
      [1, 'tests pass', () => it.agent('earn', { xp: pick([5, 400]), isWork: true })],
      [1, 'off', () => void it.command('pokemon', 'off')],
      [2, 'refuse', () => void (cores.isDown = !cores.isDown)],
      [2, 'drop', () => void Object.assign(line, { drops: line.drops ? 0 : 0.4, cutMs: pick([0, 5000]) })],
      [1, 'again', () => it.again()],
      [
        1,
        'restart',
        async () => {
          it.close()
          it = await w.player('a', it.files)
          ;[isOpen, isHidden, toasts] = [false, false, 0]
          Object.assign(last, { sign: '', wild: false, ball: null, x: NaN })
        },
      ],
    ]
    const total = acts.reduce((sum, [n]) => sum + n, 0)
    const start = w.now()
    for (let n = 0; n < STEPS && !(isCalled && w.now() - start > 9 * 60_000); n++) {
      const { wild, plays } = it.glance()
      if (!wild && !plays && !isOpen && !isHidden) {
        if (isCalled) it.wild(pick(CALLED))
        // Every minute a press, or the party would doze off.
        else
          for (let s = 0; s < 1500 && !it.glance().wild; s++) {
            if (s % 60 === 0) await it.press({ shut: true })
            await advance(1000)
          }
        await wait(3000)
      }
      if (isHidden && random() < 0.4) await strip.show()
      else if (isOpen && random() < 0.4) await strip.window()
      else if (it.glance().isOff) void it.command('pokemon', 'on')
      else if (random() < 0.1) (Object.assign(line, { drops: 0 }), (cores.isDown = false))
      let roll = random() * total
      const [, name, act] = acts.find(([weight]) => (roll -= weight) < 0)!
      const g = it.glance() as any
      log.push(
        `${n} ${name} | ${g.wild?.name} ${g.plays} ${g.ball} ${JSON.stringify(g.fight)} ${isOpen ? 'open' : ''}${isHidden ? 'hidden' : ''} ${cores.isDown || line.drops ? 'line' : ''}`,
      )
      await act()
      await wait(pick([0, 50, 100, 400, 800, 2000]))
    }

    // Left alone, all of it ends, and the visit with it.
    log.push('left alone')
    cores.isDown = false
    Object.assign(line, { drops: 0, cutMs: 0, cut: {} })
    it.agent('mood', { mood: 'turn-end' })
    if (isOpen) await strip.window()
    await strip.show()
    void it.command('pokemon', 'on')
    await advance(1000)
    // Nobody looked in that second: a blow played in it is no standing still.
    Object.assign(last, { since: w.now(), xSince: w.now(), down: w.now() })
    it.resize(200)
    await it.draw()
    for (let n = 0; n < 200 && (it.glance().wild || it.glance().plays || it.glance().ball); n++) await wait(1000)
    const { wild, plays, ball, fight } = it.glance()
    holds(
      !wild && !plays && !ball && !fight && !it.fight(),
      `at the end: ${JSON.stringify({ wild, plays, ball, fight })}`,
    )
    holds(paid <= seen, `paid ${paid} times by ${seen}`)
    t.diagnostic(`${seen} came, ${paid} paid, ${Math.round((w.now() - start) / 60_000)} minutes`)
  })

test('and all that a fight has was in those games', () => {
  const all = ['hit', 'faint', 'wild-faint', 'escape', 'get-up', 'xp', 'fly', 'miss', 'wobble', 'caught', 'burst']
  assert.deepEqual(
    all.filter(what => !met.has(what)),
    [],
  )
})
