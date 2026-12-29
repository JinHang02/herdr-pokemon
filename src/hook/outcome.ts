// What a hook's payload means to the game: the outcome alone, never the command, its output or a path.
import { stripVTControlCharacters } from 'node:util'
import { classify, isTestOrBuild, newCommits, OMITTED, says } from '../game/reactions'
import { XP } from '../game/save'
import type { Happening } from '../game/scene'

export type Shown = Happening | 'clone-start' | 'clone-end'
export type Outcome = {
  t: number
  terminal: string
  happenings: Shown[]
  // What earns: how much is for the game to say, not for a file anyone can write.
  // 'subagent': a subagent ran them. A game still open from before this word pays nothing for it.
  tests?: true | 'subagent'
  // The ids of the commits it made, a space between two.
  commit?: string
  // The main agent has finished one.
  reply?: true
  // Plain commands failed in a row, for the next call to count on from.
  streak?: number
  // Of a Codex: its folder, by `folderKey`.
  folder?: string
}

const PLAIN: Record<string, Shown> = {
  PreCompact: 'compact-start',
  PostCompact: 'compact-end',
  SubagentStart: 'clone-start',
  SubagentStop: 'clone-end',
}
// What git prints for a commit: `[main 1a2b3c4] message`, then what changed. The first line alone could be anyone's, and
// of its id no more is taken than tells it apart. A date between the two is of a commit made over: amended, picked, reverted.
const COMMIT_ID =
  /^\[(?:detached HEAD|\S+)(?: \(root-commit\))? ([0-9a-f]{7})[0-9a-f]{0,33}\] .*\n(?: Author: .*\n)?( Date: .*\n)? \d+ files? changed\b/gm
// Where it isn't known whether a command failed, these show only when the output proves them.
const PROOF: Partial<Record<Shown, RegExp>> = {
  push: /^\s.*\S -> \S/m,
  boxes:
    /\badded \d+ package|\bup to date\b|Successfully installed|already satisfied|\bInstalled \d+|^Done in |Bundle complete/m,
  stash: /^Saved working directory/m,
  rebase: /^Successfully rebased/m,
  sparkle: /^\s*$|All checks passed|no issues found/,
}

const recordOf = (value: unknown) =>
  (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
const textOf = (value: unknown) => (typeof value === 'string' ? value : '')

// Both ends of a long text: on an odd one, what reads it takes the square of its length.
const ends = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most / 2)}\n${text.slice(-most / 2)}` : text
// Turbo puts the task before each line of a runner: `web:test: Tests:  5 passed`.
const plain = (text: string) =>
  stripVTControlCharacters(text)
    // The two others that end a line for a pattern: a long row of them takes one the square of its length.
    .replace(/\r\n?|[\u2028\u2029]/g, '\n')
    .replace(/^[^\s:]+:test\S*: /gm, '')
const HALF = 30_000
// Both ends of a long output in whole lines, and of its middle the piece that forbids a pass: one with a failure, else
// one where the agent left some out. Of a line cut in two, neither part says what the line did.
function read(said: string) {
  if (said.length <= 2 * HALF) return plain(said)
  const from = said.indexOf('\n', said.length - HALF) + 1 || said.length - HALF
  const [first, ...middle] = said
    .slice(0, from)
    .match(/[^]{1,30000}(?:\n|$)|[^]{1,30000}/g)!
    .map(plain)
  const bad = middle.find(piece => says('failed', piece)) ?? middle.find(piece => OMITTED.test(piece)) ?? ''
  return first + bad + plain(said.slice(from))
}

/**
 * Codex's message has only what a command printed last, and not whether it failed; its log of the session has both. Its
 * shape is no promise of Codex's: without what is looked for, the message stays as it is.
 */
export function withEnd(payload: unknown, log: string): unknown {
  const e = recordOf(payload)
  if (e.hook_event_name !== 'PostToolUse') return payload
  const id = textOf(e.tool_use_id)
  const line = log.split('\n').findLast(l => l.includes('"CommandExecution"') && l.includes(`"${id}"`))
  try {
    const { item } = JSON.parse(line ?? '').payload
    const { exit_code: code, aggregated_output: output } = item
    if (item.type !== 'CommandExecution' || item.id !== id || !Number.isInteger(code) || typeof output !== 'string')
      return payload
    return code
      ? { ...e, hook_event_name: 'PostToolUseFailure', error: output }
      : { ...e, tool_response: { stdout: output } }
  } catch {
    return payload
  }
}

/** @param streak plain commands of this terminal failed in a row before this call. */
export function outcomeOf(payload: unknown, env: { HC_TERMINAL_ID?: string }, streak: number): Outcome | null {
  const terminal = env.HC_TERMINAL_ID ?? ''
  if (!/^[\w:.-]{1,64}$/.test(terminal)) return null
  const e = recordOf(payload)
  const event = textOf(e.hook_event_name)
  const of = (happenings: Shown[], more?: Partial<Outcome>): Outcome => ({
    t: Date.now(),
    terminal,
    happenings,
    ...more,
  })
  // The agent's own helpers, a side question say, have no type: they end and never started.
  if (event === 'SubagentStop' && e.agent_type === '') return null
  if (event.startsWith('Subagent') && PLAIN[event]) return of([PLAIN[event]])
  // What a subagent does is its own, but for tests that pass by the main agent's own proof.
  if (e.agent_id) return outcomeOf({ ...e, agent_id: '' }, env, 0)?.tests ? of([], { tests: 'subagent' }) : null
  if (Object.hasOwn(PLAIN, event)) return of([PLAIN[event]!])
  // One that a Stop hook of the person's sends on stops again: it was told the first time.
  if (event === 'Stop') return e.stop_hook_active ? null : of([], { reply: true })

  // Claude Code's second shell, on Windows.
  const tool = textOf(e.tool_name).replace(/^PowerShell$/, 'Bash')
  const input = recordOf(e.tool_input)
  const command = tool === 'Bash' ? ends(textOf(input.command), 16_000) : undefined
  if (command === '') return null
  const isLong = command !== undefined && isTestOrBuild(command)
  if (event === 'PreToolUse') return isLong ? of(['boulder-start']) : null
  const isFailure = event === 'PostToolUseFailure'
  if (!isFailure && event !== 'PostToolUse') return null
  const end: Shown[] = isLong ? ['boulder-end'] : []

  const result = recordOf(e.tool_response)
  // Still running in the background, how it went isn't known; stopped by the person, it says nothing either.
  if (input.run_in_background || result.backgroundTaskId || result.interrupted || e.is_interrupt)
    return isLong ? of(end) : null
  // Claude Code is known by its own field: whatever another agent gives, it has to prove.
  const isUntold = !isFailure && typeof result.stdout !== 'string'
  const said = textOf(isFailure ? e.error : e.tool_response) || [result.stdout, result.stderr].map(textOf).join('\n')
  // Claude Code tells in fields that it gives the start of a long output alone, and that it saw tests fail behind a pipe
  // or a `;`: here in the words others have for it. No page of its names the second, so without it nothing is proven.
  const output = read(
    said +
      (result.persistedOutputPath ? '\n... [1 characters truncated] ...' : '') +
      (result.hiddenRunFailure === 'tests' ? '\nFAIL' : ''),
  )
  // The count in this terminal may be another agent's.
  const outcome = classify(
    tool,
    command,
    isFailure || (isUntold && says('failed', output)),
    isUntold ? 0 : streak,
    output,
  )

  // Untold, it may be the end of a long run alone, whose failures came before.
  const isTests = outcome.xp % XP.commit === XP.tests && !isUntold
  // One that prints no id is git's to see once the turn ends.
  // Of very many, those that fit in a line of the file.
  const printed = outcome.xp >= XP.commit ? [...output.matchAll(COMMIT_ID)] : []
  // One amended with a new author has no date to tell it by, but its command does. Where not each printed its line, they
  // are git's to see as well.
  const isNew = newCommits(command ?? '')
  const commit = printed
    .filter(([, , date], i) => !date && (isNew.length === printed.length ? isNew[i] : !isNew.includes(false)))
    .slice(-20)
    .map(([, id]) => id)
    .join(' ')
  const happenings = outcome.happenings.filter(h =>
    h === 'cheer' ? isTests || commit : !isUntold || (PROOF[h]?.test(output) ?? true),
  )
  const isCounted = !isUntold && (streak > 0 || outcome.streak > 0)
  if (!happenings.length && !isLong && !(isCounted && outcome.streak !== streak)) return null
  return of([...end, ...happenings], {
    ...(isTests && { tests: true }),
    ...(commit && { commit }),
    ...(isCounted && { streak: outcome.streak }),
  })
}
