// Is what the windows and the typed lists say true? The game's own rules are written here once more and read the raw
// save: nothing the mod works out is asked of the mod. The saves are made of the edges of those rules. docs/PLAY.md
// tells players the short of them.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

import { BALLS, ballsNow } from '../../src/game/catch'
import { FRIENDSHIP_MS } from '../../src/game/evolution'
import { befriend, WORK_MS } from '../../src/game/friendship'
import { itemById, MAX_BAG } from '../../src/game/items'
import type { Save } from '../../src/game/save'
import {
  addTogether,
  formatBag,
  formatBox,
  formatParty,
  MAX_BOX,
  MAX_LEVEL,
  STARTING_MONEY,
  xpForLevel,
} from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { SEEN_SHARE, TICKET_PRICE, TRAVEL_REGIONS } from '../../src/game/travel-regions'
import { boxed, deskFor, inParty, saveOf } from '../desk-sample'
import { drawn } from './stand-in'

const { party } = await import('../../src/herdr/view-party')
const { box } = await import('../../src/herdr/view-box')
const { dex } = await import('../../src/herdr/view-dex')
const { mart } = await import('../../src/herdr/view-mart')
const { region } = await import('../../src/herdr/view-region')
const VIEWS = { party, box, dex, mart, region }

// ── The saves ──

const HOUR = 3_600_000
const NAMES = Object.keys(SPECIES)
const LAST = [151, 251, 386, 493, 649, 721, 809, 905]
const KINDS = ['eevee', 'pikachu', 'riolu', 'vulpix', 'snorunt', 'nidoran-f', 'mr-mime', 'magikarp', 'kadabra', 'mew']
const TIMES = [0, 59_000, 59 * 60_000, 10 * HOUR - 1, 10 * HOUR, 24 * HOUR - 1, 24 * HOUR, 800 * 24 * HOUR]
const MONEY = [0, 1, 2999, 3000, 4799, 4800, 149_999, 150_000, 999_999, 1_999_999_999]

/** The same numbers in every run, one after the other for `seed`. */
const dice = (seed: number) => () => ((seed = (seed * 48_271) % 2_147_483_647) - 1) / 2_147_483_646
function edges(seed: number) {
  const roll = dice(seed * 7919)
  for (let n = 0; n < 5; n++) roll()
  const pick = <T>(of: readonly T[]) => of[Math.floor(roll() * of.length)]!
  const one = (id: string, make: typeof boxed, species = pick(KINDS)) => {
    const forms = Object.keys(SPECIES[species]!.forms)
    const at = pick([1, 2, 15, 16, 36, 99, 100])
    return make(id, species, at, {
      form: forms.length && roll() < 0.3 ? pick(forms) : 'regular',
      xp: Math.max(0, 4 * (at - 1) ** 2 + pick([-1, 0, 1])),
      togetherMs: pick(TIMES),
      isShiny: roll() < 0.3,
      ...(roll() < 0.3 ? { nickname: pick(['Volt', 'Eevee', 'Mochi']) } : {}),
      ...(roll() < 0.4 ? { heldItem: pick(['everstone', 'lucky-egg', 'soothe-bell', 'future-orb']) } : {}),
    })
  }
  const twin = pick(KINDS)
  const three = [0, 1, 2].slice(0, pick([1, 2, 3, 3])).map(i => one(`p${i}`, inParty, i ? twin : undefined))
  const others = Array.from({ length: pick([0, 1, 9]) }, (_, i) => one(`b${i}`, boxed, i % 2 ? twin : undefined))
  const met = NAMES.slice(0, pick([0, 90, 91, 151, 251]))
  return saveOf({
    party: three,
    box: others,
    bag: { 'rare-candy': pick([0, 1, 998, 999]), 'fire-stone': pick([0, 1]), 'soothe-bell': 1, 'future-orb': 2 },
    sighted: met,
    released: met.slice(0, pick([0, 1, 150, 151])),
    tickets: met.length > 151 ? ['johto'] : [],
    money: pick(MONEY),
  })
}

// ── The rules ──

type One = Save['party'][number]
const level = ({ xp }: One) => {
  let at = 1
  while (at < 100 && 4 * at ** 2 <= xp) at++
  return at
}
const toNext = (m: One) => (level(m) === 100 ? 'max level' : `${4 * level(m) ** 2 - m.xp} xp to Lv ${level(m) + 1}`)
const ODD: Record<string, string> = { 'nidoran-f': 'Nidoran♀', 'mr-mime': 'Mr. Mime', starter: 'Partner' }
const kind = ({ species, form }: One) => {
  const words = (text: string) => text.replace(/^.|-./g, c => c.replace('-', ' ').toUpperCase())
  return (ODD[species] ?? words(species)) + (form === 'regular' ? '' : ` (${ODD[form] ?? words(form)})`)
}
const name = (m: One) => m.nickname ?? kind(m)
const types = ({ species, form }: One) =>
  (SPECIES[species]!.forms[form]?.types ?? SPECIES[species]!.types).map(t => t[0]!.toUpperCase() + t.slice(1))
const span = (ms: number) => {
  const minutes = Math.floor(ms / 60_000)
  const all = [
    [Math.floor(minutes / 525_600), 'y'],
    [Math.floor(minutes / 1440) % 365, 'd'],
    [Math.floor(minutes / 60) % 24, 'h'],
    [minutes % 60, 'm'],
  ].map(it => it.join(''))
  while (all.length > 1 && all[0]!.startsWith('0')) all.shift()
  while (all.length > 1 && all.at(-1)!.startsWith('0')) all.pop()
  return all.join(' ')
}
const ITEMS: Record<string, string> = {
  everstone: 'Everstone',
  'lucky-egg': 'Lucky Egg',
  'soothe-bell': 'Soothe Bell',
  'future-orb': 'Future Orb',
}
const yen = (n: number) => (n < 1e9 ? `₽${n.toLocaleString('en-US')}` : `₽${Math.floor(n / 1e8) / 10}B`)

// ── Held against them ──

type Draw = (tab: keyof typeof VIEWS, place: object) => string[]
/** On sixty saves. `draw`: what a window says; `says`: that it says these, one right after the other. */
const each = (check: (save: Save, says: (...texts: string[]) => void, draw: Draw) => void) => {
  for (let seed = 1; seed <= 60; seed++) {
    const save = edges(seed)
    let texts: string[] = []
    const draw: Draw = (tab, place) => {
      const view = VIEWS[tab] as any
      const desk = deskFor(save)
      const s = { ...view.start(desk), ...place }
      // No two presses may promise the same: whoever reads one has to know whom it is for.
      const labels = view.menu(s, desk).map((c: { label: string }) => c.label)
      assert.deepEqual(labels, [...new Set(labels)], `save ${seed}, ${tab} ${JSON.stringify(place)}`)
      return (texts = drawn(view, desk, s, [1180, 780]).texts)
    }
    const says = (...want: string[]) => {
      const at = texts.findIndex((_, i) => want.every((text, k) => texts[i + k] === text))
      assert.ok(at >= 0, `save ${seed} doesn't say ${want.join(' | ')} in\n${texts.join(' | ')}`)
    }
    check(save, says, draw)
  }
}

test('the Party tells of each its name, level, xp, friendship and time together, and what the one chosen holds', () =>
  each((save, says, draw) => {
    const texts = draw('party', { at: 'p0' })
    const { heldItem } = save.party[0]!
    assert.equal(texts.includes('Give item'), !heldItem)
    if (heldItem) assert.ok(texts.includes(ITEMS[heldItem]!), heldItem)
    for (const m of save.party) {
      const what = `${name(m) === kind(m) ? '' : `${kind(m)} · `}${types(m).join(', ')}`
      says(name(m), `Lv ${level(m)}`)
      // A long one is on two lines.
      assert.ok(texts.join(' ').includes(`${what} ${toNext(m)}`), `${what} ${toNext(m)} in ${texts.join(' ')}`)
      const friendship = Math.min(100, Math.floor(m.togetherMs! / (HOUR / 10)))
      says('Friendship', `${friendship}%`, 'Together', span(m.togetherMs!))
    }
    const lines = formatParty(save).split('\n').slice(1)
    for (const [i, m] of save.party.entries())
      assert.ok(lines[i]!.includes(name(m)) && lines[i]!.includes(`(${toNext(m)})`), lines[i])
  }))

test('the PC Box counts who is in it, and says of the one chosen who and where it is', () =>
  each((save, says, draw) => {
    const all = save.box ?? []
    for (const m of all) {
      const texts = draw('box', { at: m.id })
      says(`${all.length}`, 'of 960')
      says(`Lv ${level(m)}`, 'Box')
      assert.ok(
        texts.includes(
          `${name(m) === kind(m) ? '' : `${kind(m)}, `}No. ${`${NAMES.indexOf(m.species) + 1}`.padStart(3, '0')}`,
        ),
      )
    }
    const lines = formatBox(save).split('\n').slice(1)
    for (const [i, m] of all.entries()) assert.match(lines[i]!, new RegExp(`#${i + 1} .*Lv ${level(m)} `))
  }))

test('the Pokédex and the map count the same, and the next ticket is on sale once 60% were seen', () =>
  each((save, says, draw) => {
    const met = (from: number, to: number) => NAMES.slice(from, to).filter(n => save.dex[n])
    const caught = (from: number, to: number) => met(from, to).filter(n => save.dex[n]!.caught)
    draw('dex', { at: '1', region: 'all' })
    const [all, known] = [met(0, 905).length, caught(0, 905).length]
    says(...['905', 'All', `${905 - all}`, 'Not seen', `${all - known}`, 'Seen, not caught', `${known}`, 'Caught'])
    const here = TRAVEL_REGIONS.findIndex(r => r.id === save.journey.current)
    const [from, to] = [LAST[here - 1] ?? 0, LAST[here]!]
    const texts = draw('region', { at: save.journey.current })
    says(`${met(from, to).length}`, 'Seen', `${caught(from, to).length}`, 'Caught', `${to - from}`, 'In all')
    const next = TRAVEL_REGIONS[here + 1]!.name
    const lack = Math.ceil((to - from) * 0.6) - met(from, to).length
    assert.equal(texts.includes(`${next}, on sale`), lack <= 0)
    draw('dex', { at: `${from + 1}`, region: save.journey.current })
    says(lack > 0 ? `${lack} more to see opens ${next}` : `The ${next} ticket is on sale`)
  }))

test('the Mart takes the price from the money, and says what is missing', () =>
  each((save, says, draw) => {
    const money = 3000 + save.earned! - (save.spent ?? 0)
    for (const [id, tab, price] of [
      ['rare-candy', 'Other', 4800],
      ['fire-stone', 'Stones', 3000],
    ] as const) {
      const owned = save.bag[id] ?? 0
      draw('mart', { at: id, tab, had: owned })
      // The money alone is written, and whose it is spoken.
      says(yen(money))
      says(`${owned}`, 'In your Bag')
      if (owned === 999) says("Your Bag can't hold another Rare Candy (999 already).")
      else says(money < price ? `You need ${yen(price - money)} more.` : `${yen(money - price)} left`)
      says(`Buy for ${yen(price)}`)
    }
    const bag = formatBag(save, 0)
    assert.match(bag, /Newer +Future Orb ×2/)
    for (const m of save.party)
      if (m.heldItem)
        assert.match(bag, new RegExp(`${name(m).replace(/[().]/g, '\\$&')} holds an? ${ITEMS[m.heldItem]}`))
  }))

// By heart, from the games; one who evolves by trade needs a Linking Cord here.
const PAGES: Record<string, string[]> = {
  bulbasaur: ['Bulbasaur', 'Ivysaur, at Lv 16', 'Venusaur, at Lv 32'],
  raichu: ['Pichu, in Johto', 'Pikachu, with friendship', 'Raichu, with a Thunder Stone'],
  ninetales: ['Vulpix', 'Ninetales, with a Fire Stone'],
  'nidoran-f': ['Nidoran♀', 'Nidorina, at Lv 16', 'Nidoqueen, with a Moon Stone'],
  kadabra: ['Abra', 'Kadabra, at Lv 16', 'Alakazam, with a Linking Cord'],
  magikarp: ['Magikarp', 'Gyarados, at Lv 20'],
  umbreon: ['Umbreon, with friendship at night'],
  lucario: ['Riolu', 'Lucario, with friendship by day'],
  snorunt: ['Snorunt', 'Glalie, at Lv 42', 'Froslass, in Sinnoh, with a Dawn Stone, female only'],
}
test('the Pokédex tells how each evolves', () => {
  const desk = deskFor(saveOf({ party: [inParty('a', 'mew', 5)], sighted: NAMES }))
  const pageOf = (species: string) =>
    drawn(dex, desk, { ...dex.start(desk), at: `${NAMES.indexOf(species) + 1}`, region: 'all' as const }, [1180, 780])
  for (const [species, want] of Object.entries(PAGES)) {
    const steps = [...pageOf(species).parts].filter(([id]) => id.startsWith('step-'))
    const said = steps.map(([, of]) => of.accessibility_label[0]).join(' | ')
    assert.ok(said.includes(want.join(' | ')), `${species}: ${said}`)
  }
  assert.ok(pageOf('tauros').texts.includes("Doesn't evolve"))
})

test('docs/PLAY.md tells the rules with the numbers of the game', () => {
  const guide = fs.readFileSync(new URL('../../docs/PLAY.md', import.meta.url), 'utf8')
  const n = (it: number) => it.toLocaleString('en-US')
  const cost = (id: string) => yen(itemById(id)!.price)
  for (const rule of [
    `level 10 takes ${n(xpForLevel(10))} XP in all, level 50 takes ${n(xpForLevel(50))}`,
    `level ${MAX_LEVEL}, the highest, ${n(xpForLevel(MAX_LEVEL))}.`,
    `is full, 100%, after ${FRIENDSHIP_MS / HOUR} hours together`,
    `Each commit or passing test run counts as ${WORK_MS / 60_000} minutes, and a Soothe Bell adds half.`,
    `costs ${yen(TICKET_PRICE)} and is on sale once you have seen ${SEEN_SHARE * 100}% of the region before it`,
    `start with ${yen(STARTING_MONEY)}. A Fire Stone costs ${cost('fire-stone')}, a Rare Candy ${cost('rare-candy')}.`,
    `holds ${MAX_BAG} of each item, the PC Box ${MAX_BOX} Pokémon`,
  ])
    assert.ok(guide.includes(rule), rule)
  // The table of the balls: the price, and how many times the free one's chance.
  const chances = (phase: 'day' | 'night', type: string, broke: number) =>
    ballsNow({}, '', { phase, wild: { name: '', types: [type], rate: SPECIES.squirtle!.rate, broke } }).rows.map(
      (r, _, [free]) => Math.round((10 * r.chance!) / free!.chance!) / 10,
    )
  const [plain, best] = [chances('day', 'fire', 1), chances('night', 'water', 3)]
  Object.keys(BALLS).forEach((id, i) => {
    const price = itemById(id) ? cost(id) : 'free'
    const chance = i ? `${id === 'timer-ball' ? `${plain[i]} to ` : ''}${best[i]} times` : 1
    const name = itemById(id)?.name ?? 'Poké Ball'
    assert.match(guide, new RegExp(`^\\| ${name} +\\| ${price} +\\|.*\\| ${chance} +\\|$`, 'm'), name)
  })
  const pair = [boxed('plain', 'eevee', 1), boxed('bell', 'eevee', 1, { heldItem: 'soothe-bell' })]
  const together = { at: 1, ms: {} }
  for (const { ...ms } of [
    befriend({ at: 0, xp: {}, money: 0 }, {}, pair, 100).friendship,
    addTogether(together, saveOf({ party: pair }), 101).ms,
  ])
    assert.deepEqual(ms, { plain: 100, bell: 150 })
})
