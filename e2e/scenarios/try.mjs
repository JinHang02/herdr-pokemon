// Not a test: this Herdr in front, with a made-up party to play with by hand, until it is quit.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

await import('../../tests/loader.mjs')
const { saveOf } = await import('../../tests/desk-sample.ts')
const { loadSave, xpForLevel } = await import('../../src/game/save.ts')
const { SPECIES } = await import('../../src/game/species-data.ts')
const { TRAVEL_REGIONS } = await import('../../src/game/travel-regions.ts')

export const isForPerson = true
// The longest a timer can wait.
export const cap = 2 ** 31 - 1
// The clock and the shared state are for tests, and would cost a person smoothness.
export const vars = { POKEMON_E2E: '' }

const member = (id, species, level, more) => ({
  id,
  species,
  form: 'regular',
  isShiny: false,
  xp: xpForLevel(level),
  evolutions: 0,
  isCaught: true,
  ...more,
})
// Every other species: half of each region.
const seen = Object.keys(SPECIES).filter((_, i) => i % 2 === 0)
const regional = 'raichu vulpix ninetales meowth ponyta slowpoke exeggutor zigzagoon corsola darumaka growlithe zorua'
const box = [
  ...regional.split(' ').map((species, i) => {
    const form = Object.keys(SPECIES[species].forms).find(f => /^(alola|galar|hisui)$/.test(f))
    return member(`r${i}`, species, 8 + i, { form })
  }),
  member('twin1', 'eevee', 12, { nickname: 'Mochi' }),
  member('twin2', 'eevee', 21, { nickname: 'Biscuit', isShiny: true }),
  ...Array.from({ length: 86 }, (_, i) =>
    member(`b${i}`, seen[(i * 37) % seen.length], 3 + ((i * 7) % 44), {
      ...(i % 11 === 3 ? { isShiny: true } : {}),
      ...(i % 17 === 4 ? { nickname: ['Bean', 'Pip', 'Nori', 'Toast', 'Juno'][i % 5] } : {}),
    }),
  ),
]
const save = saveOf({
  party: [
    member('p0', 'charmander', 17, { gender: 'male' }),
    member('p1', 'pikachu', 19, { nickname: 'Volt', heldItem: 'lucky-egg' }),
    member('p2', 'gengar', 34),
  ],
  box,
  sighted: seen,
  money: 50_000,
  bag: {
    'rare-candy': 5,
    'thunder-stone': 2,
    'fire-stone': 1,
    'water-stone': 2,
    'leaf-stone': 1,
    'moon-stone': 1,
    'linking-cord': 1,
    'soothe-bell': 1,
  },
  // Galar's ticket is the one not yet used: it has no starter entry.
  journey: {
    current: 'kanto',
    tickets: TRAVEL_REGIONS.slice(1).map(r => r.id),
    starters: Object.fromEntries(TRAVEL_REGIONS.slice(0, -1).map(r => [r.id, { species: r.starters[0] }])),
  },
})
// The game drops what it can't read, without a word.
assert.deepEqual(loadSave(save), save)
export const store = { save }

const HELP = `This is the TEST Herdr (space "TEST - made-up party"). Your real party is not touched.
Try:
 - Windows: point at Menu on the strip and pick one, or click the coin,
   or press Cmd+Shift+P and pick "Pokemon: Party / Pokedex / PC Box / Mart / regions".
 - Catching: Cmd+Shift+P, "Pokemon…", type: wild pidgey  (then click it to throw a ball).
 - Charmander is ready to evolve: click it and choose EVOLVE, or do it on the Party page.
 - Galar ticket is unused: open regions and sail there.
Don't use Herdr's own Restart or update in it: they reach your real Herdr.
End: Cmd+Q with the TEST window in front, or Ctrl+C / close this terminal. All of it is then deleted.`

export default async function ({ root, home, run, isOpen }) {
  fs.writeFileSync(`${home}/try.txt`, `${HELP}\n`)
  run('space.new', {
    name: 'TEST - made-up party',
    folder: home,
    argv: ['/bin/sh', '-c', 'cat "$HOME/try.txt"; exec /bin/sh'],
  })
  console.log(HELP)
  // For whoever checks this run from outside.
  if (process.env.TRY_BEHIND) console.log(root)
  while (isOpen()) await sleep(2000)
}
