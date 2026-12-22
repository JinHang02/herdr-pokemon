// What a hook's payload means to the game: the outcome alone, never the command, its output or a path.
import { classify, isTestOrBuild, testVerdict } from '../game/reactions'
import { XP } from '../game/save'
import type { Happening } from '../game/scene'

export type Shown = Happening | 'clone-start' | 'clone-end'
export type Outcome = {
  t: number
  terminal: string
  happenings: Shown[]
  // What earns: how much is for the game to say, not for a file anyone can write.
  tests?: true
  commit?: string
  // Plain commands failed in a row, for the next call to count on from.
  streak?: number
}

const PLAIN: Record<string, Shown> = {
  PreCompact: 'compact-start',
  PostCompact: 'compact-end',
  SubagentStart: 'clone-start',
  SubagentStop: 'clone-end',
}
// `[main 1a2b3c4] message`
const COMMIT_ID = /^\[[^\]\n]+ ([0-9a-f]{7,40})\] /m
// Codex gives a command's output and not whether it failed: these show only when the output proves them.
const PROOF: Partial<Record<Shown, RegExp>> = {
  push: /^\s.*\S -> \S/m,
  boxes: /\badded \d+ package|\bup to date\b|Successfully installed|already satisfied|\bInstalled \d+|^Done in |Bundle complete/m,
  stash: /^Saved working directory/m,
  rebase: /^Successfully rebased/m,
  sparkle: /^\s*$|All checks passed|no issues found/,
}

const recordOf = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
const textOf = (value: unknown) => (typeof value === 'string' ? value : '')

/** @param streak plain commands of this terminal failed in a row before this call. */
export function outcomeOf(payload: unknown, env: { HC_TERMINAL_ID?: string }, streak: number): Outcome | null {
  const terminal = env.HC_TERMINAL_ID ?? ''
  if (!/^[\w:.-]{1,64}$/.test(terminal)) return null
  const e = recordOf(payload)
  const event = textOf(e.hook_event_name)
  const of = (happenings: Shown[], more?: Partial<Outcome>): Outcome => ({ t: Date.now(), terminal, happenings, ...more })
  if (event.startsWith('Subagent') && PLAIN[event]) return of([PLAIN[event]])
  // What a subagent does is its own.
  if (e.agent_id) return null
  if (Object.hasOwn(PLAIN, event)) return of([PLAIN[event]!])

  const tool = textOf(e.tool_name)
  const input = recordOf(e.tool_input)
  const command = tool === 'Bash' ? textOf(input.command) : undefined
  if (command === '') return null
  const isLong = command !== undefined && isTestOrBuild(command)
  if (event === 'PreToolUse') return isLong ? of(['boulder-start']) : null
  const isFailure = event === 'PostToolUseFailure'
  if (!isFailure && event !== 'PostToolUse') return null
  const end: Shown[] = isLong ? ['boulder-end'] : []

  const result = recordOf(e.tool_response)
  // Still running in the background, how it went isn't known; stopped by the person, it says nothing either.
  if (input.run_in_background || result.backgroundTaskId || result.interrupted || e.is_interrupt) return isLong ? of(end) : null
  const isUntold = typeof e.tool_response === 'string'
  const output = textOf(isFailure ? e.error : e.tool_response) || [result.stdout, result.stderr].map(textOf).join('\n')
  const verdict = isUntold && testVerdict(output)
  const outcome = classify(tool, command, isFailure || verdict === 'failed', isUntold ? 0 : streak, output)

  const isTests = outcome.xp % XP.commit === XP.tests && (!isUntold || verdict === 'passed')
  // One that prints no id is git's to see once the turn ends.
  const commit = outcome.xp >= XP.commit ? COMMIT_ID.exec(output)?.[1] : undefined
  const happenings = outcome.happenings.filter(h => (h === 'cheer' ? isTests || commit : !isUntold || (PROOF[h]?.test(output) ?? true)))
  const isCounted = !isUntold && (streak > 0 || outcome.streak > 0)
  if (!happenings.length && !isLong && !(isCounted && outcome.streak !== streak)) return null
  return of([...end, ...happenings], { ...(isTests && { tests: true }), ...(commit && { commit }), ...(isCounted && { streak: outcome.streak }) })
}
