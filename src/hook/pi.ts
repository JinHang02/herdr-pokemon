// What the file in Pi's extensions folder runs, inside Pi: it tells the hook beside it of each command, in the words of
// Claude Code. Pi waits for its extensions, so nothing here waits, throws or answers.
import { spawn } from 'node:child_process'

type Call = { toolCallId: string; toolName: string }
type End = Call & {
  // Missing when the tool never ran: refused, or stopped before it began.
  durationMs?: number
  isError: boolean
  result?: { content?: { text?: string }[]; structuredContent?: { output?: unknown } }
}
type Context = { mode: string; signal?: AbortSignal }
type Pi = { on(event: string, handler: (e: any, ctx: Context) => void): void }

const TOOLS = new Map([
  ['bash', 'Bash'],
  ['powershell', 'PowerShell'],
  ['edit', 'Edit'],
  ['write', 'Write'],
])
// Pi has no subagents of its own: its example, and extensions made after it, call their tool so.
const HELPER = 'subagent'
// The words of before.sh, for the same reason.
const LONG =
  /test|build|lint|typecheck|tsc|ruff|mypy|pyright|make|gradle|mvn|cargo|jest|mocha|rspec|phpunit|tox|nox|npm|yarn|bun|vet/

const hook = (payload: string) =>
  new Promise<void>(done => {
    // In the mod's folder: once that is gone, no Node starts for nothing.
    const child = spawn('node', ['hook.mjs'], {
      cwd: import.meta.dirname,
      stdio: ['pipe', 'ignore', 'ignore'],
      timeout: 10_000,
      windowsHide: true,
    })
    child.on('error', () => done()).on('exit', () => done())
    child.stdin.on('error', () => {})
    child.stdin.end(payload)
    child.unref()
  })

export default function (pi: Pi) {
  const inputs = new Map<string, { command?: unknown }>()
  // One after another: the end of something quick must not be written before its start.
  let last = Promise.resolve()
  const tell = (name: string, more: object = {}) => {
    const payload = JSON.stringify({ hook_event_name: name, ...more })
    last = last.then(() => hook(payload)).catch(() => {})
  }
  // The Pi of a subagent runs in the same terminal, and what it does is its own: only the one on the screen tells.
  const on = <E>(event: string, handler: (e: E, ctx: Context) => void) =>
    pi.on(event, (e, ctx) => {
      try {
        if (ctx.mode === 'tui') handler(e, ctx)
      } catch {}
    })

  on<Call & { args: { command?: unknown } }>('tool_execution_start', ({ toolCallId, toolName, args }) => {
    if (toolName === HELPER) return tell('SubagentStart', { agent_type: HELPER })
    const tool_name = TOOLS.get(toolName)
    if (!tool_name) return
    // Of an edit no more than that it was one.
    const tool_input = { command: args.command }
    inputs.set(toolCallId, tool_input)
    if (LONG.test(String(args.command))) tell('PreToolUse', { tool_name, tool_input })
  })
  on<End>('tool_execution_end', ({ toolCallId, toolName, isError, durationMs, result }, { signal }) => {
    if (toolName === HELPER) return tell('SubagentStop', { agent_type: HELPER })
    const tool_input = inputs.get(toolCallId)
    inputs.delete(toolCallId)
    if (!tool_input || (tool_input.command === undefined && !isError)) return
    // The model is shown the last 50 KB alone.
    const all = result?.structuredContent?.output
    const text = typeof all === 'string' ? all : (result?.content ?? []).map(part => part.text ?? '').join('\n')
    const call = { tool_name: TOOLS.get(toolName), tool_input }
    if (isError)
      tell('PostToolUseFailure', { ...call, error: text, is_interrupt: durationMs === undefined || signal?.aborted })
    else tell('PostToolUse', { ...call, tool_response: { stdout: text } })
  })
  on('session_before_compact', () => tell('PreCompact'))
  on('session_compact', () => tell('PostCompact'))
  on('session_compact_failed', () => tell('PostCompact'))
}
