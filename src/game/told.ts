// The game's words that name a Pokémon, each made in one place, so that a test can try them with every name there is.
// `name`, `foe` and the like come ready: with the nickname, form, ✨ and gender sign that the caller shows.

/** A full stop, unless the name it ends with brings its own (Mime Jr.). */
export const stop = (text: string) => (text.endsWith('.') ? text : `${text}.`)
const star = (isShiny: boolean | undefined) => (isShiny ? '✨ Shiny! ' : '')

export const newLead = (of: { name: string; level: number | string; isShiny?: boolean; boxed?: string }) =>
  `${star(of.isShiny)}A wild ${of.name}, Lv ${of.level}! It's your new lead.${of.boxed ? ` ${of.boxed} went into the PC Box.` : ''}`
export const added = (name: string, level: number | string, isShiny?: boolean) =>
  `${star(isShiny)}${name} (Lv ${level}) joined your party!`
export const leads = (name: string, level: number | string) => `${name} leads the party now (Lv ${level}).`
export const outToLead = (name: string, level: number | string, old?: string) =>
  `${name} (Lv ${level}) came out of the PC Box to lead your party.${old ? ` ${old} went into the PC Box.` : ''}`
export const outOfBox = (name: string) => `${name} came out of the PC Box and joined your party!`
export const toBox = (name: string, level: number | string) => `${name} (Lv ${level}) went into the PC Box.`
export const stays = (name: string) => `Nothing changed: ${name} stays with you.`
export const releaseAsked = (name: string, where: string, query: string) =>
  `Release ${name} (${where}) back to the wild? This can't be undone. release ${query} yes lets it go, release ${query} no keeps it.`
export const giving = (item: string, name: string, when: string) =>
  `Giving the ${item} to ${name}: what it does shows ${when}.`
export const evolving = (name: string, when: string) => `Evolving ${name}: what it comes to shows ${when}.`
export const ready = (name: string, isShiny: boolean | undefined, how: string) =>
  `${isShiny ? 'Shiny ' : ''}${name} is ready to evolve!${how}`
export const alreadyEvolved = (name: string) => `${name} already evolved.`
export const leftParty = (name: string, item?: string) =>
  `${name} is no longer in your party.${item ? ` Your ${item} is still in your Bag.` : ''}`
export const pickEvolution = (name: string, choices: string, as: string) =>
  `${stop(`${name} can evolve into ${choices}`)}\nPick one: /pokemon evolve ${as} <name>`
export const notInto = (name: string, wanted: string, choices: string, shed?: boolean) =>
  `${stop(`${name} can't evolve into ${wanted}`)} ${stop(`It can evolve into ${choices}`)}${shed ? ` ${wanted} comes along if there is room.` : ''}`
export const itsWays = (name: string, ways: string) => stop(`${name} ${ways}`)
export const noUse = (name: string, item: string, when?: string) =>
  when ? `${name} can use ${item} only ${when}.` : `${name} can't use ${item}.`
export const neverEvolves = (name: string) => `${name} doesn't evolve in this game.`
export const previewScreen = (what: string, after: string) => `Previewing ${what}${after}.`
export const intoWhat = (name: string, into: string, style: string) =>
  `${name} evolving into ${into} in the ${style} style`
export const previewWaits = (foe: string, what: string) => `A wild ${foe} is out: ${what} plays once it has gone.`
export const preview = (name: string, into: string) =>
  `Previewing ${name} evolving into ${into}; it changes back in a few seconds.`
export const evolved = (name: string, into: string, aside: string) => `What? ${name} evolved into ${into}!${aside}`
export const nowEvolved = (name: string, into: string, aside: string) => `${name} evolved into ${into}!${aside}`
export const isEvolving = (name: string) => `What? ${name} is evolving!`
export const cantEvolveNow = (name: string, why: string) => `${name} couldn't evolve right now: ${why}`
export const notKept = (name: string) => `${name} couldn't be kept: the save can't be written now.`
export const caughtOne = (of: { name: string; level: number; isShiny?: boolean; where: string; ball: string }) =>
  `Gotcha! ${of.isShiny ? '✨ Shiny ' : ''}${of.name} (Lv ${of.level}) was caught!${of.where}${of.ball}`
export const ranOffTo = (name: string, region: string) => `The wild ${name} ran off: you're in ${region} now.`
export const outOfTheBall = (name: string, flees: boolean, more: string) =>
  `${name} ${flees ? 'ran away.' : 'broke free!'}${more}`
export const rests = (name: string, foe: string) => `${name} rests until ${foe} is gone.`
export const noEffect = (foe: string) => stop(`It doesn't affect ${foe}`)
export const usedMove = (name: string, move: string) => `${name} used ${move}!`
export const easier = (foe: string) => `${foe} is easier to catch now: click it to throw!`
export const hitsBack = (foe: string, move: string) => `${foe} hits back with ${move}!`
export const onlyResting = (name: string) => `${name} fainted. It's only resting.`
export const gone = ({ name }: { name: string }) => `The wild ${name} fainted.`
export const xpEach = (name: string, xp: number) => `${gone({ name })} +${xp} XP for each of your party.`
export const noXp = (name: string, why: string) => `${gone({ name })} No XP: ${why}`
export const xpLater = (name: string) => `${gone({ name })} The XP follow as soon as your party can be reached.`
export const xpCame = (name: string, xp: number) =>
  `The XP for the wild ${name} are here: +${xp} for each of your party.`
export const levelled = (name: string, level: number) => `${name} is Lv ${level} now. Its hits take more.`
export const tooLate = (ball: string, foe: string) => `Too late for your ${ball}! ${foe} runs away.`
export const runsAway = (name: string) => `${name} runs away!`
export const gotAway = (name: string) => `${name} got away. Your party was only resting.`
export const isOut = (foe: string) => `A wild ${foe} is out: catch it or let it go first.`
export const chosenElsewhere = (name: string, region: string) =>
  `${name} was chosen as your ${region} first partner elsewhere.`
export const notStarter = (name: string, region: string, words: string) =>
  `${name} isn't one of ${region}'s first partners: /pokemon choose ${words}`
export const previewOwn = (name: string, style: string, when: string) => `Previewing ${name} evolution${style} ${when}.`
export const stillHere = (name: string) => `${name} is still here.`
export const wanders = (name: string) => `A wild ${name} wanders by.`
export const leftMenu = (name: string) => `${name} left the party, so the menu closed.`
