import { createClients, createEngine } from '../engine/claude-code'
import type { ClientElement, ClientKeyEvent, ClientPointerEvent, Engine, Node } from '../engine/claude-code'
import { outsideBox } from '../game/commands'
import type { Suggestion } from '../game/commands'
import Dialog from '../game/dialog'
import type { DialogHit } from '../game/dialogs'
import Mart, { martRows } from '../game/mart'
import { glance, hasScreen, isResting, register } from '../game/register'
import Pill from '../game/shop'
import type { Layers } from '../game/scene'
import type { TextRun } from '../game/sprite'
import { typedBy } from '../game/typing'
import { createEvents } from './events'
import { createFeed, gitIn } from './feed'
import { piecesOf } from './grid'
import { createHost, importSave } from './host'
import type { Io, Outside } from './host'
import { isSameScene, prepare } from './strip'

export type Place = 'strip' | 'screen'
export type Drawn =
  | { kind: 'pixels'; scene: Layers; pills: { element: string; lines: TextRun[][] }[] }
  | { kind: 'cells'; element: string; lines: TextRun[][]; hits: DialogHit<unknown>[]; box?: Box }
// The menu's panel among its empty cells, its ends left out.
type Box = { x0: number; y0: number; x1: number; y1: number }
// Why the game hasn't started, and whether "Start new" waits for a second yes.
export type Trouble = { text: string; isAsking: boolean }

// Between two beats: the strip is drawn on each of them, asleep half as often, and a screen answers a key at once.
const BEAT_MS = { awake: 100, asleep: 200, screen: 50 }
// A wait this near its end is over, or it would wait for a whole beat more.
const EARLY_MS = 15
// How often it looks what the agents do.
const AGENTS_MS = 1000
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err))
const logged = (err: unknown) => console.error(`Pokémon: ${messageOf(err)}`)

let host: ReturnType<typeof createHost> | undefined
let io: Io
let engine: Engine | undefined
let trouble: Trouble | null = null
const PLACES = ['strip', 'screen'] as const
// How often a redraw was asked for; up to which of them each place is drawn, and when it is drawn again though the last
// drawing never ended.
let asked = 0
const drawings = { strip: { answered: 0, at: 0 }, screen: { answered: 0, at: 0 } }
// Mostly a tick asks, and the drawing shares its entry when there is room in it: a timer of its own costs as much again.
function redraw() {
  asked++
  if (!hasRoom || Math.abs(Date.now() - enteredAt) >= SHARED_MS) return ring(0)
  hasRoom = false
  void Promise.resolve().then(drawNext)
}
const REDRAW_MS = 1000
// Counts what a view of each place would show anew.
const changes = { strip: 0, screen: 0 }

// Every copy of the mod shares this game, and it outlives each of them. Herdr drops a closed copy's timers and never
// settles the calls it was waiting for, so the waits are the game's own, looked at by whichever copy is there, and a
// call cut off is made again by the next one.
const waits = new Set<{ due: number; fn: () => void }>()
const calls = new Set<() => void>()
let cutAt: number | null = null
let lookedAt = -Infinity
// By then the closed copy has made its last call, and most of the others' have settled. One that is only slow is made
// twice, which does no harm: the game only reads, downloads and asks for the time, and a write lands once.
const SETTLE_MS = 1000

// The time. When the Mac's clock was set back, everything due comes back with it, or the game would stand still until
// the clock has caught up.
let toldAt = -Infinity
function tellTime(now: number) {
  const back = Math.max(0, toldAt - now)
  toldAt = now
  for (const wait of waits) wait.due -= back
  lookedAt -= back
  for (const place of PLACES) drawings[place].at -= back
  if (cutAt !== null) cutAt -= back
  return now
}

// Herdr ends what a timer, a click or an answer sets off, with all the promises settled in it, once it has gone on for
// 500 ms: with no error to catch, and what waited for it waits for ever.
const CUT_MS = 500
// What a drawing may find used of that and still share it, one an entry: two on a slow Mac would be too long.
const SHARED_MS = 50
let hasRoom = false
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
  hasRoom = true
}
// The party as it is drawn, and the like: a new start keeps it.
const atoms = new Map()

// Starts the session anew over the same save and party: whatever was still being waited for is let go.
function recover() {
  console.warn('Pokémon: Herdr was held up for so long that some of the game may be cut off: it starts again')
  cutAt = io.now()
  lane = Promise.resolve()
  void host!.store.letGo()
  begin(true).catch(logged)
}
const begin = (isAgain = false) => {
  engine = createEngine(register, host!, atoms)
  return engine.call('session.start', { surface: 'terminal', isInteractive: true, isAgain })
}

// Draws what is asked for, one place an entry: the one drawn longest ago, or the strip would keep the screen waiting.
function drawNext() {
  const now = io.now()
  const [place, next] = PLACES.filter(place => {
    const { answered, at } = drawings[place]
    return answered !== asked && now >= at && (place === 'strip' || hasScreen() || drawn.screen || isSceneShut)
  }).sort((a, b) => drawings[a].answered - drawings[b].answered)
  if (!engine || !place) return
  hasRoom = false
  if (next) ring(0)
  drawings[place].at = now + REDRAW_MS
  void draw(place)
}

// What can't wait for the next beat has it come earlier. One asked for as a copy closes is lost with it, and a closed copy
// gives none: then the beat comes when it would have.
let bell: (ms: number) => void = () => {}
let nextAt = Infinity
// A wait may last this much too long, or a frame would take a timer for its tick and one for the beat.
const SOON_MS = 30
let onDrawn = () => {}
function ring(ms: number) {
  try {
    bell(ms)
  } catch {}
}
/**
 * @param by has the next beat come after so long, if it isn't there before.
 * @param shown called once a place is drawn.
 */
function beat(by = bell, shown = onDrawn) {
  ;[bell, onDrawn] = [by, shown]
  // Not started: the dialog that adds the strip waits for its yes.
  if (!host) return
  enter()
  if (engine && isCut && enteredAt - recoveredAt >= RECOVER_MS) {
    isCut = false
    recoveredAt = enteredAt
    recover()
  }
  const now = io.now()
  if (cutAt !== null && now - cutAt >= SETTLE_MS) {
    cutAt = null
    for (const call of [...calls]) call()
  }
  for (const wait of [...waits].filter(w => w.due - EARLY_MS <= now).sort((a, b) => a.due - b.due)) {
    waits.delete(wait)
    wait.fn()
  }
  drawNext()
  if (engine && now - lookedAt >= AGENTS_MS) {
    lookedAt = now
    look(now).catch(logged)
  }
}

const lasting = <T>(make: () => Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    const call = () => {
      make()
        .then(resolve, reject)
        .finally(() => calls.delete(call))
    }
    calls.add(call)
    call()
  })

const lastingIo = (outside: Outside): Io => ({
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
    if (wait.due < nextAt - SOON_MS) ring(ms)
    return { cancel: () => void waits.delete(wait) }
  },
  toast: (text, ms) => outside.toast(outsideBox(text), ms),
  redraw,
})

const tell = (event: string, e: object) => void engine!.call(event, e).catch(logged)
const feed = createFeed({
  mood: (mood, since) => tell('agent.mood', { mood, since }),
  earn: (xp, isWork) => tell('agent.earn', { xp, isWork }),
  cheer: () => tell('agent.feel', { happening: 'cheer' }),
  git: gitIn((...all) => io.exec(...all)),
})
const noted = () => `${io.home}/.local/state/pokemon-herdr`
const OURS = 'for f; do [ -O "$f" ] && [ ! -L "$f" ] || exit 1; done'
const events = createEvents({
  read: name => io.read(`${noted()}/${name}`),
  isOurs: async () =>
    !(await io.exec('sh', ['-c', OURS, 'sh', noted(), `${noted()}/events.jsonl`], { timeout: 5000 })).code,
  load: () => host!.store.get({ key: 'hooks' }),
  async save(value) {
    // The host refuses a key that isn't as last read, and an older read can be answered after the last mark.
    await host!.store.get({ key: 'hooks' })
    await host!.store.set({ key: 'hooks', value })
  },
  count: feed.count,
  paid: feed.paid,
  feel: (happening, isQuiet) => tell('agent.feel', { happening, isQuiet }),
  clones: count => tell('agent.clones', { count }),
  earn: xp => tell('agent.earn', { xp, isWork: true }),
})
async function look(now: number) {
  const agents = io.agents()
  await feed.see(agents, now)
  // By the Mac's own clock, as the hooks write it.
  await events.see(agents, feed.watched(), Date.now())
}

const send = (element: string, data: unknown, place: Place = 'strip') =>
  engine!.call('ui.message', { surface: 'terminal', component: 'AbovePrompt', place, element, data })
// One after another: Enter right behind a letter would be judged on the name before that letter.
let lane: Promise<unknown> = Promise.resolve()
const MODULES = { './dialog.tsx': Dialog, './mart.tsx': Mart, './shop.tsx': Pill }
const clients = {
  strip: createClients(MODULES, (c, data) => send(c.key, data)),
  screen: createClients(MODULES, (c, data: any) => {
    // Beside the menu's panel there is no scene to click, as there is on a band: only its empty edge.
    const sent = lane.then(() => send(c.key === 'menu' && data.x !== undefined ? 'edge' : c.key, data, 'screen'))
    lane = sent.catch(() => {})
    return sent
  }),
}

const sizes = { strip: { columns: 0, rows: 0 }, screen: { columns: 0, rows: 0 } }
const drawn: Record<Place, Drawn | null> = { strip: null, screen: null }
// The person closed the crossing or evolution playing: it plays to its end unseen.
// shortcut: a second evolution right behind it stays unseen too, until the game tells its scenes apart.
let isSceneShut = false

const textIn = (node: any): string => (typeof node === 'string' ? node : node.props.children.map(textIn).join(''))
// A client's rows of coloured text as runs.
const linesIn = (tree: any): TextRun[][] =>
  tree.props.children.map((row: any) => {
    const { color = '', backgroundColor = '', children } = row.props
    return children.map((run: any): TextRun =>
      typeof run === 'string'
        ? [run, color, backgroundColor]
        : [textIn(run), run.props.color ?? color, run.props.backgroundColor ?? backgroundColor],
    )
  })

// A Raster's cells (sprite.ts, toCells) as runs.
function linesOf({ cells, columns }: { cells: string; columns: number }): TextRun[][] {
  const words = new Uint32Array(Uint8Array.from(atob(cells), c => c.charCodeAt(0)).buffer)
  const hex = (c = 0) => (c > 0xffffff ? '' : `#${c.toString(16).padStart(6, '0')}`)
  const lines: TextRun[][] = []
  for (let i = 0; i < words.length; i += 3) {
    if (i % (columns * 3) === 0) lines.push([])
    const line = lines.at(-1)!
    const [text, fg, bg] = [String.fromCharCode(words[i]!), hex(words[i + 1]), hex(words[i + 2])]
    const last = line.at(-1)
    if (last && last[1] === fg && last[2] === bg) last[0] += text
    else line.push([text, fg, bg])
  }
  return lines
}

const inPlace = (place: Place) =>
  engine!.render(
    'AbovePrompt',
    { hasSurvey: false, maxRows: sizes[place].rows, bodyColumns: sizes[place].columns },
    { surface: 'terminal', place },
  )

function stripIn(tree: Node | null): Drawn | null {
  clients.strip.update(tree)
  if (!tree) return null
  const { scene } = tree.props.children.find((c: Node) => c.type === 'Raster').props
  prepare(scene)
  const pills = clients.strip.keys().map(element => ({ element, lines: linesIn(clients.strip.get(element)!.tree) }))
  return { kind: 'pixels', scene, pills }
}

function screenIn(tree: Node | null): Drawn | null {
  clients.screen.update(tree)
  if (tree?.type === 'Raster')
    return isSceneShut ? null : { kind: 'cells', element: 'scene', lines: linesOf(tree.props as any), hits: [] }
  isSceneShut = false
  if (!tree) return null
  const { key, props } = tree.props as ClientElement & { props: any }
  const hits = props.hits ?? martRows(props).hits
  return { kind: 'cells', element: key, lines: linesIn(clients.screen.get(key)!.tree), hits, box: props.box }
}

function isSame(a: Drawn | null, b: Drawn | null) {
  if (a?.kind !== 'pixels' || b?.kind !== 'pixels') return JSON.stringify(a) === JSON.stringify(b)
  return isSameScene(a.scene, b.scene) && JSON.stringify(a.pills) === JSON.stringify(b.pills)
}

async function draw(place: Place) {
  const turn = asked
  try {
    const it =
      place === 'strip' ? stripIn(await inPlace(place)) : sizes.screen.columns ? screenIn(await inPlace(place)) : null
    if (!isSame(drawn[place], it)) {
      // Not in the render, as with the strip's `prepare`.
      if (it?.kind === 'cells') it.lines.forEach(piecesOf)
      drawn[place] = it
      changes[place]++
    }
  } catch (err) {
    logged(err)
  }
  Object.assign(drawings[place], { answered: turn, at: 0 })
  onDrawn()
  // Asked for again meanwhile, maybe by the drawing itself: not without a pause.
  if (asked !== turn) ring(BEAT_MS.screen)
}

const setTrouble = (next: Trouble | null) => {
  trouble = next
  changes.strip++
}

// Told apart from a Claude Code with no party: starting then offers a starter, and nothing is ever brought over.
async function bringOver() {
  setTrouble(null)
  let why = ''
  try {
    if ((await importSave(io, reason => (why = reason))) !== 'failed') return await play()
  } catch (err) {
    logged(err)
    why = messageOf(err)
  }
  setTrouble({ text: `Couldn't bring your party over from Claude Code: ${why}`, isAsking: false })
}

async function play() {
  setTrouble(null)
  await begin()
  redraw()
}

export const game = {
  // Once per app, whichever copy comes first; every copy then calls `beat`, so it goes on when one closes.
  start(outside: Outside) {
    if (host) return
    io = lastingIo(outside)
    host = createHost(io)
    void bringOver()
  },
  /** Every `pace` ms, or seldom while the strip is out of sight and nothing moves: ends the waits that are over. */
  beat,
  /** How long until the leader's next beat: when the next wait ends, or a frame later. */
  pace() {
    const now = io.now()
    const dues = [...waits].map(w => w.due)
    const ended = dues.filter(due => due <= now + EARLY_MS)
    // From when the tick that ends now was due, or each timer's lateness would add to the last one's.
    const from = ended.length ? Math.max(now - SOON_MS, ...ended) : now
    const next = from + BEAT_MS[drawn.screen ? 'screen' : isResting() ? 'asleep' : 'awake']
    nextAt = Math.min(next, ...dues.filter(due => due > now + EARLY_MS))
    return nextAt - now
  },
  // A copy closed: what it was waiting for never comes, and the next one's first beat is not late.
  cutOff() {
    cutAt = io?.now() ?? null
    nextAt = enteredAt = Infinity
  },
  /** What the place shows, for a view `columns` by `rows` cells; 0 columns: it is out of sight, and rests. */
  view(place: Place, columns: number, rows: number): Drawn | null {
    const size = sizes[place]
    if (size.columns !== columns || size.rows !== rows) {
      sizes[place] = { columns, rows }
      // Out of sight till now: hidden, or behind a locked screen.
      if (place === 'strip' && !size.columns) feed.isBack()
      redraw()
    }
    return drawn[place]
  },
  /**
   * @param data on the strip `{ x, y }` in sprite pixels or `{ press }`, a pill's element; on the screen a client's own
   *   key or pointer event, in cells.
   */
  input(place: Place, data: any) {
    if (!engine) return
    // On the game's own beat: what a key starts must outlive the copy it was pressed in, which it may close.
    if (place === 'screen')
      return void io.after(0, () => {
        const client = clients.screen.get(clients.screen.keys()[0] ?? '')
        if (!('key' in data)) client?.pointer(data as ClientPointerEvent)
        else if (client) client.key(data as ClientKeyEvent)
        else {
          const text = typedBy(data)
          if (text) io.fill(text)
        }
        redraw()
      })
    if (data.press) return clients.strip.get(data.press)?.pointer({ type: 'down', button: 'left', x: 0, y: 0 })
    const [x, y] = [Math.floor(data.x), Math.floor(data.y / 2)]
    send('aim', { x, y, fine: { x: data.x, y: data.y / 2 } }).catch(logged)
  },
  /** Closes what the screen shows, whatever it asks: the answer is no. */
  close() {
    const element = drawn.screen?.kind === 'cells' && drawn.screen.element
    if (!element) return
    isSceneShut = element === 'scene'
    io.after(0, () => {
      if (element === 'scene') return redraw()
      send(
        element === 'menu' ? 'edge' : element,
        element === 'menu' ? { x: 0, y: 0 } : { act: 'close' },
        'screen',
      ).catch(logged)
    })
  },
  /** @param columns how wide the answer may be; any width without it. */
  async command(command: string, args: string, columns?: number): Promise<string> {
    if (!engine) return trouble?.text ?? 'The Pokémon are not here yet.'
    try {
      return (await engine.call('command.run', { command, args, presentation: { columns } })).text ?? ''
    } catch (err) {
      logged(err)
      return `Couldn't do that: ${messageOf(err)}`
    }
  },
  /** What can take the place of the last word of a command. */
  async suggest(text: string): Promise<Suggestion[]> {
    const start = text.search(/\S*$/)
    if (!engine) return []
    return (await engine.call('prompt.autocomplete', { text, cursor: text.length, token: text.slice(start), start }))
      .suggestions
  },
  toast: (text: string) => io.toast(text),
  trouble: () => trouble,
  tryAgain: () => void (trouble && bringOver()),
  back: () => setTrouble(trouble && { ...trouble, isAsking: false }),
  startNew: () => setTrouble(trouble && { ...trouble, isAsking: true }),
  /** The yes to what `startNew` asks: starts without Claude Code's party, for good. */
  async confirmNew() {
    if (!trouble?.isAsking) return
    setTrouble(null)
    try {
      await host!.store.set({ key: 'imported', value: true })
      await play()
    } catch (err) {
      setTrouble({ text: `Couldn't start a new game: ${messageOf(err)}`, isAsking: false })
    }
  },
  changes: (place: Place) => changes[place],
  /** The element the screen shows. */
  screen: () => (drawn.screen?.kind === 'cells' ? drawn.screen.element : null),
  state: () => ({ ...(engine ? glance() : {}), trouble, screen: game.screen() }),
}
