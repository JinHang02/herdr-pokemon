// The rules, for every species and every form of the game's data: each loop names those it is false for.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { test as play } from 'claude-code/testing'

import type { Move } from '../../src/game/bout'
import { BALLS, ballsNow, catchChance } from '../../src/game/catch'
import { deskOf, familyOf } from '../../src/game/desk-read'
import type { EvoStep } from '../../src/game/desk'
import { isWildForm, typesOf, weightOf } from '../../src/game/encounter'
import { dueStages, evolvedForm, FRIENDSHIP_MS, genderOf, genderRateOf } from '../../src/game/evolution'
import type { DueContext, Gender } from '../../src/game/evolution'
import { stagesOf } from '../../src/game/evolutions'
import { FULL, hitBack, hitOf, isDear, movesAgainst, movesOf, rateAt } from '../../src/game/fight'
import { formatFind } from '../../src/game/find'
import { isForSale, itemById } from '../../src/game/items'
import { levelsOf, lifted, startLevel } from '../../src/game/levels'
import { readName, slug, spell } from '../../src/game/lookup'
import { findMembers } from '../../src/game/members'
import { displayName, emptySave, formName, level, speciesName, xpForLevel } from '../../src/game/save'
import type { Member } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { regionOf } from '../../src/game/travel-regions'
import { saveOf } from '../desk-sample'
import { CHAIN_OF, CHAINS, GENDER_RATES } from './fixtures/evolutions'
import { begin, cmd, KIT, member } from './world'

type Kind = { species: string; form: string }
const NAMES = Object.keys(SPECIES)
const LIST = NAMES.map(name => ({ name, forms: ['regular', ...Object.keys(SPECIES[name]!.forms)] }))
const KINDS: Kind[] = LIST.flatMap(({ name, forms }) => forms.map(form => ({ species: name, form })))
const GENDERS: Gender[] = ['female', 'male', null]
const nameOf = ({ species, form }: Kind) => `${species}:${form}`
const ratioOf = ({ species, form }: Kind) => genderRateOf(form, (GENDER_RATES as Record<string, number>)[species])
const canBe = (kind: Kind, gender: Gender) => genderOf(ratioOf(kind), gender ?? undefined, () => 0.5) === gender
const none = (wrong: Iterable<string>) => assert.deepEqual([...new Set(wrong)].slice(0, 40), [])

// PokéAPI's type_efficacy.csv: a line for the type that attacks, a sign for each it hits, `h` for half.
const TYPES =
  'normal fighting flying poison ground rock bug ghost steel fire water grass electric psychic ice dragon dark fairy'
const CHART = `11111h10h111111111 21hh12h021111h212h 12111h21h112h11111 111hhh1h0112111112 110212h1221h211111
  1h21h121h211112111 1hhh111hhh1212112h 0111111211111211h1 11111211hhh1h12112 11111h212hh2112h11 1111221112hh111h11
  11hh22h1hh2h111h11 11210111112hh11h11 12121111h1111h1101 11212111hhh211h211 11111111h111111210 1h11111211111211hh
  121h1111hh11111221`
const rows = CHART.split(/\s+/)
const timesOf = (type: string, target: string) => {
  const sign = rows[TYPES.split(' ').indexOf(type)]?.[TYPES.split(' ').indexOf(target)]
  return sign === 'h' ? 0.5 : Number(sign ?? 1)
}

test('there are 905 species and 424 forms, each of one or two types there are', () => {
  assert.deepEqual([NAMES.length, KINDS.length - NAMES.length], [905, 424])
  const known = [...TYPES.split(' '), 'unknown']
  none(
    KINDS.filter(k => {
      const types = typesOf(k.species, k.form)
      return !types.length || types.length > 2 || types.some(t => !known.includes(t))
    }).map(nameOf),
  )
})

test('every move of every kind does to every pair of types what the games say, at every level', () => {
  // One of each pair of types is enough of a target: nothing else of it counts but its level.
  const targets = new Map(KINDS.map(k => [typesOf(k.species, k.form).toSorted().join('/'), k]))
  assert.ok(targets.size > 150)
  const levels = [1, 2, 50, 99, 100]
  const wrong: string[] = []
  for (const kind of KINDS)
    for (const move of movesOf(kind)) {
      if (!move.name || !(move.power > 0)) wrong.push(`${nameOf(kind)}: ${move.id}`)
      const isOwn = move.type !== null && typesOf(kind.species, kind.form).includes(move.type)
      for (const [types, target] of targets) {
        const wanted = types
          .split('/')
          .reduce(
            (n, t) =>
              n * (move.type === null ? 1 : move.id === 'freeze-dry' && t === 'water' ? 2 : timesOf(move.type, t)),
            1,
          )
        for (const isBack of [false, true]) {
          let before = 0
          for (const lv of levels) {
            const { times, takes } = hitOf(move, { ...kind, level: lv }, { ...target, level: 50 }, isBack)
            const isFair = wanted === 0 ? takes === 0 : Number.isInteger(takes) && takes >= Math.max(1, before)
            if (times !== wanted || !isFair) wrong.push(`${nameOf(kind)} ${move.id} on ${types}: ${times}, ${takes}`)
            before = takes
          }
          const even = hitOf(move, { ...kind, level: 50 }, { ...target, level: 50 }, isBack).takes
          const raw = move.power * 0.35 * (isBack ? 0.5 : 1) * (isOwn ? 1.5 : 1) * wanted
          if (even !== (wanted && Math.max(1, Math.round(raw)))) wrong.push(`${nameOf(kind)} ${move.id}: takes ${even}`)
          if (hitOf(move, { ...kind, level: 1 }, { ...target, level: 100 }, isBack).takes > even)
            wrong.push(`${nameOf(kind)} ${move.id}: a low one hits harder`)
        }
      }
    }
  none(wrong)
})

test("Arceus's Judgment and Silvally's Multi-Attack are of the type of its form, at 100, and the other move is not", () => {
  const forms = { arceus: 0, silvally: 0 }
  none(
    KINDS.flatMap(k => {
      if (k.species !== 'arceus' && k.species !== 'silvally') return []
      forms[k.species]++
      const [strong, light] = movesOf(k)
      const own = typesOf(k.species, k.form)[0]!
      const type = own === 'unknown' ? 'normal' : own
      const other =
        k.species === 'arceus' ? 'Struggle null 50' : own === 'poison' ? 'Tackle normal 40' : 'Poison Fang poison 50'
      const wanted = [`${k.species === 'arceus' ? 'Judgment' : 'Multi-Attack'} ${type} 100`, other]
      const has = [strong, light].map(m => `${m?.name} ${m?.type} ${m?.power}`)
      return `${has}` === `${wanted}` ? [] : [`${nameOf(k)}: ${has}`]
    }),
  )
  assert.deepEqual(forms, { arceus: 19, silvally: 18 })
})

test('every wild kind can be hurt and caught, and hits back', () => {
  const wrong: string[] = []
  for (const kind of KINDS) {
    const { rate, tier } = SPECIES[kind.species]!
    const foe = { ...kind, level: startLevel({ id: 'a', ...kind }) }
    // Somebody's move of each type hurts it, and Struggle always.
    if (!TYPES.split(' ').some(type => typesOf(kind.species, kind.form).every(t => timesOf(type, t) > 0)))
      wrong.push(`${nameOf(kind)}: nothing hurts it`)
    const chances = [FULL, 50, 1].map(hp => catchChance(rateAt(rate, hp)))
    if (!(chances[0]! > 0 && chances[1]! >= chances[0]! && chances[2]! >= chances[1]! && chances[2]! <= 1))
      wrong.push(`${nameOf(kind)}: ${chances}`)
    for (const at of KINDS.slice(0, 200)) {
      if (!(hitBack(foe, { ...at, level: 50 })?.takes > 0)) wrong.push(`${nameOf(kind)} back at ${nameOf(at)}`)
    }
    if (isDear(kind.species, false) !== (tier !== 'common') || !isDear(kind.species, true))
      wrong.push(`${nameOf(kind)}: asked about wrongly`)
  }
  none(wrong)
})

test('each ball does for every kind what its text says', () => {
  const wrong: string[] = []
  const bag = Object.fromEntries(Object.keys(BALLS).map(id => [id, 1]))
  for (const kind of KINDS)
    for (const phase of ['dawn', 'day', 'dusk', 'night'] as const)
      for (const broke of [0, 1, 2, 3, 9]) {
        const { rate } = SPECIES[kind.species]!
        const types = typesOf(kind.species, kind.form)
        const wild = { name: displayName(kind.species, kind.form), types, rate, broke }
        const wanted: Record<string, number> = {
          'poke-ball': 1,
          'great-ball': 1.5,
          'ultra-ball': 2,
          'net-ball': types.includes('bug') || types.includes('water') ? 3.5 : 1,
          'dusk-ball': phase === 'dusk' || phase === 'night' ? 3 : 1,
          'timer-ball': Math.min(4, 1 + broke),
        }
        for (const { id, chance, off } of ballsNow(bag, 'net-ball', { phase, wild }).rows)
          if (chance !== catchChance(rate * wanted[id]!) || Boolean(off) !== (id !== 'poke-ball' && wanted[id] === 1))
            wrong.push(`${nameOf(kind)} ${id}`)
      }
  none(wrong)
})

test('the level of every kind is one it can have, and the lift gives it to an old one, once', () => {
  const wrong: string[] = []
  for (const kind of KINDS) {
    const [low, high] = levelsOf(kind.species, kind.form)
    if (!(low >= 1 && low <= high && high <= 100)) wrong.push(`${nameOf(kind)}: ${low} to ${high}`)
    for (const s of stagesOf(kind.species, kind.form))
      if (s.way.kind === 'level' && high >= s.way.level) wrong.push(`${nameOf(kind)}: ${high} is past ${s.way.level}`)
    const old = member(kind.species, { form: kind.form, id: nameOf(kind), xp: 0 })
    const once = lifted({ ...emptySave(), party: [old] })
    if (level(once.party[0]!.xp) !== startLevel(old)) wrong.push(`${nameOf(kind)}: lifted to ${once.party[0]!.xp}`)
    if (lifted(once) !== once) wrong.push(`${nameOf(kind)}: lifted twice`)
  }
  for (let lv = 1; lv <= 100; lv++) if (level(xpForLevel(lv)) !== lv) wrong.push(`Lv ${lv}`)
  none(wrong)
})

// All a stage asks for, and no more.
const READY: DueContext = { level: 1, phase: 'day', togetherMs: 0, party: [], partyTypes: [] }

test('every way to evolve can be gone here, at its level and not before, and not with an Everstone', () => {
  const wrong: string[] = []
  let ways = 0
  for (const kind of KINDS)
    for (const gender of GENDERS.filter(g => canBe(kind, g)))
      for (const stage of stagesOf(kind.species, kind.form, gender)) {
        const { way } = stage
        const tell = (what: string) => wrong.push(`${nameOf(kind)} ${gender} to ${stage.species}: ${what}`)
        ways++
        const time = 'time' in way ? way.time : undefined
        const at: DueContext = {
          ...READY,
          phase: time === 'full-moon' ? 'night' : (time ?? 'day'),
          isFullMoon: time === 'full-moon',
          ...(way.kind === 'level' ? { level: way.level, partyTypes: way.partyType ? [way.partyType] : [] } : {}),
          ...(way.kind === 'hold' ? { heldItem: way.item } : {}),
          ...(way.kind === 'friendship' ? { togetherMs: FRIENDSHIP_MS } : {}),
          ...(way.kind === 'party' ? { party: [way.species] } : {}),
        }
        const isDue = (c: DueContext) => dueStages([stage], c).length > 0
        if ((way.kind === 'item' || way.kind === 'hold') && !isForSale(itemById(way.item))) tell(`no ${way.item}`)
        if (way.kind === 'level' && (way.level < 2 || way.level > 99)) tell(`Lv ${way.level}`)
        if (way.kind === 'party' && !Object.hasOwn(SPECIES, way.species)) tell(`no ${way.species}`)
        const isByItself = way.kind !== 'item' && way.kind !== 'shed'
        if (isDue(at) !== isByItself) tell('not due')
        if (way.kind === 'level' && isDue({ ...at, level: way.level - 1 })) tell('a level early')
        if (way.kind === 'level' && !isDue({ ...at, level: way.level + 1 })) tell('not a level later')
        if (isDue({ ...at, heldItem: 'everstone' })) tell('in spite of an Everstone')
        const form = evolvedForm(stage, kind.form, Object.keys(SPECIES[stage.species]!.forms))
        // A region's form where a region is named, and only there.
        const region = /-(alola|galar|hisui)\b/.exec(stage.form ?? '')?.[1]
        if (region && !form.startsWith(region)) tell(`its ${form} form`)
        // Shedinja comes along as one of its own.
        if (way.kind !== 'shed' && !canBe({ species: stage.species, form }, gender)) tell(`no ${gender} one`)
      }
  assert.ok(ways > 1000, `${ways}`)
  none(wrong)
})

test('looks of one gender are never of the other', () => {
  const only: [Gender, RegExp][] = [
    ['female', /^pikachu:(belle|cosplay|libre|phd|pop-star|rock-star)$|^pichu:spiky-eared$/],
    ['male', /^pikachu:.*-cap$|^greninja:ash$/],
  ]
  const found = only.map(([gender, looks]) => {
    const kinds = KINDS.filter(k => looks.test(nameOf(k)))
    none(
      kinds.flatMap(k =>
        [0, 0.5, 0.99].flatMap(r => (genderOf(ratioOf(k), undefined, () => r) === gender ? [] : [nameOf(k)])),
      ),
    )
    return kinds.length
  })
  assert.deepEqual(found, [7, 9])
  // And no other form changes the ratio of its species.
  const changed = KINDS.filter(k => ratioOf(k) !== (GENDER_RATES as Record<string, number>)[k.species]).map(nameOf)
  assert.equal(changed.length, 16, String(changed))
})

play('a cap Pikachu is male in the game too, and a costumed one female', KIT, async ($, on) => {
  const party = [member('pikachu', { form: 'belle', id: 'a' }), member('pikachu', { form: 'hoenn-cap', id: 'b' })]
  const { random } = Math
  // By their species' ratio both are male.
  Math.random = () => 0.6
  try {
    const env = await begin($, on, { ...emptySave(), party }, undefined, undefined, {
      isOnline: true,
      list: JSON.stringify(LIST),
      chains: { pikachu: CHAINS[CHAIN_OF.pikachu!]! },
      genderRates: GENDER_RATES,
    })
    const ofParty = () => env.saveNow().party.map(m => m.gender)
    for (let i = 0; i < 50 && ofParty().includes(undefined); i++) await cmd($, 'pokemon', 'party')
    assert.deepEqual(ofParty(), ['female', 'male'])
  } finally {
    Math.random = random
  }
})

test('every wild kind has a place and an hour in its own region', () => {
  none(
    KINDS.filter(({ species, form }) => {
      const region = regionOf(species)?.id
      const weight = region && weightOf(species, form, { landscape: 'lake', phase: 'day', dex: {}, region })
      return isWildForm(species, form) ? !(weight! > 0) : weight !== 0
    }).map(nameOf),
  )
})

test('every kind is found by its name, however it is written, by each command that asks for one', () => {
  const adjectives: Record<string, string> = {
    alola: 'Alolan',
    galar: 'Galarian',
    hisui: 'Hisuian',
    gmax: 'Gigantamax',
  }
  const wrong: string[] = []
  for (const kind of KINDS) {
    const { species, form } = kind
    const name = displayName(species, form)
    const named = [name, name.toUpperCase(), name.replace("'", '’'), spell(kind), slug(name)]
    if (adjectives[form]) named.push(`${adjectives[form]} ${speciesName(species)}`)
    for (const text of [...named, slug(name).replaceAll('-', '')])
      for (const shiny of ['', 'shiny ']) {
        const read = readName(LIST, shiny + text)
        const pick = 'pick' in read ? read.pick : null
        if (pick?.species !== species || pick.form !== form || !('wantsShiny' in read && read.wantsShiny === !!shiny))
          wrong.push(`${shiny}${text}: ${JSON.stringify(read)}`)
      }
    const mine = member(species, { form, id: 'mine' })
    const other = member(species === 'mew' ? 'abra' : 'mew', { id: 'other' })
    for (const save of [
      { ...emptySave(), party: [mine, other] },
      { ...emptySave(), party: [other], box: [mine] },
    ])
      for (const text of named) {
        const found = findMembers(save, text, ['party', 'box'], 'evolve ', m => level(m.xp), LIST)
        if (!('spot' in found) || found.spot.member !== mine) wrong.push(`evolve ${text}`)
        if (!formatFind(save, text, m => level(m.xp)).startsWith('1 ')) wrong.push(`find ${text}`)
      }
  }
  none(wrong)
})

test('names that title case gets wrong are as in the games', () => {
  const wanted =
    `Nidoran♀|Nidoran♂|Farfetch'd|Mr. Mime|Ho-Oh|Mime Jr.|Porygon-Z|Porygon2|Flabébé|Type: Null|Jangmo-o|Hakamo-o
    |Kommo-o|Tapu Koko|Tapu Lele|Tapu Bulu|Tapu Fini|Sirfetch'd|Mr. Rime`.split(/\|\s*|\s*\|/)
  const names = NAMES.map(speciesName)
  none(wanted.filter(name => !names.includes(name)))
  // Any other is one word.
  none(names.filter(name => !/^[A-Z][a-z]+$/.test(name) && !wanted.includes(name)))
  assert.deepEqual(['phd', '10', 'question', 'pau', 'mega-x'].map(formName), ['Ph.D.', '10%', '?', "Pa'u", 'Mega X'])
})

test('the windows tell of every kind, at any level, gender and shiny, and name none that was not seen', () => {
  const wrong: string[] = []
  const NAMED = new Set(NAMES.map(speciesName))
  for (const kind of KINDS)
    for (const gender of GENDERS.filter(g => canBe(kind, g)))
      for (const lv of [1, 99, 100])
        for (const isShiny of [false, true]) {
          const mine: Member = { ...member(kind.species), ...kind, id: 'mine', gender, isShiny, xp: xpForLevel(lv) }
          const save = { ...saveOf({ party: [mine] }), dex: {} }
          const desk = deskOf({ save, cash: 0, now: { landscape: 'lake', phase: 'day' }, isFullMoon: false })
          const { name, level: shown, types, evolves, growth, candy, ...rest } = desk.detail('mine')!
          const told = JSON.stringify([evolves, growth, candy])
          if (name !== displayName(kind.species, kind.form) || shown !== lv || !types.length)
            wrong.push(`${nameOf(kind)}: ${name} Lv ${shown}`)
          if (rest.gender !== gender || rest.isShiny !== isShiny) wrong.push(`${nameOf(kind)}: ${rest.gender}`)
          if (/undefined|NaN/.test(told)) wrong.push(`${nameOf(kind)}: ${told}`)
          const canEvolve = stagesOf(kind.species, kind.form).length > 0
          if ((evolves === "doesn't evolve") === canEvolve) wrong.push(`${nameOf(kind)} ${gender}: ${evolves}`)
          for (const word of told.match(/[A-Z][\wé]+/g) ?? [])
            if (NAMED.has(word)) wrong.push(`${nameOf(kind)}: ${word}`)
        }
  none(wrong)
})

test('the Pokédex finds every species by name and number, and its family has it', () => {
  const wrong: string[] = []
  const dex = Object.fromEntries(NAMES.map(name => [name, { seen: 1, caught: 1, shiny: 0, first: 1 }]))
  const deskWith = (seen: typeof dex) =>
    deskOf({ save: { ...saveOf({}), dex: seen }, cash: 0, now: { landscape: 'lake', phase: 'day' }, isFullMoon: false })
  const all = deskWith(dex)
  const speciesIn = (step: EvoStep): (string | null)[] => [step.species, ...step.next.flatMap(speciesIn)]
  const empty = deskWith({})
  NAMES.forEach((species, i) => {
    if (
      !familyOf(all, i + 1)
        .flatMap(speciesIn)
        .includes(species)
    )
      wrong.push(`${species}: not in its family`)
    for (const form of LIST[i]!.forms)
      if (all.page(i + 1, form)?.name !== displayName(species, form)) wrong.push(`${species} ${form}: page`)
    for (const text of [speciesName(species), species, `${i + 1}`]) {
      if (!all.search(text).rows.some(r => r.number === i + 1)) wrong.push(`${text}: not found`)
      const { rows } = empty.search(text)
      if (!rows.some(r => r.number === i + 1) || rows.some(r => r.name || r.types.length || r.tier))
        wrong.push(`${text}: not found unseen, or told of`)
    }
  })
  none(wrong)
})

test('against every kind each has a move that works: Struggle in the place of the light one where neither does, and there alone', () => {
  const levels = [
    [50, 50],
    [1, 100],
    [100, 1],
  ] as const
  const takesOf = (move: Move, by: Kind, at: Kind) =>
    levels.map(([own, its]) => hitOf(move, { ...by, level: own }, { ...at, level: its }).takes)
  const kindsOf = Map.groupBy(KINDS, k => typesOf(k.species, k.form).toSorted().join('/'))
  const wrong: string[] = []
  // The least that any real hit takes, and the most that this Struggle does.
  let [least, most] = [levels.map(() => Infinity), levels.map(() => 0)]
  let [pairs, without] = [0, 0]
  for (const by of KINDS)
    for (const [types, its] of kindsOf) {
      const [at, wild] = [its[0]!, its.filter(k => isWildForm(k.species, k.form)).length]
      const [own, moves] = [movesOf(by), movesAgainst({ ...by, level: 50 }, { ...at, level: 50 })]
      const works = own.filter(m => hitOf(m, { ...by, level: 50 }, { ...at, level: 50 }).takes)
      pairs += wild
      for (const m of works) if (m.type) least = takesOf(m, by, at).map((n, i) => Math.min(n, least[i]!))
      if (works.length) {
        if (JSON.stringify(moves) !== JSON.stringify(own)) wrong.push(`${nameOf(by)} at ${types}: changed`)
        continue
      }
      without += wild
      const last = takesOf(moves[1]!, by, at)
      most = last.map((n, i) => Math.max(n, most[i]!))
      if (moves.length !== 2 || moves[0]!.id !== own[0]!.id || moves[1]!.id !== 'struggle' || !last.every(n => n > 0))
        wrong.push(`${nameOf(by)} at ${types}: ${moves.map(m => m.id)}`)
    }
  none(wrong)
  // 16 fewer than before Silvally had Multi-Attack: its forms had moves that did nothing to some types.
  assert.deepEqual([pairs, without], [1_388_805, 6868])
  assert.ok(
    most.every((n, i) => n > 0 && n <= least[i]!),
    `${most} against ${least}`,
  )
})

test('every wild kind answers each of yours: by a move of its own as before, or by a weak Struggle where neither works', () => {
  const kindsOf = Map.groupBy(KINDS, k => typesOf(k.species, k.form).toSorted().join('/'))
  const wrong: string[] = []
  let [pairs, struggles, most] = [0, 0, 0]
  for (const wild of KINDS.filter(k => isWildForm(k.species, k.form)))
    for (const [types, yours] of kindsOf)
      for (const [its, own] of [
        [50, 50],
        [100, 1],
        [1, 100],
      ] as const) {
        const [foe, at] = [
          { ...wild, level: its },
          { ...yours[0]!, level: own },
        ]
        const real = movesOf(wild)
          .map(m => hitOf(m, foe, at, true))
          .find(hit => hit.takes)
        const back = hitBack(foe, at)
        if (its === own) pairs += yours.length
        if (real) {
          if (JSON.stringify(back) !== JSON.stringify(real)) wrong.push(`${nameOf(wild)} at ${types}: changed`)
          continue
        }
        if (its === own) struggles += yours.length
        most = Math.max(most, back?.takes)
        if (back?.move.id !== 'struggle' || !(back.takes >= 1)) wrong.push(`${nameOf(wild)} at ${types}: no answer`)
      }
  none(wrong)
  assert.deepEqual([pairs, struggles, most], [1_388_805, 6959, 3])
})

test('every evolution leads to the form the games name, or one of that name, and Kubfu has two', () => {
  const formsOf = (species: string) => Object.keys(SPECIES[species]!.forms)
  const wrong: string[] = []
  for (const kind of KINDS)
    for (const stage of stagesOf(kind.species, kind.form)) {
      const form = evolvedForm(stage, kind.form, formsOf(stage.species))
      const named = stage.form?.slice(stage.species.length + 1)
      if (form !== 'regular' && !formsOf(stage.species).includes(form)) wrong.push(`${nameOf(kind)}: ${form}`)
      if (named && form === 'regular' && formsOf(stage.species).some(f => f.startsWith(named)))
        wrong.push(`${nameOf(kind)}: ${named} is lost`)
    }
  none(wrong)
  const kubfu = stagesOf('kubfu', 'regular').map(s => {
    const form = evolvedForm(s, 'regular', formsOf('urshifu'))
    const moves = movesOf({ species: 'urshifu', form }).map(m => `${m.name} ${m.type} ${m.power}`)
    return [s.way.kind === 'item' && s.way.item, displayName('urshifu', form), typesOf('urshifu', form), moves]
  })
  assert.deepEqual(kubfu, [
    ['scroll-of-darkness', 'Urshifu', ['fighting', 'dark'], ['Wicked Blow dark 75', 'Rock Smash fighting 40']],
    [
      'scroll-of-waters',
      'Urshifu (Rapid Strike)',
      ['fighting', 'water'],
      ['Surging Strikes water 75', 'Rock Smash fighting 40'],
    ],
  ])
  // Told back as it is called, not as the pictures' source calls it.
  assert.equal(spell({ species: 'urshifu', form: 'rapid-strike-gmax' }), 'urshifu rapid strike')
  assert.match(JSON.stringify(readName(LIST, 'urshifu water')), /Try: gmax, rapid-strike\./)
  for (const text of ['Rapid Strike Urshifu', 'urshifu rapid strike', 'urshifu rapid strike gmax'])
    assert.deepEqual(readName(LIST, text), {
      pick: { dex: 891, species: 'urshifu', form: 'rapid-strike-gmax' },
      wantsShiny: false,
    })
})
