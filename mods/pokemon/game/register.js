import { atom, h, read, update } from '../engine/claude-code.js'
                                                            

                                   
                                                          
import {
  ballOverlays,
  BALLS,
  ballsNow,
  clickPixels,
  DEFAULT_RATE,
  readClick,
  restSpot,
  startThrow,
  stepThrow,
  wildLook,
} from './catch.js'
                                                                      
import { startPlay, stepPlay } from './duel.js'
                                     
import { drawWild, typesOf } from './encounter.js'
import {
  chooseStage,
  dueStages,
  evolvedForm,
  genderOf,
  genderRateOf,
  isHoldItem,
  nextStages,
  pokeapiForm,
  timeMatches,
} from './evolution.js'
                                                           
import { growsByItself, onlyFor, stagesOf } from './evolutions.js'
import { ALL_HELP, ANIMATION_ABOUT, outsideBox, POKEMON, POKEMON_HELP, suggest } from './commands.js'
                                                      
import {
  changeOf,
  feed,
  grow,
  hold,
  holdsBack,
  noItem,
  noSale,
  purchase,
  rename,
  RESTING,
  swap,
  take,
  TICKET_ID,
} from './desk-do.js'
                                     
import { deskOf, MAX_FORM_PICKS } from './desk-read.js'
                                           
import { formatDexEntry, readDexQuery } from './dex-entry.js'
import { FULL, hitBack, hitOf, isDear, movesAgainst, noteOf, rateAt, rewarded } from './fight.js'
import { formatFind } from './find.js'
import { ICONS } from './item-icons.js'
import { forSale, FREE_BALL, isForSale, itemById, itemName, ITEMS, splitGive, TABS, withArticle } from './items.js'
                                   
import { act, isAct, START } from './mart.js'
                                                                            
import { lifted, startLevel } from './levels.js'
import { didYouMean, findMembers, formatChoices, inBox, isList, memberQuery, readLevel } from './members.js'
                                                   
import { readNickname } from './nickname.js'
import { act as menuAct, isMenuAct, MENU_IDLE_MS, menuHeight, menuView, openMenu } from './party-menu.js'
                                                                    
import { distance, guessItem, lookup, randomPick, readName, slug, spell, typedRest } from './lookup.js'
                                             
import { isFrom, readRegion, REGION_TEXT, REGIONAL, REGION_WORDS, regionPool } from './region.js'
import { befriend, foldWork, loadWork, pruneWork, timesOf, WORK, WORK_MS } from './friendship.js'
                                        
import { ALREADY_CHOSEN, chooseStarter, keepSave, startFresh, startFreshIfUndecided, travelTo } from './journey.js'
                                       
import {
  dueStarter,
  findRegion,
  isObject,
  readTicketWords,
  regionById,
  TRAVEL_REGIONS,
  regionOf,
  TICKET_PRICE,
  ticketState,
  unlockedOf,
} from './travel-regions.js'
                                                              
import {
  addTogether,
  balanceOf,
  BOX_FULL,
  boxPages,
  displayName,
  emptySave,
  formatBag,
  formatBox,
  formatDex,
  formatMoney,
  formatParty,
  formatSpan,
  friendship,
  earned,
  earnInto,
  evolvesText,
  extraMoney,
  extraXp,
  foldLedger,
  isBoxFull,
  isName,
  level,
  LEDGER,
  loadLedger,
  loadSave,
  loadTogether,
  MAKE_ROOM,
  MAX_LEVEL,
  MAX_PARTY,
  MONEY_PER_XP,
  callOf,
  nameOf,
  newId,
  recordCaught,
  recordSeen,
  releaseMember,
  SAVE_VERSION,
  speciesName,
  storeCaught,
  takeFromBag,
  tabLines,
  titleCase,
  orList,
  TIME_TEXT,
  TOGETHER,
  togetherOf,
  TOO_NEW,
  UNSURE,
  versionOf,
  withExtra,
  withTime,
  withTogether,
  styleOf,
  xpForLevel,
  xpToNext,
} from './save.js'
import * as wording from './told.js'
                                                                             
import { EVOLUTION_STYLES, isEvolutionStyle } from './evolution-style.js'
                                                       
import { BOX, evolutionFrame, SCREEN_MS, TEXT_COLUMN } from './evolution-screen.js'
import { dialogAct, dialogView, isDialogAct, STARTER_ROWS, STARTER_SCENE_ROWS, wipeWarning, WIPED } from './dialogs.js'
                                                                            
import {
  FERRY_MIN_COLUMNS,
  FERRY_MIN_ROWS,
  FERRY_MS,
  FERRY_ROWS,
  ferryFrame,
  SAILED_MS,
  TICKET_ICON,
} from './ferry-screen.js'
import {
  CALM_EVERY,
  carryActors,
  EVOLVE_SCREEN,
  evolve,
  fleeWild,
  flatten,
  hasRoom,
  HEADROOM,
  holdWild,
  hopWild,
  initialStatus,
  isAsleep,
  isCalm,
  layersOf,
  keepWildIn,
  newPlace,
  phaseAt,
  react,
  setApart,
  startWild,
  step,
  STROLL_EVERY,
  TICK_MS,
  paintedBy,
  paintedNear,
  pet,
  ticks,
  wildPlacement,
} from './scene.js'
                                                                   
import { SPECIES } from './species-data.js'
import { landscapeAt, LANDSCAPES, localHourOf, PHASES } from './backdrop.js'
                                           
import { FULL_MOON, isFullMoonAt, MOON_PHASES, MOON_WORDS, moonAge, moonPhaseAt, SYNODIC_DAYS } from './moon.js'
import { fit, parseAnsi, textRows } from './sprite.js'
                                               
import { regionLabelText, shopSize, walletPill } from './shop.js'
                                       
import { stir, weatherAt, WEATHERS } from './weather.js'
                                        

const BASE = 'https://gitlab.com/phoneybadger/pokemon-colorscripts/-/raw/main'
const POKEAPI = 'https://pokeapi.co/api/v2'
const SHINY_ODDS = 1 / 32
// The species list is refreshed this often; sprites and evolution data never change.
const LIST_MAX_AGE_MS = 30 * 24 * 60 * 60_000
// How often a session picks up what other sessions saved (and retries a party it couldn't draw).
const SYNC_MS = 10_000
// How often time together is added, in every session; the shared stamp in its store key keeps two sessions from
// counting it twice.
const TOGETHER_EVERY_MS = 60_000
// Of a message of two sentences.
const LONG_TOAST_MS = 5000
// A download taking longer than this has failed.
const FETCH_TIMEOUT_MS = 20_000
// Nothing is held up longer than this for a sprite that doesn't come.
const LOADED_MS = 5000
// A wild visitor comes this long after the last one (the first, after the first tick), on the clock: counting ticks
// instead let a busy machine, which ticks less often, bring it late.
const WILD_EVERY = [10 * 60_000, 20 * 60_000]         
// A turn of Claude's still going after this long: the party sets up camp around a fire until it ends.
const LONG_TURN_MS = 10 * 60_000
// When the turn going on began, on the clock, until its camp is set up: checked each tick rather than held as one
// 10-minute timer, which a test clock lets go after 10 seconds of real time.
let turnSince                = null

const party = atom       ({ plugin: 'pokemon', key: 'party' }         , [])
const ledger = atom               ({ plugin: 'pokemon', key: 'ledger' }         , null)

let species                   = null
let save       = emptySave()
// Store key of the recovery copy of `save.journey`: 1.7.0's loadSave drops save fields it doesn't know.
const JOURNEY_COPY = 'journey'
let lastCopiedJourneyJson                = null
// This session's XP ledger key, and the ledgers' XP not yet folded into the save, by member id.
let ledgerKey = ''
let extra                         = {}
// The ledgers' ₽ not yet folded into the save.
let cash = 0
// ₽ just earned, shown under the button for a moment; each earning's number, so only the latest clears it.
let plus = 0
let earnings = 0
// Time together by member id: its own store key's, with friendship from good work added (see friendship.ts); and how
// much of it came from work. Counted again from the three whenever one of them is read.
let times                         = {}
let works                         = {}
let seen                                                                      = {
  together: loadTogether(undefined),
  work: loadWork(undefined),
  ledgers: {},
}
function countTimes(read                      ) {
  seen = { ...seen, ...read }
  ;({ ms: times, works } = timesOf(seen.together, seen.work, seen.ledgers))
}
// A save as the party stands: XP from every session's ledger and time together included. For showing and deciding
// only.
let viewed                                       = null
function viewOf(s      )       {
  // The same while nothing in it is different: an open menu asks three times a picture, and a full box takes some 10 ms.
  const of = [s, extra, times, works]
  if (!viewed || of.some((it, i) => it !== viewed .of[i]))
    viewed = { of, save: withTogether(withExtra(s, extra), times, works) }
  return viewed.save
}
const view = () => viewOf(save)
// How wide the terminal is for the command running now, so a party or a box fits it; unknown in a test.
let replyColumns = Infinity
// A terminal width as the engine reports it; anything but a positive number is unknown (no wrapping).
const columnsOf = (columns                    ) =>
  columns !== undefined && Number.isFinite(columns) && columns > 0 ? columns : Infinity
// The ledgers' XP and ₽ not yet folded into the save, counted against the save's own marks.
function countLedgers(ledgers                        ) {
  extra = extraXp(ledgers, save.folded, save.foldedXp)
  cash = extraMoney(ledgers, save.folded, save.foldedMoney)
  countTimes({ ledgers })
}
// A ledger nobody has written to for this long belongs to a session that has ended: it's folded into the save.
const LEDGER_STALE_MS = 24 * 60 * 60_000
// When a ledger with `paid` was last written to, for all who look: folded and removed, it could no longer tell a payment
// made again from a new one.
// shortcut: it keeps some 40 bytes for each Pokémon that ever earned in it; drop those released if one grows large.
const NEVER_STALE = Number.MAX_SAFE_INTEGER
// How many syncs apart stale ledgers are folded, and folded ones removed.
const FOLD_EVERY = 30
let syncs = 0
// Sprite art by file and shininess, for this session.
const arts = new Map                ()
// Downloads are kept here between sessions.
let cacheDir = ''

// `columns`: where the party may go; `total`: the band's picture, the button's corner beyond `columns` included,
// where only a wild visitor may go.
// `lefts`: the party's pictures as it was last set apart.
let band                                                                           = null
// The scene and what covers it are drawn in two places of their own (`e.place`, 'strip' and 'screen'): the screen's
// size, for what opens there.
let placed                                         = null
// `keys` carry each walker over a party change; `looks` also changes when one evolves (same key, new sprite).
let fitted                                                                            = null
let status         = initialStatus()
let tickNo = 0
// `id`: its member's, if it is caught: its level is by it.
// `isRandom`: drawn for the current region, not named. `broke`: how often it broke free. `hasSign`: there were bought
// balls while it was out, so the strip's sign of them stays till it is gone. `isOwn`: it came by itself, and pays XP
// once defeated. `levels`: the party's by id, before that XP: they are shown until it is told.
                
            
               
          
              
            
                   
                
                              
                
                   
 
let wild                 = null
let wildRate = DEFAULT_RATE
// The ball chosen on this computer. The last one gone, it stays chosen.
let chosen = FREE_BALL
// A Poké Ball in flight or playing out, at most one.
let pitch               = null
// The catch in it, from its first wobble on. Its id is chosen once: written again after an answer that never came, or by
// a new start, it is no second one.
// `isUnknown`: a write of it had no answer, so it may be kept already. `refusal`: why it could not be kept, told as the
// ball opens.
                                                                                                
let catching               = null
// A ball that hit, taken from the Bag in the write whose act is `id`. `left`: how many more there were then; below 0,
// another computer had thrown the last one meanwhile.
                                                        
// Those that a Pokémon broke out of, until the save is written without them.
let opened                                      = []
// The fight, in memory only. Health is 0 to 100, by member id for those hurt; `downs`: who has fainted, the first first.
                                                                      
let bout              = null
// Whose moves are open, and since which tick. `asks`: the move that asks to be pressed again.
let row                                                                         = null
// In the row's place, up to a tick.
let words                                                     = null
// What plays, one after the other. All is settled as it is pressed: `land` and `end` only show it, and tell. They come at
// once where nobody can see it play.
                                                                                                          
let steps         = []
// To be told in one message once nothing plays: a message covers a third of the strip.
let news           = []
let playing                 = null
// Clicked while something played or a ball flew: the visitor, or one of the party by its id. It comes right after.
let wish                = null
const WILD_KEY = 'wild'
// Whether anybody has fought on this computer: until then a sign says that they can.
let hasFought = false
// Those that fainted and came by themselves, until their XP is told: `isPaid` once it is known, `isGone` once they lie,
// `isTold` once it was said that the XP come later. `xp`: as many as its level.
            
            
              
            
                             
                     
                  
                  
                  
 
let wins        = []
// The visitor turns round at the edges for so long after a hit, or a ball that hit.
const STAY = ticks(30_000)
// A button asks for so long. The second click of a double click comes sooner than `TWICE`, and is meant for nothing.
const ASK = ticks(5000)
const TWICE = ticks(400)
const ASKED = ticks(700)
// What can wait does while a ball is out, as a look at the save holds up the drawing. Not for ever: a ball can wait too.
const landed = async ($                 ) => {
  for (let n = 0; pitch && n < 25; n++) await $.clock.sleep(200)
}
// The ₽ button's corner: the strip's right this many columns, landscape only, the button's label laid over its top. The
// label is as large as the text around the strip: a sprite pixel there is under a letter.
const STRIP_BUTTON_COLUMNS = 24
// The PokéMart: open in the band, the last thing it said, and what is selected in it. `isBought`: the last thing done
// in it was a buy, so Enter asks before buying again (`isAsked` once it has). `typed`: how much of what the person typed
// into it has gone to the prompt.
                 
                 
                 
                  
                 
                   
                  
               
 
const shut = ()           => ({
  isOpen: false,
  message: '',
  isError: false,
  view: START,
  isBought: false,
  isAsked: false,
  typed: 0,
})
let mart = shut()
// The strip is drawn anew this often, in ticks: a ball on its arc at each, all else at most every other one.
const AIM_EVERY = 2
// A wild Pokémon is out (rustling, aimable or in a ball): no ₽ button and no Mart then, as the Mart would cover it.
const isVisited = () => Boolean(status.wild || pitch)
/** Something on the strip changes with each tick: nothing does at rest, out of sight or away, whoever stands there. */
export const isLively = () => Boolean(band) && (isVisited() || steps.length > 0)
// The band was last drawn without its button for a visitor; it is drawn again when the visitor comes or goes.
let isButtonHidden = false
const isWildAimable = () => Boolean(wild && status.wild && status.wild.rustle === 0 && !status.wild.isFleeing && !pitch)
// The party menu open on one of the party (party-menu.ts).
let menu              = null
// The open menu's Pokémon by name, as last seen: the menu says who left when it leaves the party under it.
let menuName = ''
// How much of the menu client's text has gone to the prompt since typing closed the menu: keys that reach the client
// before it is gone follow.
let menuPassed = 0
// The clock time the next visitor is due.
let wildAt                = null
// The timer's visitor whose downloads ended under an evolution's screen: it comes as soon as the screen is over.
let wildHeld                                                          = null
// An evolution shown on its own screen over the whole band, `from` and `to` at their downloaded size. `said`: the
// toast telling what it became, held back until the screen has shown it (or plays none after all).
// `isAsked`: by a person at this computer, and not by itself or elsewhere.
               
             
           
         
                       
                    
                  
               
 
let screen                = null
// Screens waiting their turn: one at a time, and none while a wild Pokémon is out.
let screensDue           = []
                                                                                                            
let voyage                = null
let dialog                = null
let dialogCards                = []
let dialogTyped = 0
let lastRenderedMaxRows = 0
let lastRenderedColumns = 0
// Evolutions this session made itself, by look: another session's are shown when the party is drawn with them.
const evolvedHere = new Set        ()
// Another session's evolution older than this when this one first draws it is not played again.
const NOTICE_MS = 30_000
// Party members waiting for /pokemon evolve, as the last evolution check found them (manual evolution only): by id and
// form, so one that has evolved since, here or in another session, isn't ready in its new form.
let readyKeys = new Set        ()
const readyKey = (m        ) => `${m.id}|${m.species}|${m.form}`
// Their ids. Nobody is ready while the party rests or evolves by itself, here or so set in another session.
const readyNow = () =>
  save.isOff || save.evolution === 'auto' ? [] : save.party.filter(m => readyKeys.has(readyKey(m))).map(m => m.id)
// What the last evolution check saw of what makes a Pokémon ready (but the time of day, which the minute beat
// checks): when it changes, here or synced from another session, the party is checked again.
let checkedInputs = ''
const inputsOf = (s      ) =>
  JSON.stringify([
    s.evolution,
    s.isOff,
    viewOf(s).party.map(m => [m.id, m.species, m.form, level(m.xp), m.heldItem ?? '']),
  ])
function recheck($                 ) {
  const inputs = inputsOf(save)
  if (inputs === checkedInputs) return
  checkedInputs = inputs
  background($, learnEvolutions($))
}
let shown                                                                                                   = null
let tzOffsetMin                = null
// Settles once the session's save has loaded (or failed to); commands wait for it, never for a download.
let ready                = Promise.resolve()
let startupSettled                   = Promise.resolve()
let isSaveLoaded = false
let isDueOffered = false
// Whether the person closed the last dialog with nothing chosen.
let isPutOff = false
// A sprite of the party failed or didn't answer: the next sync after start-up asks again.
let isPartyStale = false
// Each party refresh's number: only the latest one publishes.
let refreshes = 0
// The errors shown, so a failure repeating every sync is shown once.
let toldErrors = new Set        ()
// Subagents running now.
const agents = new Set        ()
let demoAgents = 0

// Shows a failure once, as a toast, until something succeeds again.
async function report($                 , err         , more = '') {
  const message = err instanceof Error ? err.message : String(err)
  if (!toldErrors.has(message)) $.ui.toast(`Pokémon: ${message}${more}`, { timeoutMs: 6000 })
  toldErrors.add(message)
  return message
}

// `retry` asks again for the pictures of the party and of the first question, but for one that there isn't.
const reportPicture = ($                 , err         ) =>
  report($, err, err instanceof NoSprite ? '' : '. Missing pictures come by themselves.')

// Runs work no one awaits (a frame, xp, a visitor); a failure is reported.
function background($                 , work                  ) {
  work.catch(err =>
    report($, err).catch(() => {
      // Nowhere left to report it: the session is closing.
    }),
  )
}

const feel = (what           ) => {
  status = react(status, what)
  wake()
}
// What the agent looked at does, which a preview over it puts back.
let agentMood                                                          = { isWorking: false }
const countAgents = () => {
  status = { ...status, agents: agents.size + demoAgents }
  wake()
}
const between = (lo        , hi        ) => lo + Math.floor(Math.random() * (hi - lo + 1))
const fileOf = (m                                   ) => (m.form === 'regular' ? m.species : `${m.species}-${m.form}`)
// A walker's key: its member's id, so twins walk apart and an evolved one keeps its place.
const keyOf = (m        ) => m.id
// What a member looks like on screen: the party is drawn again when any of these change.
const lookOf = (m        ) => `${m.id}|${m.species}|${m.form}|${m.isShiny}`
// The party as drawn: it is laid out again when this changes.
const looksOf = (mons       ) => mons.map(m => `${m.key}|${m.name}|${m.isShiny}`).join()
// Whether a save about to be adopted shows another party than `was` (another session evolved, added or moved one).
// Every place that adopts a save checks, or the band keeps drawing the old one.
const isOtherParty = (next      , was      ) => next.party.map(lookOf).join() !== was.party.map(lookOf).join()

// The engine's clock as last read (each tick and each band drawn): the band reads the hour while it draws, which
// can't wait on the clock, and the engine's clock is the one a test sets.
let clockMs                = null
const readClock = async ($                 )                  => (clockMs = await $.clock.now())

// Hours since the epoch in local time.
const localHour = (ms = clockMs ?? Date.now()) => localHourOf(ms, -new Date().getTimezoneOffset(), tzOffsetMin)

const isShowing = () => shown !== null && tickNo < shown.until

function phaseNow()        {
  if (isShowing() && shown?.phase) return shown.phase
  return phaseAt(((localHour() % 24) + 24) % 24)
}

// The moon's shape tonight (moon.ts), from the same clock as the hour, or the one /pokemon-play shows.
function moonNow()         {
  if (isShowing() && shown?.moon !== undefined) return shown.moon
  return moonPhaseAt(clockMs ?? Date.now())
}

// A different landscape every hour, the same in every session.
function landscapeNow()            {
  if (isShowing() && shown?.landscape) return shown.landscape
  return landscapeAt(localHour())
}

// Rain, snow or fog some hours, the same in every session.
function weatherNow()          {
  if (isShowing() && shown?.weather) return shown.weather
  return weatherAt(localHour(), landscapeNow())
}

// Who each actor of the band is, for the weather's fans.
const actorsNow = () => (fitted?.keys ?? []).map(id => save.party.find(m => m.id === id))

// A download, failing after FETCH_TIMEOUT_MS.
async function fetchText($                 , url        ) {
  const timeout = $.clock.sleep(FETCH_TIMEOUT_MS).then(() => {
    throw new Error(`${new URL(url).host} doesn't answer`)
  })
  return Promise.race([$.http.fetch(url), timeout])
}

// Null for no JSON.
const jsonIn = (text        )          => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
const isEntry = (text        ) => isObject(jsonIn(text))
// Names become file paths and URLs: only plain lowercase names and forms are kept.
const listIn = (text        )            => {
  const raw = jsonIn(text)
  return (Array.isArray(raw) ? raw : []).flatMap((p                                            ) =>
    isName(p?.name) && Array.isArray(p.forms) ? [{ name: p.name, forms: p.forms.filter(isName) }] : [],
  )
}
// One with nobody in it would be kept for 30 days, and no Pokémon come by until then.
const hasSpecies = (text        ) => listIn(text).length > 0
// An answer with no chain in it is a broken one, and so is one with a name no Pokémon, type or item could have: they are
// shown.
const isChain = (text        ) => {
  try {
    const { chain } = JSON.parse(text, (key, value         ) => {
      if (key === 'name' && !isName(value)) throw new Error('no name')
      return value
    })                                  
    return !!chain?.species?.name
  } catch {
    return false
  }
}
// Sprite art ends with a colour reset: a file cut short (a crash mid-write) doesn't, and is fetched again. The largest
// have 29 lines of 2,215 characters; one far past that would take the game's memory.
const isArt = (text        ) => {
  const lines = text.trimEnd().split('\n')
  return lines.length <= 64 && lines.every(l => l.length <= 4096) && !!lines.at(-1)?.endsWith('\x1b[0m')
}

// `url` from the download cache under `name`, fetched (and cached) when missing, unreadable, not `isValid` (a
// truncated file, a Wi-Fi login page) or older than `maxAgeMs`. When a refresh fails, an older copy still serves.
async function cachedFetch(
  $                 ,
  url        ,
  name        ,
  isValid                           ,
  maxAgeMs = Infinity,
) {
  const path = `${cacheDir}/${name}`
  const cached = await readCache($, path, maxAgeMs)
  const hit = cached && isValid(cached.text) ? cached : null
  if (hit?.isFresh) return { ok: true, status: 200, text: hit.text }
  try {
    const res = await fetchText($, url)
    if (res.ok && !isValid(res.text)) throw new Error(`a broken download from ${new URL(url).host}`)
    if (res.ok)
      await $.fs.write(path, res.text).catch(() => {
        // The cache is a courtesy to the hosts: an unwritable one just means downloading again.
      })
    if (!res.ok && hit) return { ok: true, status: 200, text: hit.text }
    return res
  } catch (err) {
    if (hit) return { ok: true, status: 200, text: hit.text }
    throw err
  }
}

// Callers at the same moment share one download.
let speciesLoading                            = null

function loadSpecies($                 )                     {
  speciesLoading ??= downloadSpecies($).catch(err => {
    speciesLoading = null
    throw err
  })
  return speciesLoading
}

async function downloadSpecies($                 )                     {
  const res = await cachedFetch($, `${BASE}/pokemon.json`, 'pokemon.json', hasSpecies, LIST_MAX_AGE_MS)
  if (!res.ok) throw new Error(`pokemon list: HTTP ${res.status}`)
  return (species = listIn(res.text))
}

class NoSprite extends Error {}
// A sprite's art, the shiny one when asked and it exists; resolves whether it is shiny.
async function fetchArt(
  $                 ,
  file        ,
  isShiny         ,
)                                             {
  for (const shiny of isShiny ? [true, false] : [false]) {
    const key = `${file}|${shiny}`
    const cached = arts.get(key)
    if (cached) return { art: cached, isShiny: shiny }
    const kind = shiny ? 'shiny' : 'regular'
    const res = await cachedFetch($, `${BASE}/colorscripts/small/${kind}/${file}`, `sprites/${kind}/${file}`, isArt)
    if (res.ok) {
      const art = parseAnsi(res.text)
      arts.set(key, art)
      return { art, isShiny: shiny }
    }
    // Only a 404 says that there is none: a host that is busy must not take the shine off for good.
    if (res.status !== 404) throw new Error('the site with the pictures is busy just now')
  }
  throw new NoSprite(`no sprite for ${file}`)
}

// Save reads and writes run one at a time, so two changes in this session never overwrite each other.
let saving                   = Promise.resolve()
function queued   (work                  )             {
  // A failed change was reported to its caller; it doesn't hold up the next.
  const run = saving.catch(() => {}).then(work)
  saving = run
  return run
}

// Another machine's write came first, and nothing was written (see src/herdr/host.ts).
const isConflict = (err         ) => err instanceof Error && err.name === 'Conflict'
// The write may have landed, but no answer came.
const isUnsure = (err         ) => err instanceof Error && err.name === 'Unsure'
// The computer that keeps the party can't be reached just now, and nothing was written.
const isAway = (err         ) => err instanceof Error && err.name === 'Away'
// `work`, done again on what stands now after a conflict.
async function again   (work                  )             {
  for (let tries = 1; ; tries++)
    try {
      return await work()
    } catch (err) {
      if (!isConflict(err) || tries > 5) throw err
    }
}
// A conflict in what the next round does anyway is let go.
function leave(err         ) {
  if (!isConflict(err)) throw err
}

// Inside the queue: `change` made on the store's latest save and stored. The save is read again just before the write:
// when another window wrote meanwhile, `change` is made again on what it wrote (twice more at most), and so it is when
// the store refuses the write for that. None is ever made twice. Nothing is written when nothing changes. Resolves the
// save read and the save as it now stands. `withLedgers`: `change` also gets the session ledgers, read after the save:
// while that save stands, no other machine has folded one of them and removed it, so none counts twice.
                                                                    
async function writeSave($                 , change            , withLedgers         ) {
  return again(async () => {
    for (let tries = 1; ; tries++) {
      const { raw, stored, latest } = await readSave($)
      if (versionOf(raw) > SAVE_VERSION) throw new Error(TOO_NEW)
      await seedTogether($, raw)
      const next = change(latest, withLedgers ? await readLedgers($) : {})
      if (next === stored || JSON.stringify(next) === JSON.stringify(stored)) return { latest, next: latest }
      if (tries < 3 && JSON.stringify(await $.store.get('save')) !== JSON.stringify(raw)) continue
      await $.store.set('save', { ...next, version: SAVE_VERSION })
      if (latest !== stored) tellLift($)
      await copyJourney($, next.journey, latest.journey)
      return { latest, next }
    }
  })
}

// The save last read, by its text: working out a full box takes Herdr some 20 ms, and most reads find it as it was.
let worked                                      = null
function saveIn(raw         )       {
  const text = JSON.stringify(raw)
  if (!worked || worked.text !== text) worked = { text, save: loadSave(raw) }
  return worked.save
}

// The save last found with no one below their level: to look through a full box takes as long.
let sound              = null

const hasLostJourney = (raw         )          => isObject(raw) && !Object.hasOwn(raw, 'journey')

/**
 * The save as stored, read with the journey copy only when the stored save has no `journey`.
 * @returns `raw`: the stored value (undefined for none); `stored`: it loaded; `latest`: with everyone at the level they
 *   came with, at least. The same object when all are.
 */
async function readSave($                 )                                                        {
  const raw          = await $.store.get('save')
  let stored = saveIn(raw)
  if (hasLostJourney(raw)) {
    const copy          = await $.store.get(JOURNEY_COPY)
    if (copy !== undefined) lastCopiedJourneyJson = JSON.stringify(copy)
    stored = loadSave(raw, copy)
  }
  // A later version's save is left as it is: every write of it is refused, and says so.
  // The ledgers are read only when someone is low without them.
  if (stored === sound || versionOf(raw) > SAVE_VERSION || lifted(stored) === stored)
    return { raw, stored, latest: (sound = stored) }
  const latest = lifted(stored, extraXp(await readLedgers($), stored.folded, stored.foldedXp))
  // One lifted by less than its XP there is low in the save until that is folded in, and sound all the same.
  if (latest === stored) sound = stored
  return { raw, stored, latest }
}

// At once: what someone below their level earns until then would count towards it, not on top.
const keepLifted = ($                 ) => background($, queued(() => writeSave($, s => s, false)).catch(leave))

// Told by the computer that wrote the first lift, once for all that share the party: later ones are of what an older
// version caught, which leaves this key as it is.
const LIFT_TOLD = 'liftTold'
const tellLift = ($                 ) =>
  background(
    $,
    queued(() =>
      again(async () => {
        if (await $.store.get(LIFT_TOLD)) return
        await $.store.set(LIFT_TOLD, true)
        const text = 'Pokémon now come at a level that fits their kind, so some of yours went up.'
        $.ui.toast(text, { timeoutMs: 10_000 })
      }),
    ),
  )

/**
 * @param journey the journey just written to the save.
 * @param stored the save's journey as read just before that write.
 */
async function copyJourney($                 , journey                 , stored                 ) {
  const json = JSON.stringify(journey)
  if (json === lastCopiedJourneyJson && json === JSON.stringify(stored)) return
  try {
    await $.store.set(JOURNEY_COPY, journey)
    lastCopiedJourneyJson = json
  } catch (err) {
    // Another machine's copy came first; the save itself has landed.
    if (!isConflict(err)) await report($, err)
  }
}

// Applies `change` to the latest save (another Claude Code session may have written since), then stores
// and adopts the result, so sessions running side by side don't undo each other. A write the store refuses (another
// window holding its lock) changes nothing here: the save and the party drawn are read again from the store.
// `withLedgers`: see writeSave (as when a purchase checks the wallet).
function mutate($                 , change            , withLedgers = false) {
  let isRedrawn = false
  const run = queued(async () => {
    const { latest, next } = await writeSave($, change, withLedgers)
    isRedrawn = isOtherParty(latest, save)
    save = next
    // A fold may have landed with it: ledger XP is counted against the save's own marks. It has landed whether they can
    // be read or not.
    await readLedgers($)
      .then(countLedgers)
      .catch(() => {})
  })
  run.catch(() =>
    background(
      $,
      sync($).then(() => refreshParty($)),
    ),
  )
  // In the background: a stalled download never holds up the command.
  return run.then(() => {
    if (isRedrawn) background($, refreshParty($))
    // The open Mart shows the Bag, the wallet and the party's evolutions: any change to the save may move them.
    if (mart.isOpen) $.ui.invalidate('ui.render')
    dismissStrayVisitor($)
    reconcileDialog($)
    // A held item taken, a partner deposited or released: who is ready may have changed.
    recheck($)
  })
}

// `change` made on the latest save and stored; a string is why not.
async function make(
  $                 ,
  change                                                               ,
)                  {
  let made         = { save, text: '', isError: true }
  await mutate(
    $,
    (s, ledgers) => {
      const it = change(s, ledgers)
      made = typeof it === 'string' ? { save: s, text: it, isError: true } : it
      return made.save
    },
    true,
  )
  return made
}

// Picks up what other sessions changed: party, levels, Pokédex, size, on/off.
async function sync($                 ) {
  let isNewParty = false
  let isNewLook = false
  let isNewRegion = false
  // Adopted inside the queue, so no change made meanwhile is undone.
  await queued(async () => {
    const { stored, latest } = await readSave($)
    if (latest !== stored) keepLifted($)
    isNewParty = isOtherParty(latest, save)
    isNewRegion = latest.journey.current !== save.journey.current
    const was = martLook(save)
    const [wasSize, wasOff] = [save.size, save.isOff]
    save = latest
    countLedgers(await readLedgers($))
    // The wallet is judged after the ledgers are counted: another window's earnings change only those.
    isNewLook = latest.size !== wasSize || latest.isOff !== wasOff || (mart.isOpen && martLook(latest) !== was)
    countTimes({ together: loadTogether(await $.store.get(TOGETHER)), work: loadWork(await $.store.get(WORK)) })
  })
  // The start's own look may have failed.
  isSaveLoaded = true
  // In the background: a stalled download holds up neither the next look nor an action.
  if (isNewParty) background($, refreshParty($))
  dismissStrayVisitor($)
  if (isNewLook || isNewRegion) $.ui.invalidate('ui.render')
  reconcileDialog($)
  recheck($)
}

// Every session's XP ledger in the store, by key.
async function readLedgers($                 )                                  {
  const ledgers                         = {}
  for (const key of await $.store.keys()) if (key.startsWith(LEDGER)) ledgers[key] = loadLedger(await $.store.get(key))
  return ledgers
}

// Folds the ledgers of sessions that have ended into the save, so the store doesn't grow with every session. A
// ledger is removed only on a later round, once its fold has been in the save for a whole sync: no write that
// read the save before the fold can still land and undo it. One written to meanwhile is left for the next round.
async function foldLedgers($                 ) {
  const ledgers = await queued(() => readLedgers($))
  const now = Date.now()
  const stale = Object.entries(ledgers).filter(([key, l]) => key !== ledgerKey && now - l.at >= LEDGER_STALE_MS)
  // XP a ledger gained after an earlier fold is folded too, before it can go.
  const toFold = stale.filter(([key, l]) => foldLedger(save, key, l) !== save)
  // Marks of ledgers gone from the store are dropped.
  const goneFrom = (s      , ledgers        ) => (s.folded ?? []).filter(k => !(k in ledgers))
  // One write for the whole round, however many sessions ended: each window runs it on its own timer.
  if (toFold.length || goneFrom(save, ledgers).length)
    await mutate(
      $,
      (s, standing) => {
        // This one may have slept for days since it read them: only what still stands is folded.
        const folded = toFold.reduce((acc, [key]) => (standing[key] ? foldLedger(acc, key, standing[key]) : acc), s)
        const gone = goneFrom(s, standing)
        if (!gone.length) return folded
        const keep =    (o                               ) =>
          Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !gone.includes(k)))
        const marks = (folded.folded ?? []).filter(k => !gone.includes(k))
        const foldedXp = keep(folded.foldedXp)
        const foldedMoney = keep(folded.foldedMoney)
        const { folded: _, foldedXp: __, foldedMoney: ___, ...rest } = folded
        return {
          ...rest,
          ...(marks.length ? { folded: marks } : {}),
          ...(Object.keys(foldedXp).length ? { foldedXp } : {}),
          ...(Object.keys(foldedMoney).length ? { foldedMoney } : {}),
        }
      },
      true,
    ).catch(leave)
  // Their friendship from good work goes under its own key, marked there (see friendship.ts); marks of ledgers gone
  // are dropped, and the credit of members released.
  const toBefriend = stale.filter(([key, l]) => foldWork(seen.work, key, l) !== seen.work)
  if (toBefriend.length || pruneWork(seen.work, Object.keys(ledgers), keptIds(save)) !== seen.work)
    await queued(async () => {
      const latest = loadWork(await $.store.get(WORK))
      // After it, as with the save.
      const standing = await readLedgers($)
      const folded = toBefriend.reduce((w, [key]) => (standing[key] ? foldWork(w, key, standing[key]) : w), latest)
      // Released by the save as it is now: a member caught in another window since this one synced is kept.
      const next = pruneWork(folded, Object.keys(standing), keptIds(loadSave(await $.store.get('save'))))
      if (next !== latest) await $.store.set(WORK, next)
      countTimes({ work: next })
    }).catch(leave)
  // Folded on an earlier round (into the save and the work key) and unchanged since: removed.
  for (const [key, l] of stale) {
    if (toFold.some(([k]) => k === key) || toBefriend.some(([k]) => k === key)) continue
    await queued(async () => {
      const latest = loadLedger(await $.store.get(key))
      const work = loadWork(await $.store.get(WORK))
      if (latest.at === l.at && foldWork(work, key, latest) === work) await $.store.delete(key)
    }).catch(leave)
  }
}

let retrying                          = null
async function retry($                 ) {
  await sync($)
  if (!isDueOffered) offerDue($)
  if (++syncs % FOLD_EVERY === 0) await foldLedgers($)
  if (save.isOff || retrying) return
  if (isPartyStale) retrying = refreshParty($)
  else if (dialogCards.some(c => !c.sprite)) retrying = loadCardSprites($)
  if (retrying) await retrying.finally(() => (retrying = null))
}

// The ids of every member in the party and the PC box.
const keptIds = (s      ) => new Set([...s.party, ...(s.box ?? [])].map(m => m.id))

// A save from before the `together` key kept time together in itself (`raw`, read just before): it seeds the key
// once, before this session writes the save (which drops it) or adds time. A key already there was seeded (or
// beaten into) by another session: it is left alone.
let isSeeded = false
async function seedTogether($                 , raw         ) {
  if (isSeeded) return
  if ((await $.store.get(TOGETHER)) === undefined) await $.store.set(TOGETHER, togetherOf(raw))
  isSeeded = true
}

// Time together for the party, then any evolution it (or the hour) has brought. Only the `together` key is written,
// never the save: a purchase, catch or evolution another session saves meanwhile can't be undone by it. Two sessions
// beating at the same moment may lose a minute between them, nothing more.
async function together($                 ) {
  if (save.isOff || !save.party.length) return
  const now = await $.clock.now()
  let isBeat = false
  await queued(async () => {
    const raw = await $.store.get('save')
    await seedTogether($, raw)
    const latest = saveIn(raw)
    if (latest.isOff || !latest.party.length) return
    const added = addTogether(loadTogether(await $.store.get(TOGETHER)), latest, now)
    await $.store.set(TOGETHER, added)
    countTimes({ together: added })
    isBeat = true
  }).catch(leave)
  if (isBeat) await learnEvolutions($)
}

// Draws each of the party as soon as its sprite is in. One whose sprite fails or doesn't answer leaves out only itself,
// its place empty as on a starter's card, and keeps nobody waiting.
async function refreshParty($                 ) {
  const mine = ++refreshes
  isPartyStale = false
  // One that is kept but still in its ball walks once the ball has shut.
  const members = save.party.filter(({ id }) => id !== catching?.caught.id)
  const mons = new Map             ()
  const told = new Set        ()
  const draw = async () => {
    const now = await $.clock.now()
    await update($, party, was => {
      // Overtaken: it still draws one that has no picture yet, or an evolution asked for meanwhile starts from none.
      if (mine !== refreshes)
        return save.party.flatMap(m => was.find(d => d.key === m.id) ?? mons.get(m.id) ?? []).map(heldBack)
      const drawn = members.flatMap(m => mons.get(m.id) ?? was.find(d => d.key === m.id) ?? [])
      noticeEvolutions($, was, drawn, now)
      // One whose screen hasn't played yet keeps its old form until then.
      return drawn.map(heldBack)
    })
  }
  const load = async (m        ) => {
    try {
      const { art } = await fetchArt($, fileOf(m), m.isShiny)
      mons.set(m.id, { key: keyOf(m), name: displayName(m.species, m.form), isShiny: m.isShiny, ...art })
      await draw()
    } catch (err) {
      if (mine !== refreshes) return
      // Where there is none, as for one of a newer version, asking every 10 s brings none.
      isPartyStale ||= !(err instanceof NoSprite)
      told.add(await reportPicture($, err))
    }
  }
  // Those that left the party go at once.
  await draw()
  const all = Promise.all(members.map(load)).then(() => {
    if (mine === refreshes) toldErrors = told
  })
  await Promise.race([all, $.clock.sleep(LOADED_MS)])
}

// What a new party member from `query` would be (a random one when it names none), spelled exactly, with `shiny`
// anywhere forcing a shiny; or the answer instead: a suggestion naming `command` ('' or 'add '), or that no Pokémon is
// called that. Downloads no sprite.
async function newPick($                 , query        , command = '')                           {
  const list = await loadSpecies($)
  const named = readName(list, query)
  if ('error' in named) return named.error
  if ('guess' in named) return didYouMean(named.guess, `${command}${named.wantsShiny ? 'shiny ' : ''}`)
  return { pick: named.pick ?? randomPick(list), wantsShiny: named.wantsShiny }
}
                                                 

// The new member `wanted` names, its sprite downloaded.
async function catchPick($                 , { pick, wantsShiny }        )                  {
  const { isShiny } = await fetchArt($, fileOf(pick), wantsShiny || Math.random() < SHINY_ODDS)
  const kind = { id: newId(), species: pick.species, form: pick.form }
  return { ...kind, isShiny, xp: xpForLevel(startLevel(kind)), evolutions: 0 }
}

async function catchOne($                 , query        , command = '')                           {
  const wanted = await newPick($, query, command)
  return typeof wanted === 'string' ? wanted : catchPick($, wanted)
}

const levelNow = (m        ) => level(m.xp)
// A stored member's level with the XP the ledgers hold for it.
const levelWithLedger = (m        ) => level(m.xp + (extra[m.id] ?? 0))
// The members `query` names in `places` of `s`, with their levels as the party stands. A spot's `at` is its place in
// `s` too.
const find = (s      , query        , places         , command        ) =>
  findMembers(viewOf(s), query, places, command, levelNow, species ?? [], replyColumns)
// The one member found, or the answer instead: which one (numbered), a suggestion, or who is there.
function spotOf(found       , query        , command        )                {
  if ('spot' in found) return found.spot
  return 'choices' in found ? formatChoices(found.choices, query, command, levelNow) : found.error
}
const pickIn = (s      , query        , places         , command        ) =>
  spotOf(find(s, query, places, command), query, command)
// A query that names none of `places`: a number past the end of the list still names some.
const isNoneIn = (found       ) => 'error' in found && !isList(found.error)
// A query naming a level (`eevee lv 30`) is about one you have: it never catches a new one.
const isLevelled = (query        ) => readLevel(query).level !== undefined

// `/pokemon [name]`: makes that Pokémon the lead. One already in the party moves up with its level, one in the PC
// box comes out; a new one leads, and the old lead goes into the PC box with its level and what it holds. `shiny`
// names a shiny one: with none of it shiny owned, a new shiny one is caught, however many plain ones there are.
async function setLead($                 , query        )                  {
  const owned = query.trim() ? await leadOwned($, query) : null
  if (owned) return owned
  // A misspelt name gets its suggestion first, a full box its refusal before the sprite's download; the save write
  // checks again.
  const wanted = await newPick($, query)
  if (typeof wanted === 'string') return meantCommand(query, wanted)
  const lead = save.party[0]
  if (lead && isBoxFull(save)) return noRoomForLead(lead)
  const caught = await catchPick($, wanted)
  let text = ''
  let isCaught = false
  await mutate($, latest => {
    isCaught = false
    const gone = latest.party[0]
    if (gone && isBoxFull(latest)) {
      text = noRoomForLead(gone)
      return latest
    }
    const s = recordSeen(latest, caught.species, caught.isShiny, Date.now())
    isCaught = true
    text = wording.newLead({
      name: displayName(caught.species, caught.form),
      level: levelNow(caught),
      isShiny: caught.isShiny,
      ...(gone ? { boxed: `${nameOf(gone)} (Lv ${levelWithLedger(gone)})` } : {}),
    })
    return {
      ...s,
      party: [caught, ...s.party.slice(1)],
      ...(gone ? { box: [...(s.box ?? []), gone] } : {}),
    }
  })
  if (!isCaught) return text
  await refreshParty($)
  background($, learnEvolutions($))
  return text
}

// `answer`, plus the command meant when the first word is no name but one or two letters off a command's.
function meantCommand(query        , answer        ) {
  const word = query.trim().split(/\s+/)[0] .toLowerCase()
  const isNoName = answer.startsWith('No Pokémon called') || answer.toLowerCase().includes(`has no "${word}" form`)
  const words = POKEMON.flatMap(s => s.word || [])
  const meant = isNoName && word.length > 2 ? guessAmong(word, words).trim() : ''
  return meant ? `${answer} ${meant}` : answer
}

// A new lead needs the old one to go into the PC box: refused when it's full, and nothing changes.
const noRoomForLead = (lead        ) =>
  `${BOX_FULL} ${nameOf(lead)} can't go there to make way for a new lead. ${MAKE_ROOM}`

async function addMember($                 , query        )                  {
  // Another session may have made room since the last sync.
  await sync($)
  if (save.party.length >= MAX_PARTY) return `Your party is full (${MAX_PARTY}). ${MAKE_ROOM}`
  const fromBox = query.trim() ? await addFromBox($, query) : null
  if (fromBox) return fromBox
  const caught = await catchOne($, query, 'add ')
  if (typeof caught === 'string') return caught
  const name = displayName(caught.species, caught.form)
  let text = ''
  await mutate($, s => {
    text = wording.added(name, levelNow(caught), caught.isShiny)
    if (s.party.length >= MAX_PARTY) text = `Your party is full (${MAX_PARTY}). ${MAKE_ROOM}`
    else return { ...recordSeen(s, caught.species, caught.isShiny, Date.now()), party: [...s.party, caught] }
    return s
  })
  await refreshParty($)
  background($, learnEvolutions($))
  return text
}

// `/pokemon <name>` for a Pokémon in the party or the PC box: one in the party moves up with its level; one in the box
// leads, and the old lead goes into the box. Of several, which one. Null when it names none of them.
async function leadOwned($                 , query        )                         {
  let text = ''
  let isMoved = false
  await mutate($, s => {
    text = ''
    isMoved = false
    const found = find(s, query, ['party', 'box'], '')
    if (isNoneIn(found) && !isLevelled(query)) return s
    const spot = spotOf(found, query, '')
    if (typeof spot === 'string') {
      text = spot
      return s
    }
    const lv = levelWithLedger
    const box = s.box ?? []
    const m = spot.place === 'party' ? s.party[spot.at] : box[spot.at]
    if (!m) return s
    isMoved = true
    if (spot.place === 'party') {
      text = wording.leads(nameOf(m), lv(m))
      return { ...s, party: [m, ...s.party.filter((_, i) => i !== spot.at)] }
    }
    const old = s.party[0]
    text = wording.outToLead(nameOf(m), lv(m), old && `${nameOf(old)} (Lv ${lv(old)})`)
    return {
      ...s,
      party: [m, ...s.party.slice(1)],
      box: [...box.filter((_, i) => i !== spot.at), ...(old ? [old] : [])],
    }
  })
  if (isMoved) {
    await refreshParty($)
    background($, learnEvolutions($))
  }
  return text || null
}

// The menu's rename: `name` is the nickname of the member with `id`, or none when empty.
export async function setNickname($                 , id        , name        )                  {
  await sync($)
  const { text } = await make($, s => rename(s, id, name))
  await refreshParty($)
  return text
}

// `/pokemon nickname <pokémon> [name]`: the last word is the name; with just a Pokémon, its nickname is cleared.
async function nicknameCommand($                 , args        )                  {
  await sync($)
  const words = args.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'Whose? /pokemon nickname <pokémon> <name>'
  // A query naming one by its nickname is that whole query; else the last word is the new name.
  const whole = pickIn(save, words.join(' '), ['party', 'box'], 'nickname ')
  // A last word that names no one by itself (`.`, `shiny`, `lv5`) is a name too, for its rule to refuse: only no name
  // at all clears.
  const isModifier = /^(?:shiny|lv\d*|level\d*)?$/.test(slug(words[words.length - 1] ?? ''))
  const named = words.length > 1 && (typeof whole === 'string' || isModifier)
  const spot = named ? pickIn(save, words.slice(0, -1).join(' '), ['party', 'box'], 'nickname ') : whole
  // More than one word for a name: its rule says so, where `old Big Bob` would be told that there is no old Big.
  // No one is called by more than a dozen words, and a pasted page would take a full box longer than Herdr lets it.
  for (let n = Math.min(12, words.length - 2); typeof spot === 'string' && n > 0; n--) {
    const found = pickIn(save, words.slice(0, n).join(' '), ['party', 'box'], 'nickname ')
    if (typeof found !== 'string') return setNickname($, found.member.id, words.slice(n).join(' '))
  }
  // Every word is about which one: none is a new name.
  if (typeof spot === 'string' && !isModifier && typeof whole === 'string' && isList(whole)) return whole
  // The question keeps the new name: without it, its hint would clear one.
  if (typeof spot === 'string') return named && isList(spot) ? `${spot} ${words[words.length - 1]}` : spot
  return setNickname($, spot.member.id, named ? (words[words.length - 1] ?? '') : '')
}

// The menu's swap: the boxed member takes the party member's slot, lead included, in one write. The box keeps its
// count, so a full box is fine; nothing else changes.
export async function swapMember($                 , partyId        , boxId        )                  {
  // Another session may have put the party to rest or changed it since the last sync.
  await sync($)
  if (save.isOff) return RESTING
  const { text, isError } = await make($, s => swap(s, partyId, boxId))
  if (!isError) {
    await refreshParty($)
    background($, learnEvolutions($))
  }
  return text
}

// `/pokemon add <name>` for a Pokémon in the PC box: it comes out and joins the party. Of several there, which one.
// Null when it names none of them.
async function addFromBox($                 , query        )                         {
  let text = ''
  let isMoved = false
  await mutate($, s => {
    text = ''
    isMoved = false
    const found = find(s, query, ['box'], 'add ')
    if (s.party.length >= MAX_PARTY || (isNoneIn(found) && !isLevelled(query))) return s
    const spot = spotOf(found, query, 'add ')
    if (typeof spot === 'string') {
      text = spot
      return s
    }
    const box = s.box ?? []
    const m = box[spot.at]
    if (!m) return s
    isMoved = true
    text = wording.outOfBox(nameOf(m))
    return { ...s, party: [...s.party, m], box: box.filter((_, i) => i !== spot.at) }
  })
  if (isMoved) {
    await refreshParty($)
    background($, learnEvolutions($))
  }
  return text || null
}

// The one a release was last asked about: only its own yes lets it go.
let releasing                = null

// `release` as the command box types it: asked first, then answered with `yes` or `no` after the same words.
async function askRelease($                 , typed        )                  {
  const [, query = '', answer = ''] = /^(.*?)(?:\s+(yes|no))?$/i.exec(typed) 
  if (!query) return 'Which one? /pokemon release <name>'
  const asked = releasing
  releasing = null
  await sync($)
  const spot = pickIn(save, query, ['party', 'box'], 'release ')
  if (typeof spot === 'string') return spot
  const isParty = spot.place === 'party'
  const m = (isParty ? save.party : (save.box ?? []))[spot.at] 
  if (isParty && save.party.length === 1) return 'Pick a new lead first.'
  if (/no/i.test(answer)) return wording.stays(nameOf(m))
  if (answer && asked === m.id) return releaseOne($, memberQuery(m), 'release')
  releasing = m.id
  const where = `Lv ${levelWithLedger(m)}, ${isParty ? 'party' : 'PC Box'}`
  return wording.releaseAsked(nameOf(m), where, query)
}

// `/pokemon release <name> [n]` (or `remove`): that one, from the party or the PC box, goes back to the wild, with no
// confirmation; what it held goes back to the Bag. Looked up in the save as it is now, so a member another session
// released is simply not found.
async function releaseOne($                 , query        , command        )                  {
  if (!query.trim()) return 'Which one? /pokemon release <name>'
  let text = ''
  let isPartyChanged = false
  await mutate($, s => {
    isPartyChanged = false
    const spot = pickIn(s, query, ['party', 'box'], `${command} `)
    const done = typeof spot === 'string' ? spot : releaseMember(s, spot, query, levelWithLedger)
    if (typeof done === 'string') {
      text = done
      return s
    }
    text = done.text
    isPartyChanged = typeof spot !== 'string' && spot.place === 'party'
    return done.save
  })
  if (isPartyChanged) await refreshParty($)
  return text
}

// `/pokemon deposit <name>`: that member goes into the PC box with its level; the next one leads if it was the lead.
async function depositMember($                 , query        )                  {
  if (!query.trim()) return 'Which one? /pokemon deposit <name>'
  let text = ''
  await mutate($, s => {
    const spot = pickIn(s, query, ['party'], 'deposit ')
    const at = typeof spot === 'string' ? -1 : spot.at
    const m = s.party[at]
    if (typeof spot === 'string') text = spot
    else if (s.party.length === 1)
      text = 'That would leave your party empty. Pick a new lead with /pokemon <name> instead.'
    else if (m && isBoxFull(s)) text = `${BOX_FULL} ${nameOf(m)} stays in your party. ${MAKE_ROOM}`
    else if (m) {
      text = wording.toBox(nameOf(m), levelWithLedger(m))
      return { ...s, party: s.party.filter((_, i) => i !== at), box: [...(s.box ?? []), m] }
    }
    return s
  })
  await refreshParty($)
  return text
}

// The answer to keep as fewer words are read as the name: which one of several, with the words left over kept in its
// hint (`eevee 2 vaporeon`), or a guess at a misspelt name (`eeve espeon`) says more than not finding the longer one.
function betterAnswer(answer        , next        , rest          )         {
  const rank = (text        ) => (isList(text) ? 2 : text.startsWith('Did you mean') ? 1 : 0)
  if (answer && rank(next) <= rank(answer)) return answer
  return isList(next) && rest.length ? `${next} ${rest.join(' ')}` : next
}

// `/pokemon give <item> <name>`: a stone or trade item evolves it now; a hold item is held; a Rare Candy is a level.
async function giveItem($                 , args        )                  {
  const words = slug(args).split('-').filter(Boolean)
  const found = splitGive(words)
  if (!found) {
    const guess = guessItem(words)
    return guess
      ? `Did you mean ${guess.item.name}? Run /pokemon give ${guess.item.id} ${typedRest(args, guess.rest) || '<pokemon>'}`
      : 'Give what to whom? /pokemon give <item> <pokemon> · /pokemon bag lists your items.'
  }
  const { item, rest } = found
  // As typed, so a number in it is read as typed (`eevee -1` lists).
  const who = typedRest(args, rest)
  if (!who) return `Give ${withArticle(item.name)} to whom? /pokemon give ${item.id} <pokemon>`
  await sync($)
  if (item.kind === 'ball') return `You can't give ${withArticle(item.name)}: it's thrown at a wild Pokémon.`
  if (item.kind === 'candy') return feedCandy($, who, item)
  if (item.kind === 'hold') return holdItem($, who, item, `give ${item.id} `)
  // The longest start of the words that names one of the party is who; the rest, if any, the branch it takes
  // (`give thunder-stone pikachu alolan raichu`), as `/pokemon evolve` reads them.
  const typed = who.trim().split(/\s+/)
  let answer = ''
  for (let n = typed.length; n >= 1; n--) {
    // `shiny` alone lists every shiny one: no answer to a name that isn't there.
    if (answer && n === 1 && /^shiny$/i.test(typed[0] )) break
    const as = typed.slice(0, n).join(' ')
    const spot = pickIn(save, as, ['party'], `give ${item.id} `)
    const rest = typed.slice(n)
    if (typeof spot === 'string') {
      answer = betterAnswer(answer, spot, rest)
      continue
    }
    // A number left over is a twin's that isn't there (`eevee 2` with one): the longer name's answer says so.
    if (answer && rest.length === 1 && /^\d+$/.test(rest[0] ?? '')) return answer
    const into = slug(rest.filter(w => !/^(into|to)$/i.test(w)).join(' '))
    // It checks the Bag before anything plays, and takes the item in the same write as the evolution.
    const name = callOf(spot.member)
    return answerSoon(
      $,
      evolveMember($, spot.member.id, false, item.id, undefined, into ? { into, as } : undefined),
      wording.giving(item.name, name, whenShown()),
    )
  }
  return answer
}

// The member `query` names holds `item` from the Bag (an Everstone is free); what it held goes back to the Bag.
async function holdItem($                 , query        , item      , command        )                  {
  const { text } = await make($, s => {
    const spot = pickIn(s, query, ['party'], command)
    return typeof spot === 'string' ? spot : hold(s, spot.member.id, item)
  })
  // A held item may be what it was waiting for.
  background($, learnEvolutions($))
  return text
}

// `/pokemon take <name>`: its held item back to the Bag; an Everstone is just dropped. Looks in `places` (the party,
// then the PC box) with one numbering; of several named without a number, the only one holding an item, if just one
// is, else which one. `item`: what it is to be holding; anything without it.
async function takeItem(
  $                 ,
  query        ,
  item         ,
  places          = ['party', 'box'],
)                  {
  if (!query.trim()) return 'Which one? /pokemon take <name>'
  let isDropped = false
  const { text, isError } = await make($, s => {
    const found = find(s, query, places, 'take ')
    const holders = 'choices' in found ? found.choices.filter(c => c.member.heldItem) : []
    const spot = holders[0] && holders.length === 1 ? holders[0] : spotOf(found, query, 'take ')
    if (typeof spot === 'string') return spot
    isDropped = spot.member.heldItem === 'everstone'
    return take(s, spot.member.id, item)
  })
  // Already past its level: it evolves now.
  if (isDropped && !isError) background($, learnEvolutions($))
  return text
}

// `/pokemon everstone <name>`: gives it the free Everstone, or takes it back.
async function toggleEverstone($                 , query        )                  {
  if (!query.trim()) return 'Which one? /pokemon everstone <name>'
  await sync($)
  const spot = pickIn(save, query, ['party'], 'everstone ')
  if (typeof spot === 'object' && save.party[spot.at]?.heldItem === 'everstone')
    return takeItem($, query, 'everstone', ['party'])
  const everstone = itemById('everstone')
  return everstone ? holdItem($, query, everstone, 'everstone ') : 'Your party is empty.'
}

// A Rare Candy: one level, up to MAX_LEVEL; the level may bring an evolution.
async function feedCandy($                 , query        , item      )                  {
  const { text, isError } = await make($, (s, ledgers) => {
    const spot = pickIn(s, query, ['party'], `give ${item.id} `)
    return typeof spot === 'string' ? spot : feed(s, ledgers, spot.member.id, item)
  })
  if (!isError) background($, learnEvolutions($))
  return text
}

// `qty` of the item or ticket `id`, as the Mart posts it.
export async function buyItem($                 , id         , qty         )                                {
  const why = noSale(id, qty)
  if (why) return { text: why, isError: true }
  const { text, isError } = await make($, (s, ledgers) => purchase(s, ledgers, String(id), Number(qty)))
  return { text: isError ? text : chooseBought($, String(id), Number(qty), text), isError }
}

// Buying a ball is choosing it. `text`: what is said of any other purchase.
function chooseBought($                 , id        , qty        , text        )         {
  // Refused where the other computer used it up at once.
  if (itemById(id)?.kind !== 'ball' || !useBall($, id).isDone) return text
  const { name, off } = ballsHere().rows.find(b => b.id === id) 
  const [what, are, wait] =
    qty === 1 ? [withArticle(name), 'It is', 'It waits'] : [`${qty} ${name}s`, 'They are', 'They wait']
  return `You bought ${what}. ${off?.startsWith('it waits') ? `${wait} ${BALLS[id] .waits}` : `${are} in use now`}.`
}

// The Mart by tab with prices, for a bare `/pokemon buy`.
function formatMart(balance        , columns = Infinity)         {
  const lines = [`PokéMart · ${formatMoney(balance)}`]
  for (const tab of TABS) {
    const items = forSale().filter(i => i.tab === tab)
    if (items.length)
      lines.push(
        ...tabLines(
          tab,
          items.map(i => `${i.name} ${formatMoney(i.price)}`),
          columns,
        ),
      )
  }
  lines.push('  /pokemon buy <item> [count], e.g. buy fire stone 3')
  return lines.join('\n')
}

// `/pokemon buy <item> [count]`: the Mart's buy by typing, for a terminal that passes no clicks. The item and the count
// come first or last, as `give` takes an item.
async function buyCommand($                 , args        )                  {
  await sync($)
  if (!args.trim()) return formatMart(balanceOf(save, cash), replyColumns)
  const tokens = args.trim().split(/\s+/)
  const isCount = (t                    ) => t !== undefined && /^[-+]?\d+(\.\d+)?$/.test(t)
  const countAt = isCount(tokens[0]) ? 0 : isCount(tokens[tokens.length - 1]) ? tokens.length - 1 : -1
  const count = countAt < 0 ? 1 : Number(tokens[countAt])
  const words = slug(tokens.filter((_, i) => i !== countAt).join(' '))
    .split('-')
    .filter(Boolean)
  const ticket = readTicketWords(words)
  if (ticket) {
    const bought = await buyItem($, `${TICKET_ID}${ticket.id}`, count)
    if (bought.isError) return bought.text
    await sync($).catch(() => {})
    return `${bought.text} Sail with /pokemon travel ${ticket.id}\n${formatMoney(balanceOf(save, cash))} left.`
  }
  const found = splitGive(words)
  if (!found || found.rest.length) {
    const guess = found ? null : guessItem(words, isForSale)
    return guess && !guess.rest.length
      ? `Did you mean ${guess.item.name}? Run /pokemon buy ${guess.item.id}${countAt < 0 ? '' : ` ${tokens[countAt]}`}`
      : 'Buy what? /pokemon buy <item> [count] · /pokemon buy lists the Mart.'
  }
  const { text, isError } = await buyItem($, found.item.id, count)
  if (isError) return text
  await sync($).catch(() => {})
  return `${text} ${formatMoney(balanceOf(save, cash))} left.`
}

async function setOff($                 , isOff         )                  {
  if (isOff) {
    closeMart($)
    dropScreens($)
    voyage = null
  }
  // As first found: made again after a refusal, this computer's own part is there already.
  let was                     
  await mutate($, s => {
    was ??= Boolean(s.isOff)
    const { isOff: _, ...rest } = s
    return isOff ? { ...rest, isOff: true } : rest
  })
  $.ui.invalidate('ui.render')
  if (!isOff) openDueDialog($)
  // Evolutions held back while they rested.
  if (!isOff) background($, learnEvolutions($))
  if (isOff)
    return was
      ? 'Your Pokémon are already resting.'
      : 'Your Pokémon are resting in their Poké Balls. To bring them back, use the command: /pokemon on.'
  return was ? 'Your Pokémon are back in the meadow!' : 'Your Pokémon are already out.'
}

async function setSize($                 , size        )                  {
  if (size !== 'auto' && size !== 'normal' && size !== 'small')
    return 'Sizes: small, normal, auto (the same as normal).'
  await mutate($, s => ({ ...s, size: size         }))
  $.ui.invalidate('ui.render')
  return `Pokémon size: ${size}.`
}

const STYLE_TEXT                                 = {
  rays: 'a dark stage with light rays turning behind (Gen 4–5)',
  white: 'a plain white screen, like the Game Boy games (Gen 1–2)',
  gradient: 'a blue-to-purple glow with rising sparkles (Gen 3)',
}

// The words to choose from, one a line, the one in use marked.
const choices =                   (words              , text                   , current   ) =>
  words.map(w => `  ${w}: ${text[w]}${w === current ? ' (current)' : ''}`).join('\n')
// The one `word` is a near typo of, as the start of an answer.
function guessAmong(word        , words                   )         {
  const far = (w        ) => distance(word, w, 2)
  const [guess] = words.filter(w => far(w) <= 2).sort((a, b) => far(a) - far(b))
  return guess ? `Did you mean ${guess}? ` : ''
}

const styleChoices = () => choices(EVOLUTION_STYLES, STYLE_TEXT, styleOf(save))
const unknownStyle = (word        ) =>
  `${guessAmong(word, EVOLUTION_STYLES)}Evolution screen styles:\n${styleChoices()}`

async function setEvolutionStyle($                 , word        )                  {
  if (!word) {
    await sync($)
    return `Evolution screen: ${styleOf(save)}.\n${styleChoices()}`
  }
  if (!isEvolutionStyle(word)) return unknownStyle(word)
  await mutate($, s => ({ ...s, evolutionStyle: word }))
  return `Evolution screen: ${word}, ${STYLE_TEXT[word]}.`
}

// `/pokemon region`: shows the region whose forms evolutions take, or sets it (`kanto`, `none` or `off` for each
// Pokémon's own). Only evolutions with no form named follow it; wild Pokémon come in every form.
async function setRegion($                 , word        )                  {
  const footer = 'Or name one: /pokemon evolve koffing galarian weezing'
  const regions = () => choices(REGION_WORDS, REGION_TEXT, save.region ?? 'kanto')
  if (!word) {
    await sync($)
    return `Region: ${save.region ?? 'kanto'}.\n${regions()}\n${footer}`
  }
  const region = readRegion(word)
  if (region === undefined) return `${guessAmong(word, REGION_WORDS)}Regions:\n${regions()}`
  await mutate($, s => {
    const { region: _, ...rest } = s
    return region ? { ...rest, region } : rest
  })
  return region
    ? `Region: ${region}. Evolutions take ${REGIONAL[region]} forms unless you name one.`
    : 'Region: kanto. Evolving, each Pokémon keeps its own form, but a Cubone at night becomes Alolan.'
}

const regionNames = (regions                         ) => regions.map(r => r.name).join(', ')

const cachedParty = ()           =>
  save.party.flatMap(m => {
    const art = arts.get(`${fileOf(m)}|${m.isShiny}`) ?? arts.get(`${fileOf(m)}|false`)
    return art ? [art] : []
  })

/**
 * @param word the region typed after `/pokemon travel`.
 * @returns the reply: where one can sail with none named, the region names for an unknown word, why not, or the sailing.
 */
async function travelCommand($                 , word        )                  {
  await sync($)
  const said = slug(word)
  if (!said) return `Sail where? You can visit ${regionNames(unlockedOf(save.journey))}: /pokemon travel <region>`
  const to = findRegion(word.trim())
  if (!to) return `There's no region called ${said}. Regions: ${regionNames(TRAVEL_REGIONS)}.`
  const from = currentRegion()
  const change = await make($, s => travelTo(s, to))
  return change.isError ? change.text : setSail($, from, to)
}

// The crossing, once it is saved.
function setSail($                 , from              , to              )         {
  closeMart($)
  closeMenu($)
  dropScreens($)
  closeDialog($)
  // Under the crossing nobody sees them.
  skipPlays($)
  if (!canScreen() || !lastRenderedMaxRows) {
    openDueDialog($, to.id)
    return `Sailed to ${to.name}.`
  }
  const isShort = lastRenderedMaxRows < FERRY_MIN_ROWS || lastRenderedColumns < FERRY_MIN_COLUMNS
  voyage = { from, to, party: cachedParty(), startTick: tickNo, isShort }
  wake()
  $.ui.invalidate('ui.render')
  return isShort ? `Sailed to ${to.name}.` : `Sailing to ${to.name}…`
}

// What `member` can evolve into and how, as in the games (empty at a final stage), and its species' gender ratio.
async function evolutionsOf($                 , member        )                                                    {
  const list = await loadSpecies($)
  const res = await cachedFetch(
    $,
    `${POKEAPI}/pokemon-species/${member.species}`,
    `pokeapi/species-${member.species}.json`,
    isEntry,
  )
  // A species PokeAPI doesn't have (the sprite list ahead of it): no evolutions, stored once, never asked every minute.
  if (res.status === 404) return { stages: [], genderRate: undefined }
  if (!res.ok) throw new Error(`evolution data: HTTP ${res.status}`)
  const data = JSON.parse(res.text)                                                                 
  const genderRate = data.gender_rate
  // Its number alone: the answer doesn't choose which host is asked next.
  const chainId = /(\d+)\/?$/.exec(data.evolution_chain?.url ?? '')?.[1]
  if (!chainId) return { stages: [], genderRate }
  const chainRes = await cachedFetch(
    $,
    `${POKEAPI}/evolution-chain/${chainId}/`,
    `pokeapi/chain-${chainId}.json`,
    isChain,
  )
  if (!chainRes.ok) throw new Error(`evolution data: HTTP ${chainRes.status}`)
  const chain = (JSON.parse(chainRes.text)                        ).chain
  const forms = (list.find(s => s.name === member.species)?.forms ?? []).filter(f => f !== 'regular')
  const stages = nextStages(chain, member.species, pokeapiForm(member.species, member.form), member.gender, forms)
  return { stages: stages.filter(n => list.some(s => s.name === n.species)), genderRate }
}

const isEvolutionMode = (word        )                    => word === 'manual' || word === 'auto'

// `/pokemon evolve manual|auto`, or the mode in use and how to change it.
async function setEvolution($                 , mode        )                  {
  if (!isEvolutionMode(mode)) {
    await sync($)
    return `Evolution is ${save.evolution}. /pokemon evolve manual: a Pokémon that can evolve waits for /pokemon evolve <name>. /pokemon evolve auto: it evolves by itself.`
  }
  await mutate($, s => ({ ...s, evolution: mode }))
  // In auto anyone waiting evolves now; in manual they're marked ready.
  background($, learnEvolutions($))
  return mode === 'auto'
    ? 'Evolution: auto. Your Pokémon evolve by themselves as soon as they can.'
    : "Evolution: manual. A Pokémon that can evolve waits for /pokemon evolve <name>; gold motes show it's ready."
}

// `/pokemon evolve <name> [into]`: the longest start of the words that names one party member is the one to evolve
// (`eevee 2` for a twin), and the rest, if any, the species it evolves into. A level anywhere (`lv 30`) narrows the
// name. `manual` or `auto` alone sets the mode, and nothing shows it.
async function evolveByName($                 , query        )                  {
  const word = query.trim().toLowerCase()
  if (!query.trim() || isEvolutionMode(word)) return setEvolution($, word)
  await sync($)
  if (save.isOff) return RESTING
  // An id is read whole, before any level: `id lv123456` is a member, not Lv 123456.
  const { level: lv, rest: named }                               = /^id\s/i.test(query.trim())
    ? { rest: query }
    : readLevel(query)
  const words = named.trim().split(/\s+/).filter(Boolean)
  const firstWords = (n        ) => [...words.slice(0, n), ...(lv === undefined ? [] : [`lv ${lv}`])].join(' ')
  let answer = ''
  // A level alone (`lv 30`) names whoever is at it: the one, or which one when several are.
  for (let n = words.length; n >= (words.length ? 1 : 0); n--) {
    // As in `giveItem`.
    if (answer && n === 1 && /^shiny$/i.test(words[0] )) break
    const found = find(save, firstWords(n), ['party'], 'evolve ')
    const only = !n && 'choices' in found && found.choices.length === 1 ? found.choices[0] : undefined
    const spot = only ?? spotOf(found, firstWords(n), 'evolve ')
    const rest = words.slice(n)
    // A number left over is a twin's that isn't there (`charmander 2` with one): the longer name's answer says so.
    if (typeof spot !== 'string' && answer && rest.length === 1 && /^\d+$/.test(rest[0] ?? '')) return answer
    // `eevee into espeon` reads as `eevee espeon`.
    if (/^(into|to)$/i.test(rest[0] ?? '')) rest.shift()
    if (typeof spot !== 'string')
      return answerSoon(
        $,
        evolveMember($, spot.member.id, false, undefined, undefined, {
          into: slug(rest.join(' ')),
          as: firstWords(n),
        }),
        wording.evolving(callOf(spot.member), whenShown()),
      )
    // Words that name one of yours without the level asked: no one of them is at it, which says more than the longer
    // name's answer (`eevee lv 50 espeon`).
    if (lv !== undefined && n && typeof pickIn(save, words.slice(0, n).join(' '), ['party'], 'evolve ') !== 'string')
      return spot
    answer = betterAnswer(answer, spot, rest)
  }
  return answer
}

// `moonDays`: days until the next full moon, 0 where the night to come, or this one, has it.
                                                                                                                  
// What the last readiness check saw, for the menu to name what a ready Pokémon evolves into.
let readyContext                      = null

// The time of day, the moon and the party, as evolutions see them; types are fetched only when a member needs one.
async function evolutionContext($                 )                        {
  const ms = await $.clock.now()
  const hour = ((localHour(ms) % 24) + 24) % 24
  const phase = phaseAt(hour)
  const isFullMoon = isFullMoonAt(ms)
  // By day the moon may no longer be full once it is dark, at 19:00.
  const isFullAtNight = isFullMoonAt(ms + (phase === 'night' ? 0 : 19 - hour) * 60 * 60_000)
  const moonDays = isFullAtNight ? 0 : Math.max(1, Math.round((SYNODIC_DAYS * 1.5 - moonAge(ms)) % SYNODIC_DAYS))
  const party = save.party.map(m => m.species)
  const needsTypes = save.party.some(m => m.next?.some(s => s.way.kind === 'level' && s.way.partyType))
  const partyTypes = needsTypes ? save.party.flatMap(m => typesOf(m.species, m.form)) : []
  return { phase, isFullMoon, moonDays, party, partyTypes }
}

// When the full moon a full-moon evolution waits for comes: this one, once it's dark, or in so many days.
const untilFullMoon = (c              ) =>
  c.moonDays
    ? `: the next is in about ${c.moonDays} day${c.moonDays === 1 ? '' : 's'}`
    : ': the moon is full, so after dark'

// The stages `m` reaches by itself now.
const dueFor = (m        , c              )          =>
  dueStages(m.next ?? [], {
    level: level(m.xp),
    phase: c.phase,
    isFullMoon: c.isFullMoon,
    ...(m.heldItem ? { heldItem: m.heldItem } : {}),
    togetherMs: m.togetherMs ?? 0,
    party: c.party,
    partyTypes: c.partyTypes,
  })

// The stages `m` reaches by itself in save `s`: with that save's party, and the types `c` looked up for it (one that
// joined since, not looked up yet, counts as none).
const dueIn = (s      , m        , c              )          =>
  dueFor(m, {
    ...c,
    party: s.party.map(p => p.species),
    partyTypes: c.partyTypes.length ? s.party.flatMap(p => typesOf(p.species, p.form)) : [],
  })

// Evolution checks run one at a time, so no Pokémon evolves twice. A failed check was already reported
// by its caller and doesn't hold up the next.
let learning                = Promise.resolve()
const learnEvolutions = ($                 ) => (learning = learning.catch(() => {}).then(() => checkEvolutions($)))

// Looks up how every party member that doesn't know it yet evolves, then evolves any already due, one animation
// at a time; with manual evolution they're marked ready and announced instead. Nothing evolves while the party is off.
async function checkEvolutions($                 ) {
  await landed($)
  checkedInputs = inputsOf(save)
  // One member's lookup failing (offline, nothing cached) doesn't keep the others from being checked; it is reported
  // after them.
  let failed         
  // Kept from when such an item was thought to be used up: looked up again.
  const isWrong = ({ way }       ) => way.kind === 'item' && isHoldItem(way.item)
  for (const member of save.party.filter(m => m.next === undefined || m.gender === undefined || m.next.some(isWrong))) {
    try {
      const gender = await settleGender($, member)
      const { stages } = await evolutionsOf($, { ...member, gender })
      await mutate($, s => ({
        ...s,
        party: s.party.map(m =>
          m.id === member.id && m.species === member.species ? { ...m, next: stages, gender } : m,
        ),
      }))
    } catch (err) {
      failed ??= err
    }
  }
  if (save.evolution !== 'auto') await announceReady($)
  else {
    const context = await evolutionContext($)
    readyKeys = new Set()
    // Asked again after every wait: the party may have been put to rest, or evolution made manual, meanwhile.
    const isDue = (id        ) =>
      !save.isOff && save.evolution === 'auto' && view().party.some(m => m.id === id && dueFor(m, context).length > 0)
    for (const { id } of save.party) {
      if (!isDue(id)) continue
      // The one before finishes its animation first. The party may have changed during the wait: due is asked again.
      await animationDone($)
      if (isDue(id)) await evolveMember($, id)
    }
  }
  if (failed !== undefined) throw failed
}

// Marks the party members that could evolve now as ready (gold motes, "ready to evolve"), and tells the person once
// per Pokémon. Nobody is ready while the party is off. Not while an evolution plays: its new form shows first. One
// whose screen is still to play isn't ready yet either, so the screen keeps the surprise; its end checks again.
async function announceReady($                 ) {
  await animationDone($)
  // The surroundings after the wait: a partner, a held item or the hour may have gone meanwhile.
  const context = await evolutionContext($)
  readyContext = context
  const drawn = await read($, party)
  const now = await $.clock.now()
  // Another session's evolution still drawn in its old form here, recent enough for its screen to come
  // (noticeEvolutions queues it once its sprite is in).
  const isComing = (m        ) => {
    const was = drawn.find(d => d.key === m.id)
    return Boolean(
      was &&
      was.name !== displayName(m.species, m.form) &&
      m.evolvedAt &&
      now - m.evolvedAt <= NOTICE_MS &&
      canScreen() &&
      !evolvedHere.has(lookOf(m)),
    )
  }
  const isHeld = (m        ) => isComing(m) || [screen, ...screensDue].some(d => d && !d.isPreview && d.key === m.id)
  // A partner not looked up yet waits for the next check.
  const isDueIn = (s      , m        ) => dueIn(s, m, context).length > 0
  readyKeys = new Set(
    save.isOff
      ? []
      : view()
          .party.filter(m => !isHeld(m) && isDueIn(save, m))
          .map(readyKey),
  )
  // In the save as it is now: one that evolved meanwhile, in another session too, is told about in its new form, and
  // one whose partner or item went in another session isn't told about at all.
  const isNew = (s      ) => viewOf(s).party.filter(m => readyKeys.has(readyKey(m)) && !m.isAnnounced && isDueIn(s, m))
  if (!isNew(save).length) return
  let told           = []
  await mutate($, s => {
    told = s.isOff || s.evolution === 'auto' ? [] : isNew(s)
    const ids = told.map(m => m.id)
    return told.length
      ? { ...s, party: s.party.map(m => (ids.includes(m.id) ? { ...m, isAnnounced: true          } : m)) }
      : s
  })
  // One without its sprite isn't there to click.
  const there = (await read($, party)).map(d => d.key)
  for (const m of told) {
    const how = there.includes(m.id) ? ' Click it, then EVOLVE.' : ''
    $.ui.toast(wording.ready(callOf(m), m.isShiny, how), { timeoutMs: 6000 })
  }
}

// An evolution of its own stopped by a switch to manual; nobody reads it, the Pokémon is marked ready instead.
const WAITING = 'Evolution is manual now.'

// Waits out an evolution's screen still playing; nothing to wait for when no band is drawn. A screen
// still waiting for a visitor to leave isn't waited for: the evolutions after it go ahead, their screens after it.
async function animationDone($                 ) {
  const most = EVOLVE_SCREEN + ticks(2000)
  for (let wait = 0; band && status.mood?.kind === 'evolve' && wait < most; wait += 5) await $.clock.sleep(TICK_MS * 5)
}

// Waits out the screen asked for in a window for the Pokémon `id`, which may come only after a crossing.
async function screenDone($                 , id        ) {
  const most = ticks(FERRY_MS + 2000)
  // With the strip hidden none comes, and behind a question of the game's own only once that is answered.
  const isDue = () => band && !dialog && [screen, ...screensDue].some(d => d?.isAsked && d.key === id)
  // One that plays ends by itself, and another may follow it.
  for (let wait = 0; isDue() && wait < most; wait = isScreenPlaying() ? 0 : wait + 5) await $.clock.sleep(TICK_MS * 5)
}

// Evolutions run one at a time, by a level, a stone, a dropped everstone or a preview alike: each waits for the one
// before to finish, so no animation is cut short. A screen waits its turn among the screens instead.
let evolutions                   = Promise.resolve()
// What an evolution answers. `isShown`: its screen, its animation or a toast tells it, so a command that has stopped
// waiting for it doesn't need to.
                                                  
// `ask`: set when the person asked (/pokemon evolve): the species they named ('' for none), and the words that named
// the Pokémon (`eevee 2`), to suggest again.
                                       
function evolveMember(
  $                 ,
  id        ,
  isPreview = false,
  given         ,
  style                 ,
  ask      ,
)                   {
  // As it is now, to name it if it has gone by its turn.
  const asked = save.party.find(m => m.id === id)
  const run = evolutions.catch(() => {}).then(() => evolveNow($, id, asked, isPreview, given, style, ask))
  evolutions = run
  return run
}

// How long a command waits for its evolution's answer. Claude Code gives a command ten seconds, and an evolution can
// wait its turn behind others (and their downloads) for longer: past this the command answers that it is on its way,
// and what it comes to is told in a toast unless the screen or the animation shows it.
const ANSWER_MS = 1000
async function answerSoon($                 , run                  , later        )                  {
  const early = await Promise.race([run, $.clock.sleep(ANSWER_MS).then(() => null)])
  if (early?.isShown) shownAnswers.add(early.text)
  if (early) return early.text
  background(
    $,
    run.then(done => {
      if (!done.isShown) $.ui.toast(done.text)
    }),
  )
  return later
}
// Answers their evolution has told already (its screen, its animation or its toast): a command answering late doesn't
// toast them again.
const shownAnswers = new Set        ()
// When an evolution asked for now will show: after the screen or the animation playing or waiting, else at once.
const isEvolutionAhead = () => Boolean(screen || screensDue.length || status.mood?.kind === 'evolve')
const whenShown = () => (isEvolutionAhead() ? 'after the one on screen' : 'in a moment')

// Why `m` isn't there to evolve: it evolved in another session, or it left the party (released or put in the PC box,
// here while it waited its turn or in another session). An item given for it stays in the Bag.
function goneText(s      , m        , given         ) {
  const name = callOf(m)
  return s.party.some(p => p.id === m.id)
    ? wording.alreadyEvolved(name)
    : wording.leftParty(name, given && itemName(given))
}

// A member's gender, rolled from its species' ratio and saved when it has none yet (kept through evolutions when the
// species allows it): some evolutions are for one only. One saved meanwhile, by another check, is the one kept.
async function settleGender($                 , member        )                  {
  if (member.gender !== undefined) return member.gender
  const { genderRate } = await evolutionsOf($, member)
  let gender = genderOf(genderRateOf(member.form, genderRate), undefined)
  const isIt = (m        ) => m.id === member.id && m.species === member.species
  await mutate($, s => {
    const was = s.party.find(isIt)?.gender
    if (was !== undefined) gender = was
    return was !== undefined ? s : { ...s, party: s.party.map(m => (isIt(m) ? { ...m, gender } : m)) }
  })
  return gender
}

// Evolves party member `id` into a form it can reach now: by itself, or by the item `given` from the Bag (used up
// in the same write). The animation plays from its current sprite, once any other has finished: on its own screen
// when the band is tall enough (in `style`, a preview's own, else the saved one), else in place. A preview plays it
// and puts the old form back afterwards; a real one saves the new form and tells the person, its screen to follow.
// `ask` set: the person asked for it (/pokemon evolve), and a branch is theirs to pick; unset, one evolving by itself
// takes its own.
async function evolveNow(
  $                 ,
  id        ,
  asked                    ,
  isPreview = false,
  given         ,
  style                 ,
  ask      ,
)                   {
  const member = save.party.find(m => m.id === id)
  if (!member) return { text: asked ? goneText(save, asked, given) : 'Your party is empty.' }
  // Asked for by name and evolved meanwhile, while this waited its turn (in another session too): that evolution
  // stands, and this one doesn't take it a stage further. An item tries the new form, which says if it can't use it.
  if (ask && asked && (member.species !== asked.species || member.form !== asked.form))
    return { text: goneText(save, asked, given) }
  const name = callOf(member)
  const gone = (s      ) => goneText(s, member, given)
  const isAsked = ask !== undefined
  const into = ask?.into
  // Not by an item or a preview: it stops if the party is put to rest, and, evolving by itself, if evolution is
  // made manual, whenever that happens before the save.
  const stopped = (s      ) =>
    isPreview || given ? '' : s.isOff ? RESTING : !isAsked && s.evolution !== 'auto' ? WAITING : ''
  if (stopped(save)) return { text: stopped(save) }
  if (isAsked && member.heldItem === 'everstone' && growsByItself(member)) return { text: holdsBack(name) }
  // Before any download or animation; the save write checks again.
  if (given && !isPreview && !save.bag?.[given]) return { text: noItem(itemName(given)) }
  try {
    // Its gender before its stages, as a check would: a Dawn Stone makes a Gallade only of a male Kirlia.
    const gender = isPreview ? member.gender : await settleGender($, member)
    const { stages } = await evolutionsOf($, { ...member, gender })
    const options = stages.filter(s => s.way.kind !== 'shed')
    const context = await evolutionContext($)
    const byItem = options.filter(s => s.way.kind === 'item' && s.way.item === given)
    const allowed = isPreview
      ? options
      : given
        ? byItem.filter(s =>
            timeMatches(s.way.kind === 'item' ? s.way.time : undefined, context.phase, context.isFullMoon),
          )
        : dueFor(withTime({ ...member, xp: member.xp + (extra[member.id] ?? 0), next: stages }, times), context)
    const list = await loadSpecies($)
    const formOf = (s       ) => evolvedForm(s, member.form, list.find(p => p.name === s.species)?.forms ?? [])
    // Asked for, a branch is the person's to pick, by species and form (Weezing or Galarian Weezing); evolving by
    // itself, it takes this Pokémon's own. A species with many forms that are only looks (Vivillon's patterns) is one
    // pick: its form is the Pokémon's own.
    const isLooks = (species        ) =>
      new Set(options.filter(s => s.species === species).map(formOf)).size > MAX_FORM_PICKS
    const pickOf = (s       ) => `${s.species}|${isLooks(s.species) ? 'regular' : formOf(s)}`
    const labelOf = (pick        ) => {
      const [species = '', form = 'regular'] = pick.split('|')
      return displayName(species, form)
    }
    const pickOne = (ps          ) => ({
      text: wording.pickEvolution(name, orList(ps.map(labelOf)), ask?.as ?? spell(member)),
    })
    const picks = [...new Set(allowed.map(pickOf))]
    let choices = allowed
    if (isAsked && into) {
      // The name read as the species and form words it spells, among those it evolves into in any way.
      const all = [...new Set(options.map(pickOf))]
      const species = [...new Set(all.map(p => p.split('|')[0] ?? ''))]
      // Each look by name too: `vivillon fancy` is that one.
      const names = species.map(name => ({
        name,
        forms: isLooks(name)
          ? ['regular', ...options.filter(s => s.species === name).map(formOf)]
          : all.filter(p => p.startsWith(`${name}|`)).map(p => p.split('|')[1] ?? 'regular'),
      }))
      const found = lookup(names, slug(into).split('-').filter(Boolean))
      const pick = 'pick' in found ? found.pick : null
      // The plain name of a species that has no plain form here is any of its forms.
      const named = all.filter(
        p =>
          pick &&
          (p === `${pick.species}|${pick.form}` ||
            (isLooks(pick.species) && p.startsWith(`${pick.species}|`)) ||
            (pick.form === 'regular' && p.startsWith(`${pick.species}|`) && !all.includes(`${pick.species}|regular`))),
      )
      // A look named by its pattern (`alcremie matcha cream strawberry`) is that one only, never another look of the
      // species; a species named plainly is any of its stages.
      const look = pick && isLooks(pick.species) && pick.form !== 'regular' ? pick : null
      const isNamed = (s       ) =>
        look ? s.species === look.species && formOf(s) === look.form : named.includes(pickOf(s))
      const due = allowed.filter(isNamed)
      const duePicks = [...new Set(due.map(pickOf))]
      // Not ready yet, it names every stage it has.
      if ((!named.length || !options.some(isNamed)) && options.length) {
        const wanted = speciesName(slug(into))
        const isShed = stages.some(s => s.way.kind === 'shed' && s.species === slug(into))
        return {
          text: wording.notInto(name, wanted, orList((allowed.length ? picks : all).map(labelOf)), isShed),
        }
      }
      // A branch it has, but not now: how it gets there.
      if (named.length && options.some(isNamed) && !due.length) {
        const ways = evolvesText(withTime({ ...member, next: options.filter(isNamed) }, times))
        const label = look ? displayName(look.species, look.form) : orList(named.map(labelOf))
        return { text: wording.itsWays(name, ways.replace(/^evolves/, `evolves into ${label}`)) }
      }
      if (duePicks.length > 1) return pickOne(duePicks)
      choices = due
    } else if (isAsked && picks.length > 1) {
      // With a region chosen, its form is the pick when it is the one regional branch due (Galarian Weezing); else
      // the person names one.
      const local = allowed.filter(s => isFrom(formOf(s), save.region))
      if (new Set(local.map(pickOf)).size !== 1) return pickOne(picks)
      choices = local
    }
    // Not asked for by name, a regional form other than the Pokémon's own is left to those who ask for it: a Thunder
    // Stone makes a Kanto Pikachu a Kanto Raichu, as outside Alola in the games (`give thunder-stone pikachu alolan
    // raichu` asks), unless /pokemon region chose Alola. One is taken only when there is no other (Cubone at night).
    // Looks (Vivillon's patterns) and other forms (Toxtricity's) are rolled by the Pokémon's id, as before.
    const pool = into === undefined ? regionPool(choices, formOf, member.form, save.region) : choices
    // A preview shows any branch; a real evolution takes this Pokémon's own.
    const next = isPreview ? choices[Math.floor(Math.random() * choices.length)] : chooseStage(member.id, pool)
    if (!next) {
      if (!isPreview && !options.length)
        await mutate($, s => ({
          ...s,
          party: s.party.map(m => (m.id === member.id ? { ...m, next: [] } : m)),
        }))
      if (given) {
        const way = byItem[0]?.way
        const time = way?.kind === 'item' ? way.time : undefined
        return {
          text: wording.noUse(
            name,
            withArticle(itemName(given)),
            time && `${TIME_TEXT[time]}${time === 'full-moon' ? untilFullMoon(context) : ''}`,
          ),
        }
      }
      // Of a male Combee: how a female does.
      const all = stagesOf(member.species, member.form)
      const only = all[0] && onlyFor(member.species, member.form, all[0])
      return {
        text: options.length
          ? wording.itsWays(name, evolvesText(withTime({ ...member, next: stages }, times)))
          : only
            ? wording.itsWays(name, `${evolvesText({ ...member, next: all })}, ${only} only`)
            : wording.neverEvolves(name),
      }
    }
    const form = formOf(next)
    // It stays shiny, though the site has only the plain picture.
    const { isShiny } = member
    const { art } = await fetchArt($, fileOf({ species: next.species, form }), isShiny)
    // It may have moved, left, or been given an everstone during the downloads.
    const now = save.party.find(m => m.id === member.id && m.species === member.species)
    if (!now) return { text: gone(save) }
    if (!isPreview && !given && now.heldItem === 'everstone') return { text: holdsBack(name) }
    if (stopped(save)) return { text: stopped(save) }
    // Or lost what it evolves by: its held item taken, its partner deposited, the hour gone by. Asked again in the
    // save write, of the party as it is then.
    const later = isPreview || given ? null : await evolutionContext($)
    const isStillDue = (s      ) => {
      const latest = s.party.find(m => m.id === member.id && m.species === member.species)
      if (!later || !latest) return true
      const grown = withTime({ ...latest, xp: latest.xp + (extra[member.id] ?? 0), next: stages }, times)
      return dueIn(s, grown, later).includes(next)
    }
    const notDue = () => wording.itsWays(name, evolvesText(withTime({ ...member, next: stages }, times)))
    if (!isStillDue(save)) return { text: notDue() }
    const { next: _, ...rest } = member
    const evolved         = { ...rest, species: next.species, form, isShiny, evolutions: member.evolutions + 1 }
    const newName = displayName(next.species, form)
    const mon      = { key: keyOf(evolved), name: newName, isShiny, ...art }
    // By its key, as the party with its pictures can lag the save. The strip may not have drawn it yet.
    const drawn = (await read($, party)).find(m => m.key === member.id)
    // Its screen, played once this evolution is saved; the party keeps the old sprite until then.
    const shows                =
      drawn && canScreen()
        ? {
            key: member.id,
            from: drawn,
            to: mon,
            style: style ?? styleOf(save),
            isPreview,
            isAsked: isAsked || isPreview || Boolean(given),
          }
        : null
    // With no band drawn (the party off, the strip out of sight) nothing plays, now or later: it simply changes.
    if (!shows) await update($, party, list => list.map(m => (m.key === member.id ? mon : m)))
    if (isPreview && shows) {
      // A screen leaves the lead as it is; it only waits, like any screen, for a visitor to go.
      const what = wording.intoWhat(name, newName, shows.style)
      const isWaiting = isVisited()
      const isBehind = isEvolutionAhead()
      queueScreen($, shows)
      const text = isWaiting
        ? wording.previewWaits(wild?.mon.name ?? 'Pokémon', what)
        : wording.previewScreen(what, isBehind ? ', after the one on screen' : '')
      return { text, isShown: true }
    }
    if (isPreview) {
      $.clock.after(7500, () => background($, refreshParty($)))
      const text = wording.preview(name, newName)
      // The style asked for needs the screen.
      return { text: style ? `No room for the ${style} screen here. ${text}` : text, isShown: true }
    }
    // Shedinja comes along when Nincada evolves by level, with Nincada's level and shininess, and counts as caught.
    const shed = next.way.kind === 'level' ? stages.find(s => s.way.kind === 'shed') : undefined
    let aside = ''
    // Another session may have evolved it first: then that evolution stands.
    let outcome = ''
    const evolvedAt = await $.clock.now()
    const change             = (s, ledgers) => {
      aside = ''
      const i = s.party.findIndex(m => m.id === member.id && m.species === member.species)
      const latest = s.party[i]
      if (!latest) {
        outcome = gone(s)
        return s
      }
      if (!given && latest.heldItem === 'everstone') {
        outcome = holdsBack(name)
        return s
      }
      if (stopped(s)) {
        outcome = stopped(s)
        return s
      }
      if (given && !s.bag?.[given]) {
        outcome = noItem(itemName(given))
        return s
      }
      if (!isStillDue(s)) {
        outcome = notDue()
        return s
      }
      outcome = ''
      const to = { ...evolved, evolvedAt }
      evolvedHere.add(lookOf(to))
      const done = grow(s, latest, next, to, {
        ...(given ? { given } : {}),
        ...(shed ? { shed } : {}),
        extra: extraXp(ledgers, s.folded, s.foldedXp)[member.id] ?? 0,
      })
      aside = done.aside
      return done.save
    }
    await mutate($, change, true).catch(err => {
      // It may be there with no answer: then its screen plays as another computer's would.
      evolvedHere.delete(lookOf(evolved))
      throw err
    })
    // Its new form is ready only once the next check says so.
    if (!outcome) readyKeys.delete(readyKey(member))
    const said = wording.evolved(name, newName, aside)
    // The screen tells what it became, and draws the party again, when it ends.
    if (shows && !outcome) queueScreen($, { ...shows, said })
    else {
      if (!outcome) $.ui.toast(said)
      // Also redraws over any refresh that was already under way with the old sprite.
      await refreshParty($)
    }
    if (outcome) return { text: outcome }
    background($, learnEvolutions($))
    return {
      text: shows ? wording.isEvolving(name) : wording.evolved(name, newName, aside),
      isShown: true,
    }
  } catch (err) {
    // Who asked for it gets the answer.
    const isOwn = !isPreview && !isAsked && !given
    if (isOwn) await report($, err)
    return { text: wording.cantEvolveNow(name, err instanceof Error ? err.message : String(err)), isShown: isOwn }
  }
}

// XP for the whole party, written to this session's own ledger; anyone due evolves, one after another. `work`: how many
// passing test runs and commits it is for, each of which also counts as WORK_MS of time together (in the same ledger, so
// once). `owed`: made again until it is known to be there, also by a later session, so it goes to a ledger of its own
// that keeps its number. Whether the party was off is asked as it is earned.
async function earn($                 , amount        , work        , owed                            ) {
  await ready
  await landed($)
  let leveledUp = false
  let isBefriended = false
  let isPaid = false
  let isRedrawn = false
  await queued(() =>
    again(async () => {
      const { latest } = await readSave($)
      // Off in another session since this one last synced: no XP either.
      if (latest.isOff && !owed) return
      const before = withExtra(latest, extra).party.map(m => level(m.xp))
      // This session's ledger was folded while it sat idle a day: its XP goes to a fresh one.
      if (!owed && latest.folded?.includes(ledgerKey)) {
        const fresh = `${LEDGER}${newId()}${newId()}`
        await update($, ledger, () => fresh)
        ledgerKey = fresh
      }
      const key = owed ? `${LEDGER}${owed.by}` : ledgerKey
      const own = loadLedger(await $.store.get(key))
      if (owed && owed.n <= (own.paid ?? 0)) return
      const paid = earnInto(own, latest.party, amount, owed ? NEVER_STALE : Date.now())
      const next = befriend(paid, own.friendship, latest.party, work * WORK_MS)
      await $.store.set(key, owed ? { ...next, paid: owed.n } : next)
      isPaid = true
      // Only a friendship evolver needs an evolution check for it.
      isBefriended = work > 0 && latest.party.some(m => m.next?.some(s => s.way.kind === 'friendship'))
      isRedrawn = isOtherParty(latest, save)
      save = latest
      countLedgers(await readLedgers($))
      leveledUp = view().party.some((m, i) => level(m.xp) > (before[i] ?? 0))
    }),
  )
  if (isPaid) {
    const mine = ++earnings
    plus = amount * MONEY_PER_XP
    $.ui.invalidate('ui.render')
    // Long enough to be read by one who looks up from the work.
    $.clock.after(2500, () => {
      if (mine !== earnings) return
      plus = 0
      $.ui.invalidate('ui.render')
    })
  }
  // It is paid by now, however long the pictures take.
  background(
    $,
    (async () => {
      if (isRedrawn) await refreshParty($)
      if (leveledUp || isBefriended) await learnEvolutions($)
    })(),
  )
}

// A wild visitor at most as tall as the party's tallest, or as the strip lets it be with no one in the party.
function fitWild(mon     )         {
  const { budget, lefts } = fitted 
  return fit(mon, lefts.length ? Math.min(budget, Math.floor(Math.max(...lefts.map(l => l.height)) / 2)) : budget)
}

// A species' capture rate, from the PokeAPI entry its evolution data comes from (and is cached with).
async function captureRateOf($                 , name        )                  {
  const res = await cachedFetch($, `${POKEAPI}/pokemon-species/${name}`, `pokeapi/species-${name}.json`, isEntry)
  const rate = res.ok ? (JSON.parse(res.text)                              ).capture_rate : undefined
  return typeof rate === 'number' && Number.isFinite(rate) ? rate : DEFAULT_RATE
}

const AT_SEA = 'No wild Pokémon comes by while the ferry sails.'

// A wild Pokémon comes by: the one `query` names, or a random one. Answers why not when the name isn't one. `isOwn`: it
// comes by itself, and nobody called it.
async function spawnWild($                 , query = '', isOwn = false)                         {
  if (!band || !fitted || status.wild || pitch) return null
  if (screen) return 'No wild Pokémon comes by while an evolution is on screen.'
  if (voyage) return AT_SEA
  try {
    const list = await loadSpecies($)
    const isAsked = Boolean(query.trim())
    const named = readName(list, query)
    if ('error' in named) return named.error
    const shiny = named.wantsShiny ? 'shiny ' : ''
    if ('guess' in named)
      return `Did you mean ${displayName(named.guess.species, named.guess.form)}? Run /pokemon-play wild ${shiny}${spell(named.guess)}`
    const isRandom = named.pick === null
    if (isRandom) await sync($)
    const region = save.journey.current
    const kept = isAsked ? null : wildHeld
    const held = kept && regionOf(kept.pick.species)?.id === region ? kept : null
    // One held back that was called pays no more for coming by the clock.
    const pays = isOwn && (held?.isOwn ?? true)
    const pick =
      named.pick ??
      held?.pick ??
      drawWild(list, { landscape: landscapeNow(), phase: phaseNow(), dex: save.dex, region, moon: moonNow() })
    if (!pick) return null
    const wantsShiny = named.wantsShiny || (held?.isShiny ?? Math.random() < SHINY_ODDS)
    // All a throw needs is there before it shows. The table has every listed species' rate; only one it doesn't know is
    // downloaded.
    const [{ art, isShiny }, rate] = await Promise.all([
      fetchArt($, fileOf(pick), wantsShiny),
      SPECIES[pick.species]?.rate ??
        captureRateOf($, pick.species).catch(err => report($, err).then(() => DEFAULT_RATE)),
    ])
    if (isRandom) await sync($)
    // Another visitor may have stepped out, an evolution's screen begun or the strip been hidden during all that.
    if (status.wild || pitch) return null
    if (isRandom && regionOf(pick.species)?.id !== save.journey.current) return null
    if (!band || !fitted || screen || voyage || (deskSince !== null && !isAsked)) {
      if (isAsked && !band) return null
      if (isAsked) return voyage ? AT_SEA : 'No wild Pokémon comes by while an evolution is on screen.'
      // The timer's visitor isn't lost: the first tick after the screen brings it.
      wildHeld = { pick, isShiny, isOwn: pays }
      wildAt = 0
      return null
    }
    const mon      = { key: 'wild', name: displayName(pick.species, pick.form), isShiny, ...art }
    // One called by its name leaves the one held back for later.
    if (!isAsked) wildHeld = null
    const id = newId()
    const level = startLevel({ id, ...pick })
    // Those of the last fight may still be getting up.
    skipPlays($)
    wild = { id, level, mon, left: fitWild(mon), pick, isRandom, isOwn: pays }
    wildRate = rate
    status = startWild(status, band.total, wild.left.width)
    wake()
    closeMart($)
    closeMenu($)
    const text = welcome() 
    $.ui.toast(text, { timeoutMs: asksClick.get(text) .isShort ? 3000 : LONG_TOAST_MS })
    await mutate($, s => recordSeen(s, pick.species, isShiny, Date.now()))
  } catch (err) {
    await report($, err)
  }
  return null
}

/**
 * The texts that ask for a click, noted as they are made: who has to be there still for one that waited, if anyone, and
 * whether there is so little to read that it goes early.
 */
export const asksClick = new Map                                             ()

/** What is told as `name` steps out, in one line. `ball` has its article; `waits` and `better` name a ball. */
export function askText(of   
              
               
                   
              
               
                
                 
 )         {
  const { name, level, isShiny, ball, lead, waits, better } = of
  const weaken = lead ? `, or ${lead} to weaken it` : ''
  const more = waits ? ` ${waits}.` : better ? ` ${better} is better.` : ''
  const text = `${isShiny ? '✨ Shiny! ' : ''}Wild ${name}, Lv ${level}! Click it to throw ${ball}${weaken}.${more}`
  asksClick.set(text, { who: `${name}, Lv ${level}`, isShort: !lead && !more })
  return text
}

/**
 * What is told of the visitor that stepped out: the ball a click throws now, and why where that isn't the one in use, or
 * which other of yours would do better. Null with nobody there.
 */
export function welcome()                {
  if (!wild) return null
  const { name, isShiny } = wild.mon
  const lead = save.party[0]
  const told = { name, level: wild.level, isShiny, ...(hasFought || !lead ? {} : { lead: callOf(lead) }) }
  const balls = ballSign()
  if (!balls) return askText({ ...told, ball: 'a ball' })
  const rowOf = (id        ) => balls.rows.find(r => r.id === id) 
  const [flies, mine] = [rowOf(balls.next), rowOf(balls.inUse)]
  const better = balls.rows
    .filter(r => r.count && r.on && r.chance  > flies.chance )
    .sort((a, b) => b.chance  - a.chance )[0]
  return askText({
    ...told,
    ball: withArticle(flies.name),
    ...(mine.off ? { waits: `${mine.name} waits ${BALLS[mine.id] .waits}` } : better && { better: better.name }),
  })
}

// A click with a visitor there: on it, or beside all, a ball flies; on one of the party its moves open. What is open
// closes first at a click beside.
function clickVisit($                 , click       ) {
  if (!band || !wild || !status.wild) return
  const { x, ys } = clickPixels(click)
  // By what the last frame shows: of one behind another, only what is to be seen.
  const on = paintedNear(x, ys)
  const at = { x, y: ys[ys.length - 1] ?? 0 }
  if (on === 'wild') return clickFoe($, at)
  const id = on ? fitted?.keys[on.party] : undefined
  if (id !== undefined) return openRow($, id)
  if (steps.length) return
  if (row || menu) return closeRow($)
  throwBall($, at, false)
}

function clickFoe($                 , at              ) {
  if (status.wild?.isFleeing || steps[0]?.play.kind === 'escape') return
  // It flies once the hits have played.
  if (steps.length) return void (wish = WILD_KEY)
  throwBall($, at, true)
}

// A Poké Ball, one at a time, at a wild Pokémon out of the grass. With nowhere to keep a catch none is thrown, and the
// visitor stays to aim at once there's room.
function throwBall($                 , to              , isHit         ) {
  const w = status.wild
  if (!band || !wild || !w || !isWildAimable() || isAllDown()) return
  if (isNoRoom(save)) {
    $.ui.toast(NO_ROOM_TO_CATCH)
    return
  }
  closeRow($)
  const height = band.rows * 2
  const { img, left, floor } = wildPlacement(w, wild.left, height)
  const middle = { x: left + img.width / 2, y: floor - img.height / 2 }
  const rest = restOf(w, wild.left, band.total, height)
  const ball = ballsHere().next
  const rate = rateNow() * BALLS[ball] .times(momentNow())
  pitch = { ...startThrow({ x: -3, y: height - 2 }, to ?? middle, rest, isHit, rate), ball }
  if (isHit) {
    stay()
    status = holdWild(status, true)
  }
  $.ui.invalidate('ui.render')
}

// The ball comes to rest with its bottom on the ground row, in front of the Pokémon's middle.
const restOf = (w      , img        , total        , height        ) =>
  restSpot(wildPlacement(w, img, height).left, img.width, total, height)

// No room for a catch: the party and the PC box are both full.
const isNoRoom = (s      ) => s.party.length >= MAX_PARTY && isBoxFull(s)
const NO_ROOM_TO_CATCH = 'No room: your party and PC Box are full. Release one.'

const isOwned = (s      , id        ) => [...s.party, ...(s.box ?? [])].some(m => m.id === id)

function startCatch($                 ) {
  if (!wild || !pitch) return
  const { id, level, pick, mon } = wild
  const caught         = {
    id,
    species: pick.species,
    form: pick.form,
    isShiny: mon.isShiny,
    xp: xpForLevel(level),
    evolutions: 0,
    isCaught: true,
  }
  catching = { id: caught.id, ball: pitch.ball , visitor: wild, caught }
  pitch = { ...pitch, isSaving: true }
  background($, keepCatch($, catching))
}

// The Pokémon in the ball is kept: in the party while it has room, else the PC box. The ball wobbles until that is
// known. When another session has filled both since the throw, it breaks free instead, and can be aimed at again.
async function keepCatch($                 , it       ) {
  const { visitor, caught } = it
  const { pick, mon } = visitor
  const end = (refusal         , flees = false) => {
    if (catching !== it || !pitch?.isSaving) return
    it.refusal = refusal
    pitch = { ...pitch, isSaving: false, isCaught: !refusal, flees }
  }
  let isStored = true
  let isStray = false
  for (;;)
    try {
      await mutate($, s => {
        // A new start has taken over.
        if (catching !== it) return s
        // Written by a try before this one. Released since, it is known by its id alone: it must not come back.
        isStored = Boolean(s.acts?.includes(caught.id)) || isOwned(s, caught.id)
        isStray = !isStored && isStrayIn(visitor, s.journey.current)
        if (isStored || isStray || isNoRoom(s)) return s
        isStored = true
        return withAct(storeCaught(recordCaught(takeBall(s, it), pick.species, Date.now()), caught).save, caught.id)
      })
      break
    } catch (err) {
      // It may be there already: only a read of the save can tell.
      it.isUnknown ||= isUnsure(err)
      if (!it.isUnknown) return end(wording.notKept(mon.name))
      await $.clock.sleep(1000)
    }
  if (isStray) return end(ranOff(visitor, save.journey.current), true)
  end(isStored ? undefined : NO_ROOM_TO_CATCH)
}

function showCatch($                 ) {
  if (!catching) return
  const it = catching
  const { caught, visitor } = it
  const { mon } = visitor
  catching = wild = null
  status = { ...status, wild: null }
  endVisit($)
  // In neither, it was released before the ball had shut.
  const isInParty = save.party.some(m => m.id === caught.id)
  const where = isInParty ? 'joined your party' : isOwned(save, caught.id) ? 'went to the PC Box' : 'was caught'
  const text = wording.caughtOne({
    name: mon.name,
    level: visitor.level,
    isShiny: mon.isShiny,
    where,
    ball: noneLeft(it),
  })
  $.ui.toast(text, { timeoutMs: LONG_TOAST_MS })
  feel('cheer')
  if (isInParty)
    background(
      $,
      refreshParty($).then(() => learnEvolutions($)),
    )
}

const isStrayIn = (visitor         , current          )          =>
  visitor.isRandom && regionOf(visitor.pick.species)?.id !== current
const ranOff = (visitor         , current          )         =>
  wording.ranOffTo(visitor.mon.name, regionById(current).name)

function dismissStrayVisitor($                 ) {
  // One being kept is seen to there.
  if (
    catching ||
    !wild ||
    !status.wild ||
    status.wild.isFleeing ||
    pitch?.flees ||
    !isStrayIn(wild, save.journey.current)
  )
    return
  closeRow($)
  // One that has just fainted has paid, and is gone already.
  skipPlays($)
  if (!status.wild || !wild) return
  if (pitch?.isHit) pitch = { ...pitch, isCaught: false, flees: true }
  else status = fleeWild(status, band?.total ?? 0, wild.left.width)
  $.ui.toast(ranOff(wild, save.journey.current))
}

function afterThrow($                 , event            , { ball = FREE_BALL, flees }       ) {
  if (event === 'missed' && ball !== FREE_BALL)
    $.ui.toast(`Missed.${noneLeft({ id: '', ball }) || ` Your ${itemName(ball)} came back.`}`)
  if (event === 'broke-free') {
    status = hopWild(status)
    if (catching?.refusal) $.ui.toast(catching.refusal)
    // Else the ball only opened as the party sailed away.
    else if (wild && !isStrayIn(wild, save.journey.current)) background($, breakFree($, wild, ball, flees))
    catching = null
  }
  if (event === 'released') status = holdWild(status, false)
  else if (event === 'fled') status = fleeWild(status, band?.total ?? 0, wild?.left.width ?? 0)
  else if (event === 'caught') showCatch($)
}

// `it` is out of the ball again, which is used up. Told where that changes what flies next.
async function breakFree($                 , it         , ball        , flees         ) {
  const nth = (it.broke = (it.broke ?? 0) + 1)
  const weaken = !flees && !hasFought && save.party.length ? ' Weaken it: click one of yours.' : ''
  let more = ''
  if (ball === FREE_BALL) {
    const { next } = ballsHere()
    if (next !== FREE_BALL && !flees) more = ` ${itemName(next)} is next.`
  } else {
    const spent = { id: newId(), ball }
    opened = [...opened, spent]
    await useUp($, spent)
    more = noneLeft(spent)
  }
  // The next ball may have caught it by then, or it broke out of that too.
  if (!(more || weaken) || (!flees && (wild?.mon !== it.mon || wild.broke !== nth))) return
  const canThrow = !flees && (!pitch || pitch.phase === 'burst')
  const again = weaken || (canThrow ? ` Click ${it.mon.name} again.` : '')
  const text = wording.outOfTheBall(it.mon.name, flees, `${more}${again}`)
  if (again) asksClick.set(text, { who: `${it.mon.name}, Lv ${it.level}` })
  $.ui.toast(text, { timeoutMs: LONG_TOAST_MS })
}

// `change` made and written once, however often it is tried; false where that fails for sure.
async function once($                 , it                                     , change                   ) {
  for (;;)
    try {
      await landed($)
      await mutate($, s => (s.acts?.includes(it.id) ? s : withAct(change(s), it.id)))
      return true
    } catch (err) {
      it.isUnknown ||= isUnsure(err)
      if (!it.isUnknown && !isAway(err)) return false
      await $.clock.sleep(1000)
    }
}

// Once the save is written without `it`. Where that fails for sure, the ball is back in the Bag.
async function useUp($                 , it                         ) {
  await once($, it, s => takeBall(s, it))
  opened = opened.filter(o => o !== it)
}

// ── The fight ──

const keysNow = () => fitted?.keys ?? []
// By the save: one that has just joined is on the strip only once its picture is there.
const isAllDown = () => save.party.length > 0 && save.party.every(m => bout?.downs.includes(m.id))
const levelsNow = () => new Map(view().party.map(m => [m.id, level(m.xp)]))
const rateNow = () => rateAt(wildRate, bout?.wild ?? FULL)
const stay = () => {
  if (status.wild) status = { ...status, wild: { ...status.wild, stays: STAY } }
}
const said = () => (words && tickNo < words.until ? words : null)
function say(id        , text        , ms = 9000) {
  words = { id, text, until: tickNo + ticks(ms) }
}

// The health as the strip shows it, by the places there now.
function showFight() {
  const { fight: _, ...rest } = status
  const partyOf = ({ hp, downs }      ) => keysNow().map(id => ({ hp: hp.get(id) ?? FULL, isDown: downs.includes(id) }))
  status = bout ? { ...rest, fight: { party: partyOf(bout), wild: bout.wild } } : rest
}

function closeRow($                 ) {
  if (row || words) $.ui.invalidate('ui.render')
  row = words = null
  closeMenu($)
}

// The two moves of one of the party, or closed again.
function openRow($                 , id        ) {
  const m = save.party.find(p => p.id === id)
  if (!m || !wild || !status.wild || status.wild.rustle || status.wild.isFleeing) return
  if (steps.length || pitch) return void (wish = id)
  // Under words its moves are not there: a click brings them.
  const isOpen = row?.id === id && !said()
  if (isOpen && tickNo - row .at < TWICE) return
  closeRow($)
  $.ui.invalidate('ui.render')
  if (isOpen) return
  if (bout?.downs.includes(id)) return say(id, wording.rests(callOf(m), wild.mon.name), 2200)
  row = { id, at: tickNo }
  bout ??= { wild: FULL, hp: new Map(), downs: [] }
  showFight()
  // One hop, without the heart of a pat.
  status = { ...pet(status, keysNow().indexOf(id)), fx: status.fx }
}

/** Who fights: the one whose moves are open, and the visitor. */
const fighters = () => {
  const m = row && view().party.find(p => p.id === row .id)
  return m && wild && { m, own: { ...m, level: level(m.xp) }, foe: { ...wild.pick, level: wild.level } }
}
const wouldAsk = (takes        ) => bout .wild <= takes && isDear(wild .pick.species, wild .mon.isShiny)
const askedFor = (move        ) => row?.asks?.move === move && tickNo - row.asks.at < ASK

// Settled here, both ways, before anything of it is seen.
function attack($                 , id        ) {
  const it = fighters()
  if (!it || !row || !bout || steps.length || said() || !isWildAimable() || tickNo - row.at < TWICE) return
  const { m, own, foe } = it
  const move = movesAgainst(own, foe).find(o => o.id === id)
  if (!move) return
  const [name, foeName] = [callOf(m), wild .mon.name]
  const { times, takes } = hitOf(move, own, foe)
  if (!takes) return say(m.id, wording.noEffect(foeName), 1500)
  if (wouldAsk(takes)) {
    if (!askedFor(id)) return void (row.asks = { move: id, at: tickNo })
    // Two quick clicks are one.
    if (tickNo - row.asks .at < ASKED) return
  }
  delete row.asks
  const now = bout
  const isFirst = !hasFought
  if (isFirst) {
    hasFought = true
    background(
      $,
      queued(() => $.store.set('fought', true)),
    )
  }
  stay()
  const actor = keysNow().indexOf(m.id)
  const left = Math.max(0, now.wild - takes)
  const effect = (n        , plain        ) =>
    n > 1 ? "It's super effective!" : n < 1 ? "It's not very effective…" : plain
  const used = wording.usedMove(name, move.name)
  const back = left ? hitBack(foe, own) : null
  const tip = () => {
    if (isFirst) say(m.id, wording.easier(foeName), 3000)
  }
  const ours       = {
    play: { kind: 'hit', by: 'party', actor, type: move.type, isFar: move.isFar, times },
    start: () => say(m.id, used),
    land: () => {
      now.wild = left
      say(m.id, effect(times, used), back ? undefined : 500)
    },
  }
  if (!back) return void enqueue($, ours, defeat($))
  const hp = Math.max(0, (now.hp.get(m.id) ?? FULL) - back.takes)
  const answer = wording.hitsBack(foeName, back.move.name)
  const theirs       = {
    play: { kind: 'hit', by: 'wild', actor, type: back.move.type, isFar: back.move.isFar, times: back.times },
    start: () => say(m.id, answer),
    land: () => {
      now.hp.set(m.id, hp)
      say(m.id, effect(back.times, answer), hp ? 700 : undefined)
    },
    ...(hp && { end: tip }),
  }
  if (hp) return void enqueue($, ours, theirs)
  enqueue($, ours, theirs, {
    play: { kind: 'faint', actor },
    land: () => {
      now.downs = [...now.downs, m.id]
      row = null
    },
    end: () => {
      if (!isAllDown()) say(m.id, wording.onlyResting(name), 1800)
    },
  })
}

// Paid as the move is pressed, told once it has fainted.
function defeat($                 )       {
  const { id, mon, isOwn } = wild 
  const levels = (wild .levels = levelsNow())
  let win      = { id, name: mon.name, xp: wild .level, levels }
  if (isOwn) {
    wins = [...wins, win]
    background($, payWin($, win))
  }
  return {
    play: { kind: 'wild-faint' },
    end: () => {
      wild = null
      status = { ...status, wild: null }
      if (!isOwn) return tell($, wording.noXp(win.name, 'a command called it.'))
      // A new start has taken over.
      win = wins.find(w => w.id === id) 
      win.isGone = true
      tellWin($, win)
      background($, tellLate($, win))
    },
  }
}
// None of those who fought is left once a new game was started over there: its party has no part in it.
const isOurs = (s      , { levels }     ) => [...levels.keys()].some(id => isOwned(s, id))
async function payWin($                 , win     ) {
  const isPaid = await once($, win, s => (isOurs(s, win) ? rewarded(s, win.xp) : s))
  if (!wins.includes(win)) return
  win.isPaid = isPaid
  tellWin($, win)
}
function tellWin($                 , win     ) {
  if (!win.isGone || win.isPaid === undefined) return
  wins = wins.filter(w => w !== win)
  if (!win.isPaid) return tell($, wording.noXp(win.name, "the save can't be written now."))
  if (!isOurs(save, win)) return win.isTold ? undefined : tell($, wording.gone(win))
  if (!win.isTold) news.push(wording.xpEach(win.name, win.xp))
  showXp($, win)
}

// The computer that keeps the party can be out of reach for long.
async function tellLate($                 , win     ) {
  do await $.clock.sleep(1000)
  while (steps.length)
  if (!wins.includes(win)) return
  win.isTold = true
  tell($, wording.xpLater(win.name))
}

// Over those who were there.
function showXp($                 , { name, xp, levels: was, isTold }     ) {
  const paid = view().party.flatMap(m => {
    const actor = keysNow().indexOf(m.id)
    return was.has(m.id) && actor >= 0 ? [{ m, actor, level: level(m.xp) }] : []
  })
  const levels = paid.filter(({ m, level }) => level > was.get(m.id) )
  enqueue($, {
    play: {
      kind: 'xp',
      xp: paid.map(({ m, actor }) => ({ actor, xp: earned(m, xp) })),
      levels: levels.map(({ actor, level }) => ({ actor, level })),
    },
    end: isSeen => {
      if (isSeen) return
      if (isTold) news.push(wording.xpCame(name, xp))
      news.push(...levels.map(({ m, level }) => wording.levelled(callOf(m), level)))
    },
  })
  // A crossing or an evolution is over the strip.
  if (voyage || screen) skipPlays($)
}

function escape($                 ) {
  const { name } = wild .mon
  const last = bout .downs.at(-1) 
  row = null
  enqueue($, {
    play: { kind: 'escape', actor: keysNow().indexOf(last) },
    start: () => say(last, 'All of yours need a rest.'),
    land: () => {
      const { next, rows } = ballsHere()
      const isLate = wish === WILD_KEY
      say(last, isLate ? wording.tooLate(rows.find(r => r.id === next) .name, name) : wording.runsAway(name))
    },
    end: isSeen => {
      wild = null
      status = { ...status, wild: null }
      if (!isSeen) news.push(wording.gotAway(name))
    },
  })
}

// The visitor is gone, whatever the reason: all are well again, and the fainted get up for it.
function endVisit($                 ) {
  row = wish = words = null
  const now = bout
  const ids = (now?.downs ?? []).filter(id => keysNow().includes(id))
  if (!now || !ids.length) {
    bout = null
    return showFight()
  }
  let up = 0
  const isOne = ids.length === 1
  enqueue($, {
    play: { kind: 'get-up', actors: ids.map(id => keysNow().indexOf(id)) },
    land: () => {
      const id = ids[up++]
      if (id === undefined) return
      now.hp.delete(id)
      now.downs = now.downs.filter(d => d !== id)
      if (up === ids.length) say(id, isOne ? 'All is well again!' : 'Everyone is fine again!', 900)
      else say(id, 'They get up again!')
    },
    end: () => {
      if (bout === now) bout = null
    },
  })
}

const isSeen = () => Boolean(band) && deskSince === null
function tell($                 , ...more          ) {
  news.push(...more)
  if (steps.length || !news.length) return
  $.ui.toast(news.join(' '), { timeoutMs: LONG_TOAST_MS })
  news = []
}

function enqueue($                 , ...more        ) {
  steps.push(...more)
  $.ui.invalidate('ui.render')
  if (!isSeen()) skipPlays($)
  else if (!playing) startStep()
}
function startStep() {
  if (!steps[0]) return
  playing = startPlay(steps[0].play)
  steps[0].start?.()
}
function endStep($                 , isSeen = true) {
  const it = steps.shift() 
  playing = null
  if (!it.isLanded) it.land?.()
  it.end?.(isSeen)
  showFight()
  if (!steps.length) followUp($)
  else if (!playing) startStep()
  tell($)
}
// The rest without pictures: nobody can see them, or those they are of are no longer in their places.
function skipPlays($                 ) {
  wish = null
  if (!steps.length) followUp($)
  while (steps.length) endStep($, false)
  words = null
}
function stepPlays($                 ) {
  const it = steps[0]
  if (!playing || !it || !band || !fitted) return
  const widths = [...fitted.lefts.map(l => l.width), wild?.left.width ?? 0]
  const next = stepPlay(status, playing, widths, band.total)
  status = next.status
  playing = next.playing
  if (next.event === 'landed') {
    it.isLanded = true
    it.land?.()
    showFight()
  }
  if (!playing) endStep($)
}
// What comes once nothing plays and no ball is out.
function followUp($                 ) {
  if (steps.length || pitch) return
  if (!status.wild) return bout || row || wish ? endVisit($) : undefined
  if (isAllDown() && !status.wild.isFleeing) return escape($)
  if (!wish) return
  const it = wish
  wish = null
  if (it === WILD_KEY) throwBall($, null, true)
  else if (it !== row?.id) openRow($, it)
}

function pressFight($                 , press            ) {
  feel('activity')
  $.ui.invalidate('ui.render')
  if ('move' in press) return attack($, press.move)
  if ('shut' in press) return closeRow($)
  if ('foe' in press) return clickFoe($, null)
  const at = 'moves' in press ? press.moves : press.more
  const id = keysNow()[at]
  if (id === undefined) return
  if ('moves' in press) return openRow($, id)
  row = null
  return openMenuOf($, at)
}

/** What the signs over the scene show; null with nobody out and nothing playing. */
export function fightSigns()                    {
  const [w, now] = [status.wild, said()]
  if (!wild && !status.fight && !now) return null
  const isInBall = pitch && !['fly', 'miss', 'burst'].includes(pitch.phase)
  const mons = view().party
  const shown = keysNow().map(id => mons.find(m => m.id === id))
  const it = !steps.length && !now && isWildAimable() ? fighters() : null
  const lead = shown[0]
  const isNew = !hasFought && !row && !steps.length && !now && isWildAimable()
  return {
    foe:
      wild && w && !w.rustle && !isInBall
        ? {
            name: wild.mon.name,
            level: wild.level,
            isShiny: wild.mon.isShiny,
            hp: status.fight?.wild ?? FULL,
          }
        : null,
    party: (status.fight?.party ?? []).map((of, i) => {
      const m = shown[i]
      return { name: m ? callOf(m) : '', level: m ? (wild?.levels?.get(m.id) ?? level(m.xp)) : 1, ...of }
    }),
    moves: it
      ? {
          actor: keysNow().indexOf(it.m.id),
          of: callOf(it.m),
          rows: movesAgainst(it.own, it.foe).map(move => {
            const { times, takes } = hitOf(move, it.own, it.foe)
            const note = noteOf(times)
            return {
              id: move.id,
              name: move.name,
              type: move.type,
              ...(note && { note }),
              ...(takes && wouldAsk(takes) ? { isAsking: askedFor(move.id) } : {}),
            }
          }),
        }
      : null,
    hint: isNew && lead ? `Fight with ${callOf(lead)}` : null,
    words: now && keysNow().includes(now.id) ? { actor: keysNow().indexOf(now.id), text: now.text } : null,
  }
}

function openMart($                 , tab = 0) {
  closeMenu($)
  mart = { ...shut(), isOpen: true, view: { ...START, tab } }
  $.ui.invalidate('ui.render')
}

function closeMart($                 ) {
  if (!mart.isOpen) return
  mart = { ...mart, isOpen: false }
  $.ui.invalidate('ui.render')
}

const TICKETS = 'Tickets'
const MART_TABS           = [...TABS, TICKETS]
const TICKETS_TAB = MART_TABS.indexOf(TICKETS)

const ticketItems = (s      )             =>
  TRAVEL_REGIONS.map(r => ({
    id: `${TICKET_ID}${r.id}`,
    name: `${r.name} ferry ticket`,
    tab: TICKETS,
    price: TICKET_PRICE,
    color: r.color,
    text: `Sails you to ${r.name} and back, as often as you like.`,
    ticket: { state: ticketState(s.journey, s.dex, r), isHere: s.journey.current === r.id },
  }))

/** The parts of the Mart's props another window's write may change, as one JSON string. */
const martLook = (s      )         =>
  JSON.stringify([s.bag, balanceOf(s, cash), s.journey, ticketItems(s).map(i => i.ticket?.state)])

const currentRegion = ()               => regionById(save.journey.current)

// What the Mart shows: what's for sale, which party members each would evolve, and the selected item's picture.
const MART_REGION_WHOLE_COLUMNS = 60

function martProps()            {
  const party = view().party
  const items = forSale().map((i)           => {
    // How many members would become each species, by name: twins count as two.
    const uses = new Map                                                   ()
    for (const m of party) {
      const into = (m.next ?? [])
        .filter(st => (st.way.kind === 'item' || st.way.kind === 'hold') && st.way.item === i.id)
        .map(st => speciesName(st.species))
      for (const species of new Set(into)) {
        const name = displayName(m.species, m.form)
        const key = `${name} → ${species}`
        uses.set(key, { name, into: species, n: (uses.get(key)?.n ?? 0) + 1 })
      }
    }
    const lines = [...uses.values()].map(u => `${u.name}${u.n > 1 ? ` ×${u.n}` : ''} → ${u.into}`)
    const { id, name, tab, price, color, text } = i
    return { id, name, tab, price, color, text, ...(lines.length ? { party: lines.join(', ') } : {}) }
  })
  items.push(...ticketItems(save))
  const selected = items.filter(i => i.tab === MART_TABS[mart.view.tab])[mart.view.sel]
  const icon = selected && (selected.ticket ? TICKET_ICON : ICONS[selected.id])
  const region = currentRegion()
  const columns = placed?.total ?? 80
  return {
    items,
    tabs: MART_TABS,
    balance: balanceOf(save, cash),
    bag: save.bag ?? {},
    message: outsideBox(mart.message),
    isError: mart.isError,
    columns,
    rows: placed?.rows ?? 9,
    state: mart.view,
    ...(icon ? { icon: textRows(icon) } : {}),
    region: { text: regionLabelText(region, columns, MART_REGION_WHOLE_COLUMNS), color: region.color },
  }
}

const walletProps = ()            => walletPill({ balance: balanceOf(save, cash), plus })

const regionProps = (columns        )            => {
  const r = currentRegion()
  return { rows: [{ text: regionLabelText(r, columns), dot: r.color }], act: 'tickets' }
}

const PILLS = ['shop', 'region']
const TAB_OF                                   = { mart: 0, tickets: TICKETS_TAB }

// The Mart tab a pill's posted `{ open }` names, or null for anything else.
function openedTab(element                    , data         )                {
  if (!PILLS.includes(String(element)) || typeof data !== 'object' || data === null) return null
  const open = (data                      ).open
  return open === 'mart' || open === 'tickets' ? TAB_OF[open] : null
}

// A click or key in the Mart: the selection moves, a buy goes through, ✕ closes it. Answers the Mart's
// next props while it stays open.
async function martAct($                 , a         )                                       {
  const was = mart.view
  const p = martProps()
  // Enter straight after a buy, or on a ticket to sail with, asks first: Enter ends every line typed, and the Mart keeps
  // the keys after a click.
  if (a === 'enter' && !mart.isAsked) {
    const item = p.items.filter(i => i.tab === p.tabs[was.tab])[was.sel]
    const canSail = item?.ticket?.state === 'owned' && !item.ticket.isHere
    if (item && (canSail || (mart.isBought && !item.ticket))) {
      const again = canSail ? 'sail' : `buy another ${item.name}`
      mart = { ...mart, isAsked: true, message: `Press Enter again to ${again}.`, isError: false }
      return { props: martProps() }
    }
  }
  const done = act(p, was, a)
  // Another item, tab or quantity: the last message was about the one before.
  const isMoved = done.state.tab !== was.tab || done.state.sel !== was.sel || done.state.qty !== was.qty
  mart = {
    ...mart,
    view: done.state,
    isBought: false,
    isAsked: false,
    ...(isMoved ? { message: '', isError: false } : {}),
  }
  if (done.refusal) mart = { ...mart, message: done.refusal, isError: true }
  if (done.post && 'close' in done.post) {
    closeMart($)
    return null
  }
  if (done.post) {
    try {
      if ('sail' in done.post) {
        const text = await travelCommand($, done.post.sail.slice(TICKET_ID.length))
        if (!mart.isOpen) return null
        mart = { ...mart, message: text, isError: true }
        return { props: martProps() }
      }
      const { text, isError } = await buyItem($, done.post.buy.id, done.post.buy.qty)
      // Bought: back to one. Refused: the quantity stays, to change and try again.
      mart = {
        ...mart,
        message: text,
        isError,
        view: isError ? mart.view : { ...mart.view, qty: 1 },
        isBought: !isError,
      }
    } catch (err) {
      // The store refused: said in the Mart's own line, and reported.
      mart = {
        ...mart,
        message: `Couldn't do that: ${err instanceof Error ? err.message : String(err)}`,
        isError: true,
      }
      await report($, err)
    }
  }
  return { props: martProps() }
}

// The person typed into the Mart (`typed`, all of it since it was drawn): it closes, the keyboard goes back to the
// prompt, and the part not yet sent there follows. Claude Code gives a band the keys back only once what holds them
// is gone, and has no way to hand them back otherwise.
async function typedInMart($                 , typed        ) {
  const more = typed.slice(mart.typed)
  if (!more) return
  mart = { ...mart, typed: typed.length }
  closeMart($)
  await toPrompt($, more)
}

async function toPrompt($                 , more        ) {
  try {
    await $.prompt.fill({ text: more, mode: 'insert' })
  } catch (err) {
    await report($, err)
  }
}

const notShowing = () =>
  save.isOff
    ? 'your Pokémon are resting. To bring them back, use the command: /pokemon on.'
    : "it isn't showing here. Show it with the Poké Ball, or with Pokemon: hide / show in the palette."

// Why the Mart can't open now, or null when it can.
function martRefusal()                {
  if (!band || save.isOff) return `The PokéMart needs the Pokémon strip, and ${notShowing()}`
  // The visitor would go on walking under the Mart, out of reach: no Mart while it's out (the button hides then too).
  if (isVisited()) return wording.isOut(wild?.mon.name ?? 'Pokémon')
  if (dialog) return 'A dialog is open: answer it or close it (x) first.'
  if (screen) return 'An evolution is on screen: the PokéMart opens once it ends.'
  return null
}

const OR_BUY = ' /pokemon buy <item> [count] works too.'

// `/pokemon mart`: the Mart opens in the band, when there is one.
function openMartCommand($                 )         {
  const refusal = martRefusal()
  if (refusal) return `${refusal}${OR_BUY}`
  openMart($)
  return 'The PokéMart is open: ↑ ↓ choose, ← → change tabs, - + set how many, Enter buys, x closes.' + OR_BUY
}

                                                     
                                                         

const KEEP_OR_FRESH_FIRST = 'Choose to keep your save or start fresh first: /pokemon keep or /pokemon fresh.'
const starterWords = (r              ) => orList(r.starters)
const openConfirmation = (isRestart         )                     =>
  dialog?.kind === 'fresh' && dialog.isConfirming && dialog.isRestart === isRestart ? dialog : null

/**
 * @param answer the word after `/pokemon restart`: none asks, `yes` or `no` answers the confirmation open here.
 * @returns the reply: the confirmation opened in the band over any dialog or the Mart, its outcome, or a refusal.
 */
async function restartCommand($                 , answer        )                  {
  const word = answer.trim().toLowerCase()
  const asked = openConfirmation(true)
  const nothingAsked = 'No restart is waiting for an answer: /pokemon restart asks first.'
  if (word === 'yes') return asked ? chooseSaveNow($, asked, 'fresh') : nothingAsked
  if (word === 'no') {
    if (!asked) return nothingAsked
    putOff($)
    return 'Nothing changed: your journey goes on.'
  }
  if (word) return 'Answer with /pokemon restart yes or /pokemon restart no.'
  if (!band || save.isOff) return `/pokemon restart asks over the Pokémon strip, and ${notShowing()}`
  closeMart($)
  showDialog($, { kind: 'fresh', isConfirming: true, isRestart: true })
  return `The restart confirmation is open. ${WIPED} /pokemon restart yes wipes it, /pokemon restart no keeps it.`
}

/**
 * @param answer the word after `/pokemon fresh`: none asks, `yes` or `no` answers the confirmation open here.
 * @returns the reply: the confirmation opened in the band, its outcome, or a refusal.
 */
async function freshCommand($                 , answer        )                  {
  await sync($)
  if (!save.journey.isUndecided) return ALREADY_CHOSEN
  const word = answer.trim().toLowerCase()
  const asked = openConfirmation(false)
  const nothingAsked = 'No fresh start is waiting for an answer: /pokemon fresh asks first.'
  if (word === 'yes') return asked ? chooseSaveNow($, asked, 'fresh') : nothingAsked
  if (word === 'no') {
    if (!asked) return nothingAsked
    showDialog($, { kind: 'fresh', isConfirming: false, isRestart: false })
    return 'Nothing changed: keep your save or start fresh.'
  }
  if (word) return 'Answer with /pokemon fresh yes or /pokemon fresh no.'
  if (!band || save.isOff) return `/pokemon fresh asks over the Pokémon strip, and ${notShowing()}`
  closeMart($)
  showDialog($, { kind: 'fresh', isConfirming: true, isRestart: false })
  return `Start fresh? ${WIPED} /pokemon fresh yes wipes it, /pokemon fresh no goes back.`
}

async function keepCommand($                 )                  {
  await sync($)
  if (!save.journey.isUndecided) return ALREADY_CHOSEN
  const asked = dialog?.kind === 'fresh' && !dialog.isRestart ? dialog : null
  return chooseSaveNow($, asked, 'keep')
}

/** @param word the starter named after `/pokemon choose`, in any case. */
async function chooseCommand($                 , word        )                  {
  await sync($)
  const id = dueStarter(save.journey)
  if (!id) return save.journey.isUndecided ? KEEP_OR_FRESH_FIRST : "There's no first partner to choose right now."
  const r = regionById(id)
  const species = slug(word)
  if (!species) {
    closeMart($)
    openDueDialog($)
    return `Choose your ${r.name} first partner: /pokemon choose ${starterWords(r)}`
  }
  if (!r.starters.includes(species)) return wording.notStarter(speciesName(species), r.name, starterWords(r))
  const asked = dialog?.kind === 'starter' && dialog.region === id ? dialog : null
  return chooseStarterNow($, asked, id, species)
}

const starterCards = (r              )                =>
  r.starters.map(species => ({ species, name: speciesName(species), types: SPECIES[species]?.types ?? [] }))

async function fetchCardSprites($                 , region          ) {
  const missing = dialogCards.filter(card => !card.sprite && isName(card.species))
  await Promise.all(
    missing.map(async card => {
      try {
        const { art } = await fetchArt($, card.species, false)
        if (dialog?.kind !== 'starter' || dialog.region !== region) return
        dialogCards = dialogCards.map(c => (c.species === card.species ? { ...c, sprite: art } : c))
        $.ui.invalidate('ui.render')
      } catch (err) {
        await reportPicture($, err)
      }
    }),
  )
}

let cardSpritesLoading                                                  = null
function loadCardSprites($                 )                {
  if (dialog?.kind !== 'starter') return Promise.resolve()
  const { region } = dialog
  if (cardSpritesLoading?.region === region) return cardSpritesLoading.run
  const run = fetchCardSprites($, region).finally(() => {
    if (cardSpritesLoading?.run === run) cardSpritesLoading = null
  })
  cardSpritesLoading = { region, run }
  return run
}

function showDialog($                 , d        , cards                = []) {
  closeMenu($)
  dialog = d
  isPutOff = false
  dialogCards = cards
  dialogTyped = 0
  $.ui.invalidate('ui.render')
}

/** @param region by default the current region's choice, else the first one due. */
function openDueDialog($                 , region                       = dueStarter(save.journey)) {
  if (dialog) return
  if (deskSince !== null) return void (isAskHeld = true)
  if (save.journey.isUndecided) return showDialog($, { kind: 'fresh', isConfirming: false, isRestart: false })
  if (!region || save.journey.starters[region] !== 'due') return
  showDialog($, { kind: 'starter', region, sel: 0, isAsking: false }, starterCards(regionById(region)))
  background($, loadCardSprites($))
}

function offerDue($                 ) {
  isDueOffered = true
  openDueDialog($)
}

function closeDialog($                 ) {
  if (!dialog) return
  dialog = null
  $.ui.invalidate('ui.render')
  startScreen($)
}

// Closed by the person with nothing chosen. It comes by itself only once.
function putOff($                 ) {
  isPutOff = true
  closeDialog($)
  // `restart` may have asked over the question for one.
  if (dueStarter(save.journey)) $.ui.toast('Your first partner waits in the Region window.')
}

function reconcileDialog($                 ) {
  if (dialog?.kind === 'fresh') {
    if (dialog.isRestart || save.journey.isUndecided) return
    const hasKantoStarter = 'kanto' in save.journey.starters
    closeDialog($)
    $.ui.toast(`Your save was ${hasKantoStarter ? 'started fresh' : 'kept'} elsewhere.`)
    return
  }
  if (dialog?.kind !== 'starter') return
  const r = regionById(dialog.region)
  const choice = save.journey.starters[r.id]
  if (choice === 'due') return
  closeDialog($)
  if (choice) $.ui.toast(wording.chosenElsewhere(speciesName(choice.species), r.name))
}

const dialogProps = (d        , columns        , rows        )              =>
  dialogView(d, {
    columns,
    rows,
    region: d.kind === 'starter' ? regionById(d.region) : currentRegion(),
    cards: dialogCards,
    summary: {
      owned: save.party.length + (save.box?.length ?? 0),
      seen: Object.keys(save.dex).length,
      balance: balanceOf(save, cash),
    },
  })

async function dialogActOn($                 , a           ) {
  const was = dialog
  if (!was) return
  const { dialog: next, post } = dialogAct(was, a, was.kind === 'starter' ? regionById(was.region).starters : [])
  if (!next) return putOff($)
  const size = placed
  const isWipeUnseen =
    a === 'yes' && was.kind === 'fresh' && was.isConfirming && size && !wipeWarning(size.total, size.rows)
  if (isWipeUnseen) return
  dialog = next
  if (next !== was) $.ui.invalidate('ui.render')
  if (post && 'choose' in post && next.kind === 'starter')
    $.ui.toast(await patiently($, chooseStarterNow($, next, next.region, post.choose)))
  if (post && !('choose' in post) && next.kind === 'fresh')
    $.ui.toast(await patiently($, chooseSaveNow($, next, 'keep' in post ? 'keep' : 'fresh')))
}

                                                                     

/**
 * `change` made on the latest save, `asked` closed while it is written.
 * @param asked the dialog the choice answers, open again when the store refuses the write; null for none.
 * @returns the change made, or why the store refused it.
 */
async function applyChoice(
  $                 ,
  asked               ,
  change                                                      ,
)                   {
  if (asked && dialog === asked) {
    dialog = null
    $.ui.invalidate('ui.render')
  }
  try {
    return { change: await make($, change) }
  } catch (err) {
    // Made after all, it would be taken for another computer's answer: what the save says decides whether to ask again.
    if (asked && isUnsure(err))
      background(
        $,
        sync($).then(() => openDueDialog($)),
      )
    else if (asked) dialog ??= asked
    $.ui.invalidate('ui.render')
    return { failure: `Couldn't do that: ${err instanceof Error ? err.message : String(err)}`, err }
  }
}

/**
 * @param asked the fresh-or-keep screen or a confirmation the answer came from; null for a typed keep.
 * @returns the outcome to tell.
 */
async function chooseSaveNow($                 , asked                    , how                  )                  {
  const isRestart = asked?.isRestart ?? false
  const applied = await applyChoice($, asked, (s, ledgers) =>
    how === 'keep' ? keepSave(s) : isRestart ? startFresh(s, ledgers) : startFreshIfUndecided(s, ledgers),
  )
  if ('failure' in applied) return applied.failure
  if (how === 'fresh') background($, refreshParty($))
  openDueDialog($)
  startScreen($)
  return applied.change.text
}

/**
 * @param asked the starter choice the answer came from, open again when the choice stays due; null for none open.
 * @returns the outcome to tell.
 */
async function chooseStarterNow(
  $                 ,
  asked                      ,
  region          ,
  species        ,
)                  {
  const r = regionById(region)
  const starter         = { id: newId(), species, form: 'regular', isShiny: false, xp: 0, evolutions: 0 }
  const applied = await applyChoice($, asked, s => chooseStarter(s, r, starter))
  if ('failure' in applied) return applied.failure
  const { change } = applied
  if (change.isError && save.journey.starters[r.id] === 'due') {
    if (asked) dialog ??= asked
    $.ui.invalidate('ui.render')
    return change.text
  }
  if (!change.isError) {
    background($, refreshParty($))
    background($, learnEvolutions($))
  }
  startScreen($)
  return change.text
}

/** @param typed cumulative text since the dialog was drawn. */
async function typedInDialog($                 , typed        ) {
  const more = typed.slice(dialogTyped)
  if (!more) return
  dialogTyped = typed.length
  putOff($)
  await toPrompt($, more)
}

// The band's look besides the party: time and place, the visitor as a throw shows it, and the ball.
const lookNow = ()       => ({
  phase: phaseNow(),
  landscape: landscapeNow(),
  weather: weatherNow(),
  moon: moonNow(),
  wild: (wild && (pitch ? wildLook(pitch, wild.left) : wild.left)) ?? undefined,
  ...(pitch ? { overlays: ballOverlays(pitch) } : {}),
  ready: (fitted?.keys ?? []).map(id => readyNow().includes(id)),
})

// Whether an evolution can have its screen: a band is drawn.
const canScreen = () => Boolean(band && !save.isOff)

// Another session's evolutions, as the party is drawn with them (`was` before, `drawn` after): each recent one
// plays its screen here too. A window opened later, or after a /clear, has nothing drawn before: it plays none.
function noticeEvolutions($                 , was       , drawn       , now        ) {
  for (const m of save.party) {
    const before = was.find(p => p.key === m.id)
    const after = drawn.find(p => p.key === m.id)
    if (!before || !after || before.name === after.name || evolvedHere.has(lookOf(m))) continue
    if (!m.evolvedAt || now - m.evolvedAt > NOTICE_MS || !canScreen()) continue
    const isAsked = askedFilms.delete(m.id)
    const isIts = (d               ) => d?.key === m.id
    if (!isAsked && [screen, ...screensDue].some(isIts)) continue
    // One of its that still waits comes with it, first.
    if (isAsked) for (const due of screensDue.filter(isIts)) due.isAsked = true
    queueScreen($, { key: m.id, from: before, to: after, style: styleOf(save), isPreview: false, isAsked })
  }
}

// An evolution's screen, after any before it. One evolving again before its last screen played starts from there; a
// preview never changes what it starts from, as it saves nothing.
function queueScreen($                 , next        ) {
  const last = [screen, ...screensDue].filter(d => d && !d.isPreview && d.key === next.key).pop()
  // Shown already by a new start, before the evolution itself came to it.
  if (last && !next.isPreview && last.to.name === next.to.name) return void (last.said ??= next.said)
  screensDue.push(last ? { ...next, from: last.to } : next)
  startScreen($)
}

// What a member looks like while its screen waits or plays: its old form.
const heldBack = (m     ) => [screen, ...screensDue].find(d => d && !d.isPreview && d.key === m.key)?.from ?? m

// The next screen, once nothing else holds the band: no other evolution playing, no wild Pokémon out. Over one of
// Herdr's windows, for which a wild one stands still, only what was asked for: the others wait until it closes. The Mart
// closes for it. With no band tall enough by now, or the Pokémon gone from the party, it plays none: the evolution is told
// and the party drawn evolved.
function startScreen($                 ) {
  while (!screen && screensDue.length) {
    if (voyage || dialog) return
    if (band && (pitch || steps.length || (status.wild && deskSince === null) || status.mood?.kind === 'evolve')) return
    const at = canScreen() && deskSince !== null ? screensDue.findIndex(d => d.isAsked) : 0
    if (at < 0) return
    const next = screensDue.splice(at, 1)[0] 
    if (!band || !fitted || !canScreen() || !save.party.some(m => m.id === next.key)) {
      skipScreen($, next)
      continue
    }
    closeMart($)
    closeMenu($)
    screen = next
    status = evolve(status, Math.max(0, fitted.keys.indexOf(next.key)))
    $.ui.invalidate('ui.render')
  }
}

// The screen has played, or its Pokémon has left the party: the band comes back with the new form where the old one
// stood (a preview's old form stays), and the next screen may start. Nothing is written: the evolution was saved
// before it began.
async function endScreen($                 ) {
  const done = screen
  if (!done) return
  screen = null
  if (status.mood?.kind === 'evolve') status = { ...status, mood: null }
  if (!done.isPreview) {
    const list = await update($, party, all => all.map(m => (m.key === done.key ? done.to : m)))
    // Drawn in its new form from this very frame, not only once the band is next laid out.
    const at = fitted?.keys.indexOf(done.key) ?? -1
    if (fitted && at >= 0) {
      const { budget, keys } = fitted
      fitted = {
        ...fitted,
        lefts: fitted.lefts.map((l, i) => (i === at ? fit(done.to, budget) : l)),
        ...(list.map(m => m.key).join() === keys.join() ? { looks: looksOf(list) } : {}),
      }
    }
  }
  if (done.said) $.ui.toast(done.said)
  $.ui.invalidate('ui.render')
  background($, refreshParty($))
  if (!done.isPreview) readyAfter($)
  startScreen($)
}

// An evolution's screen is over (played or not): its new form may be ready to evolve again.
const readyAfter = ($                 ) => background($, learnEvolutions($))

// A screen that won't play: the evolution is told now, and the party drawn evolved.
function skipScreen($                 , s        ) {
  if (s.said) $.ui.toast(s.said)
  background($, refreshParty($))
  if (!s.isPreview) readyAfter($)
}

// The party went off: no screen plays now or later; the evolutions stay saved, and are told now.
function dropScreens($                 ) {
  if (!screen && !screensDue.length) return
  for (const s of [screen, ...screensDue]) if (s?.said) $.ui.toast(s.said)
  screensDue = []
  screen = null
  if (status.mood?.kind === 'evolve') status = { ...status, mood: null }
  background($, refreshParty($))
  readyAfter($)
}

const isScreenPlaying = () => Boolean(screen && status.mood?.kind === 'evolve')

// The screen's cells at its moment now: the picture, and the text box's message as real characters.
function screenLines(s        , columns        , rows        )              {
  const mood = status.mood
  const ms = mood?.kind === 'evolve' ? mood.t * TICK_MS : SCREEN_MS
  const { from, to, style } = s
  const fromName = save.party.find(m => m.id === s.key)?.nickname ?? from.name
  const { img, text } = evolutionFrame({ style, ms, from, to, fromName, toName: to.name, columns, rows })
  return textRows(img, { x: TEXT_COLUMN, y: rows - 2, text, fg: BOX.text, bg: BOX.fill })
}

const voyageMs = (v        ) => (tickNo - v.startTick) * TICK_MS

/**
 * The voyage's cells at its moment now.
 * @param b the band: `columns` for the party, `total` wide, `rows` tall.
 * @returns the crossing with its message as real characters; a short voyage is the band's scene under one label.
 */
function voyageLines(v        , b                                                  )              {
  if (v.isShort) {
    const text = `Sailed to ${v.to.name}.`
    const scene = layersOf(status, fitted?.lefts ?? [], b.columns, b.rows, lookNow(), b.total)
    const img = flatten(scene, { ...scene, pixels: [] })
    const x = Math.max(0, Math.floor((b.total - text.length) / 2))
    return textRows(img, { x, y: Math.floor(b.rows / 2), text, fg: BOX.text, bg: BOX.fill })
  }
  const { from, to, party } = v
  const { img, text } = ferryFrame({ ms: voyageMs(v), from, to, party, columns: b.total, rows: b.rows })
  return textRows(img, { x: TEXT_COLUMN, y: b.rows - 2, text, fg: BOX.text, bg: BOX.fill })
}

function endVoyage($                 ) {
  const to = voyage?.to
  voyage = null
  $.ui.invalidate('ui.render')
  if (to) openDueDialog($, to.id)
  startScreen($)
}

// The frame loop, one tick at a time, so a slow one holds back the ticks behind it instead of piling them up.
// Asleep, the band draws one tick in CALM_EVERY, and one in AIM_EVERY at most while the party walks: the loop then wakes
// once per drawn tick and runs the ticks before it together, the same frames at the same pace, without waking the plugin
// 20 times a second for hours. Anything that stirs a sleeping party (`wake`) cuts its long wait short.
// The pending wait for the next tick: `rearm` cuts it short and starts again from now, at the pace the party needs.
let pending                                                                    = null
// Something stirred the party since the last tick: the next one draws, calm or not, so it shows at once.
let isStirred = false
export const isBatched = () =>
  Boolean(band && fitted) && !save.isOff && !isVisited() && !pitch && !steps.length && !hasScreen()
// How many ticks go together.
const pace = () => (!isBatched() ? 1 : isAsleep(status) && isCalm(status) ? CALM_EVERY : AIM_EVERY)

function loopTicks($                 ) {
  const every = pace()
  const due = every - (tickNo % every)
  const timer = $.clock.after(due * TICK_MS, () => {
    if (pending?.cancel !== cancel) return
    pending = null
    background(
      $,
      (async () => {
        // Stops early if the batch wakes the party: the rest go at the usual pace.
        for (let i = 0; i < due && (i === 0 || pace() === every); i++) await tick($)
      })().finally(() => loopTicks($)),
    )
  })
  const cancel = () => timer.cancel()
  pending = {
    cancel,
    isLong: due > AIM_EVERY,
    rearm: () => {
      cancel()
      loopTicks($)
    },
  }
}

function wake() {
  isStirred = true
  // Only a batched wait is worth cutting short: an awake loop ticks next anyway.
  if (pending?.isLong) pending.rearm()
}

// A left click on the band. With a wild Pokémon out it is the fight's (`clickVisit`); else a click on one of the party
// opens its menu (any open one gives way), and anywhere else closes the open one. Any click is the person's activity, as
// before the menu: it wakes a dozing party.
async function clickBand($                 , click       ) {
  feel('activity')
  if (isVisited()) return clickVisit($, click)
  // Under a screen the menu would come up by itself once that closes, and take the keys. Nor while they get up.
  if (hasCover() || steps.length) return
  if (!save.party.length) return openDueDialog($)
  const { x, ys } = clickPixels(click)
  const at = ys.map(y => paintedBy(x, y)).find(p => typeof p === 'object' && p !== null)
  if (!at) return closeMenu($)
  await openMenuOf($, at.party)
}

async function openMenuOf($                 , at        ) {
  const m = save.party.find(p => p.id === fitted?.keys[at])
  if (!m) return closeMenu($)
  // Its own menu stays as it is, whatever screen it shows.
  if (menu?.id === m.id) return
  menu = openMenu(m.id, await readClock($))
  menuName = callOf(m)
  menuPassed = 0
  status = pet(status, at)
  $.ui.invalidate('ui.render')
}

function closeMenu($                 ) {
  if (!menu) return
  menu = null
  $.ui.invalidate('ui.render')
}

// The menu's member as the band shows it now.
const menuOf = (m      ) => view().party.find(p => p.id === m.id)

// What the menu shows of `m`: every choice's data, read from the save as it stands (party-menu.ts).
function menuData(m        )           {
  const s = view()
  const lv = level(m.xp)
  const isReady = readyKeys.has(readyKey(m))
  const due = isReady && readyContext ? dueIn(s, m, readyContext) : []
  // Named by its form, as the command would pick it. Looks (Vivillon's patterns) go by the species: which is its own.
  const formOf = (st       ) => evolvedForm(st, m.form, Object.keys(SPECIES[st.species]?.forms ?? {}))
  const namesOf = (stages         ) => {
    const pool = regionPool(stages, formOf, m.form, s.region)
    const forms = new Set(pool.map(st => displayName(st.species, formOf(st))))
    return [...(forms.size > MAX_FORM_PICKS ? new Set(pool.map(st => speciesName(st.species))) : forms)]
  }
  const into = (item        ) =>
    namesOf((m.next ?? []).filter(st => st.way.kind === 'item' && st.way.item === item)).join(' or ') || undefined
  const types = typesOf(m.species, m.form)
  // SPECIES is in the downloaded list's order, Pokédex order: no wait for the download.
  const dex = Object.keys(SPECIES).indexOf(m.species)
  const next = xpForLevel(lv + 1)
  const filled = lv < MAX_LEVEL ? Math.floor(((m.xp - xpForLevel(lv)) / (next - xpForLevel(lv))) * 10) : 10
  const ways = isReady ? 'ready to evolve' : evolvesText(m)
  const evolves =
    m.heldItem === 'everstone' && growsByItself(m)
      ? "Won't evolve by itself while it holds the Everstone"
      : ways
        ? `${ways[0]?.toUpperCase()}${ways.slice(1)}`
        : 'Evolution: not known yet'
  return {
    member: m,
    level: lv,
    isLead: s.party[0]?.id === m.id,
    partySize: s.party.length,
    box: s.box ?? [],
    bag: ITEMS.filter(i => i.kind !== 'ball' && (s.bag?.[i.id] ?? 0) > 0).map(i => [
      i.id,
      i.name,
      s.bag?.[i.id] ?? 0,
      into(i.id),
    ]),
    evolvesNow: namesOf(due),
    canEvolve: Boolean(m.next?.some(st => st.way.kind !== 'shed')),
    isStopped: m.heldItem === 'everstone',
    evolves,
    summary: [
      `Lv ${lv} ${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)} ${xpToNext(m.xp)}`,
      `Together ${formatSpan(m.togetherMs ?? 0)} · friendship ${friendship(m.togetherMs ?? 0)}%`,
      `Holds ${m.heldItem ? withArticle(itemName(m.heldItem)) : 'nothing'}`,
      evolves,
      // The species by name too, as the games' summary does: the title shows a nickname.
      [
        dex >= 0 ? `#${dex + 1}` : '',
        `${m.isShiny ? 'Shiny ' : ''}${displayName(m.species, m.form)}`,
        types.map(titleCase).join('/'),
      ]
        .filter(Boolean)
        .join(' · '),
    ],
  }
}

// A key, click or typing in the menu: its next screen, and what to run.
async function menuActOn($                 , a         ) {
  // The wait first: the menu is read after it, so an act that came meanwhile has moved it already.
  const now = await readClock($)
  if (!menu && menuPassed && typeof a === 'object' && 'typed' in a) {
    const more = a.typed.slice(menuPassed)
    menuPassed = Math.max(menuPassed, a.typed.length)
    return more ? toPrompt($, more) : undefined
  }
  const m = menu && menuOf(menu)
  if (!menu || !m || !band) return
  const id = menu.id
  const next = menuAct(menu, a, menuData(m), now)
  if (next.menu) {
    menu = next.menu
    $.ui.invalidate('ui.render')
  } else closeMenu($)
  // As in the Mart: Claude Code gives the keys back to the prompt once the client holding them is gone.
  if (next.run?.kind === 'prompt') {
    menuPassed = next.run.text.length
    return toPrompt($, next.run.text)
  }
  // In the background: an evolution can take a while, and the menu's input goes on meanwhile.
  if (next.run) background($, runMenu($, next.run, id))
}

// A menu choice: the same handler its /pokemon command runs, on that member by id, its answer as a toast.
async function runMenu($                 , run         , id        )                {
  const q = memberQuery({ id })
  const m = view().party.find(p => p.id === id)
  if (run.kind === 'pet') {
    // Only a show: nothing is written.
    if (!m) return $.ui.toast('That Pokémon is no longer there.')
    const i = fitted?.keys.indexOf(id) ?? -1
    if (i >= 0) status = pet(status, i)
    return wake()
  }
  const answer =
    run.kind === 'swap'
      ? swapMember($, id, run.boxId)
      : run.kind === 'nickname'
        ? setNickname($, id, run.name)
        : run.kind === 'take'
          ? takeItem($, q, run.item)
          : pokemon(
              $,
              run.kind === 'lead'
                ? q
                : run.kind === 'give'
                  ? `give ${run.item} ${q}`
                  : run.kind === 'evolve'
                    ? `evolve ${q} ${run.into}`
                    : `${run.kind} ${q}`,
            )
  const text = await patiently(
    $,
    answer.catch((err         ) => `Couldn't do that: ${err instanceof Error ? err.message : String(err)}`),
  )
  // A saved name closes the field; a refused one leaves it open with its text to fix, as does one typed on meanwhile.
  const isNamed =
    run.kind === 'nickname' && view().party.find(p => p.id === id)?.nickname === (readNickname(run.name) || undefined)
  if (isNamed && menu?.id === id && menu.screen === 'name' && menu.typed === run.name) closeMenu($)
  // An evolution's screen or animation has told it already, as for a command answering late.
  if (!shownAnswers.delete(text)) $.ui.toast(text)
}

// What covers the whole band `b`, if anything: the Mart, a voyage, a dialog or an evolution's screen (one picture, its
// text real characters, nothing to click).
function coverOf({ Client, Raster }     , b                                                  ) {
  const { rows, total } = b
  if (mart.isOpen) {
    return h(Client, { key: 'mart', module: './mart.tsx', width: total, height: rows, props: martProps() })
  }
  if (voyage) {
    return h(Raster, { key: 'scene', columns: total, rows, lines: voyageLines(voyage, b) })
  }
  if (dialog) {
    const props = dialogProps(dialog, total, rows)
    return h(Client, { key: 'dialog', module: './dialog.tsx', width: total, height: rows, props })
  }
  if (screen) {
    return h(Raster, { key: 'scene', columns: total, rows, lines: screenLines(screen, total, rows) })
  }
  return null
}

const hasCover = () => Boolean(mart.isOpen || voyage || dialog || screen)
// Whether that screen has something to show.
export const hasScreen = () => hasCover() || Boolean(menu)

// The screen beside the strip: what would cover or overlay a band, or null. The menu's panel stands on empty cells.
function screenTree($                 , e     ) {
  const total = Math.min(512, e.props.bodyColumns)
  const wanted = mart.isOpen
    ? STARTER_ROWS
    : voyage
      ? FERRY_ROWS
      : dialog?.kind === 'starter'
        ? STARTER_SCENE_ROWS
        : STARTER_ROWS
  const elements = $.ui.resolve(e)
  const cover = coverOf(elements, { columns: total, total, rows: Math.min(e.props.maxRows, wanted) })
  const member = menu && menuOf(menu)
  if (cover || !menu || !member) return cover
  const data = menuData(member)
  const rows = Math.min(e.props.maxRows, menuHeight(menu, data, total))
  const empty = Array.from({ length: rows }, ()            => [[' '.repeat(total), '', '']])
  const panel = menuView(menu, data, empty)
  if (!panel) {
    closeMenu($)
    return null
  }
  return h(elements.Client, { key: 'menu', module: './dialog.tsx', width: total, height: rows, props: panel })
}

// What the windows ask for (Act in desk.ts), one thing at a time: a second press while the first is being saved does
// nothing.
let doing             = null
// Who was asked to evolve there, until it is drawn: on a slow net long after the answer.
const askedFilms = new Set        ()
/** @param id the save holds it once `act` is made. */
async function doAct($                 , act     , id = newId())                  {
  if (act.do === 'ball') return useBall($, act.id)
  if (doing) return { text: 'One moment: the last change is still being saved.', isDone: false }
  doing = act
  try {
    feel('activity')
    await ready
    await settled($)
    // Taken before the first try, which itself counts what was earned just after it was judged.
    const standing = () => JSON.stringify([save, cash, extra])
    const was = standing()
    let answer = await changeAct($, act, id)
    // A change made is compared with what stands, but a refusal goes by the last look, which may be seconds old.
    if (!answer.isDone && !answer.isUnsure) {
      const isRead = await $.store
        .get('save', true)
        .then(() => sync($))
        .then(
          () => true,
          () => false,
        )
      if (isRead && standing() !== was) answer = await changeAct($, act, id)
    }
    return { ...answer, text: outsideBox(answer.text) }
  } catch (err) {
    // Of what comes before a write: `lost` is told of the rest.
    return lost($, err, () => null)
  } finally {
    // A new start may have let go of this one.
    if (doing === act) doing = null
  }
}

/**
 * What to say of a change whose write failed.
 * @param landed the answer if the save, read anew, shows that it is there.
 */
async function lost($                 , err         , landed                     )                  {
  if (!isUnsure(err))
    return { text: `Nothing was changed: ${err instanceof Error ? err.message : String(err)}`, isDone: false }
  const isRead = await sync($).then(
    () => true,
    () => false,
  )
  return (isRead && landed()) || { text: UNSURE, isDone: false, isUnsure: true }
}

const withAct = (s      , id        )       => ({ ...s, acts: [id, ...(s.acts ?? [])] })
// Asked about by `settleAct`: one whose turn comes only then is not made any more.
const givenUp = new Set        ()
/**
 * What became of the change `id`, whose answer never came: made, or never to be. Fails while the save can't be read or
 * written.
 */
async function settleAct($                 , id        )                   {
  await ready
  givenUp.add(id)
  let isMade = false
  await mutate($, s => {
    isMade = Boolean(s.acts?.includes(id))
    // Something is written all the same: a write still on its way finds another save than it goes by, and is refused.
    return isMade ? s : withAct(s, newId())
  })
  return isMade
}

async function changeAct($                 , act                              , id        )                  {
  await readClock($)
  const change = changeOf(act, {
    standingOf: (s, ledgers) => ({
      save: withTogether(withExtra(s, extraXp(ledgers, s.folded, s.foldedXp)), times, works),
      cash: extraMoney(ledgers, s.folded, s.foldedMoney),
      ...whereAndWhen(),
    }),
    now: clockMs ?? Date.now(),
  })
  // The game's own dialog asks the same: answered here, it goes.
  const isAnswer =
    act.do === 'partner'
      ? dialog?.kind === 'starter' && dialog.region === act.region
      : (act.do === 'keep' || act.do === 'fresh') && dialog?.kind === 'fresh' && !dialog.isRestart
  const asked = isAnswer ? dialog : null
  if (act.do === 'evolve') askedFilms.add(act.id)
  let from = currentRegion()
  let made       = { save, text: '', isError: true }
  const applied = await applyChoice($, asked, (s, ledgers) => {
    if (s.acts?.includes(id)) return { ...made, save: s }
    from = regionById(s.journey.current)
    made = givenUp.has(id)
      ? { save: s, text: 'It came too late, and was not done.', isError: true }
      : change(s, ledgers)
    if (!made.isError) made.save = withAct(made.save, id)
    return made
  })
  const answer         = { text: made.text, isDone: !made.isError, ...(made.undo ? { undo: made.undo } : {}) }
  if ('failure' in applied) {
    const told = await lost($, applied.err, () => (save.acts?.includes(id) ? answer : null))
    if (!told.isDone) return told
  }
  if (!answer.isDone) {
    if (asked && act.do === 'partner' && save.journey.starters[act.region] === 'due') dialog ??= asked
    $.ui.invalidate('ui.render')
    return answer
  }
  if (act.do === 'sail') answer.text = setSail($, from, regionById(act.to))
  if (act.do === 'buy') answer.text = chooseBought($, act.id, act.qty, answer.text)
  if (act.do === 'keep' || act.do === 'fresh') openDueDialog($)
  if (asked) startScreen($)
  const drawn = refreshParty($)
  background(
    $,
    drawn.then(() => learnEvolutions($)),
  )
  // Told once it has been seen to: what it becomes is downloaded, if that is soon, and its screen plays.
  if (act.do === 'evolve' && canScreen()) {
    await drawn
    await screenDone($, act.id)
  }
  return answer
}

// While one of Herdr's windows is open it asks what the game's own screens would: those wait until it closes, and a wild
// Pokémon until a moment after.
let deskSince                = null
const AFTER_DESK_MS = 5000
// One that is there already stands still so long: people make room for it. Then it walks on, or the strip never rests.
const WILD_WAITS_MS = 5 * 60_000
let isAskHeld = false
function openDesk($                 , isOpen         ) {
  const now = clockMs ?? Date.now()
  // It covers what was playing.
  const isCovered = isOpen && deskSince === null && isScreenPlaying()
  deskSince = isOpen ? (deskSince ?? now) : null
  if (isOpen) {
    row = null
    skipPlays($)
  }
  if (isCovered) background($, endScreen($))
  if (isOpen) return
  // The person was here all the time: a party that dozed off meanwhile would have no visitor.
  feel('activity')
  if (wildAt !== null) wildAt = Math.max(wildAt, now + AFTER_DESK_MS)
  // A crossing asks when it ends.
  if (isAskHeld && !voyage) openDueDialog($)
  isAskHeld = false
  startScreen($)
}

// ── The kinds of balls ──

/** What the odds of a throw go by now. */
const momentNow = ()         => ({
  phase: phaseNow(),
  wild: wild && {
    name: wild.mon.name,
    types: typesOf(wild.pick.species, wild.pick.form),
    rate: rateNow(),
    broke: wild.broke ?? 0,
  },
})
const isTaken = (s      , it       ) => Boolean(s.acts?.includes(it.id))
// `s` without the ball of `it`. With none there another computer threw the last one too, and nobody owes it.
function takeBall(s      , it       )       {
  const owed = opened.filter(o => o.id !== it.id && o.ball === it.ball && !isTaken(s, o)).length
  it.left = (s.bag?.[it.ball] ?? 0) - owed - 1
  return takeFromBag(s, it.ball)
}
// `s` with the Bag as it is shown: a ball that opened is gone at once, however long its write takes, and one still shut
// is there, or the count would tell of the catch before the ball does. At rest or with the strip hidden no ball is seen.
function asShown(s      )       {
  const isEarly = canScreen() && catching && (catching.left ?? -1) >= 0 && isTaken(s, catching)
  const now = opened.reduce((all, it) => (isTaken(s, it) ? all : takeFromBag(all, it.ball)), s)
  return isEarly ? { ...now, bag: { ...now.bag, [catching .ball]: (now.bag?.[catching .ball] ?? 0) + 1 } } : now
}
const ballsHere = (choice = chosen) => ballsNow(asShown(save).bag ?? {}, choice, momentNow())
// What to say once there is none of that kind any more.
function noneLeft({ ball, left = -1 }       )         {
  if (ball === FREE_BALL || asShown(save).bag?.[ball]) return ''
  const last = left ? `Your other computer used the last ${itemName(ball)}.` : `Last ${itemName(ball)} used.`
  return ` ${last}${ballsHere().next === FREE_BALL ? ' Poké Ball is next.' : ''}`
}
/** What the strip's sign of the balls shows; null while it has none: nobody is out, or none was bought. */
export function ballSign()               {
  if (!wild || isAllDown()) return null
  wild.hasSign ||= ballsHere().rows.some(ball => ball.count)
  return wild.hasSign ? ballsHere() : null
}

// No change of the save: it is in use at once, and kept when its turn comes.
function useBall($                 , id        )         {
  const ball = ballsHere(id)
  const { name = 'such ball' } = ball.rows.find(b => b.id === id) ?? {}
  if (ball.inUse !== id) return { text: `You have no ${name}.`, isDone: false }
  chosen = id
  background(
    $,
    queued(() => $.store.get('ball').then(() => $.store.set('ball', chosen))),
  )
  $.ui.invalidate('ui.render')
  return { text: `${name} ${wild && ball.next === id ? 'flies next' : 'is in use'}.`, isDone: true }
}

// What the windows show is made from this. The hour and the place as they are, whatever /pokemon-play shows.
const whereAndWhen = ()                                  => ({
  now: { landscape: landscapeAt(localHour()), phase: phaseAt(((localHour() % 24) + 24) % 24) },
  isFullMoon: isFullMoonAt(clockMs ?? Date.now()),
})
let looked                                       = null
/** What the windows read, null until the save is there; the same object while nothing it shows is different. */
export function look()              {
  if (!isSaveLoaded) return null
  // One that evolves is shown as it was until its screen has played, which it doesn't while the strip is hidden.
  if (looked && (doing?.do === 'evolve' || (band && screen && !screen.isPreview))) return looked.desk
  const at = whereAndWhen()
  const balls = [chosen, wild, wild?.broke, rateNow(), phaseNow(), opened, catching, canScreen()]
  const of = [save, extra, cash, times, works, at.now.landscape, at.now.phase, at.isFullMoon, ...balls]
  if (!looked || of.some((it, i) => it !== looked .of[i]))
    looked = { of, desk: deskOf({ save: asShown(view()), cash, ...at, ball: chosen, moment: momentNow() }) }
  return looked.desk
}

// The game as it stands, for a test to follow: nothing here changes it.
export const glance = () => ({
  party: view().party.map(m => ({
    id: m.id,
    species: m.species,
    name: nameOf(m),
    level: level(m.xp),
    x: status.actors[fitted?.keys.indexOf(m.id) ?? -1]?.x,
  })),
  walkers: fitted?.lefts.length,
  mood: status.mood?.kind ?? null,
  // Which evolution is on screen.
  film: isScreenPlaying() ? `${screen .key} ${screen .to.name}` : undefined,
  // At which tick the crossing under way began.
  sailedAt: voyage?.startTick,
  isWorking: status.isWorking,
  isBlocked: Boolean(status.isBlocked),
  isCamping: Boolean(status.camp),
  isAsleep: isAsleep(status),
  isCompacting: status.isCompacting,
  clones: status.agents,
  shows: (['strength', 'flight', 'boxes', 'stash', 'warp', 'sparkle']         ).filter(k => status[k]),
  isOff: Boolean(save.isOff),
  size: save.size,
  balance: balanceOf(save, cash),
  region: save.journey.current,
  sky: [phaseNow(), landscapeNow(), weatherNow(), moonNow()],
  wild: wild && { name: wild.mon.name, level: wild.level, x: status.wild?.x, isOut: isWildAimable() },
  fight: status.fight ?? null,
  plays: steps[0]?.play.kind ?? null,
  stays: status.wild?.stays ?? 0,
  ball: pitch?.phase ?? null,
  thrown: pitch?.ball ?? null,
  menu: menu?.id ?? null,
  isDrawn: band !== null,
  // A click on the strip asks for the first partner.
  isDue: !save.party.length && !hasCover() && !isVisited() && Boolean(dueStarter(save.journey)),
  ticks: tickNo,
})

async function tick($                 ) {
  const now = await readClock($)
  // After the wait: the strip may be hidden in it.
  if (!band || !fitted || save.isOff) return
  tickNo++
  if (turnSince !== null && Math.abs(now - turnSince) >= LONG_TURN_MS) {
    turnSince = null
    feel('camp-start')
  }
  // Further off than it can be: the clock was set back.
  if (wildAt === null || wildAt - now > WILD_EVERY[1]) wildAt = now + WILD_EVERY[0]
  // A menu left alone closes by itself, so it can't keep the band awake (and dear) for good.
  if (menu && Math.abs(now - menu.at) > MENU_IDLE_MS) closeMenu($)
  // A visitor due while a screen plays, a menu or window is open or an agent waits comes once that is over: left alone, a
  // question would bring them all night.
  if (
    now >= wildAt &&
    !status.wild &&
    !status.isBlocked &&
    !isAsleep(status) &&
    !screen &&
    !voyage &&
    !dialog &&
    !menu &&
    deskSince === null &&
    save.party.length
  ) {
    wildAt = now + between(...WILD_EVERY)
    background($, spawnWild($, '', true))
  }
  const isWaiting =
    deskSince !== null && Math.abs(now - deskSince) < WILD_WAITS_MS && isWildAimable() && !status.wild .hop
  const visitor = status.wild
  status = step(
    status,
    band.columns,
    fitted.lefts.map(l => l.width),
    wild?.left.width ?? 0,
    Math.random,
    band.total,
  )
  if (isWaiting) status = { ...status, wild: visitor }
  status = stir(status, weatherNow(), actorsNow(), isAsleep(status))
  if (pitch) {
    const was = pitch
    const { pitch: next, event } = stepThrow(was)
    pitch = next
    if (event) afterThrow($, event, pitch ?? was)
    else if (pitch?.phase === 'wobble' && pitch.isCaught && !catching) startCatch($)
  }
  stepPlays($)
  if (!status.wild) wild = null
  followUp($)
  if (screen && (!isScreenPlaying() || !save.party.some(m => m.id === screen .key))) {
    await endScreen($)
    if (!band) return
  }
  if (voyage && voyageMs(voyage) >= (voyage.isShort ? SAILED_MS : FERRY_MS)) endVoyage($)
  startScreen($)
  if (isVisited() !== isButtonHidden) {
    isButtonHidden = !isButtonHidden
    $.ui.invalidate('ui.render')
  }
  // The places draw the frame themselves. A Pokémon that stops for a moment changes no rate, or the rain would stutter;
  // one that skips does, for as long as it skips.
  const isPlaying = voyage || pitch || screen || menu || !isCalm(status)
  const every = pitch || steps.length ? 1 : isPlaying ? AIM_EVERY : isAsleep(status) ? CALM_EVERY : STROLL_EVERY
  if (isStirred || tickNo % every === 0) $.ui.invalidate('ui.render')
  isStirred = false
}

// Plays one animation on demand, for trying them out.
async function play($                 , args        )                  {
  if (!band || save.isOff) return `A preview needs the Pokémon strip, and ${notShowing()}`
  const name = args.normalize('NFKC').trim().toLowerCase()
  const later = (ms        , fn            ) => $.clock.after(ms, fn)
  feel('activity')
  const words = name.split(/\s+/)
  const phase = PHASES.find(p => words.includes(p))
  const landscape = LANDSCAPES.find(l => words.includes(l))
  const weather = WEATHERS.find(w => words.includes(w))
  // `full moon`, `new moon lake`, or `moon` for tonight's: the night sky under that moon.
  if (words.includes('moon') && words[0] !== 'wild') {
    const said = words.find(w => Object.hasOwn(MOON_WORDS, w))
    const moon = said ? (MOON_WORDS[said] ?? FULL_MOON) : moonPhaseAt(await $.clock.now())
    shown = { phase: 'night', landscape, weather, moon, until: tickNo + ticks(15_000) }
    return `Showing ${said ? 'a' : "tonight's"} ${MOON_PHASES[moon]}${landscape ? ` over the ${landscape}` : ''} for 15 seconds.`
  }
  // After `wild` every word belongs to the name: `wild lycanroc dusk` is a Pokémon, not a scene.
  if ((phase || landscape || weather) && words[0] !== 'wild') {
    shown = { phase, landscape, weather, until: tickNo + ticks(15_000) }
    // A Water type previewing the rain (an Ice type the snow) hops for it at once.
    if (weather) status = stir(status, weather, actorsNow(), isAsleep(status), () => 0)
    return `Showing ${[phase, weather, landscape].filter(Boolean).join(' ')} for 15 seconds.`
  }
  const asAgent = () => (status = { ...status, ...agentMood })
  if (name === 'hop') {
    feel('turn-answer')
    asAgent()
  } else if (name === 'cheer') feel('cheer')
  else if (name === 'faint') feel('tool-error')
  else if (['push', 'boxes', 'confused', 'stash', 'rebase', 'sparkle', 'eyes'].includes(name)) feel(name             )
  else if (name === 'camp') {
    if (!status.camp) later(8000, () => feel('camp-end'))
    feel('camp-start')
  } else if (name === 'boulder') {
    if (!status.strength) later(5000, () => feel('boulder-end'))
    feel('boulder-start')
  } else if (name === 'sleep') status = { ...status, idleTicks: Number.MAX_SAFE_INTEGER }
  else if (name === 'squash') {
    if (!status.isCompacting) later(2500, () => feel('compact-end'))
    feel('compact-start')
  } else if (name === 'work') {
    feel('turn-start')
    later(6000, () => {
      feel('turn-end')
      asAgent()
    })
  } else if (name === 'clones') {
    demoAgents = 2
    countAgents()
    later(6000, () => {
      demoAgents = 0
      countAgents()
    })
  } else if (words[0] === 'evolve') {
    const style = words[1]
    if (words.length > 2 || (style && !isEvolutionStyle(style))) return unknownStyle(style ?? '')
    const lead = save.party[0]
    const asked = style && isEvolutionStyle(style) ? style : undefined
    const name = lead ? `${displayName(lead.species, lead.form)}'s` : 'the'
    return answerSoon(
      $,
      evolveMember($, lead?.id ?? '', true, undefined, asked),
      wording.previewOwn(name, asked || canScreen() ? ` in the ${asked ?? styleOf(save)} style` : '', whenShown()),
    )
  } else if (words[0] === 'wild') {
    // One visitor at a time: a second call doesn't bring (or claim) another.
    if (wild && status.wild) return wording.stillHere(wild.mon.name)
    const said = await spawnWild($, words.slice(1).join(' '))
    if (said) return said
    return wild ? wording.wanders(wild.mon.name) : 'No wild Pokémon showed up.'
  } else
    return `Try one of: ${[...ANIMATION_ABOUT.map(([word]) => word), '/pokemon-play evolve', 'wild', ...PHASES, ...LANDSCAPES, ...WEATHERS, 'moon', 'full moon'].join(', ')}.`
  return `Playing ${name}.`
}

// `/pokemon box [name] [page]`: a page of the PC box, or of the ones a name picks out of it. A last number is first
// read as part of the name (`zygarde 10`, `porygon 2`: Porygon2) when that names some there, else as the page.
async function showBox($                 , args        )                  {
  await sync($)
  const s = view()
  if (!s.box?.length) return formatBox(s)
  const tokens = args.trim().split(/\s+/).filter(Boolean)
  const last = tokens[tokens.length - 1] ?? ''
  const isNumber = /\d/.test(last) && /^[-+]?[\d.,]+$/.test(last)
  const name = (isNumber ? tokens.slice(0, -1) : tokens).join(' ')
  const whole = isNumber && name ? inBox(s, tokens.join(' '), 'box ', levelNow) : null
  const picked = name ? inBox(s, name, 'box ', levelNow) : null
  // The number of a level (`eevee lv 30`) is never a page.
  const isLevel = readLevel(tokens.join(' ')).level !== undefined && readLevel(name).level === undefined
  const [found, typed] = whole && (isLevel || !('error' in whole)) ? [whole, ''] : [picked, isNumber ? last : '']
  if (found && 'error' in found) return found.error
  const pages = boxPages(found ? found.at.length : s.box.length)
  const page = typed ? (/^\d+$/.test(typed) ? Number(typed) : 0) : 1
  if (page < 1 || page > pages)
    return `There's no page ${typed}: ${pages === 1 ? 'it all fits on one' : `pages go from 1 to ${pages}`}.`
  return formatBox(s, page, found ?? undefined, replyColumns)
}

// How long a naming command waits for a species list still downloading.
const SPECIES_WAIT_MS = 2000

// `/pokedex <name>`: one species' entry. Null when the words name no species (`shiny` alone): the whole Pokédex then.
function dexEntryOf(args        )                {
  const list = species ?? []
  const pick = readDexQuery(list, args.normalize('NFKC'))
  if (typeof pick === 'string' || !pick) return pick
  return formatDexEntry({ pick, list, save: view(), levelOf: levelNow }, replyColumns)
}

// The `/pokemon` words that take no Pokémon's name.
const UNNAMED = new Set([
  'party',
  'box',
  'size',
  'evolution',
  'bag',
  'mart',
  'buy',
  'off',
  'on',
  'help',
  'travel',
  'restart',
  'choose',
  'keep',
  'fresh',
])
const HELP_WORDS = new Set(['help', '--help', '-h', '?'])

async function pokemon($                 , typed        )                  {
  // Full-width letters and digits (a Japanese or Chinese keyboard: `ｅｅｖｅｅ ２`) read as the plain ones, numbers
  // included, wherever a word is read.
  const args = typed.normalize('NFKC')
  const [head = '', ...rest] = args.trim().split(/\s+/)
  const tail = rest.join(' ')
  // A name is looked up among every species and form too (`zygarde 10` is a form, not the 10th Zygarde). A list not
  // there yet is waited for a moment only: a hanging download would hold every naming command up, and without it a
  // name is read the plain way.
  if (!species && !UNNAMED.has(head.toLowerCase()))
    await Promise.race([loadSpecies($).catch(() => null), $.clock.sleep(SPECIES_WAIT_MS)])
  if (HELP_WORDS.has(head.toLowerCase())) return POKEMON_HELP
  switch (head.toLowerCase()) {
    case 'party':
      await sync($)
      return formatParty(view(), replyColumns, readyNow())
    case 'box':
      return showBox($, tail)
    case 'find':
      // Read-only: the party and the box as they stand, nothing written.
      await sync($)
      return formatFind(view(), tail, levelNow, replyColumns)
    case 'add':
      return addMember($, tail)
    case 'deposit':
      return depositMember($, tail)
    case 'nickname':
      return nicknameCommand($, tail)
    case 'random':
      return setLead($, '')
    case 'ask-release':
      return askRelease($, tail)
    case 'remove':
    case 'release':
      return releaseOne($, tail, head.toLowerCase())
    case 'size':
      return setSize($, tail.toLowerCase())
    case 'evolution':
      return setEvolutionStyle($, tail.toLowerCase())
    case 'region':
      return setRegion($, tail.toLowerCase())
    case 'everstone':
      return toggleEverstone($, tail)
    case 'evolve':
      return evolveByName($, tail)
    case 'bag':
      await sync($)
      return formatBag(save, cash, replyColumns)
    case 'give':
      return giveItem($, tail)
    case 'take':
      return takeItem($, tail)
    case 'mart':
      return openMartCommand($)
    case 'buy':
      return buyCommand($, tail)
    case 'travel':
      return travelCommand($, tail)
    case 'restart':
      return restartCommand($, tail)
    case 'choose':
      return chooseCommand($, tail)
    case 'keep':
      return keepCommand($)
    case 'fresh':
      return freshCommand($, tail)
    case 'off':
      return setOff($, true)
    case 'on':
      return setOff($, false)
    default:
      return setLead($, args)
  }
}

// The cached text at `path` and whether it is newer than `maxAgeMs`. A cache that can't be read (a network home folder
// refuses it) is treated as empty, so the download goes ahead.
async function readCache($                 , path        , maxAgeMs        ) {
  try {
    const text         = await $.fs.read(path)
    return { text, isFresh: maxAgeMs === Infinity || Date.now() - (await $.fs.stat(path)).mtimeMs < maxAgeMs }
  } catch {
    return null
  }
}

// The host's UTC offset in minutes, asked (`date`) only when the plugin's
// clock claims UTC, since that may just mean it couldn't tell. A clock that knows its offset is read afresh each
// time instead (null here): kept from start-up, a London session open across the clocks going back would run an hour
// fast all winter.
async function readTimeZone($                 )                         {
  const own = -new Date().getTimezoneOffset()
  if (own !== 0) return null
  try {
    const { stdout } = await $.process.run(['date', '+%z'], { timeoutMs: 5000 })
    const m = /^([+-])(\d\d)(\d\d)/.exec(stdout.trim())
    if (m) return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]))
  } catch {
    // No host commands at all: UTC it is.
  }
  return own
}

// Loads the save; commands can run from then on. A store that can't be read is reported, and every later save
// change reads it again.
async function load($                 ) {
  try {
    cacheDir = `${await $.env.get('XDG_CACHE_HOME')}/claude-code-pokemon`
    const fresh = `${LEDGER}${newId()}${newId()}`
    ledgerKey = (await update($, ledger, key => key ?? fresh)) ?? fresh
    await queued(async () => {
      const { raw, stored, latest } = await readSave($)
      if (latest !== stored) keepLifted($)
      await seedTogether($, raw)
      save = latest
      countLedgers(await readLedgers($))
      countTimes({ together: loadTogether(await $.store.get(TOGETHER)), work: loadWork(await $.store.get(WORK)) })
    })
    const ball          = await $.store.get('ball')
    if (typeof ball === 'string' && Object.hasOwn(BALLS, ball)) chosen = ball
    hasFought = Boolean(await $.store.get('fought'))
    isSaveLoaded = true
  } catch (err) {
    await report($, err)
  }
}

// Claude Code gives a command ten seconds, then drops its answer (and unloads a plugin that keeps overrunning). A
// command not done by this time (a stalled download another one started, a store held up) answers that it is still
// at it. When it's done, what it changed is told in a toast; a list says it's ready to be asked for again. That
// "run it again" is safe only because every multi-line reply is read-only: a command that changes the save must
// answer in time or, late, say in one line what it did, never "run it again".
const COMMAND_MS = 6000
const STILL_WORKING = "Still working on it… What comes of it is told in a notification when it's done."
// Of a click, whose menu or question has closed: nothing else shows that it is still being saved.
function patiently   ($                 , work            )             {
  const late = $.clock.after(COMMAND_MS, () => {
    // Under a window it would come only once that closes.
    if (deskSince === null) $.ui.toast(STILL_WORKING)
  })
  return work.finally(() => late.cancel())
}
async function promptly($                 , line        , work                       )                  {
  const run = work()
  const answer = await Promise.race([run, $.clock.sleep(COMMAND_MS).then(() => null)])
  if (answer !== null) {
    shownAnswers.delete(answer)
    return answer
  }
  background(
    $,
    run.then(text => {
      if (shownAnswers.delete(text) || !text) return
      $.ui.toast(text.includes('\n') ? `Pokémon: ${line} is ready. Run it again to see it.` : text)
    }),
  )
  return STILL_WORKING
}

// Commands wait for start-up, but no longer than this: a stalled download never holds them up.
const START_WAIT_MS = 5000
const settled = ($                 ) => Promise.race([startupSettled, $.clock.sleep(START_WAIT_MS)])

async function start($                 , isAgain = false) {
  tzOffsetMin = await readTimeZone($)
  if (save.party.length) await refreshParty($)
  if (isSaveLoaded && !(isAgain && isPutOff)) offerDue($)
  await learnEvolutions($)
}

// What a session does over and over.
let beats                       = []

export const register           = on => {
  on('session.start', async ($, e, next) => {
    // Started again after Herdr cut some of it off (see `recover` in src/herdr/game.ts): what was being waited for may
    // never end. An evolution saved but not shown yet is shown as another session's would be.
    saving = learning = evolutions = Promise.resolve()
    doing = null
    retrying = speciesLoading = cardSpritesLoading = null
    evolvedHere.clear()
    for (const beat of beats) beat.cancel()
    ready = load($)
    if (catching && pitch?.isSaving) background($, keepCatch($, (catching = { ...catching, isUnknown: true })))
    for (const it of opened) background($, useUp($, Object.assign(it, { isUnknown: true })))
    // Of those whose write was cut off the payment is made again; the one before no longer tells of it.
    wins = wins.map(win => (win.isPaid === undefined ? { ...win, isUnknown: true } : win))
    for (const win of wins) if (win.isPaid === undefined) background($, payWin($, win))
    startupSettled = ready
      .then(() => start($, e.isAgain))
      .catch(err => report($, err))
      .catch(() => {
        // Nowhere left to report it: the session is closing.
      })
    loopTicks($)
    const every = (ms        , work                                       ) =>
      $.clock.every(ms, () =>
        background(
          $,
          startupSettled.then(() => landed($)).then(() => work($)),
        ),
      )
    beats = [every(SYNC_MS, retry), every(TOGETHER_EVERY_MS, together)]

    return next(e)
  })

  // A command closes the menu, before it runs (so before the hooks below, which answer without passing it on).
  on('command.run', async ($, e, next) => {
    closeMenu($)
    return next(e)
  })

  on('command.run', { command: 'pokemon-play' }, async ($, e) => ({
    text: await promptly($, `/pokemon-play ${e.args}`.trim(), async () => {
      try {
        await ready
        await settled($)
        return await play($, e.args)
      } catch (err) {
        return `Couldn't reach the Pokémon: ${err instanceof Error ? err.message : String(err)}`
      }
    }),
  }))

  on('command.run', { command: 'pokedex' }, async ($, e) => ({
    text: await promptly($, `/pokedex ${e.args}`.trim(), async () => {
      replyColumns = columnsOf(e.presentation?.columns)
      try {
        await ready
        await settled($)
        await sync($)
        await loadSpecies($)
        const entry = dexEntryOf(e.args)
        if (entry) return entry
        return `${formatDex(save)}\n\n${formatParty(view(), replyColumns, readyNow())}`
      } catch (err) {
        return `Couldn't open the Pokédex: ${err instanceof Error ? err.message : String(err)}`
      }
    }),
  }))

  on('command.run', { command: 'pokemon-help' }, async () => ({ text: ALL_HELP }))

  // While a Pokémon command is typed, the typeahead previews what each word can be.
  on('prompt.autocomplete', async (_, e, next) => {
    const rows = suggest(e.text, e.cursor, e.token, e.start, { ...view(), levelOf: levelNow })
    if (!rows.length) return next(e)
    return { suggestions: [...(await next(e)).suggestions, ...rows] }
  })

  on('command.run', { command: 'pokemon' }, async ($, e) => {
    feel('activity')
    replyColumns = columnsOf(e.presentation?.columns)
    return {
      text: await promptly($, `/pokemon ${e.args.replace(/^ask-/, '')}`.trim(), async () => {
        try {
          await ready
          await settled($)
          return await pokemon($, e.args)
        } catch (err) {
          return `Couldn't reach the Pokémon: ${err instanceof Error ? err.message : String(err)}`
        }
      }),
    }
  })

  on('desk.do', async ($, e) => doAct($, e.act, e.id))
  on('desk.settle', async ($, e) => settleAct($, e.id))
  // Read anew, for a test; fails when it can't be.
  on('desk.look', async $ => {
    await ready
    await $.store.get('save', true)
    await sync($)
    return look()
  })
  on('desk.open', async ($, e) => openDesk($, e.isOpen === true))

  // Herdr's agents (src/herdr/feed.ts). A turn's pay and its hop come apart there: every agent earns, and only the one
  // looked at moves the party.
  on('agent.earn', async ($, e) => background($, earn($, e.xp, Number(Boolean(e.isWork)))))
  // Settles once it is there, or was before.
  on('agent.pay', async ($, e) => earn($, e.xp, e.work, e))
  on('agent.feel', async (_$, e) => {
    if (e.isQuiet && e.happening === 'compact-end') status = { ...status, isCompacting: false }
    else feel(e.happening)
  })
  on('agent.clones', async (_$, e) => {
    agents.clear()
    for (let n = 0; n < e.count; n++) agents.add(`herdr-${n}`)
    countAgents()
  })
  on('agent.mood', async (_$, e) => {
    // The camp is the turn's that is looked at: one past 10 minutes has it at once.
    turnSince = e.since ?? null
    feel('camp-end')
    feel(e.mood === 'wake' ? 'turn-end' : e.mood)
    agentMood = { isWorking: status.isWorking, isBlocked: status.isBlocked }
  })

  on('ui.message', async ($, e, next) => {
    const element = String(e.element)
    const click = readClick(e.data)
    if (element === 'aim' && click) await clickBand($, click)
    if (element === 'ball') {
      const { id } = e.data                    
      const { text } = useBall($, String(id))
      // The sign on the strip says which flies next.
      if (ballSign()?.next !== id) $.ui.toast(text)
      return {}
    }
    if (element === 'fight') {
      await pressFight($, e.data              )
      return {}
    }
    // Beside the menu's panel.
    if (element === 'edge' && click) closeMenu($)
    if (element === 'menu') {
      const data = e.data                                                              
      const typed = typeof data?.typed === 'string' ? data.typed : undefined
      // A key's act carries the text typed on its screen before it, in case the letter's own post was replaced: that
      // text goes first, so a letter closes the menu or finishes the name before the key acts.
      const isNew = menu?.screen === data?.field && menu?.typed !== typed
      if (typed !== undefined && (data?.act === undefined || isNew)) await menuActOn($, { typed })
      if (isMenuAct(data?.act)) await menuActOn($, data.act)
      return {}
    }
    // Herdr's window with an evolution was closed: it is over, whatever was still to be seen of it.
    if (element === 'scene') {
      if (isScreenPlaying()) await endScreen($)
      return {}
    }
    // A click on a button drawn before a visitor came opens nothing.
    const tab = openedTab(e.element, e.data)
    if (tab !== null && !martRefusal()) openMart($, tab)
    if (e.element === 'dialog') {
      const data = e.data                                             
      if (typeof data?.typed === 'string') await typedInDialog($, data.typed)
      else if (isDialogAct(data?.act)) await dialogActOn($, data.act)
      return {}
    }
    const typed = e.element === 'mart' ? (e.data                              )?.typed : undefined
    // Typing that went on after the first key closed the Mart still goes to the prompt.
    if (typeof typed === 'string') {
      await typedInMart($, typed)
      return {}
    }
    const posted = e.element === 'mart' && mart.isOpen ? (e.data                            )?.act : undefined
    if (isAct(posted)) {
      const answer = await martAct($, posted)
      if (answer) return answer
    }
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e) => {
    const mons = await read($, party)
    await readClock($)
    if (e.place === 'screen' || !placed)
      placed = { total: Math.min(512, e.props.bodyColumns), rows: Math.min(e.props.maxRows, STARTER_ROWS) }
    if (e.place === 'screen') {
      lastRenderedMaxRows = e.props.maxRows
      lastRenderedColumns = placed.total
      return band && !save.isOff ? screenTree($, e) : null
    }
    // Off, maybe from another session: the Mart doesn't come back with the party, nor an evolution's screen.
    if (save.isOff) {
      band = null
      skipPlays($)
      row = null
      mart = { ...mart, isOpen: false }
      dropScreens($)
      return null
    }
    if (!e.props.bodyColumns) {
      // The strip is out of sight: nothing moves until it is back, and a menu left open would then take the keys.
      band = null
      closeRow($)
      skipPlays($)
      return null
    }
    const { Box, Client, Raster } = $.ui.resolve(e)
    const total = e.props.bodyColumns
    const headroom = Math.ceil(HEADROOM / 2)
    // The strip's height is its size's own, so its sprites are what fits in `maxRows` at the normal size, or half that.
    const tallest = e.props.maxRows - headroom
    const budget = save.size === 'small' ? Math.ceil(tallest / 2) : tallest
    const keys = mons.map(m => m.key)
    const looks = looksOf(mons)
    const isNew = !fitted || fitted.budget !== budget || looks !== fitted.looks
    const lefts = isNew ? mons.map(m => fit(m, budget)) : fitted .lefts
    const widths = lefts.map(l => l.width)
    // The party kept out of the button's corner, but on a strip too narrow for both.
    const beside = total - STRIP_BUTTON_COLUMNS
    const columns = beside > STRIP_BUTTON_COLUMNS && hasRoom(widths, beside) ? beside : total
    if (isNew) {
      status = {
        ...status,
        actors: carryActors(fitted?.keys ?? [], keys, status.actors, (i, others) =>
          newPlace(i, others, widths, columns),
        ),
      }
      // What plays is of places: with others there now it is over. One more behind them changes none.
      if (fitted?.keys.some((key, i) => key !== keys[i])) skipPlays($)
      fitted = { budget, keys, looks, lefts }
      if (row && !keys.includes(row.id)) row = null
      showFight()
      if (wild) wild = { ...wild, left: fitWild(wild.mon) }
    }
    const member = menu && menuOf(menu)
    if (member) menuName = callOf(member)
    // Gone from the party (another window released or boxed it, and this one has caught up): it closes, saying so.
    if (menu && !member) {
      closeMenu($)
      $.ui.toast(wording.leftMenu(menuName))
    }
    const rows = budget + headroom
    if (!band || band.columns !== columns || band.lefts !== lefts)
      status = {
        ...status,
        actors: setApart(status.actors, widths, columns),
        // The fire in the new middle, or its old seats would bring them over each other again.
        ...(status.camp && { camp: { t: status.camp.t } }),
      }
    status = keepWildIn(status, total, wild?.left.width ?? 0)
    // A ball on the ground goes with it, or it would lie below a smaller strip, or in the air of a larger one.
    if (pitch && wild && status.wild) pitch = { ...pitch, rest: restOf(status.wild, wild.left, total, rows * 2) }
    band = { columns, rows, total, lefts }
    isButtonHidden = isVisited()
    const wallet = walletProps()
    const region = regionProps(total)
    const pills = [
      { key: 'region', props: region },
      { key: 'shop', props: wallet },
    ].map(({ key, props }) => {
      const { columns, rows } = shopSize(props)
      return h(Client, { key, module: './shop.tsx', width: columns, height: rows, props })
    })
    const scene = layersOf(status, lefts, columns, rows, lookNow(), total)
    return h(Box, null, h(Raster, { key: 'scene', columns: total, rows, scene }), !isButtonHidden && pills)
  })
}
