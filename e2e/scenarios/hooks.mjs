// Claude Code's hooks (and, by another name, Codex's and Pi's): the entries the dialog wrote, run in an agent's terminal
// with the payloads of tests/herdr/payloads.ts, and what the party, the save and a restart make of them. No agent is
// started.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { after as told, before, event, logOf, RUNS } from '../../tests/herdr/payloads.ts'
import { crew } from '../crew.mjs'

export { store, vars } from '../crew.mjs'

const SECRET = 'ghp_s3cr3tT0ken'

export const hooksOf = agent => async box => {
  const { root, home, app, env, run, shot } = box
  const { w, now, till, earned, earns, later, git, repository, commit, agent: open, agents, mood, total } = crew(box)
  const [isClaude, isPi] = [agent === 'claude', agent === 'pi']
  const files = [`${home}/.claude/settings.json`, `${home}/.codex/hooks.json`]
  files.push(`${home}/.pi/agent/extensions/pokemon-herdr.js`)
  const config = files[['claude', 'codex', 'pi'].indexOf(agent)]
  const events = `${home}/.local/state/pokemon-herdr/events.jsonl`
  fs.mkdirSync(isPi ? `${home}/.pi/agent` : config.replace(/\/[^/]*$/, ''), { recursive: true })
  fs.copyFileSync(new URL('../pi-call.mjs', import.meta.url), `${root}/pi-call.mjs`)
  fs.mkdirSync(`${root}/bin`)
  fs.symlinkSync(process.execPath, `${root}/bin/node`)

  // Herdr knows an agent by the name it reports.
  const stand = `${root}/agent.sh`
  fs.writeFileSync(stand, fs.readFileSync(stand, 'utf8').replace('app=claude-code', `app=${agent}`))

  await w.ready()
  const work = repository('work')
  const plain = `${home}/plain`
  fs.mkdirSync(plain)
  run('space.new', { name: 'e2e', folder: home })
  const a = await open('a', work, 'idle working done working done working done')
  const b = await open('b', plain, 'idle working')
  a.look()
  await agents('idle* idle')

  // Connected by its own yes, in this Herdr's own home.
  run('pokemon.connect')
  const page = file => till(s => s.connect?.file === file && s.connect.buttons.length)
  const press = async key => (await sleep(700), w.key(key))
  for (const file of files.slice(0, files.indexOf(config))) {
    await page(file)
    await press('enter')
  }
  await page(config)
  w.key('right')
  await press('enter')
  await till(s => s.connect?.text.startsWith('Connected.'))
  w.key('escape')
  await till(s => !s.connect)
  const { hooks } = isPi ? {} : JSON.parse(fs.readFileSync(config, 'utf8'))
  console.log(`connected: ${config.replace(root, '…')}`)

  // One call of the agent's hook for a payload, as the agent makes it: the entry whose event and matcher fit, by a shell.
  const commandOf = ({ hook_event_name: name, tool_name: tool }) => {
    const group = hooks[name]?.find(g => !g.matcher || new RegExp(`^(${g.matcher})$`).test(tool))
    return group?.hooks[0].command
  }
  // Codex writes how a command ended into its log of the session, just before it runs the hook.
  const log = `${home}/.codex/session.jsonl`
  const after = (agent, run) => {
    if (agent !== 'codex') return told(agent, run)
    const id = `exec-${++count}`
    fs.appendFileSync(log, `${logOf(run, id)}\n`)
    return told(agent, { ...run, more: { transcript_path: log, tool_use_id: id, ...run.more } })
  }
  let count = 0
  const scriptOf = payload => {
    const [file, command] = [`${root}/tmp/payload${++count}.json`, `${root}/tmp/command${count}`]
    fs.writeFileSync(
      file,
      JSON.stringify(isPi ? { mode: 'tui', ...(payload.events ? payload : { events: payload }) } : payload),
    )
    // Pi goes on with something else meanwhile.
    if (isPi) return `node ${root}/pi-call.mjs ${config} ${file}${payload.isAside ? ' &' : ''}\necho "$?"`
    fs.writeFileSync(command, commandOf(payload) ?? assert.fail(`no entry for ${payload.hook_event_name}`))
    return `${isClaude ? 'sh -c' : '/bin/sh -lc'} "$(cat ${command})" < ${file}; echo "$?"`
  }
  const hook = async (by, ...payloads) => {
    assert.equal(await by.calls(payloads.map(scriptOf).join('\n')), '0\n'.repeat(payloads.length), 'exit 0, not a word')
  }
  const secret = run => ({ ...run, command: `T=${SECRET} ${run.command}`, output: `${SECRET}\n${run.output ?? ''}` })
  const ran = (by, name, more) => {
    const payload = after(agent, { ...secret(RUNS[name]), more })
    // A subagent of Pi's is a Pi without a screen.
    return hook(by, isPi && more ? { mode: 'json', events: payload } : payload)
  }
  // Nothing earned and nothing shown in the time the file is read twice.
  const still = async what => {
    for (let n = 0; n < 15; n++, await sleep(300)) {
      const { mood, shows, clones } = now()
      assert.deepEqual([shows, clones], [[], 0], what)
      assert.ok(!['cheer', 'faint', 'confused', 'cringe', 'spring'].includes(mood), `${what}: ${mood}`)
    }
    assert.equal(earned(), total(), what)
    console.log(`${what}: nothing`)
  }

  await a.says('working')
  await mood(s => s.isWorking)
  assert.match(await a.calls('echo "$HC_TERMINAL_ID"'), /^\S+\n$/)

  // What a call did, by its output.
  await ran(a, 'passed')
  await mood(s => s.mood === 'cheer')
  await sleep(300)
  shot(`hooks-${agent}-passed`)
  await earns('tests passed', 5)
  assert.deepEqual(
    [fs.statSync(events).mode & 0o777, fs.statSync(events.replace(/\/[^/]*$/, '')).mode & 0o777],
    [0o600, 0o700],
  )
  await ran(a, 'failed')
  await mood(s => s.mood === 'faint')
  // Shaken, then sinking.
  await sleep(700)
  shot(`hooks-${agent}-failed`)
  await earns('tests failed', 0)
  await mood(s => !s.mood)
  // One that prints its failure first, in a pipe that hides how it ended.
  const output = '  1 failed\n    [chromium] › a.spec.ts:3:1 › adds\n  4 passed (3.2s)'
  await hook(a, after(agent, { command: 'npx playwright test | tail', output }))
  await mood(s => s.mood === 'faint')
  await earns('one of five in a browser failed', 0)
  await mood(s => !s.mood)
  await hook(a, after(agent, { command: 'npm run build', output: 'Found 3 errors.', fails: true }))
  await mood(s => s.mood === 'faint')
  await mood(s => !s.mood)
  if (agent !== 'codex') {
    await hook(a, event(agent, 'PostToolUseFailure', { tool_name: 'Edit', tool_input: {}, error: 'No match found.' }))
    await mood(s => s.mood === 'faint')
    await mood(s => !s.mood)
  } else {
    await hook(
      a,
      after(agent, { command: 'tsc', output: "x.ts(1,1): error TS2304: Cannot find name 'x'.", fails: true }),
    )
    await mood(s => s.mood === 'faint')
    await mood(s => !s.mood)
    // Without its log, or with a result of a shape it doesn't have today.
    const other = (command, output) =>
      told(agent, { command, more: { tool_response: { output: `${SECRET} ${output}`, exit_code: 1 } } })
    await hook(
      a,
      told(agent, { command: 'tsc', output: "x.ts(1,1): error TS2304: Cannot find name 'x'." }),
      other('npm test', 'Tests: 1 failed, 4 passed, 5 total'),
      other('git push', '! [rejected]'),
    )
    await still('failures that nothing proves')
  }
  await hook(
    a,
    after(agent, {
      command: 'node x && npm test',
      output: 'ℹ tests 5\nℹ suites 0\nℹ pass 5\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0',
    }),
  )
  await mood(s => s.mood === 'cheer')
  await earns("Node's own tests passed", 5)
  const miss = after(agent, { command: `grep ${SECRET} x`, fails: true })
  await mood(s => !s.mood)
  await hook(a, miss, miss)
  await still('two commands failed in a row')
  await hook(a, miss)
  await mood(s => s.mood === 'faint')
  await sleep(3000)
  for (const [name, shows] of [
    ['push', 'flight'],
    ['boxes', 'boxes'],
    ['stash', 'stash'],
    ['rebase', 'warp'],
    ['lint', 'sparkle'],
  ]) {
    await ran(a, name)
    await mood(s => s.shows.includes(shows))
    await sleep(name === 'stash' ? 1000 : 400)
    shot(`hooks-${agent}-${name}`)
    await till(s => !s.shows.length)
  }
  for (const [name, kind] of [
    ['conflict', 'confused'],
    ['rm', 'cringe'],
  ]) {
    await ran(a, name)
    await mood(s => s.mood === kind)
    shot(`hooks-${agent}-${name}`)
    await till(s => !s.mood)
  }
  await earns('push, install, conflict, stash, rebase, lint, rm -rf', 0)

  // What lasts.
  const startedAt = Date.now()
  const passed = after(agent, secret(RUNS.passed))
  const over = `${root}/over`
  if (isPi) await hook(a, { events: [passed[0], { type: 'wait', file: over }, passed[1]], isAside: true })
  else await hook(a, before(agent, `T=${SECRET} npm test`))
  await hook(a, event(agent, 'PreCompact', { trigger: 'auto' }))
  await mood(s => s.isCompacting)
  await sleep(700)
  shot(`hooks-${agent}-compacting`)
  b.look()
  await mood(s => !s.isCompacting)
  assert.notEqual(now().mood, 'spring', 'another tab is not the end of it')
  a.look()
  await mood(s => s.isCompacting)
  await hook(a, event(agent, 'PostCompact', { trigger: 'auto', compact_summary: SECRET }))
  await mood(s => !s.isCompacting && s.mood === 'spring')
  const sub = { agent_id: 'agent-1', agent_type: 'Explore' }
  await hook(a, event(agent, 'SubagentStart', sub))
  await mood(s => s.clones === 1)
  await sleep(1500)
  shot(`hooks-${agent}-subagent`)
  // Twelve at once, as many subagents make them. Pi's tell nothing.
  if (isPi) await ran(a, 'passed', sub)
  else {
    const one = scriptOf(after(agent, { ...secret(RUNS.passed), more: sub })).replace(/; echo "\$\?"$/, ' &')
    await a.calls(`${`${one}\n`.repeat(12)}wait`)
    await mood(s => s.mood === 'cheer')
    await sleep(300)
    shot(`hooks-${agent}-subagent-passed`)
  }
  await earns("subagents' own tests, one run of them", isPi ? 0 : 5)
  await mood(s => !s.mood)
  await ran(a, 'passed', sub)
  await ran(a, 'push', sub)
  await sleep(4500)
  assert.deepEqual([now().shows, now().mood ?? null], [[], null])
  await earns('more of them within 5 minutes, and a push', 0)
  if (!isPi) {
    await hook(a, event(agent, 'SubagentStop', { agent_id: 'agent-2', agent_type: '' }))
    await sleep(2500)
    assert.equal(now().clones, 1, 'a side question is none of them')
  }
  await hook(a, event(agent, 'SubagentStop', { ...sub, last_assistant_message: SECRET }))
  await mood(s => s.clones === 0)
  assert.ok(Date.now() - startedAt < 29_000, 'the 30 s are not over yet')
  await till(s => s.shows.includes('strength'), 30_000)
  console.log(`Strength after ${Math.round((Date.now() - startedAt) / 1000)} s`)
  await sleep(1500)
  shot(`hooks-${agent}-strength`)
  if (isPi) fs.writeFileSync(over, '')
  else await hook(a, passed)
  await mood(s => s.mood === 'cheer')
  await earns('the long test passed', 5)
  await till(s => !s.shows.length)
  later(600_000)
  await mood(s => s.isCamping)
  await sleep(1000)
  shot(`hooks-${agent}-camp`)

  // A commit that both see.
  const committed = () => {
    commit(work)
    const id = git(work, 'rev-parse', '--short', 'HEAD').trim()
    return after(agent, { command: `git commit -m ${SECRET}`, output: `[main ${id}] ${SECRET}\n 1 file changed` })
  }
  const first = committed()
  await hook(a, first)
  await mood(s => s.mood === 'cheer')
  await earns('a commit, by the hook', 10)
  await a.says('done')
  await earns('its turn, and no second pay by git', 2)
  await a.says('working')
  await sleep(1500)
  const second = committed()
  await a.says('done')
  await earns('a turn with a commit, by git', 12)
  await mood(s => !s.mood)
  await hook(a, second)
  await still('the same commit by a hook that comes late')

  // At work for as long as anything runs in the background, through any number of replies.
  await a.says('working')
  await mood(s => s.isWorking)
  if (isClaude) {
    const reply = event(agent, 'Stop', {
      stop_hook_active: false,
      last_assistant_message: SECRET,
      background_tasks: [{ id: 'b1', type: 'shell', status: 'running', description: SECRET, command: SECRET }],
      session_crons: [],
    })
    for (let n = 1; n <= 3; n++) {
      await hook(a, reply)
      await mood(s => s.mood === 'hop')
      if (n === 1) shot(`hooks-${agent}-reply`)
      await earns(`reply ${n} of an agent that stays at work`, 2)
      await mood(s => s.isWorking && !s.mood)
    }
    await hook(a, event(agent, 'Stop', { ...reply, ...sub }), { ...reply, stop_hook_active: true })
    await still("a subagent's stop, and one after a Stop hook had it go on")
  }
  commit(work)
  later(60_000)
  await earns('a commit in the middle of a turn', 10)
  await a.says('done')
  await earns('the end of that work', isClaude ? 0 : 2)
  await mood(s => !s.mood)

  // Another agent, not looked at: paid, not shown.
  await ran(b, 'passed')
  await ran(b, 'push')
  for (let n = 0; n < 12; n++, await sleep(250))
    assert.ok(now().mood !== 'cheer' && !now().shows.length, 'out of sight')
  await earns('tests of an agent not looked at', 5)

  // Lines no hook wrote.
  await mood(s => !s.mood && !s.shows.length)
  const line = more =>
    JSON.stringify({ t: Date.now(), terminal: a.terminal, happenings: ['cheer', 'push'], tests: true, ...more })
  fs.appendFileSync(
    events,
    `${[
      line({ terminal: 'nobody' }),
      line({ t: Date.now() + 9e6 }),
      line({ t: -1 }),
      line({ x: 'x'.repeat(9999) }),
      '{"t":NaN}',
      'x',
      '[[[',
      JSON.stringify({ t: Date.now(), terminal: a.terminal, happenings: ['evolve', 7], xp: 1e9 }),
    ].join('\n')}\n`,
  )
  await still('lines of others, odd or from a time to come')

  // While Herdr is closed: paid once after it, and nothing of before is paid again.
  const outside = payload =>
    assert.equal(
      execFileSync('/bin/sh', ['-c', `{ ${scriptOf(payload)}\n} 2>&1`], {
        // Codex's server may have been started in a terminal that is closed since: the folder tells.
        env: { ...env, HC_TERMINAL_ID: agent === 'codex' ? 'closed' : a.terminal },
        cwd: work,
        encoding: 'utf8',
        timeout: 10_000,
      }),
      '0\n',
    )
  await w.again(async () => {
    await box.quit()
    outside(after(agent, RUNS.passed))
    outside(second)
    outside(first)
    await box.start()
  })
  await earns('tests that passed while Herdr was closed, and no commit again', 5)
  shot(`hooks-${agent}-restarted`)

  await mood(s => !s.mood && !s.shows.length)

  // The place of the file taken by a link, then the mod gone: the agent notices neither.
  const kept = fs.readFileSync(events, 'utf8')
  fs.renameSync(events, `${root}/theirs`)
  fs.symlinkSync(`${root}/theirs`, events)
  await ran(a, 'passed')
  fs.appendFileSync(`${root}/theirs`, `${line({ happenings: ['push'] })}\n`)
  await still('a link in the place of the file')
  assert.equal(fs.readFileSync(`${root}/theirs`, 'utf8').startsWith(kept), true)
  assert.equal(
    fs.readFileSync(`${root}/theirs`, 'utf8').split('\n').length,
    kept.split('\n').length + 1,
    'the hook wrote nothing through it',
  )
  fs.rmSync(events)
  fs.renameSync(`${app}/mods/pokemon/hook.mjs`, `${root}/hook.mjs`)
  await ran(a, 'passed')
  await still('the mod removed')
  assert.ok(!fs.existsSync(events))

  for (const text of [
    kept,
    fs.readFileSync(`${app}/shared.json`, 'utf8'),
    fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8'),
    box.log(),
  ])
    assert.ok(!text.includes(SECRET), 'no word of the calls is kept')
  assert.ok(!kept.includes(home) && !kept.includes('npm'))
  console.log(kept.split('\n').slice(0, 4).join('\n'))
}

export default hooksOf('claude')
