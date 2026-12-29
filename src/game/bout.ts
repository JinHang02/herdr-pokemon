// The seam between the fight's rules (fight.ts, register.ts) and what is seen of it (duel.ts, scene.ts, main.ts): the
// rules settle a hit when its move is pressed, and the drawing only plays it.

/** One of a Pokémon's two moves. `type` null: Struggle's. `isFar`: it sends something instead of running there. */
export type Move = { id: string; name: string; type: string | null; power: number; isFar: boolean }

/** What plays, one after the other. `actor`: its place in the party. `times`: type against type. */
export type Play =
  | { kind: 'hit'; by: 'party' | 'wild'; actor: number; type: string | null; isFar: boolean; times: number }
  | { kind: 'faint'; actor: number }
  | { kind: 'wild-faint' }
  // All of the party lie: it looks, takes fright and runs.
  | { kind: 'escape'; actor: number }
  // The first to fall is the first up.
  | { kind: 'get-up'; actors: number[] }
  // Not over one just caught, and more over the holder of a Lucky Egg.
  | { kind: 'xp'; xp: { actor: number; xp: number }[]; levels: { actor: number; level: number }[] }

/**
 * `landed`: the hit has struck, and the health may fall; the fallen one lies; the fleeing one begins to run; one more is up,
 * for each of `actors`. `over`: the next may play.
 */
export type PlayEvent = 'landed' | 'over'

/** Health is 0 to 100. In the status, by the party's places; there from the first moves opened until all are up again. */
export type Fight = { party: { hp: number; isDown: boolean }[]; wild: number }

export type MoveRow = {
  id: string
  name: string
  type: string | null
  note?: 'super effective' | 'not very effective' | 'no effect'
  // There when a shiny or legendary one would faint: true once it was pressed, and asks to be pressed again.
  isAsking?: boolean
}

/** What the signs over the scene show. */
export type FightSigns = {
  // Over the wild one's head while it is out and in no ball.
  foe: { name: string; level: number; isShiny: boolean; hp: number } | null
  // At the feet of each, in a fight alone. Without a name it has left, and the next is not there yet: no sign.
  party: { name: string; level: number; hp: number; isDown: boolean }[]
  // The open row: whose, and its moves. `hint`: nobody here has fought yet, and a Fight sign stands over the lead.
  moves: { actor: number; of: string; rows: MoveRow[] } | null
  hint: string | null
  // In the row's place while something plays: "Charmander used Flamethrower!"
  words: { actor: number; text: string } | null
}

/**
 * What a press on them sends to the game. A click on the scene goes there as it does today. `foe`: on the wild one's
 * name, which is to be seen though all of it may be behind one of yours.
 */
export type FightPress = { foe: true } | { move: string } | { moves: number } | { more: number } | { shut: true }
