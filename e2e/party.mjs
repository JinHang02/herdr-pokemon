// The fixture party, as the store of the Claude Code mod holds it.
export const member = (id, species, xp, more) => ({
  id,
  species,
  form: 'regular',
  isShiny: false,
  xp,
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

export const LV16 = 1000
// A journey in Kanto, its starter long chosen.
export const journey = { current: 'kanto', tickets: [], starters: { kanto: { species: 'charmander' } } }
