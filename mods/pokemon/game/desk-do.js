// What the windows may ask for (Act in desk.ts), as changes to the save as it stands: each is made anew on what another
// computer wrote meanwhile, so everything it depends on is looked at in here. The typed commands and the menu share them.
                                 
import { dueOf, growthOf, isLooks } from './desk-read.js'
                                           
import { chooseStage, evolvedForm, timeMatches } from './evolution.js'
                                        
import { growsByItself, stagesOf } from './evolutions.js'
import { buyTicket, chooseStarter, keepSave, startFreshIfUndecided, travelTo } from './journey.js'
                                       
import { isForSale, itemById, itemName, MAX_BAG, withArticle } from './items.js'
                                   
import { nicknameError, readNickname } from './nickname.js'
import {
  bagFull,
  buy,
  callOf,
  displayName,
  extraMoney,
  extraXp,
  level,
  MAX_LEVEL,
  movedSince,
  moveMember,
  nameOf,
  newId,
  putInBag,
  recordCaught,
  recordSeen,
  releaseMember,
  storeCaught,
  takeFromBag,
  xpForLevel,
} from './save.js'
import { stop } from './told.js'
                                                  
import { SPECIES } from './species-data.js'
import { DEX_INDEX, regionById, TRAVEL_REGIONS } from './travel-regions.js'

                                     
                                          

export const RESTING = 'Your Pokémon are resting. To bring them back, use the command: /pokemon on.'
const GONE = 'That Pokémon is no longer there.'
const CHANGED = 'It has changed since: look again. Nothing was done.'
const PARTY_ONLY = 'Only a Pokémon in your party can do that. Move it there first.'
export const TICKET_ID = 'ticket-'

const refuse = (save      , text        )       => ({ save, text, isError: true })
const done = (save      , text        )       => ({ save, text, isError: false })

/** Why an item can't be given: the Bag has none. */
export const noItem = (name        ) => `You don't have ${withArticle(name)}. Buy one in the Mart.`
const lookOf = (m                                   ) => `${m.species}|${m.form}`
const notInParty = (s      , id        ) => (s.box?.some(m => m.id === id) ? PARTY_ONLY : GONE)

const memberOf = (s      , id        ) => [...s.party, ...(s.box ?? [])].find(m => m.id === id)
const withMember = (s      , next        )       => {
  const swapIn = (m        ) => (m.id === next.id ? next : m)
  return { ...s, party: s.party.map(swapIn), ...(s.box ? { box: s.box.map(swapIn) } : {}) }
}

/** The boxed one takes the party member's slot, and gives it its own: a full box is fine. */
export function swap(s      , out        , into        , isUndo       )       {
  const leaving = s.party.find(m => m.id === out)
  const joining = s.box?.find(m => m.id === into)
  if (!leaving || !joining) return refuse(s, isUndo ? movedSince(memberOf(s, leaving ? into : out)) : GONE)
  return {
    ...done(
      {
        ...s,
        party: s.party.map(m => (m === leaving ? joining : m)),
        box: s.box .map(m => (m === joining ? leaving : m)),
      },
      `${nameOf(leaving)} went to the PC Box, and ${nameOf(joining)} joined the party!`,
    ),
    undo: { do: 'swap', out: into, in: out, isUndo: true },
  }
}

/** Two of the party take each other's place: one of them may lead then. */
function switchPlaces(s      , { up, down, isUndo }                                )       {
  const [from, to] = [up, down].map(id => s.party.findIndex(m => m.id === id))                    
  const [riser, other] = [s.party[from], s.party[to]]
  if (!riser || !other) return refuse(s, isUndo ? movedSince(memberOf(s, riser ? down : up)) : GONE)
  // Another computer has done it meanwhile: a second time would take it back.
  if (from < to) return refuse(s, isUndo ? movedSince(riser) : `${nameOf(riser)} is there already.`)
  const party = s.party.map(m => (m === riser ? other : m === other ? riser : m))
  const leads = to ? '' : ` ${nameOf(riser)} leads the party now.`
  return {
    ...done({ ...s, party }, `${nameOf(riser)} and ${nameOf(other)} changed places.${leads}`),
    undo: { do: 'switch', up: down, down: up, isUndo: true },
  }
}

function move(s      , { id, to, at, was, near }                              )       {
  const moved = moveMember(s, id, to, at, was, near)
  if (typeof moved === 'string') return refuse(s, moved)
  const { save, from } = moved
  const name = nameOf(memberOf(s, id) )
  const lead = save.party[0] 
  const text = to === 'box' ? `${name} went to the PC Box.` : from.place === 'box' ? `${name} joined the party!` : ''
  const leads = lead.id === s.party[0]?.id ? '' : `${nameOf(lead)} leads the party now.`
  return {
    ...done(save, [text, leads].filter(Boolean).join(' ') || `${name} has another place in the party.`),
    undo: { do: 'move', id, to: from.place, at: from.at, was: to, ...(from.near ? { near: from.near } : {}) },
  }
}

/** @param typed the new nickname; an empty one clears it. */
export function rename(s      , id        , typed        )       {
  const name = readNickname(typed)
  const m = memberOf(s, id)
  if (!m) return refuse(s, GONE)
  const error = nicknameError(s, m, name, Object.keys(SPECIES))
  if (error) return refuse(s, error)
  const label = displayName(m.species, m.form)
  const { nickname: _, ...rest } = m
  return done(
    withMember(s, name ? { ...rest, nickname: name } : rest),
    name ? stop(`${label} is now called ${name}`) : `${label} has no nickname now.`,
  )
}

export const holdsBack = (name        ) => `${name} holds an Everstone: it won't evolve by itself.`

/** A party member holds `item` from the Bag (an Everstone is free); what it held goes back there. */
export function hold(s      , id        , item      )       {
  const m = s.party.find(p => p.id === id)
  if (!m) return refuse(s, notInParty(s, id))
  const name = callOf(m)
  const isFree = item.id === 'everstone'
  if (!isFree && !s.bag?.[item.id]) return refuse(s, noItem(item.name))
  if (m.heldItem === item.id) return refuse(s, `${name} is already holding ${withArticle(item.name)}.`)
  const old = m.heldItem
  const taken = isFree ? s : takeFromBag(s, item.id)
  const after = old && old !== 'everstone' ? putInBag(taken, old) : taken
  if (!after) return refuse(s, bagFull(itemName(old )))
  const again = growsByItself(m) ? ' and can evolve again' : ''
  const back = !old
    ? ''
    : old === 'everstone'
      ? ` It dropped its Everstone${again}.`
      : ` Its ${itemName(old)} went back to your Bag.`
  return done(
    withMember(after, { ...m, heldItem: item.id }),
    `${isFree && again ? holdsBack(name) : `${name} is now holding ${withArticle(item.name)}.`}${back}`,
  )
}

/**
 * What it holds goes back to the Bag, but for an Everstone, which is dropped.
 * @param item what it is to be holding; anything without it.
 */
export function take(s      , id        , item         )       {
  const m = memberOf(s, id)
  if (!m) return refuse(s, GONE)
  const { heldItem, ...rest } = m
  if (!heldItem) return refuse(s, `${callOf(m)} isn't holding anything.`)
  if (item && item !== heldItem) return refuse(s, CHANGED)
  if (heldItem === 'everstone')
    return done(
      withMember(s, rest),
      `${callOf(m)} dropped its Everstone${growsByItself(m) ? ' and can evolve again' : ''}.`,
    )
  const after = putInBag(s, heldItem)
  if (!after) return refuse(s, bagFull(itemName(heldItem)))
  return done(withMember(after, rest), `${callOf(m)}'s ${itemName(heldItem)} went back to your Bag.`)
}

/**
 * A Rare Candy: one level, up to MAX_LEVEL.
 * @param to the level it was to become; any without it.
 */
export function feed(s      , ledgers         , id        , item      , to         )       {
  const m = s.party.find(p => p.id === id)
  if (!m) return refuse(s, notInParty(s, id))
  const xp = m.xp + (extraXp(ledgers, s.folded, s.foldedXp)[m.id] ?? 0)
  const next = level(xp) + 1
  // First: after a lost answer the last one may be gone from the Bag because it was eaten.
  if (to !== undefined && next !== to) return refuse(s, CHANGED)
  if (!s.bag?.[item.id]) return refuse(s, noItem(item.name))
  if (next > MAX_LEVEL) return refuse(s, `${callOf(m)} is already Lv ${MAX_LEVEL}.`)
  return done(
    withMember(takeFromBag(s, item.id), { ...m, xp: m.xp + xpForLevel(next) - xp }),
    `${callOf(m)} grew to Lv ${next}!`,
  )
}

const ticketOf = (id         ) => TRAVEL_REGIONS.find(r => `${TICKET_ID}${r.id}` === id)
/** Why `qty` of `id` is nothing to buy, whatever the save holds; null when it is. */
export function noSale(id         , qty         )                {
  const isTicket = Boolean(ticketOf(id))
  if (!isTicket && !(typeof id === 'string' && isForSale(itemById(id)))) return "That isn't for sale."
  const isQuantity = typeof qty === 'number' && Number.isInteger(qty) && qty >= 1 && qty <= (isTicket ? 1 : MAX_BAG)
  return isQuantity ? null : "That isn't a quantity you can buy."
}

/** An item or a ferry ticket. */
export function purchase(s      , ledgers         , id        , qty        )       {
  const why = noSale(id, qty)
  if (why) return refuse(s, why)
  const cash = extraMoney(ledgers, s.folded, s.foldedMoney)
  const region = ticketOf(id)
  return region ? buyTicket(s, cash, region) : buy(s, cash, itemById(id) , qty)
}

function release(s      , ledgers         , { id, as, name, place }                                 )       {
  const m = memberOf(s, id)
  if (!m) return refuse(s, GONE)
  if (lookOf(m) !== as || callOf(m) !== name || !s[place]?.includes(m))
    return refuse(s, `${callOf(m)} has changed since. Look again.`)
  const extra = extraXp(ledgers, s.folded, s.foldedXp)
  const gone = releaseMember(s, { place, at: s[place] .indexOf(m) }, '', p => level(p.xp + (extra[p.id] ?? 0)))
  return typeof gone === 'string' ? refuse(s, gone) : done(gone.save, gone.text)
}

/**
 * The party member `m` become `to`, by `next`.
 * @param given the item from the Bag that is used up for it.
 * @param shed who comes along (Shedinja, as Nincada evolves by level), with its level and shininess, where there is room.
 * @param extra its XP in the ledgers.
 * @param shedId its id: the same however often the change is made.
 * @returns `aside`: what else is to be told of it, after the sentence of what it became.
 */
export function grow(
  s      ,
  m        ,
  next       ,
  to                                                            ,
  { given, shed, extra = 0, shedId = newId() }                                                                   ,
)                                {
  const now = Date.now()
  const { next: _, heldItem, isAnnounced: __, ...kept } = m
  // A held item that made it evolve is used up; any other stays held.
  const keeps = heldItem && !(next.way.kind === 'hold' && next.way.item === heldItem)
  const { species, form, isShiny, evolvedAt } = to
  const grown         = {
    ...kept,
    ...(keeps ? { heldItem } : {}),
    species,
    form,
    isShiny,
    evolutions: m.evolutions + 1,
    ...(evolvedAt === undefined ? {} : { evolvedAt }),
  }
  // The species it becomes counts as caught, as one caught with a Poké Ball does.
  const seen = recordCaught(recordSeen(given ? takeFromBag(s, given) : s, species, isShiny, now), species, now)
  const after = withMember(seen, grown)
  if (!shed) return { save: after, aside: heldItem && !keeps ? ` It used up its ${itemName(heldItem)}.` : '' }
  const shedinja         = {
    id: shedId,
    species: shed.species,
    form: 'regular',
    isShiny,
    // Its ledger XP too: the same level as Ninjask.
    xp: m.xp + extra,
    evolutions: 1,
    // From a Poké Ball if Nincada was.
    ...(m.isCaught ? { isCaught: true          } : {}),
  }
  const name = displayName(shed.species)
  const found = recordCaught(recordSeen(after, shed.species, isShiny, now), shed.species, now)
  const stored = storeCaught(found, shedinja)
  if (!stored.isStored)
    return { save: after, aside: ` ${name} didn't come along: there's no more room in your PC Box.` }
  return {
    save: stored.save,
    aside: stored.isInParty ? ` ${name} joined your party!` : ` ${name} went to the PC Box.`,
  }
}

// By the mod's own table, as the window that offers it: nothing is downloaded, and what it needs is looked at again.
function evolve(
  s      ,
  ledgers         ,
  act                                ,
  { standingOf, now }        ,
  shedId        ,
)       {
  const m = memberOf(s, act.id)
  if (!m) return refuse(s, GONE)
  if (lookOf(m) !== act.as) return refuse(s, CHANGED)
  const at = standingOf(s, ledgers)
  const { number, form } = act.into
  const way = growthOf(at, act.id)?.find(
    g => g.into.number === number && g.into.form === form && g.item?.id === act.item,
  )
  const name = callOf(m)
  if (!way) return refuse(s, `${name} can't evolve like that now.`)
  if (way.off) return refuse(s, way.off)
  if (way.item?.count === 0) return refuse(s, noItem(way.item.name))
  const stages = stagesOf(m.species, m.form, m.gender)
  const formOf = (st       ) => evolvedForm(st, m.form, Object.keys(SPECIES[st.species] .forms))
  const due = dueOf(at, memberOf(at.save, act.id) )
  const isUsable = ({ way }       ) =>
    way.kind === 'item' && way.item === act.item && timeMatches(way.time, at.now.phase, at.isFullMoon)
  const fits = stages.filter(
    st => DEX_INDEX.get(st.species) === number - 1 && (act.item ? isUsable(st) : due.includes(st)),
  )
  // A look is the game's pick, though one of Vivillon's is the plain one that `into` names.
  const own = fits.filter(st => formOf(st) === form && !isLooks(stages, st.species, m.form))
  const next = chooseStage(m.id, own.length ? own : fits)
  if (!next) return refuse(s, `${name} can't evolve like that now.`)
  const to = { species: next.species, form: formOf(next), isShiny: m.isShiny, evolvedAt: now }
  const shed = next.way.kind === 'level' ? stages.find(st => st.way.kind === 'shed') : undefined
  const extra = extraXp(ledgers, s.folded, s.foldedXp)[m.id] ?? 0
  const { save, aside } = grow(s, m, next, to, {
    ...(act.item ? { given: act.item } : {}),
    ...(shed ? { shed } : {}),
    extra,
    shedId,
  })
  return done(save, `${name} evolved into ${displayName(to.species, to.form)}!${aside}`)
}

// `standingOf`: a save as the windows would read it.
                                                                                  
/** The change that `act` asks for, the same one however often it is made. */
export function changeOf(act                              , around        ) {
  const joiner = newId()
  return (s      , ledgers         )       => {
    switch (act.do) {
      case 'swap':
        return swap(s, act.out, act.in, act.isUndo)
      case 'switch':
        return switchPlaces(s, act)
      case 'move':
        return move(s, act)
      case 'name':
        return rename(s, act.id, act.name.normalize('NFKC').trim())
      case 'give': {
        const item = itemById(act.item)
        return item?.kind === 'hold' ? hold(s, act.id, item) : refuse(s, "That isn't something to hold.")
      }
      case 'take':
        return take(s, act.id, act.item)
      case 'candy':
        return s.isOff ? refuse(s, RESTING) : feed(s, ledgers, act.id, itemById('rare-candy') , act.level)
      case 'evolve':
        return evolve(s, ledgers, act, around, joiner)
      case 'release':
        return release(s, ledgers, act)
      case 'buy':
        return purchase(s, ledgers, act.id, act.qty)
      case 'sail':
        return travelTo(s, regionById(act.to))
      case 'partner': {
        const m = { id: joiner, species: act.species, form: 'regular', isShiny: false, xp: 0, evolutions: 0 }
        return chooseStarter(s, regionById(act.region), m)
      }
      case 'keep':
        return keepSave(s)
      case 'fresh':
        return startFreshIfUndecided(s, ledgers)
    }
  }
}
