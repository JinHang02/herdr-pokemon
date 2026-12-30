import { ITEMS } from './items.js'
                                   
import { SPECIES } from './species-data.js'
import { displayName, formName, speciesName } from './save.js'

                                                       

const FORM_CHANCE = 1 / 8
const ADJECTIVES                         = { alolan: 'alola', galarian: 'galar', hisuian: 'hisui', gigantamax: 'gmax' }

// Lowercase, hyphenated, accents and punctuation dropped: "Mr. Mime" -> "mr-mime", "Flabébé" -> "flabebe",
// "Nidoran♀" -> "nidoran-f", "Unown ?" -> "unown-question".
export const slug = (text        ) =>
  text
    .replace(/♀/g, ' f')
    .replace(/♂/g, ' m')
    .replace(/(\bunown\b.*)\?/i, '$1 question')
    .replace(/(\bunown\b.*)!/i, '$1 exclamation')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')

// `rest`, a run of `slug(text)`'s words at its front or back, as typed: with the signs and dots `slug` drops, so
// `eevee -1` stays a number below 1 and `1.5` is no 15. The words themselves when a typed word straddles the run.
export function typedRest(text        , rest          )         {
  const words = slug(text).split('-').filter(Boolean)
  const tail = words.length - rest.length
  const isTail = rest.every((w, i) => words[tail + i] === w)
  const [from, to] = isTail ? [tail, words.length] : [0, rest.length]
  const edge = isTail ? from : to
  const kept           = []
  let at = 0
  for (const token of text.trim().split(/\s+/).filter(Boolean)) {
    const start = at
    at += slug(token).split('-').filter(Boolean).length
    if (start < edge && at > edge) return rest.join(' ')
    // A token of no words (`-`) at the edge goes with the run.
    if (start >= from && at <= to) kept.push(token)
  }
  return at === words.length ? kept.join(' ') : rest.join(' ')
}

                                                                 

const pickOf = (list           , dex        , form = 'regular')       => ({ dex, species: list[dex]?.name ?? '', form })

// Edit distance, capped: anything past `max` counts as `max + 1`.
export function distance(a        , b        , max        )         {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = row
  }
  return Math.min(prev[b.length] ?? max + 1, max + 1)
}

const typos = (text        ) => (text.length <= 5 ? 1 : 2)
// The letters a name has, a bit each.
const lettersOf = (text        ) => [...text].reduce((bits, c) => bits | (1 << (c.charCodeAt(0) & 31)), 0)
const letters = new Map                ()

function closest(names          , wanted        )         {
  const most = typos(wanted)
  const own = lettersOf(wanted)
  let [best, bestAt] = [most + 1, -1]
  names.forEach((name, at) => {
    if (Math.abs(name.length - wanted.length) > most) return
    let bits = letters.get(name)
    if (bits === undefined) letters.set(name, (bits = lettersOf(name)))
    // One typo changes two letters at most: this leaves few of the 905 names to compare, as Herdr cuts off what takes
    // over 50 ms.
    let off = 0
    for (let rest = own ^ bits; rest; rest &= rest - 1) off++
    if (off > 2 * most) return
    const d = distance(wanted, name, most)
    if (d < best) [best, bestAt] = [d, at]
  })
  return bestAt
}

                                        

const kept =    (make                        ) => {
  const made = new WeakMap              ()
  return (list           ) => {
    const it = made.get(list) ?? make(list)
    made.set(list, it)
    return it
  }
}
// Where each name of a list is, and how many words one takes at most.
const namesOf = kept(list => ({
  at: new Map(list.map((p, dex) => [p.name, dex])),
  longest: Math.max(1, ...list.map(p => p.name.split('-').length)),
}))
// What each species and form is called with its words run together (`porygon2`), the words of forms, and how many a form
// takes at most.
const indexOf = kept(list => {
  const joined = new Map              ()
  const formWords = new Set(Object.keys(ADJECTIVES))
  let longestForm = 1
  list.forEach((p, dex) => {
    for (const form of ['regular', ...p.forms]) {
      const words = form.split('-')
      longestForm = Math.max(longestForm, words.length)
      for (const w of words) formWords.add(w)
      const pick = pickOf(list, dex, form)
      for (const text of [spell(pick), slug(displayName(p.name, form))]) {
        const name = text.replace(/[ -]/g, '')
        if (!joined.has(name)) joined.set(name, pick)
      }
    }
  })
  return { joined, formWords, longestForm }
})

function findSpecies(list           , name        , match       )         {
  if (match === 'exact') return namesOf(list).at.get(name) ?? -1
  if (match === 'prefix') return name.length >= 3 ? list.findIndex(p => p.name.startsWith(name)) : -1
  return closest(
    list.map(p => p.name),
    name,
  )
}

function findForm(forms          , rest          )                     {
  const wanted = rest.join('-')
  return (
    forms.find(f => f === wanted) ??
    forms.find(f => f.startsWith(wanted)) ??
    forms.find(f => rest.every(w => f.split('-').includes(w))) ??
    forms[closest(forms, wanted)]
  )
}

                                                                         

// The tokens of `typed` outside its words `from` to `to` (the species), as typed, so `unown 1.5` says "1.5", not
// "15". Null when `typed` doesn't split into `words` along its tokens.
function typedOutside(typed        , words          , from        , to        )                {
  const kept           = []
  let at = 0
  for (const token of typed.trim().split(/\s+/).filter(Boolean)) {
    const start = at
    at += slug(token).split('-').filter(Boolean).length
    if (at === start) continue
    if (start >= from && at <= to) continue
    if (start < to && at > from) return null
    kept.push(token)
  }
  return at === words.length && words.join('-') === slug(typed).split('-').filter(Boolean).join('-')
    ? kept.join(' ')
    : null
}

const sameWords = (a          , b          ) => a.length === b.length && a.every(w => b.includes(w))

// The most words a run of a query's words can take to name a species: its longest name's (`tapu-koko`: 2), and one
// more for a name typed spaced apart (`porygon 2`).
const longest = (list           ) => namesOf(list).longest + 1
// More words than any name and form take together is a sentence pasted by mistake, not a name: each run of them
// would be tried against every species, which a long one makes slow enough to hold the plugin up for seconds.
const MAX_QUERY_WORDS = 12

// The species and form a query names, spelled right: a run of its words is exactly a species and the
// words left over (in any order, "alolan" read as "alola") exactly one of its forms.
function exact(list           , words          )              {
  for (let len = Math.min(words.length, longest(list)); len > 0; len--)
    for (let at = 0; at + len <= words.length; at++) {
      const dex = findSpecies(list, words.slice(at, at + len).join('-'), 'exact')
      const found = list[dex]
      if (!found) continue
      const rest = [...words.slice(0, at), ...words.slice(at + len)].map(w => ADJECTIVES[w] ?? w)
      if (rest.length === 0) return pickOf(list, dex)
      const isIt = (f        ) => [f, slug(formName(f))].some(text => sameWords(text.split('-'), rest))
      const form = found.forms.find(f => f !== 'regular' && isIt(f))
      if (form) return pickOf(list, dex, form)
    }
  return null
}

// The closest species and form to a misspelt or partial query: a run of its words is the species (exact,
// then a prefix, then a near miss), the words left over a form of it. Resolves an error text when nothing fits, naming
// the query as `typed` (the words by default).
function closestPick(list           , words          , typed = words.join(' '))                {
  let failure                    
  const { formWords, longestForm } = indexOf(list)
  const most = Math.min(words.length, longest(list))
  for (const match of ['exact', 'prefix', 'typo']         )
    for (let len = most; len > 0; len--)
      for (let at = 0; at + len <= words.length; at++) {
        // More words left over than any form has.
        if (match !== 'exact' && words.length - len > longestForm) continue
        // With other words to be the species, a form word (`mega`) is the form, not the start of a name.
        if (match === 'prefix' && len === 1 && words.length > 1 && formWords.has(words[at] ?? '')) continue
        const dex = findSpecies(list, words.slice(at, at + len).join('-'), match)
        const found = list[dex]
        if (!found) continue
        const rest = [...words.slice(0, at), ...words.slice(at + len)].map(w => ADJECTIVES[w] ?? w)
        if (rest.length === 0) return pickOf(list, dex)
        const forms = found.forms.filter(f => f !== 'regular')
        const form = findForm(forms, rest)
        if (form) return pickOf(list, dex, form)
        const label = speciesName(found.name)
        const asTyped = typedOutside(typed, words, at, at + len) ?? rest.join(' ')
        failure ??= forms.length
          ? `${label} has no "${asTyped}" form. Try: ${forms.map(toldForm).join(', ')}.`
          : `${label} has no other forms.`
      }
  return failure ?? `No Pokémon called "${typed}".`
}

/** What `words` name for sure: a species and form spelled right, or only spaced apart (`porygon 2` is Porygon2). */
export const namedPick = (list           , words          )              =>
  words.length > MAX_QUERY_WORDS ? null : (exact(list, words) ?? indexOf(list).joined.get(words.join('')) ?? null)

const EVERY            = Object.entries(SPECIES).map(([name, { forms }]) => ({
  name,
  forms: ['regular', ...Object.keys(forms)],
}))
/**
 * The species and form a text spells, among all there are, for where no list is at hand. The windows ask as they are
 * drawn: so without `indexOf`, which takes too long the first time, and with it names run together (`raichualola`).
 */
export function namedKind(text        )              {
  const words = slug(text).split('-').filter(Boolean)
  return words.length <= MAX_QUERY_WORDS ? exact(EVERY, words) : null
}

// Only an exact spelling picks a Pokémon; a near miss or a partial name comes back as a guess to confirm. `typed`: the
// query as typed, for the answer that names it.
export function lookup(list           , words          , typed         )         {
  if (words.length > MAX_QUERY_WORDS) return { error: `No Pokémon called "${typed ?? words.join(' ')}".` }
  const pick = namedPick(list, words)
  if (pick) return { pick }
  const guess = closestPick(list, words, typed)
  return typeof guess === 'string' ? { error: guess } : { guess }
}

// What a query names among every species and form, read one way by every command that catches or summons one:
// `shiny` anywhere asks for a shiny one; words spelling a name right but spaced apart (`porygon 2`) are that name; a
// near miss is a guess to confirm. No name (nothing, or `shiny` alone) leaves the pick to the caller (null); words of
// symbols only name no Pokémon. An answer quotes the query as typed.
export function readName(
  list           ,
  query        ,
)                                                                                                        {
  const words = slug(query).split('-').filter(Boolean)
  const wantsShiny = words.includes('shiny')
  const named = words.filter(w => w !== 'shiny')
  if (!words.length && query.trim()) return { error: `No Pokémon called "${query.trim()}".` }
  if (!named.length) return { pick: null, wantsShiny }
  const typed = query
    .trim()
    .split(/\s+/)
    .filter(t => slug(t) !== 'shiny')
    .join(' ')
  const found = lookup(list, named, typed)
  if ('error' in found) return found
  return { ...found, wantsShiny }
}

// The item a give most likely meant when none is spelled exactly (`thunderstone`, `upgrade`, `fire ston`): a run of
// words at the front or the back a near miss of an item's id or name, the closest one, and the words left over for
// the Pokémon. Null when nothing is close.
export function guessItem(
  words          ,
  isWanted                          = () => true,
)                                        {
  let best                                                   = null
  for (let n = words.length; n > 0; n--) {
    const splits                         = [
      [words.slice(0, n), words.slice(n)],
      [words.slice(words.length - n), words.slice(0, words.length - n)],
    ]
    for (const [run, rest] of splits) {
      const wanted = run.join('-')
      for (const item of ITEMS.filter(isWanted))
        for (const name of new Set([item.id, slug(item.name)])) {
          const d = distance(wanted, name, typos(wanted))
          if (d <= typos(wanted) && (!best || d < best.d)) best = { item, rest, d }
        }
    }
  }
  return best && { item: best.item, rest: best.rest }
}

// The words that pick `p` exactly: "charizard mega x". A party member, which has no dex number, spells the same way.
export const spell = (p                                      ) =>
  [p.species, ...(p.form === 'regular' ? [] : [toldForm(p.form)])].join(' ').replace(/-/g, ' ')
// Of Rapid Strike Urshifu the sprites have only the giant one.
export const toldForm = (form        ) => (form === 'starter' ? 'partner' : form.replace('-gmax', ''))

// Any species; now and then one of its alternate forms.
export function randomPick(list           , rand = Math.random)       {
  const dex = Math.floor(rand() * list.length)
  const forms = list[dex]?.forms.filter(f => f !== 'regular') ?? []
  const form = forms.length && rand() < FORM_CHANCE ? forms[Math.floor(rand() * forms.length)] : undefined
  return pickOf(list, dex, form)
}
