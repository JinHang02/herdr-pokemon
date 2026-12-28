import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'

import { folderKey } from '../../src/hook/folder'
import { outcomeOf, withEnd } from '../../src/hook/outcome'
import { after, afterLong, before, CODEX, COMMIT, event, ID, logOf, RUNS } from './payloads'
import type { Agent, Run } from './payloads'
import { CASES } from './verdicts'

const AGENTS = ['claude', 'codex'] as const
const env = { HC_TERMINAL_ID: 't7' }
const of = (payload: unknown, streak = 0) => {
  const outcome = outcomeOf(payload, env, streak)
  if (!outcome) return null
  const { t, terminal, ...rest } = outcome
  assert.ok(Math.abs(Date.now() - t) < 1000)
  assert.equal(terminal, 't7')
  return rest
}
const ran = (agent: Agent, run: Run, streak?: number) =>
  of(agent === 'codex' ? withEnd(after(agent, run), logOf(run)) : after(agent, run), streak)
// Without its log.
const untold = (run: Run, streak?: number) => of(after('codex', run), streak)
const says = (agent: Agent, command: string, output = '', fails = false) =>
  ran(agent, { command, output, fails })?.happenings ?? []

for (const agent of AGENTS) {
  test(`${agent}: each happening comes from the payload of its command`, () => {
    const got = Object.fromEntries(Object.entries(RUNS).map(([name, run]) => [name, ran(agent, run)]))
    assert.deepEqual(got, {
      passed: { happenings: ['boulder-end', 'cheer'], tests: true },
      failed: { happenings: ['boulder-end', 'tool-error'] },
      commit: { happenings: ['cheer'], commit: ID.slice(0, 7) },
      push: { happenings: ['push'] },
      boxes: { happenings: ['boxes'] },
      // The merge failed: that is one of three that make a faint.
      conflict: { happenings: ['confused'], streak: 1 },
      stash: { happenings: ['stash'] },
      rebase: { happenings: ['rebase'] },
      lint: { happenings: ['boulder-end', 'sparkle'] },
      rm: { happenings: ['eyes'] },
    })
    assert.equal(ran(agent, { command: 'ls' }), null)
    assert.equal(ran(agent, { command: 'cat report.txt', output: '3 passed' }), null)
  })

  test(`${agent}: a run of tests pays when it passed and faints when it failed, or nothing tells how it went`, () => {
    // Better not paid than paid wrongly: nothing tells that these passed.
    const silent = ['a commit refused after', 'nothing printed']
    for (const [name, went, command, output, exit] of CASES) {
      const got = ran(agent, { command, output, fails: !!exit })
      const title = `${name} (${went}): ${command}`
      if (got?.happenings.includes('tool-error')) assert.equal(went, 'failed', title)
      if (went !== 'passed') assert.ok(!got?.tests, title)
      else if (!silent.includes(name)) assert.ok(got?.tests, title)
      const alone = untold({ command, output })
      if (alone?.happenings.includes('tool-error')) assert.equal(went, 'failed', title)
      assert.ok(!alone?.tests, title)
    }
  })

  test(`${agent}: what else the command prints before or after its tests changes nothing of how they went`, () => {
    for (const [name, went, command, output, exit] of CASES)
      for (const [as, printed] of [
        [`echo "== tests"; ${command}`, `== tests\n${output}`],
        [`npm run build 2>&1 | tail -2 && ${command}`, `> tsc -p .\nbuilt in 2 s\n${output}`],
        [`${command}; ls`, `${output}\na.txt\nb.txt`],
        [`${command}; ${command}`, `${output}\n${output}`],
      ] as const) {
        // A grep for something else between the two is taken for one of the first's, and of two runs with something cut
        // off the last line of one doesn't tell of the other.
        if (
          exit ||
          !output ||
          (as === `${command}; ${command}` && /^ls \| grep|turbo test (?:\| tail -9|2>&1)/.test(command))
        )
          continue
        const got = ran(agent, { command: as, output: printed })
        assert.equal(!!got?.tests, went === 'passed', `${name} (${went}): ${as}`)
        if (got?.happenings.includes('tool-error')) assert.equal(went, 'failed', `${name}: ${as}`)
      }
  })

  test(`${agent}: a test or a build is told as it starts, any other command is not`, () => {
    assert.deepEqual(of(before(agent, 'cd x && npm run build')), { happenings: ['boulder-start'] })
    assert.deepEqual(of(before(agent, 'uv run pytest -q | tail')), { happenings: ['boulder-start'] })
    assert.equal(of(before(agent, 'git push')), null)
  })

  test(`${agent}: compaction and subagents start and end, and of what a subagent does only tests that pass are told`, () => {
    const at = (name: string, more?: object) => of(event(agent, name, more))?.happenings
    assert.deepEqual(at('PreCompact', { trigger: 'auto' }), ['compact-start'])
    assert.deepEqual(at('PostCompact', { trigger: 'auto', compact_summary: 'secret' }), ['compact-end'])
    const sub = { agent_id: 'agent-1', agent_type: 'Explore' }
    assert.deepEqual(at('SubagentStart', sub), ['clone-start'])
    assert.deepEqual(at('SubagentStop', { ...sub, last_assistant_message: 'secret' }), ['clone-end'])
    const passed = { happenings: [], tests: 'subagent' }
    for (const [name, run] of Object.entries(RUNS))
      for (const streak of [0, 2])
        assert.deepEqual(ran(agent, { ...run, more: sub }, streak), name === 'passed' ? passed : null, name)
    // By the main agent's own proof, and a commit in the same call is git's to see.
    for (const [name, , command, output, exit] of CASES) {
      const run = { command, output, fails: Boolean(exit) }
      assert.deepEqual(ran(agent, { ...run, more: sub }), ran(agent, run)?.tests ? passed : null, name)
    }
    assert.deepEqual(
      ran(agent, { command: 'npm test && git commit -m x', output: `5 passed\n${COMMIT}`, more: sub }),
      passed,
    )
    assert.equal(of(before(agent, 'npm test', sub)), null)
    assert.equal(at('PreCompact', sub), undefined)
    // One of the agent's own, a side question say, started no clone.
    assert.equal(at('SubagentStop', { agent_id: 'agent-2', agent_type: '' }), undefined)
    assert.equal(at('SessionStart', { source: 'compact' }), undefined)
  })

  test(`${agent}: a commit without its id is left to git, a test and a commit in one count both`, () => {
    assert.equal(ran(agent, { command: 'git commit -qm x' }), null)
    assert.equal(ran(agent, { command: 'git commit --amend', output: COMMIT }), null)
    assert.deepEqual(ran(agent, { command: 'npm test && git commit -m x', output: `5 passed\n${COMMIT}` }), {
      happenings: ['boulder-end', 'cheer'],
      tests: true,
      commit: ID.slice(0, 7),
    })
    assert.equal(ran(agent, { command: 'git commit -m x | tail -3', output: COMMIT })?.commit, ID.slice(0, 7))
    assert.equal(ran(agent, { command: `echo "${COMMIT}"`, output: COMMIT }), null)
  })

  test(`${agent}: a commit is paid by git's own summary alone, and no more than 7 letters of its id are kept`, () => {
    const said = (output: string) => ran(agent, { command: 'git commit -m x', output })?.commit
    const hex = '0123456789abcdef0123456789abcdef01234567'
    for (const first of [`[hook ${hex}] loaded`, '[worker 1234567] up', `[hook ${hex}] loaded\n[worker 1234567] up`]) {
      assert.equal(said(`${first}\n${COMMIT}`), ID.slice(0, 7))
      assert.equal(said(first), undefined, 'a line that only looks like one')
      assert.equal(said(`${first}\n\n 1 file changed, 1 insertion(+)`), undefined)
    }
    assert.equal(said(`[main ${hex}] x\n 1 file changed`), hex.slice(0, 7))
    assert.equal(said(`[main ${hex}] x\n 1 file changed\n${COMMIT}`), `${hex.slice(0, 7)} ${ID.slice(0, 7)}`, 'both')
    // The game reads no line of more than 400 letters.
    assert.equal(said(`[main ${hex}] x\n 1 file changed\n`.repeat(300))?.length, 20 * 8 - 1)
    assert.equal(ran(agent, { command: 'git commit -m x', output: '[worker 1234567] up' }), null)
  })

  test(`${agent}: a commit is known by what this Mac's git prints for it`, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon git '))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const env = { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1' }
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=N', '-c', 'user.email=n@e.invalid', ...args], {
        cwd: dir,
        env,
        encoding: 'utf8',
        stdio: 'pipe',
      })
    let n = 0
    const commits = (what: string, more: string[] = [], config: string[] = []) => {
      fs.writeFileSync(`${dir}/${++n}`, what)
      git('add', '-A')
      const output = git(...config, 'commit', '-m', what, ...more)
      const id = git('rev-parse', 'HEAD').slice(0, 7)
      assert.equal(ran(agent, { command: 'git commit -m x', output })?.commit, id, output)
    }
    git('init', '-q', '-b', 'main')
    commits('the first')
    commits('[main abcdef1] odd')
    commits('another author', ['--author', 'B <b@e.invalid>'])
    commits('a long id', [], ['-c', 'core.abbrev=40'])
    git('checkout', '-q', '--detach')
    commits('detached')
    git('checkout', '-q', '-b', 'feat/x-1')
    fs.rmSync(`${dir}/1`)
    commits('two files')
    // No new work: the commit before it in the same command is the one that counts.
    fs.writeFileSync(`${dir}/${++n}`, '')
    git('add', '-A')
    const first = git('commit', '-m', 'new')
    const id = git('rev-parse', 'HEAD').slice(0, 7)
    for (const again of [
      ['commit', '--amend', '-m', 'better'],
      ['revert', '--no-edit', 'HEAD'],
      ['cherry-pick', id],
    ])
      assert.equal(ran(agent, { command: 'git commit -m new && git x', output: first + git(...again) })?.commit, id)
    // Git gives no sign of one amended with a new author, but its command does.
    const made = (...args: string[]) => {
      fs.writeFileSync(`${dir}/${++n}`, '')
      git('add', '-A')
      return { output: git('commit', ...args), id: git('rev-parse', 'HEAD').slice(0, 7) }
    }
    const amend = ['--amend', '--reset-author', '-m', 'better']
    for (const runs of [
      [['-m', 'new'], amend],
      [amend, ['-m', 'new']],
      [['-m', 'one'], ['-m', 'two'], amend],
      [['-m', 'one'], amend, ['-m', 'two'], ['--amend', '-m', 'better']],
    ]) {
      const all = runs.map(args => ({ ...made(...args), isNew: args[0] === '-m' }))
      const command = runs.map(args => `git add -A && git commit ${args.join(' ')}`).join(' && ')
      assert.equal(
        ran(agent, { command, output: all.map(m => m.output).join('') })?.commit,
        all.flatMap(m => (m.isNew ? m.id : [])).join(' '),
        command,
      )
    }
    const quiet = 'git commit -qm new && git commit --amend --reset-author -m better'
    assert.equal(ran(agent, { command: quiet, output: made(...amend).output })?.commit, undefined)
    // An empty one, and one that ends a merge, is told by its first line alone: git's to pay, once the turn ends.
    const output = git('commit', '--allow-empty', '-m', 'empty')
    assert.match(output, /^\[feat\/x-1 [0-9a-f]{7}\] empty\n$/)
    assert.equal(ran(agent, { command: 'git commit -m x', output }), null)
  })

  test(`${agent}: without a terminal of Herdr's there is nothing to tell`, () => {
    for (const id of [undefined, '', 'a b', 'x'.repeat(65), '"}\n{"t":1'])
      assert.equal(outcomeOf(after(agent, RUNS.passed!), { HC_TERMINAL_ID: id }, 0), null)
  })
}

test('Claude Code: one started with --agent has a type and no id, and is the main agent', () => {
  const main = { agent_type: 'security-reviewer' }
  for (const run of Object.values(RUNS))
    assert.deepEqual(ran('claude', { ...run, more: main }, 2), ran('claude', run, 2), run.command)
  assert.deepEqual(of(before('claude', 'npm test', main)), { happenings: ['boulder-start'] })
  assert.deepEqual(of(event('claude', 'Stop', main)), { happenings: [], reply: true })
})

test("Claude Code: a finished reply is told without a word of it, a subagent's or one a Stop hook sent on is not", () => {
  const stop = (more: object = {}) =>
    of(
      event('claude', 'Stop', {
        stop_hook_active: false,
        last_assistant_message: 'secret',
        background_tasks: [{ id: 'b1', type: 'shell', status: 'running', description: 'x', command: 'secret' }],
        session_crons: [],
        ...more,
      }),
    )
  assert.deepEqual(stop(), { happenings: [], reply: true })
  assert.equal(stop({ agent_id: 'agent-1', agent_type: 'Explore' }), null)
  assert.equal(stop({ stop_hook_active: true }), null, 'told when it stopped first')
  assert.equal(of(event('claude', 'StopFailure', { error: 'rate_limit' })), null)
})

test('Claude Code: the third plain failure in a row faints, a success in between starts the count anew', () => {
  const miss = { command: 'grep x y', fails: true }
  assert.deepEqual(ran('claude', miss, 0), { happenings: [], streak: 1 })
  assert.deepEqual(ran('claude', miss, 1), { happenings: [], streak: 2 })
  assert.deepEqual(ran('claude', miss, 2), { happenings: ['tool-error'], streak: 0 })
  assert.deepEqual(ran('claude', { command: 'ls' }, 2), { happenings: [], streak: 0 })
  assert.deepEqual(
    of(event('claude', 'PostToolUseFailure', { tool_name: 'Edit', tool_input: {}, error: 'secret' }), 1),
    { happenings: ['tool-error'], streak: 1 },
  )
  assert.equal(
    of(event('claude', 'PostToolUseFailure', { tool_name: 'Read', tool_input: {}, error: 'secret' }), 1),
    null,
  )
})

test('Claude Code: a run stopped or gone to the background says only that it no longer holds the boulder', () => {
  const tests = { command: 'npm test', output: '5 passed' }
  const ended = { happenings: ['boulder-end'] }
  assert.deepEqual(
    ran('claude', { ...tests, more: { tool_response: { stdout: '5 passed', backgroundTaskId: 'b1' } } }),
    ended,
  )
  assert.deepEqual(
    ran('claude', { ...tests, more: { tool_input: { command: 'npm test', run_in_background: true } } }),
    ended,
  )
  assert.deepEqual(
    ran('claude', { ...tests, more: { tool_response: { stdout: '5 passed', interrupted: true } } }),
    ended,
  )
  assert.deepEqual(ran('claude', { ...tests, fails: true, more: { is_interrupt: true } }), ended)
  assert.equal(ran('claude', { command: 'git push', more: { tool_response: { backgroundTaskId: 'b1' } } }), null)
})

test("Codex: another agent's failures in the same terminal are none of its own", () => {
  assert.equal(untold({ command: 'grep errors log.txt', output: 'the build had 2 errors' }, 2), null)
})

test('Codex: tests of Node itself are told by its own summary, whatever a failure prints after it', () => {
  for (const c of ['ℹ', '#']) {
    const sums = (pass: number, fail: number, cancelled = 0) =>
      `${c} tests 9\n${c} suites 0\n${c} pass ${pass}\n${c} fail ${fail}\n${c} cancelled ${cancelled}\n${c} skipped 0\n`
    assert.deepEqual(ran('codex', { command: 'npm test', output: sums(5, 0) }), {
      happenings: ['boulder-end', 'cheer'],
      tests: true,
    })
    assert.deepEqual(ran('codex', { command: 'node --test | tail; npm test | tail -9', output: sums(5, 0) }), {
      happenings: ['boulder-end', 'cheer'],
      tests: true,
    })
    for (const output of [
      `${sums(4, 1)}\n✖ failing tests:\n  Error: 3 passed`,
      sums(4, 0, 1),
      `${sums(4, 1)}${sums(5, 0)}`,
    ])
      assert.deepEqual(says('codex', 'npm test', output, true), ['boulder-end', 'tool-error'], output)
    assert.deepEqual(says('codex', 'npm test', sums(0, 0)), ['boulder-end'])
  }
})

test("Codex: a commit's message is not taken for the result of the tests before it", () => {
  const run = (tests: string, message: string) =>
    ran('codex', {
      command: 'npm test && git commit -m x',
      output: `${tests}\n${COMMIT.replace(/\].*/, `] ${message}`)}`,
    })
  const commit = ID.slice(0, 7)
  assert.deepEqual(run('5 passed', 'Fix 2 failing tests'), {
    happenings: ['boulder-end', 'cheer'],
    tests: true,
    commit,
  })
  assert.equal(run('1 failed, 4 passed', 'Now 10 passed')?.tests, undefined)
})

test('Codex: what its output does not prove is left out, never guessed', () => {
  const says = (command: string, output = '') => untold({ command, output })?.happenings ?? []
  assert.deepEqual(says('npm test'), ['boulder-end'])
  assert.deepEqual(says('npm test', "Error: Cannot find module 'x'"), ['boulder-end'])
  assert.deepEqual(says('pytest; echo', '1 failed, 3 passed'), ['boulder-end', 'tool-error'])
  assert.deepEqual(says('npm run build', 'Found 3 errors.'), ['boulder-end', 'tool-error'])
  for (const [command, output] of [
    ['git push', ''],
    ['git push', "fatal: unable to access 'https://x/': Could not resolve host"],
    ['git push', ' ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs'],
    ['npm install x', 'npm error code E404'],
    ['npm install x', 'command not found: npm'],
    ['git stash', 'No local changes to save'],
    ['git stash', 'fatal: not a git repository'],
    ['git rebase main', 'error: cannot rebase: You have unstaged changes.'],
    ['grep -r x .', '2 errors'],
  ] as const)
    assert.deepEqual(says(command, output), [], `${command}: ${output}`)
  assert.deepEqual(says('eslint .'), ['boulder-end', 'sparkle'], 'a linter with nothing to say')
  assert.deepEqual(says('eslint .', '/x/a.js\n  1:1  error  no-undef'), ['boulder-end'])
})

test('Codex: how a command ended, and all it printed, come from its log of the session', () => {
  const got = (log: (name: string) => string) =>
    Object.fromEntries(Object.entries(CODEX).map(([name, { payload }]) => [name, of(withEnd(payload, log(name)))]))
  const same = {
    passed: { happenings: ['boulder-end', 'cheer'], tests: true },
    failed: { happenings: ['boulder-end', 'tool-error'] },
    build: { happenings: ['boulder-end', 'tool-error'] },
    commit: { happenings: ['cheer'], commit: 'e26ea99' },
    push: { happenings: ['push'] },
    PreToolUse: { happenings: ['boulder-start'] },
    PreCompact: { happenings: ['compact-start'] },
    PostCompact: { happenings: ['compact-end'] },
    SubagentStart: { happenings: ['clone-start'] },
    SubagentStop: { happenings: ['clone-end'] },
  }
  const line = (name: string) => JSON.stringify(CODEX[name]!.log ?? {})
  assert.deepEqual(
    got(name => `cut short"}\n${line(name)}\n${line('nothing')}\n${JSON.stringify({ quoted: line(name) })}\n`),
    {
      ...same,
      nothing: { happenings: [], streak: 1 },
      make: { happenings: ['boulder-end', 'tool-error'] },
      refused: { happenings: [], streak: 1 },
      // It ran for more than 10 s: the message has the end alone, where the second of two passed.
      workspaces: { happenings: ['boulder-end', 'tool-error'] },
    },
  )
  assert.match(CODEX.workspaces!.payload.tool_response, /pass 3\n.*fail 0/s)
  // Codex promises no shape of its log: without what is looked for in it, the message alone counts.
  const { payload } = CODEX.make!
  const odd = [{ exit_code: null }, { exit_code: '0' }, { type: 'Other' }, { aggregated_output: null }]
  for (const log of [
    '',
    'x',
    line('nothing'),
    `"CommandExecution" ${payload.tool_use_id}`,
    ...odd.map(more => {
      const log = structuredClone(CODEX.make!.log)
      Object.assign(log.payload.item, more)
      return JSON.stringify(log)
    }),
  ])
    assert.deepEqual(withEnd(payload, log), payload, log)
  // Its message alone proves no pass: of a long run it has the end, and the first of two may have failed.
  assert.deepEqual(of(CODEX.workspaces!.payload), { happenings: ['boulder-end'] })
  assert.deepEqual(of(CODEX.passed!.payload), { happenings: ['boulder-end'] })
})

test('whatever else comes in gives nothing', () => {
  for (const payload of [
    null,
    undefined,
    1,
    'x',
    [],
    {},
    { hook_event_name: 'PostToolUse' },
    event('claude', 'PostToolUse', { tool_name: 'Bash' }),
    event('claude', 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 7 } }),
    event('codex', 'PreToolUse', { tool_name: 'Bash', tool_input: 'npm test' }),
    event('claude', 'PostToolUse', { tool_name: 'Write', tool_input: { file_path: '/secret' }, tool_response: {} }),
  ])
    assert.equal(outcomeOf(payload, env, 0), null)
  assert.deepEqual(
    of(event('claude', 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: null })),
    { happenings: ['boulder-end'] },
  )
})

test('a result of a shape no agent has now proves nothing', () => {
  const says = (command: string, output: string) =>
    of(after('codex', { command, more: { tool_response: { output, exit_code: 1 } } }))
  assert.deepEqual(says('npm test', 'Tests:       1 failed, 4 passed, 5 total'), { happenings: ['boulder-end'] })
  assert.equal(says('git push', ' ! [rejected]        main -> main (fetch first)'), null)
  assert.equal(says('git commit -m x', 'nothing to commit'), null)
})

// The file as a person has it, run as an agent runs it.
test('however long a command or its output, it is read soon, and its two ends count', () => {
  const from = Date.now()
  for (const [command, output] of [
    [`sh -${'c'.repeat(60_000)}`, ''],
    ['ssh a '.repeat(8000), ''],
    ['git commit -m x', '[\r'.repeat(100_000)],
    ['git pull', 'CONFLICT (\n'.repeat(60_000)],
    [`npx playwright test${' | tail -9'.repeat(1500)}; ls`, '  1 passed (\n'.repeat(60_000)],
    ['npm test; ls', `not ok ${'1'.repeat(29_000)} # TODO\n`.repeat(270)],
    ['mvn test; ls', `Tests: 1,${' Failures: 1'.repeat(2300)} elapsed\n`.repeat(270)],
  ] as const)
    says('claude', command, output)
  assert.ok(Date.now() - from < 10_000)
  const long = `cat > notes <<'EOF'\n${'a line of notes\n'.repeat(10_000)}EOF\nnpm test`
  assert.deepEqual(says('claude', long, `${'ok\n'.repeat(100_000)}5 passed`), ['boulder-end', 'cheer'])
})

test('a failure in the middle of a long output counts, and what an agent left out of it is not taken for a pass', () => {
  const [bad, good] = ['ℹ pass 0\nℹ fail 1\n', 'ℹ pass 1\nℹ fail 0\n']
  const filler = 'an ordinary line of a build\n'
  for (const agent of AGENTS)
    for (const lines of [0, 2000, 2140, 20_000]) {
      const long = filler.repeat(lines)
      assert.deepEqual(
        says(agent, 'npm test; ls', `${long}${bad}${long}${good}`),
        ['boulder-end', 'tool-error'],
        `${lines}`,
      )
      assert.deepEqual(says(agent, 'npm test; ls', `${long}${good}${long}${good}`), ['boulder-end', 'cheer'])
    }
  const long = filler.repeat(20_000)
  for (const [agent, mark] of [
    ['claude', '[... 4096 bytes omitted ...]'],
    ['claude', '[Showing lines 5-20 of 3000 (50.0KB limit). Full output: /tmp/x.log]'],
    ['claude', '[Showing last 50.0KB of line 7 (line is 2.0MB). Full output: /tmp/x.log]'],
    // Past 1 MB, and past 64 KB in its log.
    ['codex', '... 4096 bytes omitted ...'],
    ['codex', '... command output truncated for persistence ...'],
  ] as const)
    for (const around of ['', long]) {
      const output = `${around}\n\n${mark}\n\n${around}${good}`
      assert.deepEqual(says(agent, 'npm test; ls', output), ['boulder-end'], mark)
      // Its own exit tells.
      assert.deepEqual(says(agent, 'npm test', output), ['boulder-end', 'cheer'], mark)
    }
})

test('Claude Code: what it left out of a long output is not taken for a pass, whether a line of it or a field says so', () => {
  const [bad, good] = ['ℹ pass 0\nℹ fail 1\n', 'ℹ pass 1\nℹ fail 0\n']
  const filler = 'an ordinary line of a build\n'.repeat(2000)
  for (const fails of [false, true]) {
    const end = fails ? 'ls nowhere' : 'true'
    const long = (command: string, output: string) => of(afterLong({ command, output, fails }))
    const { streak: _, ...hidden } = long(`npm test; npm run b; npm run test:bad; ${end}`, good + filler + bad)!
    assert.deepEqual(hidden, { happenings: ['boulder-end'] })
    // What is there still counts.
    assert.deepEqual(long(`npm run test:bad; npm run b; ${end}`, bad + filler)!.happenings, [
      'boulder-end',
      'tool-error',
    ])
    // Its own exit tells.
    assert.deepEqual(long('npm run b; npm test', filler + good), {
      happenings: ['boulder-end', fails ? 'tool-error' : 'cheer'],
      ...(!fails && { tests: true }),
    })
  }
})

test('Claude Code: a failure it saw itself in a hidden run counts, and its silence proves nothing', () => {
  const says = (command: string, stdout: string, more: object = { hiddenRunFailure: 'tests' }) =>
    of(after('claude', { command, more: { tool_response: { stdout, stderr: '', interrupted: false, ...more } } }))
  const good = 'Tests:       5 passed, 5 total'
  assert.deepEqual(says('npm test; npm run test:odd; true', `${good}\n3 out of 4 went well`), {
    happenings: ['boulder-end', 'tool-error'],
  })
  assert.deepEqual(says('npm test; npm run test:odd; git commit -am x', `${good}\n${COMMIT}`), {
    happenings: ['boulder-end', 'cheer'],
    commit: ID.slice(0, 7),
  })
  assert.deepEqual(says('npm test | tail -1', good, {}), { happenings: ['boulder-end'] })
})

test('wherever a long output is cut to be read, no line of it is read in part, and none is left out', () => {
  const end = '# pass 9\n# fail 0\n'
  const lines = [
    'ok 1 - an ordinary test, with a title as long as they often are\n',
    'not ok 2 - what is still to be done, and is known to fail until then # TODO later\n',
    'not ok 3 - what this computer has no use for, and so never ran # SKIP elsewhere\n',
  ].join('')
  for (let shift = 0; shift < lines.length; shift++) {
    const output = `${'x'.repeat(shift)}\n${lines.repeat(700)}${end}`
    for (const agent of AGENTS) assert.deepEqual(says(agent, 'npm test', output), ['boulder-end', 'cheer'], `${shift}`)
  }
  // Around each cut, by whatever way: from the front in pieces, and the end by its own length.
  const [ok, bad] = ['ok 1 - an ordinary test\n', 'not ok 7 - one that broke\n']
  for (const near of [30_000, 59_000, 60_000, 90_000, 120_000])
    for (let at = near - 40; at < near + 40; at++) {
      const before = `${'x'.repeat(at % ok.length)}\n${ok.repeat(at / ok.length)}`
      const output = `${before}${bad}${ok.repeat((150_000 - before.length) / ok.length)}${end}`
      assert.deepEqual(says('claude', 'npm test; ls', output), ['boulder-end', 'tool-error'], `${at}`)
    }
})

test("a command of Claude Code's PowerShell tool counts as one of Bash", () => {
  const { tool_name: _, ...payload } = after('claude', RUNS.passed!) as Record<string, unknown>
  const { t: _t, ...outcome } = outcomeOf({ ...payload, tool_name: 'PowerShell' }, { HC_TERMINAL_ID: 't7' }, 0)!
  assert.deepEqual(outcome, { terminal: 't7', happenings: ['boulder-end', 'cheer'], tests: true })
})

const HOOK = path.join(import.meta.dirname, '../../mods/pokemon/hook.mjs')
function home(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon hook '))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const dir = `${root}/.local/state/pokemon-herdr`
  const file = `${dir}/events.jsonl`
  const call = (input: unknown, more: NodeJS.ProcessEnv = {}) => {
    const text = typeof input === 'string' || input instanceof Buffer ? input : JSON.stringify(input)
    const { status, stdout, stderr } = spawnSync(process.execPath, [HOOK], {
      input: text,
      encoding: 'utf8',
      timeout: 10_000,
      env: { HOME: root, USERPROFILE: root, HC_TERMINAL_ID: 't7', ...more },
    })
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: '', stderr: '' })
  }
  const text = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')
  return {
    root,
    dir,
    file,
    call,
    text,
    lines: () =>
      text()
        .split('\n')
        .slice(0, -1)
        .map(line => JSON.parse(line)),
  }
}
const mode = (file: string) => (fs.statSync(file).mode & 0o777).toString(8)

test('the hook writes outcomes for this user alone, and counts failures from one call to the next', t => {
  const { dir, file, call, lines } = home(t)
  call(after('claude', RUNS.passed!))
  assert.deepEqual([mode(dir), mode(file)], ['700', '600'])
  const miss = after('claude', { command: 'grep x y', fails: true })
  call(miss)
  call(miss)
  call(miss, { HC_TERMINAL_ID: 't8' })
  call(miss)
  assert.deepEqual(
    lines().map(({ terminal, happenings, streak }) => [terminal, happenings.join(), streak]),
    [
      ['t7', 'boulder-end,cheer', undefined],
      ['t7', '', 1],
      ['t7', '', 2],
      ['t8', '', 1],
      ['t7', 'tool-error', 0],
    ],
  )
  fs.chmodSync(file, 0o644)
  fs.chmodSync(dir, 0o755)
  call(miss)
  assert.deepEqual([mode(dir), mode(file)], ['700', '600'], 'closed again')
})

test('a call of Codex is told by its log and its folder, for its terminal may be the one its server started in', t => {
  const { root, call, lines } = home(t)
  const log = `${root}/rollout.jsonl`
  const more = { transcript_path: log }
  const miss = { command: 'grep x y', fails: true, more }
  fs.writeFileSync(log, `${'x'.repeat(3 << 20)}\n${logOf(miss)}\n`)
  for (let n = 0; n < 3; n++) call(after('codex', miss))
  fs.rmSync(log)
  execFileSync('mkfifo', [log])
  call(after('codex', { ...RUNS.push!, more }))
  call(after('claude', RUNS.push!))
  const folder = folderKey(fs.realpathSync(process.cwd()))
  assert.deepEqual(
    lines().map(({ t: _, terminal: __, ...rest }) => rest),
    [
      { happenings: [], streak: 1, folder },
      { happenings: [], streak: 2, folder },
      { happenings: ['tool-error'], streak: 0, folder },
      { happenings: ['push'], folder },
      { happenings: ['push'] },
    ],
  )
})

test('nothing of the command, its output, a path or a prompt is in the line, whatever the call', t => {
  const { call, text } = home(t)
  const secret = 'ghp_s3cr3tT0ken'
  for (const agent of AGENTS)
    for (const { command, output = '', fails } of Object.values(RUNS)) {
      const more = {
        cwd: `/${secret}`,
        prompt: secret,
        transcript_path: secret,
        session_id: secret,
        tool_use_id: secret,
      }
      call(after(agent, { command: `TOKEN=${secret} ${command}`, output: `${secret}\n${output}\n`, fails, more }))
      call({ ...before(agent, `TOKEN=${secret} ${command}`), ...more })
      const sub = { agent_id: secret, agent_type: secret }
      call({ ...after(agent, { command: `TOKEN=${secret} ${command}`, output, fails }), ...more, ...sub })
    }
  const words = new Set(text().match(/[a-z_\d-]+/gi))
  for (const word of [...words]) if (/^\d+$/.test(word)) words.delete(word)
  words.delete(folderKey(fs.realpathSync(process.cwd())))
  const known = [
    't',
    'terminal',
    'happenings',
    'tests',
    'true',
    'subagent',
    'commit',
    'streak',
    'folder',
    't7',
    ID.slice(0, 7),
    'boulder-start',
    'boulder-end',
    'cheer',
    'tool-error',
    'push',
    'boxes',
    'confused',
    'stash',
    'rebase',
    'sparkle',
    'eyes',
  ]
  assert.deepEqual(
    [...words].filter(w => !known.includes(w)),
    [],
  )
  assert.ok(text().split('\n').length > 20)
})

test('malformed input, none, and no home or terminal: exit 0, not a word, not a file', t => {
  const { call, text, root } = home(t)
  for (const input of [
    '',
    '{',
    'null',
    '[]',
    '"x"',
    '\0\u{1f600}',
    Buffer.from([0xff, 0xfe, 0x7b]),
    '{"hook_event_name":"PostToolUse","tool_name":"Bash"}',
    '['.repeat(200_000),
  ])
    call(input)
  call(after('claude', RUNS.passed!), { HC_TERMINAL_ID: undefined })
  call(after('claude', RUNS.passed!), { HOME: undefined, USERPROFILE: undefined })
  call(after('claude', { command: 'npm test', output: 'x'.repeat(20 << 20) }))
  assert.equal(text(), '')
  assert.deepEqual(fs.readdirSync(root), [])
})

test("on Windows, where only Git's sh sets HOME, it tells what a Pi started from PowerShell does", t => {
  const { call, lines } = home(t)
  // Node takes the person's folder from USERPROFILE there.
  const windows = `import os from 'node:os'; import { syncBuiltinESMExports } from 'node:module'
    os.homedir = () => process.env.USERPROFILE; syncBuiltinESMExports()`
  const NODE_OPTIONS = `--import=data:text/javascript,${encodeURIComponent(windows)}`
  call(after('claude', RUNS.push!), { HOME: undefined, NODE_OPTIONS })
  assert.deepEqual(
    lines().map(l => l.happenings),
    [['push']],
  )
})

test('a link, a folder or a pipe in the place of the file is left alone, and so is a link for its folder', t => {
  const { root, dir, file, call } = home(t)
  const theirs = `${root}/theirs`
  fs.writeFileSync(theirs, 'mine\n', { mode: 0o644 })
  fs.mkdirSync(dir, { recursive: true })
  const call1 = () => call(after('claude', RUNS.passed!))
  fs.symlinkSync(theirs, file)
  call1()
  fs.rmSync(file)
  fs.linkSync(theirs, file)
  call1()
  fs.rmSync(file)
  execFileSync('mkfifo', [file])
  call1()
  fs.rmSync(file)
  fs.mkdirSync(file)
  call1()
  assert.equal(fs.readFileSync(theirs, 'utf8'), 'mine\n')
  assert.equal(mode(theirs), '644')
  fs.rmSync(dir, { recursive: true })
  fs.mkdirSync(`${root}/elsewhere`, { mode: 0o755 })
  fs.symlinkSync(`${root}/elsewhere`, dir)
  call1()
  assert.deepEqual(fs.readdirSync(`${root}/elsewhere`), [])
  assert.equal(mode(`${root}/elsewhere`), '755')
})

test("another user's folder or file is left alone", t => {
  const { dir, call, text } = home(t)
  const by = (uid: string) =>
    call(after('claude', RUNS.passed!), { NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(uid)}` })
  by('process.getuid = () => 0')
  assert.deepEqual(fs.readdirSync(dir), [])
  // The folder is asked about first.
  by('let n = 0; const mine = process.getuid(); process.getuid = () => (n++ ? 0 : mine)')
  assert.equal(text(), '')
})

test('past 256 KiB the file is put aside, once, and a line cut short does not spoil the next', t => {
  const { dir, file, call, lines, text } = home(t)
  call(after('claude', RUNS.push!))
  fs.appendFileSync(file, '{"t":1,"terminal":"t7","hap')
  call(after('claude', RUNS.stash!))
  assert.deepEqual(JSON.parse(text().trimEnd().split('\n').at(-1)!).happenings, ['stash'])
  fs.writeFileSync(file, `${'x'.repeat(256 * 1024)}\n`)
  call(after('claude', RUNS.push!))
  assert.deepEqual(
    lines().map(l => l.happenings),
    [['push']],
  )
  assert.equal(fs.statSync(`${dir}/events.old.jsonl`).size, 256 * 1024 + 1)
  assert.equal(mode(`${dir}/events.old.jsonl`), '600')
})

test('many at once each leave a whole line, twelve subagents among them', async t => {
  const { root, file, lines } = home(t)
  const sub = { agent_id: 'agent-1', agent_type: 'Explore' }
  await Promise.all(
    Array.from(
      { length: 24 },
      (_, n) =>
        new Promise(resolve => {
          const child = spawn(process.execPath, [HOOK], {
            env: { HOME: root, USERPROFILE: root, HC_TERMINAL_ID: 't7' },
            stdio: ['pipe', 'ignore', 'ignore'],
          })
          child.on('close', resolve)
          const payload = n % 2 ? after('codex', RUNS.push!) : after('claude', { ...RUNS.passed!, more: sub })
          child.stdin.end(JSON.stringify(payload))
        }),
    ),
  )
  assert.equal(lines().length, 24)
  assert.equal(lines().filter(l => l.tests === 'subagent' && !l.happenings.length).length, 12)
  assert.equal(mode(file), '600')
})

test("what subagents do leaves no line but for tests that pass, and none counts among the main agent's failures", t => {
  const { call, text, lines } = home(t)
  const sub = { agent_id: 'agent-1', agent_type: 'Explore' }
  for (const [name, run] of Object.entries(RUNS)) if (name !== 'passed') call(after('claude', { ...run, more: sub }))
  for (const name of ['Stop', 'PreCompact']) call(event('claude', name, sub))
  call(before('claude', 'npm test', sub))
  assert.equal(text(), '')
  const miss = { command: 'grep x y', fails: true }
  for (const more of [{}, sub, {}, sub]) call(after('claude', { ...miss, more }))
  call(after('claude', { ...RUNS.passed!, more: sub }))
  call(after('claude', miss))
  assert.deepEqual(
    lines().map(({ t: _, terminal: __, ...rest }) => rest),
    [
      { happenings: [], streak: 1 },
      { happenings: [], streak: 2 },
      { happenings: [], tests: 'subagent' },
      { happenings: ['tool-error'], streak: 0 },
    ],
  )
})

test('an agent that never closes the pipe is not waited for', async t => {
  const { root } = home(t)
  const child = spawn(process.execPath, [HOOK], {
    env: { HOME: root, USERPROFILE: root, HC_TERMINAL_ID: 't7' },
    stdio: ['pipe', 'ignore', 'ignore'],
  })
  t.after(() => child.kill())
  child.stdin.write('{')
  const from = Date.now()
  assert.equal(await new Promise(resolve => child.on('close', resolve)), 0)
  assert.ok(Date.now() - from < 7000)
})
