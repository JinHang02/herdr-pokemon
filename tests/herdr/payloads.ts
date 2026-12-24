// What each agent hands its hooks: Claude Code's in the shape its page of 2.1.355 gives, Codex's as codex-cli 0.180.0
// handed them over (codex.json, with the folders renamed). Codex gives a command's last output as one text and never says
// whether it failed: its log of the session does.
import fs from 'node:fs'

type Recorded = { payload: Record<string, any>; log?: any }
export const CODEX: Record<string, Recorded> = JSON.parse(
  fs.readFileSync(new URL('./codex.json', import.meta.url), 'utf8'),
)
const { session_id, turn_id, transcript_path, cwd, model, permission_mode, tool_use_id } = CODEX.passed!.payload
export type Agent = 'claude' | 'codex'
export type Run = { command: string; output?: string; fails?: boolean; more?: object }

const common = {
  claude: {
    session_id: 'abc123',
    prompt_id: '550e8400',
    transcript_path: '/Users/nobody/.claude/projects/x/t.jsonl',
    cwd: '/Users/nobody/project',
  },
  codex: { session_id, turn_id, transcript_path, cwd, model },
}
const uses = {
  claude: { permission_mode: 'default', tool_use_id: 'toolu_01ABC123' },
  codex: { permission_mode, tool_use_id },
}

export const event = (agent: Agent, name: string, more: object = {}) => ({
  ...common[agent],
  hook_event_name: name,
  ...more,
})
export const before = (agent: Agent, command: string, more: object = {}) =>
  event(agent, 'PreToolUse', {
    ...uses[agent],
    tool_name: 'Bash',
    tool_input: { command, ...(agent === 'claude' && { description: 'Run it' }) },
    ...more,
  })
export function after(agent: Agent, { command, output = '', fails = false, more }: Run) {
  const call = { ...uses[agent], tool_name: 'Bash', tool_input: { command } }
  if (agent === 'codex') return event(agent, 'PostToolUse', { ...call, tool_response: output, ...more })
  return fails
    ? event(agent, 'PostToolUseFailure', {
        ...call,
        error: `Exit code 1\n${output}`,
        is_interrupt: false,
        duration_ms: 4187,
        ...more,
      })
    : event(agent, 'PostToolUse', {
        ...call,
        tool_response: { stdout: output, stderr: '', interrupted: false, isImage: false },
        duration_ms: 12,
        ...more,
      })
}

/** The line of Codex's log for such a command. */
export function logOf({ output = '', fails = false }: Run, id: string = tool_use_id) {
  const log = structuredClone(CODEX.passed!.log)
  Object.assign(log.payload.item, { id, aggregated_output: output, exit_code: fails ? 1 : 0 })
  return JSON.stringify(log)
}

export const ID = '1a2b3c4d5e6f'
export const COMMIT = `[main ${ID.slice(0, 7)}] secret message\n 1 file changed, 1 insertion(+)`
// A command of each happening, with what it really prints.
export const RUNS: Record<string, Run> = {
  passed: { command: 'npm test', output: 'Tests:       5 passed, 5 total' },
  failed: { command: 'npm test', output: 'Tests:       1 failed, 4 passed, 5 total', fails: true },
  commit: { command: 'git commit -am "secret message"', output: COMMIT },
  push: { command: 'git push', output: 'To github.com:x/y.git\n   1a2b3c4..5d6e7f8  main -> main' },
  boxes: { command: 'npm install left-pad', output: 'added 12 packages, and audited 13 packages in 2s' },
  conflict: {
    command: 'git merge side',
    output:
      'CONFLICT (content): Merge conflict in a.ts\nAutomatic merge failed; fix conflicts and then commit the result.',
    fails: true,
  },
  stash: { command: 'git stash', output: 'Saved working directory and index state WIP on main: 1a2b3c4 x' },
  rebase: { command: 'git rebase main', output: 'Successfully rebased and updated refs/heads/side.' },
  lint: { command: 'ruff check .', output: 'All checks passed!' },
  rm: { command: 'rm -rf build' },
}
