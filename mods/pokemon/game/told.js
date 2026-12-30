// The game's words that name a Pokémon, each made in one place, so that a test can try them with every name there is.
// `name`, `foe` and the like come ready: with the nickname, form, ✨ and gender sign that the caller shows.

/** A full stop, unless the name it ends with brings its own (Mime Jr.). */
export const stop = (text        ) => (text.endsWith('.') ? text : `${text}.`)
const star = (isShiny                     ) => (isShiny ? '✨ Shiny! ' : '')

export const newLead = (of                                                                             ) =>
  `${star(of.isShiny)}A wild ${of.name}, Lv ${of.level}! It's your new lead.${of.boxed ? ` ${of.boxed} went into the PC Box.` : ''}`
export const added = (name        , level                 , isShiny          ) =>
  `${star(isShiny)}${name} (Lv ${level}) joined your party!`
export const leads = (name        , level                 ) => `${name} leads the party now (Lv ${level}).`
export const outToLead = (name        , level                 , old         ) =>
  `${name} (Lv ${level}) came out of the PC Box to lead your party.${old ? ` ${old} went into the PC Box.` : ''}`
export const outOfBox = (name        ) => `${name} came out of the PC Box and joined your party!`
export const toBox = (name        , level                 ) => `${name} (Lv ${level}) went into the PC Box.`
export const stays = (name        ) => `Nothing changed: ${name} stays with you.`
export const releaseAsked = (name        , where        , query        ) =>
  `Release ${name} (${where}) back to the wild? This can't be undone. release ${query} yes lets it go, release ${query} no keeps it.`
export const giving = (item        , name        , when        ) =>
  `Giving the ${item} to ${name}: what it does shows ${when}.`
export const evolving = (name        , when        ) => `Evolving ${name}: what it comes to shows ${when}.`
export const ready = (name        , isShiny                     , how        ) =>
  `${isShiny ? 'Shiny ' : ''}${name} is ready to evolve!${how}`
export const alreadyEvolved = (name        ) => `${name} already evolved.`
export const leftParty = (name        , item         ) =>
  `${name} is no longer in your party.${item ? ` Your ${item} is still in your Bag.` : ''}`
export const pickEvolution = (name        , choices        , as        ) =>
  `${stop(`${name} can evolve into ${choices}`)}\nPick one: /pokemon evolve ${as} <name>`
export const notInto = (name        , wanted        , choices        , shed          ) =>
  `${stop(`${name} can't evolve into ${wanted}`)} ${stop(`It can evolve into ${choices}`)}${shed ? ` ${wanted} comes along if there is room.` : ''}`
export const itsWays = (name        , ways        ) => stop(`${name} ${ways}`)
export const noUse = (name        , item        , when         ) =>
  when ? `${name} can use ${item} only ${when}.` : `${name} can't use ${item}.`
export const neverEvolves = (name        ) => `${name} doesn't evolve in this game.`
export const previewScreen = (what        , after        ) => `Previewing ${what}${after}.`
export const intoWhat = (name        , into        , style        ) =>
  `${name} evolving into ${into} in the ${style} style`
export const previewWaits = (foe        , what        ) => `A wild ${foe} is out: ${what} plays once it has gone.`
export const preview = (name        , into        ) =>
  `Previewing ${name} evolving into ${into}; it changes back in a few seconds.`
export const evolved = (name        , into        , aside        ) => `What? ${name} evolved into ${into}!${aside}`
export const nowEvolved = (name        , into        , aside        ) => `${name} evolved into ${into}!${aside}`
export const isEvolving = (name        ) => `What? ${name} is evolving!`
export const cantEvolveNow = (name        , why        ) => `${name} couldn't evolve right now: ${why}`
export const notKept = (name        ) => `${name} couldn't be kept: the save can't be written now.`
export const caughtOne = (of                                                                                 ) =>
  `Gotcha! ${of.isShiny ? '✨ Shiny ' : ''}${of.name} (Lv ${of.level}) was caught!${of.where}${of.ball}`
export const ranOffTo = (name        , region        ) => `The wild ${name} ran off: you're in ${region} now.`
export const outOfTheBall = (name        , flees         , more        ) =>
  `${name} ${flees ? 'ran away.' : 'broke free!'}${more}`
export const rests = (name        , foe        ) => `${name} rests until ${foe} is gone.`
export const noEffect = (foe        ) => stop(`It doesn't affect ${foe}`)
export const usedMove = (name        , move        ) => `${name} used ${move}!`
export const easier = (foe        ) => `${foe} is easier to catch now: click it to throw!`
export const hitsBack = (foe        , move        ) => `${foe} hits back with ${move}!`
export const onlyResting = (name        ) => `${name} fainted. It's only resting.`
export const gone = ({ name }                  ) => `The wild ${name} fainted.`
export const xpEach = (name        , xp        ) => `${gone({ name })} +${xp} XP for each of your party.`
export const noXp = (name        , why        ) => `${gone({ name })} No XP: ${why}`
export const xpLater = (name        ) => `${gone({ name })} The XP follow as soon as your party can be reached.`
export const xpCame = (name        , xp        ) =>
  `The XP for the wild ${name} are here: +${xp} for each of your party.`
export const levelled = (name        , level        ) => `${name} is Lv ${level} now. Its hits take more.`
export const tooLate = (ball        , foe        ) => `Too late for your ${ball}! ${foe} runs away.`
export const runsAway = (name        ) => `${name} runs away!`
export const gotAway = (name        ) => `${name} got away. Your party was only resting.`
export const isOut = (foe        ) => `A wild ${foe} is out: catch it or let it go first.`
export const chosenElsewhere = (name        , region        ) =>
  `${name} was chosen as your ${region} first partner elsewhere.`
export const notStarter = (name        , region        , words        ) =>
  `${name} isn't one of ${region}'s first partners: /pokemon choose ${words}`
export const previewOwn = (name        , style        , when        ) => `Previewing ${name} evolution${style} ${when}.`
export const stillHere = (name        ) => `${name} is still here.`
export const wanders = (name        ) => `A wild ${name} wanders by.`
export const leftMenu = (name        ) => `${name} left the party, so the menu closed.`
