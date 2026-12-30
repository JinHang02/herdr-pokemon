// A Pokémon's nickname: what the rules allow, and why one is refused.
import { PLAY, POKEMON } from './commands.js'
import { itemById } from './items.js'
import { slug } from './lookup.js'
                                          
import { stop } from './told.js'

export const NICK_MAX = 12
/** What is asked of its letters, as a hint. */
export const NICK_RULE = `One word: up to ${NICK_MAX} of A-Z, 0-9, . and '.`

/** What was typed, as a name: full-width letters as the plain ones, no space around it. Spaces alone stay, to be refused. */
export const readNickname = (typed        ) => typed.normalize('NFKC').trim() || typed

// Words a query reads before any name (`id <id>`, `shiny`, `lv 30`) and the help words, so a nickname never hides one.
// Nor one the command box reads before a name, or a command after it (`evolve auto`, `release eevee yes`).
const QUERY_WORDS = [
  ...['id', 'shiny', 'help', '-h', '--help', 'dex', 'about'],
  ...['auto', 'manual', 'yes', 'no', 'into', 'to'],
]
const SUBCOMMANDS = new Set([...[...POKEMON, ...PLAY].map(s => s.word.split(' ')[0]), ...QUERY_WORDS])
const plain = (text        ) => text.toLowerCase().replace(/[^a-z0-9]/g, '')

// Why `name` can't be `target`'s nickname, or null when it can; an empty name clears it. `species`: every species name.
export function nicknameError(s      , target        , name        , species          )                {
  if (!name) return null
  // No hyphen or space: a lookup splits on them, so a name must read back as the one word it is.
  if (!/^[A-Za-z0-9'.]+$/.test(name))
    return "A nickname is one word: letters and digits (A-Z, 0-9), with ' or . if you like."
  if (name.length > NICK_MAX) return `A nickname is at most ${NICK_MAX} characters.`
  if (!/[A-Za-z]/.test(name)) return 'A nickname needs a letter.'
  const wanted = plain(name)
  if (SUBCOMMANDS.has(wanted) || /^(?:lv|level)\d*$/.test(wanted))
    return `"${name}" is a command word. Pick another name.`
  if (itemById(slug(name))) return `"${name}" is an item name.`
  if (species.some(n => plain(n) === wanted)) return `"${name}" is a species name.`
  const taken = [...s.party, ...(s.box ?? [])].some(
    m => m.id !== target.id && m.nickname && plain(m.nickname) === wanted,
  )
  return taken ? stop(`Another of your Pokémon is already called ${name}`) : null
}
