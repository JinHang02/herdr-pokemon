import fs from 'node:fs'

await import('../tests/loader.mjs')
const { levelsOf } = await import('../src/game/levels.ts')
const { xpForLevel } = await import('../src/game/save.ts')

// The fixture party, as the store of the Claude Code mod holds it. At least at the highest level its kind comes with, so
// that no one is lifted at the start.
export const member = (id, species, xp, more) => ({
  id,
  species,
  form: 'regular',
  isShiny: false,
  xp: Math.max(xp, xpForLevel(levelsOf(species, more?.form ?? 'regular')[1])),
  evolutions: 0,
  ...more,
})
export const CLAUDE_FILE = 'pokemon_claude-code-pokemon-fixture.json'
export const claudeStore = {
  save: {
    party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', 100)],
    earned: 12_345,
    journey: { current: 'kanto', tickets: [], starters: { kanto: { species: 'charmander', at: 1 } } },
  },
}

// The state the game shares, and a wait for it that says what it was.
export function follow({ state, until }) {
  const now = () => state()['pokemon.state'] ?? {}
  const till = (check, ms) =>
    until(() => check(now()) && now(), ms).catch(err => {
      throw new Error(`${err.message}\n${check}\n${JSON.stringify(now())}\n${now().lines?.join('\n')}`)
    })
  return { now, till }
}

// Herdr's own count of its frames and of the time they take, a line a second, for a scenario with these `vars`.
export const BENCH = '/private/tmp/herdr-bench.jsonl'
export const vars = { HERDR_APP_BENCH: BENCH }
const TOLD = ['window', 'script_ms', 'materialize_ms', 'frame_ms']
export function bench() {
  // Also when the run is cut short at its cap, which no `finally` of a scenario would see.
  process.once('exit', () => fs.rmSync(BENCH, { force: true }))
  // Herdr may be in the middle of the last line.
  const lines = () => fs.readFileSync(BENCH, 'utf8').split('\n').slice(0, -1)
  /** Starts to count: what it answers tells the mean of each a second since. */
  return () => {
    const first = lines().length
    return () => {
      const since = lines()
        .slice(first)
        .map(line => JSON.parse(line))
      return TOLD.map(key => since.reduce((sum, line) => sum + line[key], 0) / since.length)
    }
  }
}

export const LV16 = 1000
// A journey in Kanto, its starter long chosen.
export const journey = { current: 'kanto', tickets: [], starters: { kanto: { species: 'charmander' } } }
