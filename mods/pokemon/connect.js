// The entries that make Claude Code and Codex run the mod's hook, put into the person's own file and taken out again as
// text: whatever else is in it keeps every byte. Pi has no such file, but a folder for extensions: it gets one there.
import { isObject } from './game/travel-regions.js'
import { isWindows, messageOf } from './host.js'
                                

                                             
                                  
                                          
export const NAMES = { claude: 'Claude Code', codex: 'Codex', pi: 'Pi' }
const FILES = { claude: 'settings.json', codex: 'hooks.json', pi: 'extensions/pokemon-herdr.js' }

// What each event is asked for; without a matcher all of it. Claude Code tells of a failure by an event of its own.
const EVENTS                                                     = {
  claude: {
    PreToolUse: 'Bash',
    PostToolUse: 'Bash',
    PostToolUseFailure: 'Bash|Edit|Write|NotebookEdit',
    // It has background work reported as its own, so by its state alone a turn may not end for hours.
    Stop: undefined,
  },
  codex: { PreToolUse: '^Bash$', PostToolUse: '^Bash$' },
}
const BOTH                                     = {
  PreCompact: undefined,
  PostCompact: undefined,
  SubagentStart: undefined,
  SubagentStop: undefined,
}

const quoted = (script        ) => `'${script.replaceAll("'", "'\\''")}'`
// Silent and never a failure: outside Herdr, with the mod or Node gone, or whatever the hook does.
const commandOf = (program        , script        ) =>
  `[ -n "$HC_TERMINAL_ID" ] && [ -f ${quoted(script)} ] && ${program} ${quoted(script)} >/dev/null 2>&1 || :`
// Before a command, a look in the shell saves most of Node's starts.
const runOf = (event        , script        ) =>
  event === 'PreToolUse' ? commandOf('sh', script.replace(/hook\.mjs$/, 'before.sh')) : commandOf('node', script)
const entriesOf = (agent        , script        ) =>
  Object.entries({ ...EVENTS[agent], ...BOTH }).map(([event, matcher]) => ({
    event,
    // Claude Code has a second shell there. Only there: entries that change ask to be connected again.
    group: {
      matcher: isWindows() ? matcher?.replace(/^Bash/, 'Bash|PowerShell') : matcher,
      hooks: [{ type: 'command', command: runOf(event, script), async: true, timeout: 10 }],
    },
  }))

// A value of the text: where it stands, and what is in it. `at`: where an item begins, its key included.
                                                                                                    

// The text read last, as each is asked about several times: Herdr ends work of over 500 ms.
let scanned                                          
function scan(text        )       {
  if (scanned?.text === text) return scanned.root
  let i = 0
  const skip = () => {
    const gap = /\s*/y
    gap.lastIndex = i
    i += gap.exec(text) [0].length
  }
  const word = () => {
    const token = /"[^"\\]*(?:\\.[^"\\]*)*"|[^\s,:\]}]+/y
    token.lastIndex = i
    const [found] = token.exec(text) 
    i += found.length
    return found
  }
  const value = (at        , key         )       => {
    skip()
    const span       = { at, start: i, end: 0, key, items: [], isList: text[i] === '[' }
    if (text[i] !== '{' && !span.isList) word()
    else {
      i++
      for (skip(); !']}'.includes(text[i] ); skip()) {
        if (text[i] === ',') (i++, skip())
        const from = i
        if (span.isList) span.items.push(value(from))
        else {
          const name = JSON.parse(word())
          skip()
          i++
          span.items.push(value(from, name))
        }
      }
      i++
    }
    span.end = i
    return span
  }
  scanned = { text, root: value(0) }
  return scanned.root
}

// The last of a name counts, as for JSON.parse.
const field = (span                  , key        ) => span?.items.findLast(item => item.key === key)

function check(config        ) {
  if (config.startsWith('\ufeff'))
    throw new Error('starts with a byte order mark. Save it as plain UTF-8, then try again')
  try {
    return JSON.parse(config)
  } catch {
    throw new Error("isn't valid JSON (a comment or a comma too many is enough). Correct it, then try again")
  }
}

const newlineOf = (text        ) => (text.includes('\r\n') ? '\r\n' : '\n')

// How the file is written, for what goes into it.
function styleOf(text        , root = scan(text)) {
  const isOneLine = root.items.length > 0 && !text.trim().includes('\n')
  const unit = /\n([ \t]+)\S/.exec(text)?.[1] ?? '  '
  const pad = (depth        ) => (isOneLine ? '' : newlineOf(text) + unit.repeat(depth))
  const json = (value        , depth        ) =>
    isOneLine ? JSON.stringify(value) : JSON.stringify(value, null, unit).replaceAll('\n', pad(depth))
  return { isOneLine, pad, json }
}

function add(text        , event        , group        )         {
  const root = scan(text)
  const hooks = field(root, 'hooks')
  const list = field(hooks, event)
  const { isOneLine, pad, json } = styleOf(text, root)
  // What is made here ends in a space of some kind, as no container that stood empty before does: see `take`.
  const list1 = (depth        ) => `[${pad(depth + 1)}${json(group, depth + 1)}${pad(depth) || ' '}]`
  const named = (key        , value        ) => `${JSON.stringify(key)}:${isOneLine ? '' : ' '}${value}`
  const [into, depth, item] = list
    ? [list, 2, json(group, 3)]
    : hooks
      ? [hooks, 1, named(event, list1(2))]
      : [root, 0, named('hooks', `{${pad(2)}${named(event, list1(2))}${pad(1) || ' '}}`)]
  const last = into.items.at(-1)
  const cut = last ? last.end : into.end - 1
  return `${text.slice(0, cut)}${last ? ',' : ''}${pad(depth + 1)}${item}${text.slice(cut)}`
}

// Takes one item out, with what `add` put before it.
function take(text        , from      , item      )         {
  const i = from.items.indexOf(item)
  const next = from.items[i + 1]
  if (i > 0) return text.slice(0, from.items[i - 1] .end) + text.slice(item.end)
  if (next) return text.slice(0, item.at) + text.slice(next.at)
  const before = text.slice(from.start + 1, item.at)
  const line = before.search(/\r?\n[^\n]*$/)
  return text.slice(0, line < 0 ? item.at : from.start + 1 + line) + text.slice(item.end)
}
const isMade = (text        , span      ) =>
  span.items.length === 1 && text.slice(span.items[0] .end, span.end - 1) !== ''

// Claude Code writes its file anew with the keys in an order of its own, which changes nothing.
const inOrder = (entry        ) =>
  JSON.stringify(entry, (_, v) => (isObject(v) ? Object.fromEntries(Object.entries(v).sort()) : v))

/** The text with the entries in it: the same text if it has them. Throws, in words for the person, what it can't take. */
export function connect(config        , agent        , script        )         {
  const isEmpty = !config.trim()
  const { hooks } = isEmpty ? {} : (check(config) ?? { hooks: null })
  const entries = entriesOf(agent, script)
  const lists = isObject(hooks) ? entries.map(({ event }) => hooks[event]).filter(list => list !== undefined) : []
  if (
    (!isEmpty && !isObject(check(config))) ||
    (hooks !== undefined && !isObject(hooks)) ||
    !lists.every(Array.isArray)
  )
    throw new Error(
      "is valid JSON, but its hooks aren't written as the agent's own documentation has them. Correct or remove them, then try again",
    )
  // One of ours beside another, the person's or our own, goes first: the one that has a group to itself is renewed.
  let text = isEmpty ? '{}' : remove(config, agent, (_, { handlers }) => handlers.items.length === 1)
  for (const { event, group } of entries) {
    const span = aloneIn(text, event)
    if (!span) text = add(text, event, group)
    // Where it stands: Codex trusts the hooks after it by their places.
    else if (inOrder(read(text, span)) !== inOrder(group))
      text = text.slice(0, span.start) + styleOf(text).json(group, 3) + text.slice(span.end)
  }
  const isKept = (text        , { list, group }      ) =>
    entries.some(({ event }) => event === list.key) && aloneIn(text, list.key )?.at === group.at
  text = remove(text, agent, isKept)
  return isEmpty ? `${text.slice(0, -1)}\n}\n` : text
}

/** The text without them. */
export function disconnect(config        , agent        )         {
  if (!config.trim()) return config
  check(config)
  return remove(config, agent, () => false)
}

function remove(text        , agent        , isKept                                       )         {
  for (;;) {
    const spot = [...handlersIn(text)].findLast(s => isOurs(text, s.handler) && !isKept(text, s))
    if (!spot) return text
    const { root, hooks, list, group, handlers, handler } = spot
    // Codex trusts a hook by its place, and then doesn't run one that moved up: ours, emptied, keeps the place.
    const isPlace = agent === 'codex' && list.items.at(-1) !== group
    text =
      handlers.items.length > 1 || isPlace
        ? take(text, handlers, handler)
        : !isMade(text, list)
          ? take(text, list, group)
          : !isMade(text, hooks)
            ? take(text, hooks, list)
            : take(text, root, hooks)
  }
}

                                                                                      
function* handlersIn(text        )                  {
  const root = scan(text)
  const hooks = field(root, 'hooks')
  for (const list of hooks?.items ?? [])
    for (const group of list.isList ? list.items : []) {
      const handlers = field(group, 'hooks')
      for (const handler of handlers?.items ?? [])
        yield { root, hooks: hooks , list, group, handlers: handlers , handler }
    }
}
const read = (text        , { start, end }      ) => JSON.parse(text.slice(start, end))
// By the end of its path: the mod may have moved, or be in another Herdr's home, and one entry is enough.
const isOurs = (text        , handler      ) =>
  /\/mods\/pokemon\/(hook\.mjs|before\.sh)' /.test(read(text, handler)?.command)
// The first of ours for an event in a group of its own.
const aloneIn = (text        , event        ) =>
  [...handlersIn(text)].find(
    ({ hooks, list, handlers, handler }) =>
      list === field(hooks, event) && handlers.items.length === 1 && isOurs(text, handler),
  )?.group
// The person's own, each with its place.
const theirsIn = (text        ) =>
  [...handlersIn(text)]
    .filter(({ handler }) => !isOurs(text, handler))
    .map(({ list, group, handlers, handler }) =>
      [list.key, list.items.indexOf(group), handlers.items.indexOf(handler)].join(),
    )
    .join(' ')

// An extension of ours is known by how it begins.
const MARK = '// Made by “Pokémon: connect agents”'
/**
 * Pi's extension. What it does is in the mod, so an update of the mod needs no other file here. Not a letter of it is
 * changed without need: whoever is connected would have to connect again.
 */
export const extensionOf = (script        ) => `${MARK} in Herdr.
// “Pokémon: disconnect agents” takes it away again.
// It tells your Pokémon how Pi's commands went.
// Outside Herdr, or without the mod, it does nothing.
import { pathToFileURL } from 'url'

const MOD = ${JSON.stringify(script.replace(/hook\.mjs$/, 'pi.mjs'))}

export default async function (pi) {
  if (!process.env.HC_TERMINAL_ID) return
  try {
    const mod = await import(pathToFileURL(MOD).href)
    mod.default(pi)
  } catch {}
}
`
function connectPi(text        , script        ) {
  if (text.trim() && !text.startsWith(MARK)) throw new Error("isn't the mod's. Give it another name, then try again")
  return extensionOf(script)
}
const disconnectPi = (text        ) => (text.startsWith(MARK) ? null : text)

export const TRUST =
  'If nothing happens, trust it: start Codex again, type /hooks there and press t to trust these entries.'
                    
              
          
              
                                           
                 
                                 
                  
                     
                             
                     
                                                                               
                
 
                                                                                            

// Herdr puts a new file in the old one's place: a link would become a plain file, and one closed to writing would open.
const LOOK = `f=$1 d=\${1%/*}
if [ ! -d "$d" ]; then echo absent
elif [ -L "$f" ]; then echo link
elif [ ! -w "$d" ]; then echo closed
elif [ ! -e "$f" ]; then echo new
elif [ -f "$f" ] && [ -O "$f" ] && [ -r "$f" ] && [ -w "$f" ]; then echo ok
else echo closed; fi`

/** What stands at the path: 'ok', 'new', 'link', 'closed' to writing, or 'absent' with its folder. */
export const stateOf = async (io                  , file        ) =>
  (await io.exec('sh', ['-c', LOOK, 'sh', file], { timeout: 5000 })).stdout.trim()

async function nodeRefusal(io     ) {
  const said = await io.exec('node', ['--version'], { timeout: 5000 }).catch(() => null)
  const [version, major, minor] = /^v(\d+)\.(\d+)\S*/.exec(said?.stdout ?? '') ?? []
  if (Number(major) > 22 || (Number(major) === 22 && Number(minor) >= 18)) return
  return `The hook runs on Node.js 22.18 or newer, and ${version ? `this computer has ${version}` : 'Herdr finds none on this computer'}. ${version ? 'Install it, then try again.' : 'Install it, then quit Herdr and open it again.'}`
}

/** What a yes would do to the agent's file. Writes nothing. */
export async function planFor(io     , agent       , how     )                {
  const name = NAMES[agent]
  const dir = { claude: io.claudeDir, codex: io.codexDir, pi: io.piDir }[agent]
  const file = `${dir}/${FILES[agent]}`
  const plan       = { agent, how, file, entries: '', text: null, next: '', moves: false }
  if (agent === 'pi') plan.entries = extensionOf(io.hook)
  else {
    const hooks = Object.fromEntries(entriesOf(agent, io.hook).map(({ event, group }) => [event, [group]]))
    plan.entries = JSON.stringify({ hooks }, null, 2)
  }
  const no = (refusal        ) => ({ ...plan, refusal })
  // It runs them with PowerShell there, or cmd.exe where that is missing, and neither can read the entries.
  if (agent === 'codex' && how === 'connect' && isWindows())
    return no(
      "Codex can't be connected on Windows yet: it runs hooks in a way the mod's don't work with. Its finished turns and commits still earn XP.",
    )
  try {
    const isOut = how === 'disconnect'
    let at = await stateOf(io, file)
    // Pi makes no folder for its extensions: it is made with the file.
    if (agent === 'pi' && at === 'absent') {
      at = await stateOf(io, file.replace(/\/[^/]*$/, ''))
      // A plain file in the folder's place.
      if (at === 'ok') at = 'closed'
    }
    if (at === 'absent')
      return no(isOut ? `${name} isn't connected.` : `There is no folder ${dir}. Start ${name} once, then try again.`)
    if (at === 'link')
      return no(
        `The file is a link to another one, and is left alone. Put the file itself in its place, ${how}, then link it again.`,
      )
    if (at !== 'new' && at !== 'ok')
      return no("The file can't be changed: it, or its folder, is closed to writing. Allow it, then try again.")
    const text = await io.read(file)
    const was = text ?? ''
    // Pi runs ours with a line of the person's on top all the same, and beside another of ours it would tell twice.
    if (agent === 'pi' && !was.startsWith(MARK) && was.includes('/mods/pokemon/pi.mjs'))
      throw new Error(
        `was changed by hand, and is left alone: Pi still runs it. Delete it yourself, then ${isOut ? 'type /reload in each Pi that is open' : 'try again'}`,
      )
    // What goes is what is there, whatever a person made of it.
    if (agent === 'pi' && isOut) plan.entries = was
    const put = () => (agent === 'pi' ? connectPi(was, io.hook) : connect(was, agent, io.hook))
    const next = !isOut ? put() : agent === 'pi' ? disconnectPi(was) : disconnect(was, agent)
    if (next === was)
      return no(`${name} ${isOut ? "isn't" : 'is already'} connected.${!isOut && agent === 'codex' ? ` ${TRUST}` : ''}`)
    const refusal = isOut ? undefined : await nodeRefusal(io)
    if (refusal) return no(refusal)
    return {
      ...plan,
      text,
      next,
      moves: agent === 'codex' && !!text?.trim() && theirsIn(text) !== theirsIn(next ),
    }
  } catch (err) {
    return no(`The file ${messageOf(err)}. Nothing was written.`)
  }
}

/** The yes to a plan. Throws, with nothing written, when the file isn't what the plan was made on. */
export async function apply(io     , plan      )                {
  const now = await planFor(io, plan.agent, plan.how)
  if (now.refusal) throw new Error(now.refusal)
  if (now.text !== plan.text || now.next !== plan.next)
    throw new Error(`The file has changed meanwhile. Nothing was written. Choose “Pokemon: ${plan.how} agents” again.`)
  if (plan.next !== null) return io.write(plan.file, plan.next, plan.text)
  const { code, stderr } = await io.exec('rm', [plan.file], { timeout: 5000 })
  if (code) throw new Error(`The file can't be deleted: ${stderr?.trim()}`)
}
