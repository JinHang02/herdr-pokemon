// What each agent hands its hooks, in the shape its documentation gives: Claude Code's page of 2.1.355, and Codex's page
// and source at rust-v0.179.0. Codex gives a command's output as one text and never says whether it failed. Pi has events
// in the place of hooks: here as 1.11.0 sends them.
export type Agent = 'claude' | 'codex'
export type Run = {
  command: string
  output?: string
  fails?: boolean
  more?: object
  /** Pi's: what it shows the model, where it isn't all, and null for a tool that gives no more than that. */
  shown?: string
  result?: null
}
type PiEvent = { type: string; [more: string]: unknown }

const common = {
  claude: {
    session_id: 'abc123',
    prompt_id: '550e8400',
    transcript_path: '/Users/nobody/.claude/projects/x/t.jsonl',
    cwd: '/Users/nobody/project',
  },
  codex: {
    session_id: 'thr_123',
    turn_id: 'turn_1',
    transcript_path: '/Users/nobody/.codex/sessions/r.jsonl',
    cwd: '/Users/nobody/project',
    model: 'gpt-5.5-codex',
  },
}
const use = { permission_mode: 'default', tool_use_id: 'toolu_01ABC123' }

let calls = 0
const call = (toolName: string, args: object) => ({
  start: { type: 'tool_execution_start', toolCallId: `call_${++calls}`, toolName, args },
  end: { type: 'tool_execution_end', toolCallId: `call_${calls}`, toolName, durationMs: 12 },
})
function piEvents(name: string): PiEvent[] {
  const helper = { toolCallId: 'call_sub', toolName: 'subagent', isError: false }
  const events: Record<string, PiEvent> = {
    PreCompact: { type: 'session_before_compact', reason: 'threshold' },
    PostCompact: { type: 'session_compact', reason: 'threshold' },
    SubagentStart: { type: 'tool_execution_start', ...helper },
    SubagentStop: { type: 'tool_execution_end', ...helper, durationMs: 9 },
  }
  if (name !== 'PostToolUseFailure') return [events[name]!]
  const { start, end } = call('edit', { path: 'x' })
  return [start, { ...end, result: { content: [{ type: 'text', text: 'No match found.' }] }, isError: true }]
}

export function event(agent: 'pi', name: string, more?: object): PiEvent[]
export function event(agent: Agent, name: string, more?: object): Record<string, unknown>
export function event(agent: Agent | 'pi', name: string, more: object = {}) {
  return agent === 'pi' ? piEvents(name) : { ...common[agent], hook_event_name: name, ...more }
}
export function before(agent: 'pi', command: string, more?: object): PiEvent[]
export function before(agent: Agent, command: string, more?: object): Record<string, unknown>
export function before(agent: Agent | 'pi', command: string, more: object = {}) {
  if (agent === 'pi') return [call('bash', { command }).start]
  return event(agent, 'PreToolUse', {
    ...use,
    tool_name: 'Bash',
    tool_input: { command, ...(agent === 'claude' && { description: 'Run it' }) },
    ...more,
  })
}
function piAfter({ command, output = '', fails = false, shown = output || '(no output)', result }: Run) {
  const { start, end } = call('bash', { command })
  const text = `${shown}${fails && result !== null ? '\n\nCommand exited with code 1' : ''}`
  const all = { output, truncated: false, exit_code: Number(fails), wall_time_seconds: 0 }
  return [
    start,
    {
      ...end,
      result: { content: [{ type: 'text', text }], ...(result !== null && { structuredContent: all }) },
      isError: fails,
    },
  ]
}
export function after(agent: 'pi', run: Run): PiEvent[]
export function after(agent: Agent, run: Run): Record<string, unknown>
export function after(agent: Agent | 'pi', run: Run) {
  if (agent === 'pi') return piAfter(run)
  const { command, output = '', fails = false, more } = run
  const call = { ...use, tool_name: 'Bash', tool_input: { command } }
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
