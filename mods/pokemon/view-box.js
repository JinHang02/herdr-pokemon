// The PC Box: every boxed Pokémon in one list, and beside the chosen one the party of three, each with its own Swap.
import { h_flex, v_flex } from 'gpui-base'
import { div } from 'gpui-kit'
                                                

                                                                           
import { isNo, soughtIn } from './game/desk-read.js'
import { stagesOf } from './game/evolutions.js'
import { nicknameError } from './game/nickname.js'
import { MAX_BOX, MAX_PARTY, speciesName, titleCase } from './game/save.js'
                                        
import { SPECIES } from './game/species-data.js'
import {
  artwork,
  button,
  card,
  cardFace,
  chips,
  count,
  dropPlace,
  empty,
  field,
  header,
  message,
  note,
  paintOf,
  row,
  section,
  select,
  side,
  top,
  typeIcon,
} from './kit.js'
                                                                                                 
                                                                                 

                                
                                           
              
                
                             
                                                 
                              
                                                                       
                          
                                  
                           
                                                                                                      
                           
                           
                           
                                                        
                           
                                                                       
                                 
                                     
                              
                                          
               
 
                             

const [LIST, PARTY] = ['list', 'party']
const CLEAN = { sort: 'box', type: '', region: '', only: '' }         
const NAMES = Object.keys(SPECIES)
// More of one kind than this are looked through in the list.
const MOST_TWINS = 12
const NEEDS_ONE = 'Your party needs at least one.'

// ── Who is there ──

const plain = (text        ) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9♀♂]/g, '')
// All that can be seen of one on its card.
const looksOf = (m     ) => [m.name, m.level, m.gender, m.isShiny, m.held?.id].join()
              
                        
                         
                            
                           
                                            
                                  
                             
 
const known = new WeakMap             ()
function read(desk      )        {
  const was = known.get(desk)
  if (was) return was
  const now        = {
    byId: new Map(),
    words: new Map(),
    looks: new Map(),
    kinds: new Map(),
    types: new Set(desk.box.flatMap(m => m.types)),
    regions: new Set(desk.box.map(m => m.region)),
  }
  for (const m of [...desk.party, ...desk.box]) {
    now.byId.set(m.id, m)
    now.words.set(m, plain(m.name) + (m.name === m.kind ? '' : ` ${plain(m.kind)}`))
    if (m.place === 'box') now.looks.set(looksOf(m), (now.looks.get(looksOf(m)) ?? 0) + 1)
    const kind = now.kinds.get(m.species)
    if (kind) kind.push(m)
    else now.kinds.set(m.species, [m])
  }
  known.set(desk, now)
  return now
}
export const monOf = (desk      , id        ) => read(desk).byId.get(id)
/** Party and box, the highest level first. */
export const twinsOf = (desk      , m     ) =>
  [...(read(desk).kinds.get(m.species) ?? [])].sort((a, b) => b.level - a.level)
/** Its place in the box, when another there looks just the same. */
export const placeIfAlike = (desk      , m     ) =>
  m.place === 'box' && read(desk).looks.get(looksOf(m))  > 1 ? `no. ${m.at + 1}` : undefined

const called = (m     ) => `${m.name} Lv ${m.level}`
/** In one sentence, for a screen reader. */
export const speechOf = (m     ) =>
  [
    m.name,
    m.name !== m.kind && m.kind,
    `level ${m.level}`,
    m.gender,
    m.isShiny && 'shiny',
    m.held && `holding ${m.held.name}`,
    m.place === 'box' ? `in the box, number ${m.at + 1}` : m.at ? 'in your party' : 'leads your party',
  ]
    .filter(Boolean)
    .join(', ')

// ── The list ──

const lower = new Map                ()
const sortKey = (name        ) => lower.get(name) ?? (lower.set(name, name.toLowerCase()), lower.get(name) )
const byLevel = (a     , b     ) => b.level - a.level
const SORTS                                                                       = {
  level: byLevel,
  number: (a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || byLevel(a, b),
  name: (a, b) => {
    const [x, y] = [sortKey(a.name), sortKey(b.name)]
    return x < y ? -1 : x > y ? 1 : byLevel(a, b)
  },
}

// What is typed looks through all of them again.
const kindOf = (s          ) => (s.q.trim() ? undefined : s.species)

function list(s          , desk      )          {
  const { words } = read(desk)
  const typed = s.q.trim()
  const species = kindOf(s)
  const want = plain(soughtIn(typed)) || typed
  const fits = (m     ) =>
    species
      ? m.species === species
      : (!want || words.get(m) .includes(want) || isNo(want, m.number ?? 0)) &&
        (!s.type || m.types.includes(s.type)) &&
        (!s.region || m.region === s.region) &&
        (!s.only || (s.only === 'shiny' ? m.isShiny : m.held !== undefined))
  const box = desk.box.filter(fits)
  if (s.sort === 'box') box.reverse()
  else box.sort(SORTS[s.sort])
  const keys = box.map(m => m.id)
  // Found by name though it isn't in the box: nobody has to wonder where it went.
  const party = want && !s.aim ? desk.party.filter(fits).map(m => m.id) : []
  if (!party.length) return [{ keys }]
  return [
    { title: 'In your party', keys: party },
    { title: 'In your box', keys },
  ]
}

/** What stands in the list's place while it is empty. `isAll`: no filter is to blame. */
export function nothing(s          , desk      )                                                   {
  const species = kindOf(s)
  if (species) return { title: `No ${speciesName(species)} in your box`, isAll: false }
  const on = [
    s.q.trim() && `“${s.q.trim()}”`,
    s.type && titleCase(s.type),
    s.region && regionOf(desk, s.region)?.name,
    s.only && (s.only === 'shiny' ? 'Shiny' : 'Has item'),
  ].filter(Boolean)            
  if (desk.box.length && on.length) {
    const last = on.pop()
    return { title: `Nothing for ${on.length ? `${on.join(', ')} and ` : ''}${last}`, isAll: false }
  }
  const text = desk.party.length
    ? 'When your party has three, new catches come here.'
    : 'It fills with the Pokémon you catch.'
  return { title: 'Your box is empty', text, isAll: true }
}
const regionOf = (desk      , id        ) => desk.regions.find(r => r.id === id)

// ── What can be done ──

/** What a swap or a move will do, before it is done. `out`: who leaves; nobody without. */
export function joins(m     , out                 , desk      , isTold         )         {
  return [
    `${called(m)} joins${out?.at === 0 ? ' and leads' : ''}.`,
    out ? `${called(out)} goes to the box${out.held ? ` with its ${out.held.name}` : ''}.` : 'Nobody leaves.',
    out && !isTold && 'Boxed ones earn no XP.',
    desk.isAuto && !desk.isResting && m.ready === 'yes' && 'It may evolve as soon as it joins.',
  ]
    .filter(Boolean)
    .join(' ')
}

const PLACES = ['lead', 'second', 'third']
                                                                  
/** The party's three places, each with what a press there does with the chosen one of the box. */
export function slotsOf(s          , desk      )         {
  const m = monOf(desk, s.at)
  const { party } = desk
  return Array.from({ length: Math.max(MAX_PARTY, party.length) }, (_, i)       => {
    const mon = party[i]
    const isAimed = mon !== undefined && mon.id === s.aim
    if (m?.place !== 'box') return { ...(mon ? { mon } : {}), isAimed }
    if (!mon) return { choice: { label: 'Move to party', act: { do: 'move', id: m.id, to: 'party' } }, isAimed }
    const isAlike = party.some(o => o !== mon && o.name === mon.name && o.level === mon.level)
    const label = `Swap with ${mon.name}, Lv ${mon.level}${isAlike ? `, ${PLACES[i]}` : ''}`
    return { mon, choice: { label, act: { do: 'swap', out: mon.id, in: m.id } }, isAimed }
  })
}

const askOf = ({ into, item }        ) => ['evolve', into.number, into.form, item?.id].filter(Boolean).join(' ')
const intoName = (into      ) => into.name ?? `No. ${into.number}`
const orOf = (names          ) =>
  names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`

// It is held against every species' name, too slow for more than once a letter.
let checked                                                                          
/** Why what is typed can't be its nickname; null when it can. */
export function badName(name        , m     , desk      )                {
  if (checked?.name === name && checked.id === m.id && checked.desk === desk) return checked.why
  // Of a save it looks at the nicknames alone.
  const nicked = (list       ) => list.map(o => ({ id: o.id, ...(o.name === o.kind ? {} : { nickname: o.name }) }))
  const save = { party: nicked(desk.party), box: nicked(desk.box) }                   
  const why = nicknameError(save, { id: m.id }                         , name, NAMES)
  checked = { name, id: m.id, desk, why }
  return why
}
/** What becomes of the nickname being typed: nothing when it is as it was. */
export function namedBy(s          , desk      )                                                                  {
  const m = monOf(desk, s.at)
  const name = s.name?.normalize('NFKC').trim()
  if (!m || name === undefined || name === (m.name === m.kind ? '' : m.name)) return {}
  const off = badName(name, m, desk)
  return off ? { off } : { act: { do: 'name', id: m.id, name } }
}

                       
                       
              
              
               
               
                                                                                     
                
                                         
                       
               
              
                
             
                
             
                                                                
                                              
               
                                                                 
               
 
/** Every button for the chosen one but those of the three places. Only with somebody chosen. */
export function actionsOf(s          , desk      )          {
  const m = desk.detail(s.at) 
  const { id, off } = m
  const isIn = m.place === 'party'
  const nick = m.name === m.kind ? '' : m.name
  const isStill = m.held?.id === 'everstone'
  const all = m.growth ?? []
  const owned = all.filter(g => !g.item || g.item.count > 0)
  const grow = (isIn ? owned : []).map((g)        => {
    const isOne = owned.filter(o => o.item?.id === g.item?.id).length === 1
    const verb = g.item ? `Use ${g.item.name}` : 'Evolve'
    const label = isOne ? verb : `${verb}${g.item ? ':' : ' into'} ${intoName(g.into)}`
    return { label, ...(g.off ? { off: g.off } : {}), set: { ask: askOf(g) } }
  })
  const missing = isIn ? all.flatMap(g => (g.item && !g.item.count ? [g.item] : [])) : []
  const lacks = missing
    .filter((it, i) => missing.findIndex(o => o.id === it.id) === i)
    .map((it)        => ({ label: it.name, go: { to: 'mart', at: it.id } }))
  const works = !isIn && owned.find(g => g.item)?.item
  const withOff = (choice       , why         )        => (why ? { ...choice, off: why } : choice)
  const take                    = m.held && withOff({ label: `Take ${m.held.name}`, act: { do: 'take', id } }, off.take)
  const canGrow = m.number !== null && stagesOf(m.species, m.form, m.gender).length > 0
  const release = withOff({ label: 'Release…', isBad: true, set: { ask: 'release' } }, off.release)
  const item =
    !isIn || !isStill
      ? (take ?? (isIn ? { label: 'Give item', set: { edit: 'item'         , name: undefined } } : undefined))
      : undefined
  const { candy } = m
  const becomes = candy && candy.into.length ? orOf(candy.into.map(into => into.name ?? '???')) : ''
  const why = [
    ...grow.map(c => c.off),
    item?.off,
    release.off,
    m.number === null && 'This one came from a newer version of the game. It is safe here. Update to see it.',
  ]
  return {
    ...(isIn
      ? {
          swap: withOff(
            {
              label: 'Swap with a boxed one',
              // A search that found only the party would leave nobody to pick.
              set: { ...(list(s, desk).at(-1) .keys.length ? {} : { ...CLEAN, q: '', species: undefined }), aim: id },
            },
            off.swap,
          ),
          lead: withOff(
            { label: m.at ? 'Make lead' : 'Leads now', act: { do: 'move', id, to: 'party', at: 0 } },
            off.lead,
          ),
          toBox: withOff({ label: 'Move to box', act: { do: 'move', id, to: 'box' } }, off.toBox),
        }
      : {}),
    grow,
    lacks,
    ...(candy
      ? {
          candy: {
            choice: withOff({ label: 'Use Rare Candy', act: { do: 'candy', id, level: candy.level } }, candy.off),
            text:
              candy.off ??
              `Becomes Lv ${candy.level}${becomes ? ` and ${desk.isAuto ? 'evolves' : 'can then evolve'} into ${becomes}` : ''}. You have ${desk.bag.find(b => b.id === 'rare-candy')?.count}. This can't be undone.`,
          },
        }
      : {}),
    ...(isIn && canGrow
      ? {
          still: isStill
            ? { label: 'Let it evolve', act: { do: 'take', id } }
            : { label: 'Stop it evolving', act: { do: 'give', id, item: 'everstone' } },
        }
      : {}),
    ...(item ? { item } : {}),
    gifts: isIn
      ? desk.bag
          .filter(b => b.kind === 'hold' && b.count > 0)
          .map(b => ({ label: `${b.name}, ${b.count} in bag`, act: { do: 'give', id, item: b.id } }))
      : [],
    name: {
      label: nick ? 'Change nickname' : 'Give nickname',
      set: { name: nick, sent: undefined, held: undefined, edit: undefined },
    },
    release,
    ...(m.number === null ? {} : { dex: { label: 'Open in Pokédex', go: { to: 'dex', at: `${m.number}` } } }),
    how: [
      m.evolves.startsWith('evolves') && !grow.length && !lacks.length
        ? !isIn && m.ready === 'yes'
          ? 'Ready to evolve. Swap it into your party first.'
          : `E${m.evolves.slice(1)}.`
        : '',
      works ? `Your ${works.name} works on ${m.name}. Swap it into your party first.` : '',
    ].filter(Boolean),
    // The line under the party says this one.
    why: [...new Set(why)].filter((w)              => Boolean(w) && w !== NEEDS_ONE),
  }
}

/** What the fixed line says while nothing has happened. `off`: why nothing can be changed. */
export function restOf(s          , desk      , off               )         {
  const m = monOf(desk, s.at)
  if (off) return `${off} Changes are off for now.`
  if (!desk.party.length) return 'Your party is empty.'
  if (!m) return 'Your party is up to date.'
  if (m.place === 'box') return desk.party.length < MAX_PARTY ? 'There is room in your party.' : 'You can undo a swap.'
  const why = desk.detail(m.id)?.off.toBox
  if (why === NEEDS_ONE) return "Your party needs at least one, so this one can't move or be released."
  return why ?? 'Swaps and moves can be undone.'
}

// Once asked it stays as it was asked, though night falls or its stone is used up elsewhere: the game does just that, or
// says why it can't.
let asked                                            = { of: '', question: null }
function question(s          , desk      )                  {
  const m = desk.detail(s.at)
  if (!m || !s.ask) return null
  const of = `${m.id} ${s.ask}`
  if (asked.of !== of) asked = { of, question: null }
  return (asked.question = questionOf(s, m, desk) ?? asked.question)
}
function questionOf(s          , m           , desk      )                  {
  const as = `${m.species}|${m.form}`
  if (s.ask === 'release') {
    if (m.off.release) return null
    const isOnly = twinsOf(desk, m).length === 1
    const text = [
      m.isShiny && 'It is shiny.',
      isOnly && `It is your only ${speciesName(m.species)}.`,
      "It goes back to the wild. This can't be undone.",
      m.held && m.held.id !== 'everstone' && `Its ${m.held.name} goes back to your bag.`,
    ]
    return {
      title: `Release ${m.name}, Lv ${m.level}?`,
      text: text.filter(Boolean).join(' '),
      keep: 'Keep',
      yes: `Release ${m.name}`,
      isBad: true,
      act: { do: 'release', id: m.id, as, name: m.name, place: m.place },
    }
  }
  const way = m.place === 'party' ? m.growth?.find(g => !g.off && g.item?.count !== 0 && askOf(g) === s.ask) : undefined
  if (!way) return null
  const { into, item } = way
  const text = [
    into.name ? `It becomes ${into.name}.` : "You haven't seen what it becomes yet.",
    "It can't change back.",
    item && `This uses one ${item.name}.`,
  ]
  return {
    title: `Evolve ${m.name}?`,
    text: text.filter(Boolean).join(' '),
    keep: 'Not now',
    yes: `Evolve ${m.name}`,
    act: {
      do: 'evolve',
      id: m.id,
      into: { number: into.number, form: into.form },
      ...(item ? { item: item.id } : {}),
      as,
    },
  }
}

function menu(s          , desk      )          {
  if (!monOf(desk, s.at)) return []
  const a = actionsOf(s, desk)
  const slots = slotsOf(s, desk).flatMap(({ choice }) => choice ?? [])
  // Two empty places are one move.
  const swaps = slots.filter((c, i) => slots.findIndex(o => o.label === c.label) === i)
  const rest = [a.swap, a.lead, a.toBox, ...a.grow, a.candy?.choice, a.still, a.item, a.name, a.dex, a.release]
  return [...swaps, ...rest].filter((c)             => c !== undefined && !c.off)
}

const still = ({ name: _, edit: _e, over: _o, partner: _p, isAtParty: _i, ...s }          )           => s

// ── Dragging ──

/** What it does to drop one there: whom it leaves chosen, and the words for it. Null: nothing. */
export function dropOf(id        , { zone, key }      , desk      , isTold         ) {
  const m = monOf(desk, id)
  const on = monOf(desk, key)
  if (!m || on === m) return null
  const swap = (out     , joiner     ) => ({
    at: joiner.id,
    act: { do: 'swap', out: out.id, in: joiner.id }              ,
    text: joins(joiner, out, desk, isTold),
  })
  if (m.place === 'box') {
    if (on) return on.place === 'party' ? swap(on, m) : null
    if (zone !== PARTY) return null
    return { at: id, act: { do: 'move', id, to: 'party' }              , text: joins(m, undefined, desk, isTold) }
  }
  if (on) return on.place === 'box' ? swap(m, on) : null
  if (zone === PARTY || desk.detail(id)?.off.toBox) return null
  const next = m.at ? '' : ` ${desk.party[1] .name} leads then.`
  return { at: id, act: { do: 'move', id, to: 'box' }              , text: `${called(m)} goes to the box.${next}` }
}

// ── Drawing ──

                          
const AFTER_SWAP = /^swap-/
const cap = (word        ) => word[0] .toUpperCase() + word.slice(1)

const pictureFor = (
  { ui, picture }     ,
  m                                               ,
  size = ui.size.picture,
)          => ({
  path: picture(m.species, {
    size,
    ...(m.form ? { form: m.form } : {}),
    isShiny: m.isShiny === true,
    gender: m.gender ?? null,
  }),
  mark: m.types[0] ? typeIcon(m.types[0]) : 'ask',
})

const marksOf = (m     )             => [
  ...(m.held ? ['item'         ] : []),
  ...(m.isShiny ? ['shiny'         ] : []),
  ...(m.gender ? [m.gender] : []),
]
const faceOf = (hands     , m     )                            => ({
  marks: marksOf(m),
  picture: pictureFor(hands, m),
  name: m.name,
})

const press = (hands     , id        , choice       , how                       = {}) =>
  button(hands.ui, { id, isSmall: true, ...hands.deal(choice), ...how })
const wrapped = (children           ) => h_flex().flex_wrap().gap(8).items_center().children(children)

const doDrop = (hands     , drop                           ) => {
  if (drop && hands.act(drop.act))
    hands.set({ at: drop.at, aim: undefined, over: undefined, ...(drop.act.do === 'swap' ? { isTold: true } : {}) })
}
const showAll = (hands     ) => {
  if (hands.isLinked) hands.unlink()
  hands.set({ ...CLEAN, q: '', species: undefined })
}

function left(hands     )            {
  const { desk, s, ui } = hands
  const { size } = ui
  const species = kindOf(s)
  const groups = list(s, desk)
  const found = groups.at(-1) .keys.length
  const isAll = !species && !s.q.trim() && !s.type && !s.region && !s.only
  const isInParty = !found && groups.length > 1
  const aim = desk.party.find(m => m.id === s.aim)
  const has = read(desk)
  const types = [...has.types].filter(t => t !== s.type)
  const only = (id                  , label        ) => ({
    id,
    label,
    icon: id,
    isOn: s.only === id,
    onPress: () => hands.set({ only: s.only === id ? '' : id }),
  })
  const filters = species
    ? chips(ui, {
        id: 'only',
        label: 'What is shown',
        chips: [
          {
            id: 'kind',
            label: `Only ${speciesName(species)}`,
            icon: 'x',
            isOn: true,
            onPress: () => (hands.isLinked ? hands.unlink() : hands.set({ species: undefined })),
          },
        ],
      })
    : h_flex()
        .flex_wrap()
        .gap(5)
        .items_center()
        .child(
          select(ui, {
            id: 'type',
            label: 'Type',
            value: s.type,
            options: [
              { value: '', label: 'All types' },
              ...[...types, ...(s.type ? [s.type] : [])].sort().map(t => ({ value: t, label: cap(t) })),
            ],
            onPick: type => hands.set({ type }),
          }),
        )
        .child(
          select(ui, {
            id: 'region',
            label: 'Region',
            value: s.region,
            options: [
              { value: '', label: 'All regions' },
              ...desk.regions
                .filter(r => r.id === s.region || has.regions.has(r.id))
                .map(r => ({ value: r.id, label: r.name })),
            ],
            onPick: region => hands.set({ region }),
          }),
        )
        .child(chips(ui, { id: 'only', label: 'Only some', chips: [only('shiny', 'Shiny'), only('item', 'Has item')] }))
  const end = isInParty
    ? count(ui, '', 'In your party')
    : isAll
      ? count(ui, `${found}`, `of ${MAX_BOX}`)
      : count(ui, `${found}`, `found of ${desk.box.length}`)
  const hint = aim
    ? message(ui, {
        kind: 'hint',
        text: `Pick the one who takes ${aim.name}'s place`,
        action: { id: 'noaim', label: 'Cancel', onPress: () => hands.set({ aim: undefined }) },
      })
    : desk.box.length >= MAX_BOX && desk.party.length >= MAX_PARTY
      ? message(ui, { kind: 'hint', text: "Your box is full. Release one, or you can't catch more." })
      : null
  const none = nothing(s, desk)
  return [
    top(ui, [
      header(ui, { title: 'PC Box', back: hands.back, end }),
      h_flex()
        .gap(size.isSmall ? 6 : 8)
        .child(field(ui, { id: 'search', field: hands.field('q'), label: 'Search your Pokémon', leadsTo: LIST }))
        .child(
          select(ui, {
            id: 'sort',
            label: 'Sort by',
            value: s.sort,
            options: [
              { value: 'box', label: 'Box order' },
              { value: 'level', label: 'Highest level' },
              { value: 'number', label: 'Number' },
              { value: 'name', label: 'Name' },
            ],
            onPick: sort => hands.set({ sort: sort                     }),
          }),
        ),
      filters,
    ]),
    ...(hint ? [div().flex_none().px(size.pad).pb(6).child(hint)] : []),
    found || isInParty
      ? hands.list({ label: 'In your box', zone: LIST })
      : empty(ui, {
          title: none.title,
          ...(none.text ? { text: none.text } : {}),
          ...(none.isAll ? {} : { action: { label: `Show all ${desk.box.length}`, onPress: () => showAll(hands) } }),
        }),
  ]
}

// The three, each over its own press, in one place whoever is chosen.
function party(hands     , m      , a          )          {
  const { desk, s, ui } = hands
  const { size, p } = ui
  const slots = slotsOf(s, desk)
  const aimed = slots.findIndex(slot => slot.isAimed)
  const isBoxed = m?.place === 'box'
  const height = size.isSmall ? 90 : 104
  const cards = slots.map(({ mon }, i) => {
    if (mon)
      return card(ui, {
        ...faceOf(hands, mon),
        speech: speechOf(mon),
        id: mon.id,
        zone: PARTY,
        height,
        isChosen: mon === m,
        sub: `${mon.at ? '' : 'Lead, '}Lv ${mon.level}`,
        onPress: () => hands.set({ ...still(s), at: mon.id, aim: undefined }),
        menu: () => {
          hands.set({ ...still(s), at: mon.id, aim: undefined })
          return menu({ ...s, at: mon.id }, desk).map(c => hands.deal(c))
        },
      })
    const spot = { zone: PARTY, key: `empty ${i}` }
    const isOver = ui.dragOf(PARTY, spot.key) === 'over'
    return dropPlace(
      ui,
      h_flex()
        .flex_1()
        .min_w(0)
        .h(height)
        .items_center()
        .justify_center()
        .rounded(size.isSmall ? 14 : 18)
        .border(2)
        .border_dashed()
        .border_color(isOver ? p.ink : p.muted)
        .when(isOver, el => el.bg(p.family.box.fill).text_color(p.family.box.ink))
        .when(!isOver, el => el.text_color(p.muted))
        .text_size(size.text.label)
        .child('Empty'),
      spot,
    )
  })
  // Only what is come upon counts: of the one left behind Herdr may tell later.
  const point = (over                    , cx         ) => (hands.set({ over }), cx.notify())
  const swapOf = ({ mon, choice, isAimed }      , i        ) => {
    const deal = hands.deal(choice )
    return h_flex()
      .id(`over-${i}`)
      .on_hover((isOver, cx) => isOver && point(`${i} ${s.at}`, cx))
      .child(
        press(hands, `swap-${i}`, choice , {
          ...(deal.isWaiting ? {} : { label: mon ? 'Swap' : 'Move here' }),
          speech: deal.label,
          group: 'swaps',
          // The last place, not the lead's: that is the dearest one to change by mistake.
          isOn: aimed < 0 ? i === MAX_PARTY - 1 : isAimed,
          kind: s.aim && !isAimed ? 'quiet' : 'main',
          isWide: true,
          ...(mon && !size.isSmall ? { icon: 'swap'          } : {}),
          onPress: cx => {
            if (deal.off) return
            // Done with: the keyboard stays, and Escape is for the next layer.
            wasAtParty = false
            hands.set({
              aim: undefined,
              over: undefined,
              isAtParty: undefined,
              ...(mon ? { isTold: true          } : {}),
            })
            deal.onPress(cx)
          },
        }),
      )
  }
  const acts = ({ swap, lead, toBox }         ) => {
    const aiming = hands.deal(swap )
    return h_flex()
      .gap(8)
      .child(
        press(hands, 'aim', swap , {
          kind: 'main',
          speech: aiming.label,
          off: swap .off ?? hands.off ?? undefined,
          ...(size.isSmall ? { label: 'Swap' } : {}),
          onPress: cx => (aiming.onPress(cx), ui.go(LIST, cx)),
        }),
      )
      .child(press(hands, 'lead', lead , { isWide: true }))
      .child(press(hands, 'tobox', toBox , { isWide: true }))
  }
  const title = !isBoxed
    ? 'Your party'
    : desk.party.length < MAX_PARTY
      ? `Put ${m.name} in your party:`
      : `Swap ${m.name} into your party, with:`
  return section(ui, title, [
    h_flex()
      .id('party')
      .gap(8)
      .when(isBoxed, el => el.on_hover((isOver, cx) => !isOver && point(undefined, cx)))
      .children(
        cards.map((el, i) =>
          v_flex()
            .flex_1()
            .min_w(0)
            .p(4)
            .gap(6)
            .rounded(size.isSmall ? 14 : 18)
            .bg(p.ground)
            // In a row of its own, as a share of a column would be its height.
            .child(
              h_flex()
                .id(`card-${i}`)
                .when(isBoxed, el => el.on_hover((isOver, cx) => isOver && point(undefined, cx)))
                .child(el),
            )
            .when(isBoxed, el => el.child(swapOf(slots[i] , i))),
        ),
      ),
    ...(a && !isBoxed ? [acts(a)] : []),
  ])
}

/** What a press on the part pointed at would do. */
function previewOf({ desk, s, ui }     )                     {
  if (ui.drag?.isOn)
    return (ui.drag.over && dropOf(ui.drag.from.key, ui.drag.over, desk, Boolean(s.isTold))?.text) ?? undefined
  const m = monOf(desk, s.at)
  if (m?.place !== 'box') return
  const byKey = ui.isByKeys && AFTER_SWAP.test(ui.at) ? ui.at.slice(5) : undefined
  const over = s.over?.endsWith(` ${s.at}`) ? s.over.split(' ')[0] : undefined
  const aimed = desk.party.findIndex(o => o.id === s.aim)
  const i = over ?? byKey ?? (aimed < 0 ? undefined : aimed)
  return i === undefined ? undefined : joins(m, desk.party[Number(i)], desk, Boolean(s.isTold))
}

// Registered once a field: Enter is told by the field itself, not by a key.
const heard = new WeakSet       ()
let onEnter                           = () => {}
function naming(hands     , m     )          {
  const { desk, s, ui } = hands
  const line = hands.field('name')
  const { act, off } = namedBy(s, desk)
  const close = (cx         ) => (hands.set({ name: undefined }), ui.go('nick', cx))
  // It stays open until the save has the name (`draw`): it may be refused.
  const save = (cx         )          => {
    // A letter typed in the same moment isn't drawn yet.
    const name = line.text
    const { act, off } = namedBy({ ...s, name }, desk)
    if (off || hands.off) return false
    if (!act) close(cx)
    else if (!hands.act(act)) return false
    else hands.set({ sent: name })
    return true
  }
  onEnter = save
  if (!heard.has(line)) {
    heard.add(line)
    line.input.on('submit', (_e, cx) => (onEnter(cx), cx.notify()))
  }
  const input = field(ui, { id: 'name', field: line, label: `Nickname for ${m.name}` })
  ui.stops.at(-1) .press = save
  return (
    section(ui, 'Nickname', [
      h_flex()
        .gap(8)
        .child(input)
        .child(
          button(ui, {
            id: 'save',
            label: 'Save',
            ...(act && hands.deal({ label: 'Save', act })),
            kind: 'main',
            isSmall: true,
            ...(off ? { off } : {}),
            onPress: save,
          }),
        )
        .child(
          button(ui, {
            id: 'cancel',
            label: 'Cancel',
            isSmall: true,
            onPress: close,
          }),
        ),
      note(
        ui,
        off ? { text: off, kind: 'bad' } : { text: `One word, up to 12 letters and digits. Empty means ${m.kind}.` },
      ),
    ])
      .id('naming')
      // Clicked away: the click only saves it, or shows why it can't be. Clicked again, it is left.
      .on_mouse_down_out(({ local_position: at }, cx) => {
        const name = line.text
        const { act, off } = namedBy({ ...s, name }, desk)
        if ((!act && !off) || s.held === name) close(cx)
        // In the list a click changes nothing that was saved: it chooses another one as well.
        else if (!save(cx) || !at || at.x >= 0) {
          cx.stop_propagation()
          hands.set({ held: name })
        }
        cx.notify()
      })
  )
}

function gifts(hands     , m     , a         )          {
  const { ui } = hands
  const shelf       = { to: 'mart', at: 'metal-coat' }
  const done        = { label: 'Cancel', set: { edit: undefined } }
  return section(ui, `Give ${m.name} an item`, [
    a.gifts.length
      ? wrapped(
          a.gifts.map((gift, i) => {
            const deal = hands.deal(gift)
            const onPress                         = cx => (
              hands.set({ edit: undefined }),
              deal.onPress(cx),
              ui.go('item', cx)
            )
            return press(hands, `gift-${i}`, gift, { onPress })
          }),
        )
      : note(ui, { text: 'Nothing in your bag can be held.' }),
    wrapped([
      press(hands, 'tohold', { label: 'Buy one in the Mart', go: shelf }, { kind: 'link' }),
      press(hands, 'noitem', done, {
        kind: 'link',
        onPress: cx => (hands.set({ edit: undefined }), ui.go('item', cx)),
      }),
    ]),
  ])
}

                                                
function care(hands     , m     , a         )        {
  const { desk, s, ui } = hands
  if (s.name !== undefined) return [() => naming(hands, m)]
  if (s.edit === 'item' && m.place === 'party') return [() => gifts(hands, m, a)]
  const twins = twinsOf(desk, m)
  const shown = twins.slice(0, MOST_TWINS)
  if (!shown.includes(m)) shown[MOST_TWINS - 1] = m
  const isReady = a.grow.some(c => !c.off)
  return [
    a.grow.length > 0 &&
      (() =>
        wrapped([
          ...(isReady
            ? [
                h_flex()
                  .flex_none()
                  .child(note(ui, { text: 'Can evolve', kind: 'good', icon: 'up' })),
              ]
            : []),
          ...a.grow.map((c, i) => press(hands, `grow-${i}`, c)),
        ])),
    a.lacks.length > 0 &&
      (() =>
        wrapped([
          div().text_size(ui.size.text.body).text_color(ui.p.ink).child('Evolves with:'),
          ...a.lacks.map((c, i) => press(hands, `lack-${i}`, c, { kind: 'link' })),
        ])),
    ...a.how.map(text => () => note(ui, { text })),
    a.candy !== undefined &&
      (() =>
        h_flex()
          .gap(12)
          .items_center()
          .child(press(hands, 'candy', a.candy .choice))
          .child(
            div()
              .flex_1()
              .min_w(0)
              .text_size(ui.size.text.label)
              .line_height('17px')
              .text_color(ui.p.ink)
              .child(a.candy .text),
          )),
    () =>
      wrapped([
        ...(a.item ? [press(hands, 'item', a.item, { off: a.item.off ?? hands.off ?? undefined })] : []),
        ...(a.still ? [press(hands, 'still', a.still)] : []),
        press(hands, 'nick', a.name, { off: hands.off ?? undefined }),
        press(hands, 'release', a.release, a.release.off || !hands.off ? {} : { off: hands.off }),
      ]),
    ...a.why.map(text => () => note(ui, { text })),
    twins.length > 1 && [
      () => section(ui, `Compare your ${twins.length} ${speciesName(m.species)}`, []),
      ...shown.map(
        o => () =>
          row(ui, {
            id: `twin-${o.id}`,
            title: o.name,
            cells: [
              `Lv ${o.level}`,
              ...marksOf(o)
                .reverse()
                .map(icon => ({ icon })),
              o.place === 'party' ? 'Party' : `Box, no. ${o.at + 1}`,
            ],
            speech: speechOf(o),
            isChosen: o === m,
            onPress: () => hands.set({ ...still(s), at: o.id }),
          }),
      ),
      ...(twins.length > MOST_TWINS
        ? [
            () =>
              press(
                hands,
                'twins',
                { label: 'See all of them in the box', go: { to: 'box', species: m.species, at: m.id } },
                { kind: 'link' },
              ),
          ]
        : []),
    ],
  ]
}

// The first minute: whom to begin with, chosen once.
function partners(hands     , { region, choices }                              )        {
  const { desk, s, ui } = hands
  const one = choices.find(c => c.species === s.partner)
  const first = region === 'kanto' && !desk.party.length ? 'first' : regionOf(desk, region)?.name
  const choice        = {
    label: one ? `Choose ${one.name}` : 'Pick one above',
    ...(one ? {} : { off: 'Pick one of the three first.' }),
    act: { do: 'partner', region, species: one?.species ?? '' },
  }
  return [
    () =>
      section(ui, `Choose your ${first} partner`, [
        h_flex()
          .gap(8)
          .children(
            choices.map(c =>
              card(ui, {
                id: `partner-${c.species}`,
                picture: pictureFor(hands, c),
                name: c.name,
                sub: c.types.map(cap).join(', '),
                isChosen: c === one,
                speech: `${c.name}, ${c.types.join(' and ')}`,
                onPress: () => hands.set({ partner: c.species }),
              }),
            ),
          ),
        h_flex()
          .pt(6)
          .child(press(hands, 'partner', choice, { kind: 'main', isWide: true, isSmall: false })),
        note(ui, { text: 'You choose once. The other two can still turn up in the wild.' }),
      ]),
  ]
}

// With nobody chosen there is no picture to leave room for: a low field, as high as the close button.
const bare = (ui    , title        ) =>
  h_flex()
    .flex_none()
    .h(ui.size.isSmall ? 56 : 72)
    .px(ui.size.isSmall ? 14 : 24)
    .items_center()
    .text_size(ui.size.isSmall ? 24 : 32)
    .font_bold()
    .text_color(paintOf([], ui.p.isDark).ink)
    .child(title)

function right(hands     )          {
  const { desk, s, ui } = hands
  const m = monOf(desk, s.at)
  const line = () => hands.line(restOf(s, desk, hands.off), previewOf(hands))
  if (!m) {
    const paint = paintOf([], ui.p.isDark)
    if (desk.partner && !desk.party.length && !desk.box.length)
      return side(ui, { paint, art: bare(ui, 'Your partner'), parts: [...partners(hands, desk.partner), line] })
    const parts = [[() => party(hands), line], () => note(ui, { text: 'Choose a Pokémon to see it here.' })]
    return side(ui, { paint, art: bare(ui, 'Nobody chosen'), parts })
  }
  const place = m.place === 'box' ? `Box, no. ${m.at + 1}` : m.at ? 'In your party' : 'Leads your party'
  // Once a drawing: it is the dearest part of one.
  const a = actionsOf(s, desk)
  const { dex } = a
  const art = artwork(ui, {
    paint: paintOf(m.types, ui.p.isDark),
    picture: pictureFor(hands, m, ui.size.isSmall ? 123 : 208),
    over: dex ? `${speciesName(m.species)}, No. ${String(m.number).padStart(3, '0')}` : 'From a newer version',
    ...(dex ? { onOver: hands.deal(dex).onPress } : {}),
    name: m.name,
    types: m.types,
    facts: [
      { value: `Lv ${m.level}`, label: place },
      ...(m.gender ? [{ value: '', label: cap(m.gender), icon: m.gender }] : []),
      // Not a pill beside the types, which would lie over its face.
      ...(m.isShiny ? [{ value: '', label: 'Shiny', icon: 'shiny'          }] : []),
    ],
    isLow: true,
  })
  return side(ui, {
    paint: paintOf(m.types, ui.p.isDark),
    art,
    parts: [[() => party(hands, m, a), line], ...care(hands, m, a)],
  })
}

const drag = (hands     )           => {
  const { desk, s } = hands
  const drop = (from      , to      ) => dropOf(from.key, to, desk, Boolean(s.isTold))
  return {
    picture(from) {
      const m = !hands.off && monOf(desk, from.key)
      if (!m) return null
      const { path, mark } = pictureFor(hands, m)
      return path ?? `mods/pokemon/icons/${mark}.svg`
    },
    canDrop: (from, to) => drop(from, to) !== null,
    onDrop: (from, to) => doDrop(hands, drop(from, to)),
  }
}

let wasAtParty = false
// What was open to type or to pick in at the last drawing, and of whom.
let opened = ''
export const box                        = {
  start: desk => ({ at: (desk.box.at(-1) ?? desk.party[0])?.id ?? '', q: '', ...CLEAN }),
  arrive(s, { at, species }, desk) {
    const next           = { at: s.at, q: '', ...CLEAN, sort: s.sort, ...(s.isTold ? { isTold: true } : {}) }
    if (species) next.species = species
    const first = species && (list(next, desk)[0] .keys[0] ?? desk.party.find(m => m.species === species)?.id ?? '')
    return { ...next, at: at ?? first ?? s.at }
  },
  list,
  nameOf: (key, desk) => monOf(desk, key)?.name ?? null,
  choose: (s, key) => ({ ...still(s), at: key }),
  question,
  escape(s) {
    if (s.name !== undefined || s.edit) return { ...s, name: undefined, edit: undefined }
    if (s.isAtParty) return { ...s, isAtParty: undefined }
    return s.aim ? { ...s, aim: undefined } : null
  },
  leave(s) {
    const { aim: _, ...rest } = still(s)
    return rest
  },
  unsaved: (s, desk) => (s.name === s.sent ? undefined : namedBy(s, desk).act),
  menu,
  fields: { q: 'Search name or number', name: 'Nickname' },
  drag,
  // Of a joining one nobody has to leave for, it is all there is to say yes to.
  enter(hands) {
    const { desk, s, ui } = hands
    const m = monOf(desk, s.at)
    if (!m || hands.off) return
    ui.isByKeys = true
    ui.sideScroll.scroll_to_item(0)
    if (m.place === 'party') return void (ui.at = 'aim')
    const aimed = desk.party.find(o => o.id === s.aim)
    if (aimed || desk.party.length < MAX_PARTY)
      return doDrop(hands, dropOf(m.id, { zone: PARTY, key: aimed?.id ?? '' }, desk, true))
    // The last place, not the lead's: that is the dearest one to change by mistake.
    ui.at = `swap-${MAX_PARTY - 1}`
    hands.set({ isAtParty: true })
  },
  cell(key, hands, look) {
    const { desk, ui } = hands
    const m = monOf(desk, key)
    if (!m) return div()
    const alike = placeIfAlike(desk, m)
    return cardFace(ui, { ...faceOf(hands, m), corner: `Lv ${m.level}`, ...(alike ? { under: alike } : {}) }, look)
  },
  draw(given) {
    const { desk, ui } = given
    // With an empty box there is no list to choose from: the lead is shown, as right after the first partner joined.
    const lead = !desk.box.length && !monOf(desk, given.s.at) ? desk.party[0] : undefined
    // The save has the name that was typed: its field closes.
    const { name, sent } = given.s
    const { act, off } = namedBy(given.s, desk)
    const isNamed = name !== undefined && name === sent && !act && !off
    const next = { ...(lead ? { at: lead.id } : {}), ...(isNamed ? { name: undefined } : {}) }
    const s = { ...given.s, ...next }
    const hands = { ...given, s }
    // After the drawing: none may write to a field.
    if (lead || isNamed) queueMicrotask(() => given.set(next))
    const m = monOf(desk, s.at)
    const isIn = m?.place === 'party'
    if (isIn && AFTER_SWAP.test(ui.at)) ui.at = m.id
    else if (wasAtParty && !s.isAtParty && ui.at !== 'search' && !monOf(desk, ui.at)) ui.at = LIST
    wasAtParty = s.isAtParty === true
    const form = s.name !== undefined ? 'nick' : isIn && s.edit ? 'item' : ''
    // Escape has closed it.
    if (!form && (ui.at === 'name' || ui.at.startsWith('gift-'))) ui.at = ui.at === 'name' ? 'nick' : 'item'
    const drawn = { children: left(hands), side: right(hands) }
    // From wherever it was opened, a menu too: in sight, and with the keyboard. It is the last part of the side.
    if (m && form && opened !== `${form} ${s.at}`) {
      const { child } = ui.stops.at(-1) 
      ui.at = ui.stops.find(stop => stop.child === child) .id
      ui.sideScroll.scroll_to_item(child )
      const { input, text } = hands.field('name')
      // The old name goes with the first letter, what was typed doesn't.
      if (s.name && s.name === m.name) queueMicrotask(() => input.set_selected_range({ start: 0, end: text.length }))
    }
    opened = form && `${form} ${s.at}`
    return drawn
  },
}
