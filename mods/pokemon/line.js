// A line of the command box: which of the game's commands it is, and what can be typed next.
import { MAX_ROWS, PLAY, POKEMON } from './game/commands.js'
                                                  
import { namedKind } from './game/lookup.js'

                                                                                               

const WRITTEN = /^\/?(pokemon-play|pokemon-help|pokedex|pokemon)(?=\s|$)/i
// The Pokédex has no word of its own in the game's lists.
const DEX             = { text: 'dex ', label: 'dex [name]', description: 'all you have seen, or one species' }
// Offered before a word is typed: what a person asks for first, and nothing that gives a Pokémon away.
const FIRST = ['party', 'evolve', 'bag', 'mart', 'box', 'add', 'dex', 'help'].map(word => {
  const sub = POKEMON.find(s => s.word === word)
  return sub ? { text: word + (sub.args ? ' ' : ''), label: sub.usage, description: sub.about } : DEX
})
// The rows kept for /pokemon-play's words, which names of species would crowd out.
const PLAY_ROWS = 3

const isPlay = (head        ) => !POKEMON.some(s => s.word === head) && PLAY.some(s => s.word.split(' ')[0] === head)

export function route(line        )        {
  // Full-width letters are plain ones, as in the game.
  const text = line.normalize('NFKC').trim()
  const written = WRITTEN.exec(text)
  const command = (written?.[1]?.toLowerCase() ?? 'pokemon')                    
  const args = (written ? text.slice(written[0].length) : text.replace(/^\//, '')).trim()
  const head = args.split(/\s/)[0] .toLowerCase()
  if (command === 'pokemon') {
    // The game would put a random Pokémon in the lead's place: that is `random` here.
    if (!head) return { command, args: 'party' }
    if (head === 'release' || head === 'remove') return { command, args: `ask-release${args.slice(head.length)}` }
  }
  if (written) return { command, args }
  if (head === 'dex') return { command: 'pokedex', args: args.slice(3).trim() }
  if (head === 'help') return { command: 'pokemon-help', args: '' }
  // `dusk lycanroc 2` is a Pokémon, though `dusk` is a scene too; `wild` takes one.
  const isKind = head !== 'wild' && args.split(/\s+/).some(namedKind)
  return { command: isPlay(head) && !isKind ? 'pokemon-play' : 'pokemon', args }
}

/**
 * What can take the place of the word being typed.
 * @param typed the line up to the cursor.
 * @param ask the game's own suggestions for a whole command.
 */
export async function rowsFor(typed        , ask                                         )                        {
  const bare = typed.replace(/^\s*\/?/, '')
  if (/^(pokemon)?$/i.test(bare)) return FIRST
  if (/^pokemon\s+$/i.test(bare)) return FIRST.filter(row => row !== DEX)
  if (WRITTEN.test(bare)) return (await ask(`/${bare}`)).slice(0, MAX_ROWS)
  if (/^dex\s/i.test(bare)) return ask(`/pokedex ${bare.slice(4)}`)
  if (/\s/.test(bare)) return ask(`/${route(bare).command} ${bare}`)
  const [own, played] = await Promise.all([ask(`/pokemon ${bare}`), ask(`/pokemon-play ${bare}`)])
  const first = 'dex'.startsWith(bare.toLowerCase()) ? [DEX, ...own ] : own 
  const play = played .map(row =>
    isPlay(row.text.split(' ')[0] ) ? row : { ...row, text: `/pokemon-play ${row.text}` },
  )
  return [...first.slice(0, MAX_ROWS - Math.min(play.length, PLAY_ROWS)), ...play].slice(0, MAX_ROWS)
}

/** The line with a row in the place of the word at the cursor. */
export function fillIn(line        , cursor        , row            ) {
  const head = line.slice(0, cursor).replace(/\S*$/, '') + row.text
  return { text: head + line.slice(cursor), cursor: head.length }
}
