// What the Pokédex, PC Box, Mart and Region windows read (Desk), and all they may ask for (Act). Plain data.
// Of a species not seen yet, only its number, region and way to evolve are told: its name, id, types and rarity are in no
// field and no sentence here, but for the first partners on offer.
import type { Landscape, Phase } from './backdrop'
import type { Gender } from './evolution'
import type { Item, Kind, Tab } from './items'
import type { Place } from './members'
import type { Region } from './region'
import type { RegionId, TicketState } from './travel-regions'

// ── Doing ──

export type Near = [before: string, behind?: string]
// Pokémon go by id, never by place: another computer may have moved them. `as`: its `species|form` as the person saw it;
// one that has changed since is left alone.
export type Act =
  // `out` leaves the party for the place of `in` in the box.
  | { do: 'swap'; out: string; in: string; isUndo?: true }
  // Two of the party change places: `up` is the one that stands behind, and is to stand before `down`.
  | { do: 'switch'; up: string; down: string; isUndo?: true }
  // No `at`: last. To lead: 'party', 0. For an undo, `was`: where it must still be; `near`: who stood before and behind
  // it, where `at` may be another place by now.
  | { do: 'move'; id: string; to: Place; at?: number; was?: Place; near?: Near }
  // '' clears it.
  | { do: 'name'; id: string; name: string }
  // An item to hold.
  | { do: 'give'; id: string; item: string }
  // `item`: the one that was seen on it; another computer may have given it another.
  | { do: 'take'; id: string; item?: string }
  // `level`: the one it becomes, so that a second try after a lost answer changes nothing.
  | { do: 'candy'; id: string; level: number }
  // `item`: used up for it; none for one that is ready.
  | { do: 'evolve'; id: string; into: Pick<Into, 'number' | 'form'>; item?: string; as: string }
  // `name` and `place`: as the question showed them, for this can't be undone.
  | { do: 'release'; id: string; as: string; name: string; place: Place }
  // A ticket too.
  | { do: 'buy'; id: string; qty: number }
  // The ball this computer throws, FREE_BALL too: no change of the save.
  | { do: 'ball'; id: string }
  | { do: 'sail'; to: RegionId }
  | { do: 'partner'; region: RegionId; species: string }
  // A save from before the regions: kept, or wiped for a fresh start.
  | { do: 'keep' }
  | { do: 'fresh' }

// `isUnsure`: it may have been saved, but no answer came. `undo`: what puts it back, where anything can.
export type Answer = { text: string; isDone: boolean; isUnsure?: true; undo?: Act }

// ── Pokémon ──

export type Thing = Pick<Item, 'id' | 'name' | 'color'>

export type Mon = {
  id: string
  place: Place
  // From 0; in the party, 0 leads.
  at: number
  species: string
  form: string
  // Null, as `region`: a species this version doesn't know.
  number: number | null
  region: RegionId | null
  // Its nickname, else its `kind`.
  name: string
  // Species and form.
  kind: string
  level: number
  isShiny: boolean
  // Absent: not known yet. Null: it has none.
  gender?: Gender
  types: string[]
  held?: Thing
  // In the box: whether it would be, once in the party. There only for the warning before it joins one that evolves by
  // itself. Unknown for a species this version doesn't know.
  ready: 'yes' | 'no' | 'unknown'
}

// What a Pokémon can become. `name`: null when not seen yet. `form`: 'regular' too where the game picks one of many looks
// (Vivillon's patterns). `only`: open to that gender alone, where the Pokémon's own isn't known, or it is about no one of
// yours.
export type Into = { number: number; form: string; name: string | null; only?: 'female' | 'male' }

// A way to evolve that a press can take. Without `item` it is ready now; with a `count` of 0 the item is still to buy.
// `off`: why it can't be taken now.
// `when`: the one time the item works at, in words.
export type Growth = { into: Into; item?: Thing & { count: number }; when?: string; off?: string }

// A way it can still go, now or later. `how`: in words, 'evolves at Lv 36'. `text`: the same in short, beside the picture of
// an `item` it takes: 'Lv 36', 'at dusk'. `isHeld`: the item works while it is held.
export type Next = { into: Into; how: string; text?: string; item?: Thing; isHeld?: true }

export type MonDetail = Mon & {
  xp: number
  // '120 xp to Lv 6' or 'max level'.
  toNext: string
  // '3d 2h'.
  together: string
  // Percent.
  friendship: number
  // In words: every way that `growth` doesn't tell, which has what it is ready for and, in the party, the items. '' when
  // it tells them all, and for a species this version doesn't know.
  evolves: string
  // Null for one it doesn't know, too.
  growth: Growth[] | null
  // Every way to evolve, whatever it takes. Empty: it doesn't, or isn't known.
  next: Next[]
  // In the party only. `into`: what that level makes it ready for; it evolves at once when Desk.isAuto.
  candy?: { level: number; into: Into[]; off?: string }
  // Why a button is off, by button; one that isn't here works.
  off: Partial<Record<'swap' | 'toParty' | 'toBox' | 'lead' | 'give' | 'take' | 'release', string>>
}

// ── Pokédex ──

export type DexRow = {
  number: number
  region: RegionId
  state: 'unseen' | 'seen' | 'caught'
  // From here on null, or empty, until it is seen.
  species: string | null
  name: string | null
  types: string[]
  // Null for one an old save kept no date of, too.
  firstSeen: number | null
}

export type DexPage = DexRow & {
  // The one shown; name, types, places and times are its own.
  form: string
  seen: number
  caught: number
  shiny: number
  // Besides `regular`.
  forms: string[]
  // False for a form nobody meets: Mega, Gigantamax.
  isWild: boolean
  // Where and when it comes most, told of an unseen one too; empty: no matter.
  places: Landscape[]
  times: Phase[]
  yours: Mon[]
}

// A species in its family, from the first stage on; a form that evolves its own way (Galarian Meowth) starts a family of
// its own. `ways`: how the one before becomes it; `item` can be bought; `only`: for
// that gender alone, and `text` says so.
export type EvoStep = DexRow & {
  form: string
  ways: { text: string; item?: string; only?: 'female' | 'male' }[]
  next: EvoStep[]
}

// ── Poké Balls ──

export type BallRow = {
  // An item's, but for FREE_BALL; its picture goes by it too.
  id: string
  name: string
  // Null: it never runs out.
  count: number | null
  // Of a catch by a throw that hits now, 0 to 1. Null with nobody there.
  chance: number | null
  // No other you have has more. Never with nobody there.
  isBest: boolean
  // Why it would do no better than the free one: 'it waits for 5 pm'.
  off?: string
  // Of one that helps only now and then, why it does now: "it's night".
  on?: string
}
export type Balls = {
  // The one chosen on this computer, or the free one while there is none of it.
  inUse: string
  // What flies at the next click: `inUse`, or the free one where that would do no better.
  next: string
  // All six, the free one first, then as in the Mart; those you have none of too.
  rows: BallRow[]
}

// ── Mart and Region ──

export type ShelfItem = Thing & {
  tab: Tab | 'Tickets'
  kind: Kind | 'ticket'
  price: number
  text: string
  owned: number
  // As many as the purse and the Bag allow. `off`: why that is 0.
  most: number
  off?: string
  // Which of yours it works on. `when`: the only time it does, such as `at night`.
  fits: { id: string; into: Into; when?: string }[]
  // What it does for species you've seen.
  uses: { from: Into; into: Into; when?: string }[]
  // One of yours is of a species this version doesn't know: "none" isn't sure.
  isPartial: boolean
  ticket?: { region: RegionId; state: TicketState }
}

export type RegionRow = {
  id: RegionId
  name: string
  color: string
  // National numbers.
  first: number
  last: number
  isHere: boolean
  // Kanto's is always owned.
  ticket: TicketState
  seen: number
  caught: number
  total: number
  // How many seen here open the next region, and how many are left to see; null and 0 after the last.
  needed: number | null
  toSee: number
  // The most common types.
  types: string[]
  starters: DexRow[]
}

// ── All of it ──

export type Desk = {
  // Changes only when something here did.
  rev: number
  party: Mon[]
  // In the save's order: what came last is last.
  box: Mon[]
  money: number
  bag: (Thing & { kind: Kind; count: number })[]
  regions: RegionRow[]
  // The region whose ticket comes next.
  next: RegionId | null
  // The first partner still to choose, named even when not seen yet.
  partner: { region: RegionId; choices: { species: string; number: number; name: string; types: string[] }[] } | null
  now: { landscape: Landscape; phase: Phase }
  isResting: boolean
  // They evolve by themselves; otherwise one that can waits for its button.
  isAuto: boolean
  // A save from before the regions: `keep` or `fresh` comes before any ticket.
  isUndecided: boolean
  // Whose forms evolutions take, as chosen with `region` in the command box; without it Kanto's.
  region?: Region
  detail(id: string): MonDetail | null
  // Every region's without one.
  dex(region?: RegionId): DexRow[]
  page(number: number, form?: string): DexPage | null
  // By number, name or nickname, in every region. One not seen yet answers to its number or its whole name only.
  search(text: string): { rows: DexRow[]; yours: Mon[] }
  shelf(): ShelfItem[]
  balls: Balls
}
