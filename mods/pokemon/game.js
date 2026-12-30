import { createClients, createEngine } from './engine/claude-code.js'
                                                                                                            
import { outsideBox } from './game/commands.js'
                                                            
                                                          
                                                  
import Dialog from './game/dialog.js'
                                                      
import Mart, { martRows } from './game/mart.js'
import {
  ballSign,
  fightSigns,
  glance,
  hasScreen,
  isBatched,
  isLively,
  look as deskNow,
  register,
  welcome,
  asksClick,
} from './game/register.js'
import { LEDGER, loadLedger, newId, UNSURE } from './game/save.js'
import Pill from './game/shop.js'
                                           
                                             
import { typedBy } from './game/typing.js'
import { createEvents } from './events.js'
import { createFeed, gitIn } from './feed.js'
import { piecesOf } from './grid.js'
import { createHost, fileKeeper, importSave, messageOf, sleep } from './host.js'
                                                 
import { createOwed, marked, owing } from './owed.js'
import { Away, createCore, findHome, noticeOf, UNREACHED } from './shared.js'
                                                
import { isSameScene, prepare } from './strip.js'
import { createUpdates } from './update.js'

                                      
                   
                                                                                                                          
     
                    
                   
                                                      
                   
                                                                                       
                        
                    
     
                                           
                                                       
     
                   
                     
                   
                        
                                
               
                      
                 
     
// The menu's panel among its empty cells, its ends left out.
                                                             
// Why the game hasn't started or waits, and whether "Start new" waits for a second yes. `isAway`: for a shared party.
                                                                                               

// The game's own tick is 50 ms. A wait this close to its end is over, or a tick's work would cost it a whole beat.
export const BEAT_MS = 50
export const EARLY_MS = 15
// How often it looks what the agents do.
const AGENTS_MS = 1000
const logged = (err         ) => console.error(`Pokémon: ${messageOf(err)}`)

let host                                           
let io    
let engine                    
let trouble                 = null
let core      
let home                  
// Why the shared party can't be used, while it can't: the game rests, nothing is written to it, and what the agents earn
// is owed.
let away              = null
let startedAt = 0
// How often it is asked for again. One of these that never ends holds up the next for a while only.
const AWAY_MS = 10_000
const STUCK_MS = 60_000
let askedAt = -Infinity
let askingSince = -Infinity
// A read that failed is made again after this long, before the game rests.
const DOUBT_MS = 1000
let isDoubted = false
const PLACES = ['strip', 'screen']         
// How often a redraw was asked for; up to which of them each place is drawn, and when it is drawn again though the last
// drawing never ended.
let asked = 0
const drawings = { strip: { answered: 0, at: 0 }, screen: { answered: 0, at: 0 } }
const redraw = () => void asked++
const REDRAW_MS = 1000
// Counts what a view of each place would show anew.
const changes = { strip: 0, screen: 0 }

// Every copy of the mod shares this game, and it outlives each of them. Herdr drops a closed copy's timers and never
// settles the calls it was waiting for, so the waits are the game's own, looked at by whichever copy is there, and a
// call cut off is made again by the next one.
const waits = new Set                                 ()
const calls = new Set            ()
let cutAt                = null
let lookedAt = -Infinity
// By then the closed copy has made its last call, and most of the others' have settled. One that is only slow is made
// twice, which does no harm: the game only reads, downloads and asks for the time, and a write lands once.
const SETTLE_MS = 1000

// The time. When the Mac's clock was set back, everything due comes back with it, or the game would stand still until
// the clock has caught up.
let toldAt = -Infinity
function tellTime(now        ) {
  const back = Math.max(0, toldAt - now)
  toldAt = now
  for (const wait of waits) wait.due -= back
  lookedAt -= back
  recoveredAt -= back
  for (const place of PLACES) drawings[place].at -= back
  if (cutAt !== null) cutAt -= back
  return now
}

// Herdr ends what a timer, a click or an answer sets off, with all the promises settled in it, once it has gone on for
// 500 ms: with no error to catch, and what waited for it waits for ever.
const CUT_MS = 500
// Between two new starts, or a Mac too slow for one would do nothing else.
const RECOVER_MS = 10_000
let enteredAt = Infinity
let recoveredAt = -Infinity
let isCut = false
// While one goes on nothing else runs, so the next comes late. It does after the Mac has slept, too, and then the start
// is for nothing, but does no harm.
function enter() {
  isCut ||= Date.now() - enteredAt >= CUT_MS
  enteredAt = Date.now()
}
// The party as it is drawn, and the like: a new start keeps it.
const atoms = new Map()

// Starts the session anew over the same save and party: whatever was still being waited for is let go.
function recover() {
  console.warn('Pokémon: Herdr was held up for so long that some of the game may be cut off: it starts again')
  cutAt = io.now()
  lane = Promise.resolve()
  void host .store.letGo()
  owed.letGo()
  // With a notice up there is nothing to start: once the shared party is back, or the person says so.
  if (!trouble) (engine ? begin(true) : bringOver()).catch(logged)
}
const begin = (isAgain = false) => {
  engine = createEngine(register, host , atoms)
  if (hasDesk) tell('desk.open', { isOpen: true })
  return engine.call('session.start', { surface: 'terminal', isInteractive: true, isAgain })
}

let filmedAt = 0
function isDue(place       , now        ) {
  const it = drawings[place]
  if (it.answered === asked || now < it.at) return false
  // A crossing under an open window is seen by nobody: only now and then, for its end.
  if (place === 'screen') {
    if (hasDesk && isVoyage && Math.abs(now - filmedAt) < 1000) return false
    filmedAt = now
  }
  // Nothing to draw, and no need of a timer to do so, once the game knows the screen's size.
  if (place === 'screen' && sizeTold === sizes.screen && !hasScreen() && !drawn.screen && shut === undefined) {
    it.answered = asked
    return false
  }
  it.at = now + REDRAW_MS
  return true
}

/** @param apart does work after this beat, on a time of its own: Herdr ends what takes too long in one. */
function beat(apart = (work               ) => void work()) {
  // Not started: the dialog that adds the strip waits for its yes.
  if (!host) return
  enter()
  if (isCut && enteredAt - recoveredAt >= RECOVER_MS) {
    isCut = false
    recoveredAt = enteredAt
    recover()
  }
  const now = io.now()
  if (cutAt !== null && now - cutAt >= SETTLE_MS) {
    cutAt = null
    for (const call of [...calls]) call()
  }
  const over = [...waits].filter(w => w.due - EARLY_MS <= now).sort((a, b) => a.due - b.due)
  for (const wait of over) {
    waits.delete(wait)
    wait.fn()
  }
  // The strip first: a screen opens only over a strip that is in sight.
  for (const place of engine ? PLACES : []) {
    // What this beat's tick asks for comes after the beat. With a visitor or a ball the strip looks for it then, or each
    // picture would be a beat late, and the ball stand still once thrown; so it does when the beats are as rare as the
    // pictures; else on the next beat, which takes no timer.
    if (place === 'strip' && (isLively() || (isBatched() && over.length)))
      apart(() => (enter(), isDue(place, now) && draw(place)))
    else if (isDue(place, now)) apart(() => (enter(), draw(place)))
  }
  // While it rests too: the agents work on.
  if ((engine || away) && now - lookedAt >= AGENTS_MS) {
    lookedAt = now
    look(now).catch(logged)
    pay()
  }
  if (away && Math.abs(now - askedAt) >= AWAY_MS) void askAgain()
}

const lasting =    (make                  ) =>
  new Promise   ((resolve, reject) => {
    const call = () => {
      make()
        .then(resolve, reject)
        .finally(() => calls.delete(call))
    }
    calls.add(call)
    call()
  })

const lastingIo = (outside         )     => ({
  ...outside,
  read: path => lasting(() => outside.read(path)),
  exec: (cmd, args, opts) => lasting(() => outside.exec(cmd, args, opts)),
  fetch: url => lasting(() => outside.fetch(url)),
  write: (path, text, expected) =>
    lasting(() =>
      outside.write(path, text, expected).catch(async err => {
        // Made a second time, a write that had landed is refused: its text is there already.
        if ((await outside.read(path).catch(() => null)) !== text) throw err
      }),
    ),
  now: () => tellTime(outside.now()),
  after(ms, fn) {
    const wait = { due: tellTime(outside.now()) + ms, fn }
    waits.add(wait)
    return { cancel: () => void waits.delete(wait) }
  },
  // Of a read that failed, the notice on the strip tells, should the next one fail too; and of a write that nobody asked
  // for. What a person asked for has an answer of its own.
  toast(text, ms, action) {
    if (text.startsWith(`Pokémon: ${UNREACHED}`) || text === `Pokémon: ${UNSURE}`) return
    // Herdr sends a click on it to a copy in sight only.
    if (hasDesk || (action && !sizes.strip.columns)) return void held.set(text, { ms, action })
    // Several of them would cover the strip. So one at a time while a wild Pokémon is out, and what is said again takes
    // the place of the one before.
    const asks = welcome()
    takeDown(shown.filter(s => asks || s.text === text))
    held.delete(text)
    const hide = outside.toast(outsideBox(text), ms, action)
    shown = [...shown, { text, ms, action, at: io.now(), hide, asks }].slice(-9)
  },
  redraw,
})

const tell = (event        , e        ) => void engine?.call(event, e).catch(logged)
const owed = createOwed({
  change: to => host .store.own(to),
  now: () => io.now(),
  last: async by => loadLedger(await host .store.get({ key: `${LEDGER}${by}` })).paid ?? 0,
  pay: payment => engine .call('agent.pay', payment),
})
// A shared party is owed it first: nobody knows when it can be reached.
async function earn(xp        , isWork         , commit         ) {
  if (home?.keeper) {
    await owed.add({ id: newId(), xp, isWork, commit })
    return pay()
  }
  let isNew = true
  if (commit) await host .store.own(own => ((isNew = marked(own, commit) !== own), marked(own, commit)))
  if (isNew) tell('agent.earn', { xp, isWork })
}
// Its own party too: what was still owed when this computer stopped using another's.
// With the computer that keeps it gone meanwhile it stays owed, and the strip tells whom the game waits for. Where that
// can be read all the while nothing would tell but the log.
const pay = () =>
  void owed
    .see(engine && !away ? (home?.on ?? 'here') : null)
    .catch(err => void ((err instanceof Away && (away || isDoubted)) || logged(err)))
// The last mood told of: one from before the game was there is told again.
let mood                                              
const feed = createFeed({
  mood: (event, since) => tell('agent.mood', (mood = { mood: event, since })),
  // One that no longer shares its party pays for the turns it sees here, and may share it again.
  earn: (xp, isWork, commit) => void ((isWork || away?.kind !== 'gone') && earn(xp, isWork, commit).catch(logged)),
  cheer: () => tell('agent.feel', { happening: 'cheer' }),
  git: gitIn((...all) => io.exec(...all)),
  pays: (agent, since) => home?.keeper?.pays?.(agent, since) ?? true,
})
const noted = () => `${io.home}/.local/state/pokemon-herdr`
const OURS = 'for f; do [ -O "$f" ] && [ ! -L "$f" ] || exit 1; done'
const events = createEvents({
  now: () => Date.now(),
  read: name => io.read(`${noted()}/${name}`),
  isOurs: async () =>
    !(await io.exec('sh', ['-c', OURS, 'sh', noted(), `${noted()}/events.jsonl`], { timeout: 5000 })).code,
  load: async () => (await host .store.own(own => own)).hooks,
  // How far they are read and what a shared party owes them, in one write: killed at any moment, both hold or neither.
  async save(to) {
    let xp = 0
    await host .store.own(own => {
      const next = to(own.hooks)
      xp = next?.xp ?? 0
      if (!next) return own
      // `game`: a write that was refused counts as landed when its own text is there, and another game's can be the same.
      const at = { ...own, hooks: { ...next.mark, game: startedAt } }
      return home?.keeper ? owing(at, xp, true) : at
    })
    if (!xp) return
    if (!home?.keeper) return tell('agent.earn', { xp, isWork: true })
    owed.open()
    pay()
  },
  count: feed.count,
  feel: (happening, isQuiet) => tell('agent.feel', { happening, isQuiet }),
  clones: count => tell('agent.clones', { count }),
  reply: feed.reply,
})
async function look(now        ) {
  const agents = io.agents()
  await feed.see(agents, now)
  // By the Mac's own clock, as the hooks write it.
  await events.see(agents, feed.watched(), Date.now())
}

const send = (element        , data         , place        = 'strip') =>
  engine .call('ui.message', { surface: 'terminal', component: 'AbovePrompt', place, element, data })
// One after another: Enter right behind a letter would be judged on the name before that letter.
let lane                   = Promise.resolve()
const MODULES = { './dialog.tsx': Dialog, './mart.tsx': Mart, './shop.tsx': Pill }
const clients = {
  strip: createClients(MODULES, (c, data) => send(c.key, data)),
  screen: createClients(MODULES, (c, data     ) => {
    // Beside the menu's panel there is no scene to click, as there is on a band: only its empty edge.
    const sent = lane.then(() => send(c.key === 'menu' && data.x !== undefined ? 'edge' : c.key, data, 'screen'))
    lane = sent.catch(() => {})
    return sent
  }),
}

let sizeTold                = null
const sizes = { strip: { columns: 0, rows: 0 }, screen: { columns: 0, rows: 0 } }
const drawn                              = { strip: null, screen: null }
// The screen shows a crossing. Closed by the person, it goes on to its end unseen: `shut` is when that one began.
let isVoyage = false
let shut                    

const textIn = (node     )         => (typeof node === 'string' ? node : node.props.children.map(textIn).join(''))
// A client's rows of coloured text as runs.
const linesIn = (tree     )              =>
  tree.props.children.map((row     ) => {
    const { color = '', backgroundColor = '', children } = row.props
    return children.map((run     )          =>
      typeof run === 'string'
        ? [run, color, backgroundColor]
        : [textIn(run), run.props.color ?? color, run.props.backgroundColor ?? backgroundColor],
    )
  })

// Behind the notice nobody sees the strip, and nothing plays there.
const inPlace = (place       ) =>
  engine .render(
    'AbovePrompt',
    { maxRows: sizes[place].rows, bodyColumns: place === 'strip' && away ? 0 : sizes[place].columns },
    { surface: 'terminal', place },
  )

function stripIn(tree             )               {
  clients.strip.update(tree)
  if (!tree) return null
  const { scene } = tree.props.children.find((c      ) => c.type === 'Raster').props
  prepare(scene)
  const pills = clients.strip.keys().map(element => ({ element, lines: linesIn(clients.strip.get(element) .tree) }))
  const balls = ballSign()
  const fight = fightSigns()
  return { kind: 'pixels', scene, pills, ...(balls && { balls }), ...(fight && { fight }), isDue: glance().isDue }
}

function screenIn(tree             )               {
  clients.screen.update(tree)
  const { film, sailedAt } = glance()
  isVoyage = tree?.type === 'Raster' && !film
  if (sailedAt !== shut) shut = undefined
  if (shut !== undefined || !tree) return null
  if (tree.type === 'Raster')
    return { kind: 'cells', element: 'scene', ...(film && { film }), lines: tree.props.lines               , hits: [] }
  const { key, props } = tree.props                                  
  const hits = props.hits ?? martRows(props).hits
  const lines = linesIn(clients.screen.get(key) .tree)
  return {
    kind: 'cells',
    element: key,
    lines,
    hits,
    box: props.box,
    ...(props.idle && { idle: props.idle }),
    ...(props.asks && { asks: props.asks }),
  }
}

function isSame(a              , b              ) {
  if (a?.kind !== 'pixels' || b?.kind !== 'pixels') return JSON.stringify(a) === JSON.stringify(b)
  const signs = ({ isDue, pills, balls, fight }          ) => JSON.stringify([isDue, pills, balls, fight])
  return isSameScene(a.scene, b.scene) && signs(a) === signs(b)
}

async function draw(place       ) {
  const turn = asked
  const size = sizes.screen
  try {
    const isShown = size.columns && !away
    const it = place === 'strip' ? stripIn(await inPlace(place)) : isShown ? screenIn(await inPlace(place)) : null
    // Not before: Herdr may cut the drawing off.
    if (place === 'screen') sizeTold = size
    if (!isSame(drawn[place], it)) {
      // Not in the render, as with the strip's `prepare`.
      if (it?.kind === 'cells') it.lines.forEach(piecesOf)
      drawn[place] = it
      changes[place]++
    }
    if (place === 'strip') refreshShown()
  } catch (err) {
    logged(err)
  }
  Object.assign(drawings[place], { answered: turn, at: 0 })
}

const setTrouble = (next                ) => {
  trouble = next
  changes.strip++
}

// Rests, and says why.
async function rest(err         ) {
  askedAt = io.now()
  away = err instanceof Away ? err : new Away('silent')
  const show = () => {
    if (!away) return
    const text = noticeOf(away, home .name)
    if (text !== trouble?.text) setTrouble({ text, isAsking: false, isAway: true })
    redraw()
  }
  // One that is there already stays until all is known, or the reason would change back and forth at each try.
  if (!trouble) show()
  // It may have another name by now.
  const machine = home .on && (await core.machines().catch(() => [])).find(({ id }) => id === home .on)
  if (machine) home .name = machine.name
  if (away && machine && machine.state === 'needs_login') away = new Away('needs_login')
  show()
}

function onAway() {
  // At a start, and while it rests, whoever asks sees to it.
  if (!engine || away || isDoubted) return
  isDoubted = true
  io.after(DOUBT_MS, () => {
    isDoubted = false
    if (!away) home .keeper .load(true).catch(err => (err instanceof Away ? rest(err) : logged(err)))
  })
}

async function askAgain() {
  const since = (askedAt = io.now())
  if (Math.abs(since - askingSince) < STUCK_MS) return
  askingSince = since
  try {
    await (engine ? comeBack() : bringOver())
  } catch (err) {
    logged(err)
  } finally {
    askingSince = -Infinity
  }
}

// Shown for a moment at least: the answer can be there at once.
const TRYING_MS = 600
async function tryNow() {
  if (trouble .isTrying) return
  setTrouble({ ...trouble , isTrying: true })
  redraw()
  await Promise.all([askAgain(), sleep(io, TRYING_MS)])
  if (trouble?.isTrying) setTrouble({ ...trouble, isTrying: false })
  redraw()
}

// Over the same party: what other machines did meanwhile is read anew.
async function comeBack() {
  try {
    await home .keeper .load(true)
  } catch (err) {
    return rest(err)
  }
  // One from before may still be on its way.
  await host .store.settled()
  if (!away) return
  away = null
  setTrouble(null)
  await begin(true)
  redraw()
}

// Told apart from a Claude Code with no party: starting then offers a starter, and nothing is ever brought over.
async function bringOver() {
  if (!away) setTrouble(null)
  let what = 'bring your party over from Claude Code'
  let why = ''
  try {
    const found = await findHome(io, onAway, core)
    if (engine) return
    home = found
    if (found.keeper) {
      try {
        await found.keeper.load(true)
      } catch (err) {
        return void (engine || rest(err))
      }
      return await play(found)
    }
    if ((await importSave(io, reason => (why = reason))) !== 'failed') return await play(found)
  } catch (err) {
    logged(err)
    what = 'load your party'
    why = messageOf(err)
  }
  if (engine) return
  away = null
  setTrouble({ text: `Couldn't ${what}: ${why}`, isAsking: false })
}

// Of two starts, as when the first was held up, the one that gets here first plays, and with what it found itself.
async function play(found = home) {
  if (engine) return
  home = found
  const wasAway = away
  away = null
  setTrouble(null)
  await begin()
  if (wasAway && mood) tell('agent.mood', mood)
  redraw()
}

// The party's, wherever it is kept: known once `home` is.
function keeper(file        )         {
  const own = fileKeeper(io)
  const party = () => home?.keeper ?? file
  return {
    async load(isFresh) {
      if (away) throw away
      return party().load(isFresh)
    },
    write: (next, over) => party().write(next, over),
    get local() {
      return home && !home.keeper ? undefined : own
    },
  }
}

let updates                                              
// How often it looks whether a day has passed, and how long the start is left alone.
const UPDATE_MS = 60_000
const updateToast = () =>
  `Pokémon: an update is available. Click to copy the update line, then paste it to an agent.${together()}`
const together = () => (home?.keeper ? ' Do it on every computer that shares the party, at the same time.' : '')
// Clicked, or not wanted: the message doesn't come again.
const endUpdate = () => {
  for (const it of shown) if (it.action) it.at = -Infinity
  held.delete(updateToast())
}
function lookForUpdate() {
  io.after(UPDATE_MS, () => {
    lookForUpdate()
    updates 
      .isNew(() => sizes.strip.columns > 0)
      .then(isNew => isNew && io.toast(updateToast(), 15_000, 'pokemon.update'))
      // Without a net, or a disk to write to: not worth a word.
      .catch(() => {})
  })
}

// A write may try for 30 s, and one from before a new start never answers.
const ACT_MS = 40_000
let isActing = false
// One of the five windows is open.
let hasDesk = false
// What the game had to say meanwhile, which would lie over its buttons; and with the strip hidden, what a click is for.
const held = new Map                                          ()
// What it said last, which may stand there as one opens.
let shown                                                                                                      = []
const READ_MS = 3000
// Down before it was read, it comes again.
const takeDown = (its              ) => {
  shown = shown.filter(it => !its.includes(it))
  for (const { text, ms, action, at, hide } of its) {
    hide()
    if (Math.abs(io.now() - at) < ((action && ms) || READ_MS)) held.set(text, { ms, action })
  }
}
const wildName = () => {
  const { wild } = game.state()                                                     
  return wild && `${wild.name}, Lv ${wild.level}`
}
// Two ask for a click on the strip, which may be too late by then, and one for a choice made in the window meanwhile. One
// more in the box the window tells by itself, and that there is no room the next ball says again. Of the balls, others may
// have been bought or chosen meanwhile, and the strip has a sign of them.
const isStillSo = (text        ) => {
  const who = asksClick.get(text)?.who
  if (who !== undefined) return who === wildName()
  if (/^(Gotcha! |No room: )| Ball\b/.test(text)) return false
  if (text.includes(' is ready to evolve!'))
    return (
      !game.desk()?.isResting &&
      Boolean(game.desk()?.party.some(m => m.ready === 'yes' && text.startsWith((m.isShiny ? 'Shiny ' : '') + m.name)))
    )
  return !text.startsWith('Your first partner waits') || Boolean(game.desk()?.partner)
}
const tellHeld = () => {
  const texts = [...held]
  held.clear()
  for (const [text, { ms, action }] of texts)
    if (isStillSo(text)) io.toast((asksClick.get(text)?.who !== undefined && welcome()) || text, ms, action)
}
// Another ball flies next by now, or the visitor is gone: what asks for a click goes with it, and what waited comes.
const refreshShown = () => {
  const asks = welcome()
  const isOver = (it                        ) => asksClick.has(it.text) && it.asks !== asks
  shown.filter(isOver).forEach(it => it.hide())
  shown = shown.filter(it => !isOver(it))
  if (!asks && held.size && !hasDesk) tellHeld()
  // Of what asks for a click, only what can still be shown is remembered: a visitor comes every few minutes.
  for (const text of asksClick.keys())
    if (text !== asks && !held.has(text) && !shown.some(it => it.text === text)) asksClick.delete(text)
}

export const game = {
  /** Why no copy could start it, which a command then answers. */
  failed: '',
  // Once per app, whichever copy comes first; every copy then calls `beat`, so it goes on when one closes.
  start(outside         ) {
    if (host) return
    game.failed = ''
    io = lastingIo(outside)
    startedAt = io.now()
    core = createCore(io)
    host = createHost(io, keeper(fileKeeper(io)))
    // Not lasting: what a closed copy asked for isn't asked for again.
    updates = createUpdates(outside)
    enter()
    void bringOver()
    lookForUpdate()
  },
  /** Every BEAT_MS, half as often while the party walks or sleeps, or seldom out of sight: ends the waits that are over. */
  beat,
  // A copy closed: what it was waiting for never comes, and the next one's first beat is not late.
  cutOff() {
    cutAt = io?.now() ?? null
    enteredAt = Infinity
  },
  /** What the place shows, for a view `columns` by `rows` cells; 0 columns: it is out of sight, and rests. */
  view(place       , columns        , rows        )               {
    const size = sizes[place]
    if (size.columns !== columns || size.rows !== rows) {
      sizes[place] = { columns, rows }
      // Out of sight till now: hidden, or behind a locked screen.
      if (place === 'strip' && !size.columns) {
        feed.isBack()
        // Not in the middle of drawing the strip.
        if (held.size) io.after(0, tellHeld)
      }
      if (place === 'strip' && !columns) {
        takeDown(shown.filter(it => it.action))
      }
      redraw()
    }
    return drawn[place]
  },
  /**
   * @param data on the strip `{ x, y }` in sprite pixels, `{ press }`, a pill's element, `{ ball }`, the one to use, or a
   *   `FightPress`;
   *   on the screen a client's own key or pointer event, in cells.
   * @returns once a click on the scene, or the ball in use, is drawn.
   */
  input(place       , data     )                       {
    if (!engine || away) return
    // On the game's own beat: what a key starts must outlive the copy it was pressed in, which it may close.
    if (place === 'screen')
      return void io.after(0, () => {
        const client = clients.screen.get(clients.screen.keys()[0] ?? '')
        if (!('key' in data)) client?.pointer(data                      )
        else if (client) client.key(data                  )
        else {
          // One of the five windows is no place to start a command.
          const text = !hasDesk && typedBy(data)
          if (text) io.fill(text)
        }
        redraw()
      })
    if (data.press) return clients.strip.get(data.press)?.pointer({ type: 'down', button: 'left', x: 0, y: 0 })
    if (data.ball) return send('ball', { id: data.ball }).then(() => draw('strip'), logged)
    if (!('x' in data)) return send('fight', data              ).then(() => draw('strip'), logged)
    const [x, y] = [Math.floor(data.x), Math.floor(data.y / 2)]
    // Not on the next beat but one: what a click does is seen at once.
    return send('aim', { x, y, fine: { x: data.x, y: data.y / 2 } }).then(() => draw('strip'), logged)
  },
  /** Closes what the screen shows, whatever it asks: the answer is no. */
  close() {
    const element = drawn.screen?.kind === 'cells' && drawn.screen.element
    if (!element) return
    if (isVoyage) shut = glance().sailedAt
    io.after(0, () => {
      if (element === 'scene' && isVoyage) return redraw()
      send(
        element === 'menu' ? 'edge' : element,
        element === 'menu' ? { x: 0, y: 0 } : { act: 'close' },
        'screen',
      ).catch(logged)
    })
  },
  /** What the five windows show, the same object until something did change; null until the save is there. */
  desk: ()              => (engine ? deskNow() : null),
  /** Whose party it is: the id of the computer that keeps it, or 'here'. */
  party: () => home?.on ?? 'here',
  /** Whether one of the five windows is open. */
  hasDesk: () => hasDesk,
  /** Whether a crossing just begun is to be seen: not at rest, nor with the strip hidden. */
  isCrossing: () => hasScreen() && sizes.strip.columns > 0,
  /** While one of the five windows is open, it asks for a first partner, and the game's own dialog waits. */
  opened(isOpen         ) {
    hasDesk = isOpen
    if (isOpen) takeDown(shown)
    else tellHeld()
    if (engine) io.after(0, () => tell('desk.open', { isOpen }))
  },
  /**
   * Whether the change `id`, whose answer never came, was made; if not, it never will be. Fails while nobody can tell.
   * On the game's own beat, as Herdr never answers what a closed window asked.
   */
  settle: (id        ) =>
    new Promise         ((done, fail) => {
      io.after(0, () => {
        if (!engine || away) return fail(new Error(trouble?.text ?? 'The Pokémon are not here yet.'))
        engine.call('desk.settle', { id }).then(done, fail)
      })
    }),
  /**
   * A change the five windows ask for, on the game's own beat: it goes on when they close. Null: one is on its way.
   * @param id for `settle`, when no one can tell whether it was made.
   */
  async act(act     , id         )                         {
    if (!engine || away) return { text: trouble?.text ?? 'The Pokémon are not here yet.', isDone: false }
    if (isActing) return null
    isActing = true
    try {
      return await new Promise        (answer => {
        const late = io.after(ACT_MS, () => answer({ text: UNSURE, isDone: false, isUnsure: true }))
        const end = (it        ) => (late.cancel(), answer(it))
        io.after(0, () => {
          engine 
            .call('desk.do', { act, id })
            .then(end, err => (logged(err), end({ text: `Couldn't do that: ${messageOf(err)}`, isDone: false })))
        })
      })
    } finally {
      isActing = false
    }
  },
  /** @param columns how wide the answer may be; any width without it. */
  async command(command        , args        , columns         )                  {
    if (!engine || away) return trouble?.text ?? (game.failed || 'The Pokémon are not here yet.')
    try {
      return (await engine.call('command.run', { command, args, presentation: { columns } })).text ?? ''
    } catch (err) {
      logged(err)
      return `Couldn't do that: ${messageOf(err)}`
    }
  },
  /** What can take the place of the last word of a command. */
  async suggest(text        )                        {
    const start = text.search(/\S*$/)
    if (!engine || away) return []
    return (await engine.call('prompt.autocomplete', { text, cursor: text.length, token: text.slice(start), start }))
      .suggestions
  },
  core: () => core,
  /** Leaves for the next start what it is to do with the party; null: nothing. */
  async wish(value             ) {
    await host .store.get({ key: 'wish' })
    await host .store.set({ key: 'wish', value })
  },
  toast: (text        ) => io.toast(text),
  /** For the about page: which version this is, and whether there is another; '' when it can't tell. */
  async version() {
    const { own, isOld } = (await updates?.state().catch(logged)) ?? {}
    if (!own) return ''
    const news =
      " An update is available: close this, choose “Pokemon: copy the update line” in Herdr's palette, then paste it to an agent like Claude Code."
    return `Version ${own}.${isOld ? news + together() : ''}`
  },
  /** Once the line for an agent is copied. */
  copied() {
    endUpdate()
    return `Pokémon: update line copied. Paste it to an agent like Claude Code to update the mod.${together()}`
  },
  /** Looks for updates no longer, or again. @returns which. */
  async switchUpdates() {
    if (!updates) return game.failed || 'The Pokémon are not here yet.'
    try {
      if (await updates.toggle())
        return 'Pokémon: the update check is on. It looks for a new version once a day, on this computer only.'
      endUpdate()
      return 'Pokémon: the update check is off on this computer.'
    } catch (err) {
      return `Couldn't do that: ${messageOf(err)}`
    }
  },
  trouble: () => trouble,
  tryAgain: () => void (trouble && (away ? tryNow() : bringOver())),
  back: () => setTrouble(trouble && { ...trouble, isAsking: false }),
  startNew: () => setTrouble(trouble && { ...trouble, isAsking: true }),
  /** The yes to what `startNew` asks: starts without Claude Code's party, for good. */
  async confirmNew() {
    if (!trouble?.isAsking) return
    setTrouble(null)
    try {
      await host .store.set({ key: 'imported', value: true })
      await play()
    } catch (err) {
      setTrouble({ text: `Couldn't start a new game: ${messageOf(err)}`, isAsking: false })
    }
  },
  changes: (place       ) => changes[place],
  /** The party walks or sleeps, and ticks go together: a beat every other one is enough. */
  isBatched,
  /** A wild Pokémon is out, or a ball, or what comes after a fight plays. */
  isVisited: isLively,
  /** The element the screen shows. */
  screen: () => (drawn.screen?.kind === 'cells' ? drawn.screen.element : null),
  state: () => ({ ...(engine ? glance() : {}), trouble, screen: game.screen() }),
}
