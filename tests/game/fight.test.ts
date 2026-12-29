// The fight's numbers: what a hit takes, what comes back, and what a ball's chance is by it.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { catchChance } from '../../src/game/catch'
import { isWildForm, typesOf } from '../../src/game/encounter'
import { hitBack, hitOf, isDear, movesOf, noteOf, rateAt, rewarded } from '../../src/game/fight'
import { LEARNED, MOVES } from '../../src/game/moves-table'
import { emptySave } from '../../src/game/save'
import { SPECIES } from '../../src/game/species-data'
import { member } from './world'

const at = (species: string, level: number, form = 'regular') => ({ species, form, level })
const chance = (rate: number, hp: number) => Math.round(100 * catchChance(rateAt(rate, hp)))

// Ours, the wild one and its rate, what our two moves take, what comes back, and then hit by hit with the move of that
// place: its health, ours, and the chance of the free ball.
type Row = [
  ours: [string, number],
  wild: [string, number],
  rate: number,
  takes: number[],
  back: [string, number],
  hits: [number, [number, number, number][]][],
]
const ROWS: Row[] = [
  [
    ['charmander', 12],
    ['pidgey', 9],
    255,
    [54, 16],
    ['Air Slash', 17],
    [
      [
        0,
        [
          [46, 83, 69],
          [0, 83, 100],
        ],
      ],
      [1, [[84, 83, 44]]],
    ],
  ],
  [
    ['charmander', 17],
    ['pidgey', 9],
    255,
    [62, 18],
    ['Air Slash', 14],
    [
      [
        0,
        [
          [38, 86, 75],
          [0, 86, 100],
        ],
      ],
    ],
  ],
  [
    ['pikachu', 18],
    ['squirtle', 14],
    45,
    [106, 16],
    ['Aqua Tail', 21],
    [
      [0, [[0, 100, 18]]],
      [
        1,
        [
          [84, 79, 8],
          [68, 58, 10],
          [52, 37, 12],
          [36, 16, 13],
        ],
      ],
    ],
  ],
  [
    ['eevee', 14],
    ['gastly', 15],
    190,
    [0, 41],
    ['Payback', 9],
    [
      [
        1,
        [
          [59, 91, 45],
          [18, 82, 66],
          [0, 82, 75],
        ],
      ],
    ],
  ],
  [
    ['charizard', 60],
    ['caterpie', 5],
    255,
    [184, 26],
    ['Bug Bite', 1],
    [
      [0, [[0, 100, 100]]],
      [
        1,
        [
          [74, 99, 51],
          [48, 98, 68],
          [22, 97, 85],
        ],
      ],
    ],
  ],
  [
    ['bulbasaur', 5],
    ['eevee', 12],
    45,
    [25, 8],
    ['Take Down', 33],
    [
      [
        0,
        [
          [75, 67, 9],
          [50, 34, 12],
          [25, 1, 15],
          [0, 1, 18],
        ],
      ],
      [
        1,
        [
          [92, 67, 7],
          [84, 34, 8],
          [76, 1, 9],
          [68, 0, 10],
        ],
      ],
    ],
  ],
  [
    ['squirtle', 14],
    ['charizard', 40],
    45,
    [49, 7],
    ['Heat Wave', 18],
    [
      [
        0,
        [
          [51, 82, 12],
          [2, 64, 17],
        ],
      ],
    ],
  ],
  [
    ['abra', 10],
    ['pikachu', 12],
    190,
    [16],
    ['Thunderbolt', 26],
    [
      [
        0,
        [
          [84, 74, 33],
          [68, 48, 41],
          [52, 22, 49],
          [36, 0, 57],
        ],
      ],
    ],
  ],
  [
    ['gengar', 45],
    ['mewtwo', 56],
    3,
    [75, 31],
    ['Psystrike', 58],
    [
      [
        0,
        [
          [25, 42, 1],
          [0, 42, 1],
        ],
      ],
      [
        1,
        [
          [69, 42, 1],
          [38, 0, 1],
        ],
      ],
    ],
  ],
  [
    ['charmander', 12],
    ['mewtwo', 56],
    3,
    [17, 5],
    ['Psystrike', 43],
    [
      [
        0,
        [
          [83, 57, 1],
          [66, 14, 1],
          [49, 0, 1],
        ],
      ],
    ],
  ],
]
for (const [ours, wild, rate, takes, back, hits] of ROWS)
  test(`${ours.join(' Lv ')} against ${wild.join(' Lv ')}: what a hit takes, what comes back, and the ball's chance`, () => {
    const [own, foe] = [at(...ours), at(...wild)]
    assert.equal(SPECIES[foe.species]!.rate, rate)
    assert.deepEqual(
      movesOf(own).map(move => hitOf(move, own, foe).takes),
      takes,
    )
    const answer = hitBack(foe, own)!
    assert.deepEqual([answer.move.name, answer.takes], back)
    for (const [place, seen] of hits) {
      let [its, mine] = [100, 100]
      for (const row of seen) {
        its = Math.max(0, its - takes[place]!)
        if (its) mine = Math.max(0, mine - answer.takes)
        assert.deepEqual([its, mine, chance(rate, its)], row)
      }
    }
  })

test('every species and wild form has one or two moves that are in the table, each of a type there is', () => {
  const known = new Set(
    MOVES.trim()
      .split(/\s+/)
      .map(text => text.split('=')[0]),
  )
  for (const line of LEARNED.trim().split('\n')) {
    const [who = '', ...ids] = line.split(' ')
    const [species = '', form = 'regular'] = who.split(':')
    assert.ok(SPECIES[species] && (form === 'regular' || SPECIES[species].forms[form]), who)
    assert.ok(ids.length <= 2 && ids.every(id => known.has(id)), who)
  }
  for (const [species, { forms }] of Object.entries(SPECIES)) {
    assert.ok(LEARNED.includes(`\n${species}\n`) || LEARNED.includes(`\n${species} `), species)
    for (const form of ['regular', ...Object.keys(forms).filter(f => isWildForm(species, f))]) {
      const moves = movesOf({ species, form })
      assert.ok(moves.length === 2 || (moves.length === 1 && moves[0]!.id === 'struggle'), species)
      for (const move of moves) {
        assert.ok(move.name && move.power >= 35 && move.power <= 100, `${species} ${move.id}`)
        for (const target of typesOf(species, form)) assert.ok(hitOf(move, at(species, 20), at(target, 20)).takes > 0)
      }
    }
  }
})

test('Freeze-Dry is strong against Water too, and Galarian Darmanitan fights with Ice', () => {
  const glaceon = at('glaceon', 20)
  assert.equal(hitOf(movesOf(glaceon)[0]!, glaceon, at('squirtle', 20)).times, 2)
  const names = (form?: string) => movesOf({ species: 'darmanitan', form }).map(m => m.name)
  assert.deepEqual(
    [names(), names('galar')],
    [
      ['Fire Punch', 'Tackle'],
      ['Icicle Crash', 'Bite'],
    ],
  )
})

test('nobody is left without a hit: one of a newer version struggles, and every hit takes some health', () => {
  const [newer, ghost] = [at('newermon', 10), at('gastly', 90)]
  assert.deepEqual(
    movesOf(newer).map(m => m.name),
    ['Struggle'],
  )
  assert.deepEqual(
    [hitOf(movesOf(newer)[0]!, newer, ghost).takes, hitOf(movesOf(newer)[0]!, newer, newer).takes],
    [4, 18],
  )
  assert.equal(hitOf(movesOf(at('caterpie', 1))[1]!, at('caterpie', 1), at('onix', 100)).takes, 1)
})

test('what a move says of its type, and who asks before it faints', () => {
  assert.deepEqual([4, 2, 1, 0.5, 0.25, 0].map(noteOf), [
    'super effective',
    'super effective',
    undefined,
    'not very effective',
    'not very effective',
    'no effect',
  ])
  assert.deepEqual(
    [
      isDear('pidgey', false),
      isDear('pidgey', true),
      isDear('mewtwo', false),
      isDear('mew', false),
      isDear('newermon', false),
    ],
    [false, true, true, true, false],
  )
})

test('the reward is the level of the defeated one for each of the party, half again with a Lucky Egg, and no ₽', () => {
  const party = [member('eevee', { xp: 1600 }), member('pidgey', { xp: 400, heldItem: 'lucky-egg' })]
  const save = { ...emptySave(), party, box: [member('abra', { xp: 400 })] }
  const next = rewarded(save, 3)
  assert.deepEqual(
    next.party.map(m => m.xp),
    [1603, 404],
  )
  assert.deepEqual({ ...next, party: [] }, { ...save, party: [] })
})
