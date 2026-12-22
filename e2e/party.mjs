import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

// The fixture party, as the store of the Claude Code mod holds it.
export const member = (id, species, xp, more) => ({ id, species, form: 'regular', isShiny: false, xp, evolutions: 0, ...more })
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

// What a person does: looks for words on the screen, clicks them, types; and what the save file holds after it.
export function person(box) {
  const { run, app } = box
  const { now, till } = follow(box)
  const words = () => (now().lines ?? []).join('\n')
  const says = (...texts) => till(s => texts.every(t => s.lines?.join('\n').includes(t))).catch(err => {
    throw new Error(`the screen does not say ${texts}\n${err.message}`)
  })
  const told = text => till(s => s.toasts.at(-1)?.includes(text)).catch(err => {
    throw new Error(`no toast says ${text}\n${err.message}`)
  })
  // On the middle of the control these words are on.
  const point = async (how, text) => {
    await says(text)
    const { lines, hits } = now()
    const said = h => [...lines[h.y]].slice(h.x0, h.x1).join('').trim()
    const hit = hits.find(h => said(h) === text) ?? hits.find(h => said(h).includes(text))
    if (!hit) throw new Error(`nothing to click says ${text}\n${words()}`)
    run(`pokemon.${how} ${(hit.x0 + hit.x1) >> 1} ${hit.y}`)
  }
  const key = (name, char = name.length === 1 ? name : '') => run(`pokemon.key ${name} ${char}`.trim())
  const saved = () => JSON.parse(fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8')).save
  return {
    now, till, words, says, told, key, saved,
    click: text => point('down', text),
    hover: text => point('move', text),
    type: text => [...text].forEach(c => key(c.toLowerCase(), c)),
    isSaved: check => box.until(() => check(saved()), 20_000).catch(err => {
      throw new Error(`${err.message}\n${JSON.stringify(saved())}\n${JSON.stringify(now().toasts)}`)
    }),
    isShut: () => till(s => !s.screen && !s.menu),
    say: command => run(`pokemon.run ${command}`),
    // The party walks: a click can miss, or land on one in front.
    async menuOf(species) {
      // The state shared may still be the one from before the last answer.
      await sleep(300)
      await till(s => !s.screen && !s.menu)
      for (let tries = 0; tries < 20; tries++) {
        const at = now().party.find(m => m.species === species)
        if (now().menu === at.id) return says('What will you do')
        run(`pokemon.click ${Math.round(at.x) + 7 + (tries % 3) * 4} ${18 + (tries % 2) * 4}`)
        await sleep(400)
      }
      throw new Error(`no menu for ${species}: ${JSON.stringify(now().party)}`)
    },
    async ready() {
      await till(s => s.startedAt)
      run('pokemon.watched yes')
      await till(s => s.isDrawn && s.party?.every(m => Number.isFinite(m.x)), 30_000)
    },
    // What the last window shared is still there when the next one opens.
    async again(begin) {
      const { startedAt } = now()
      await begin()
      await till(s => s.startedAt !== startedAt)
      await this.ready()
    },
  }
}
