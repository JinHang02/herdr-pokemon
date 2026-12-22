// Is the throwaway Herdr whole and apart from the owner's? A tiny mod, one stand-in agent, a restart.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

export const mod = path.join(import.meta.dirname, 'smoke-mod')
export const store = { save: { party: [], note: 'fixture' } }

const parseEnv = text => Object.fromEntries(text.split('\n').map(line => line.split(/=(.*)/s).slice(0, 2)))

export default async function ({ root, home, app, env, run, state, shot, until, restart }) {
  const sees = await until(() => state()['smoke.sees'])
  assert.equal(sees.home, home)
  assert.equal(sees.appHome, app)
  assert.deepEqual(JSON.parse(sees.store), store)
  const modEnv = parseEnv(sees.env)
  for (const key of ['HOME', 'CLAUDE_CONFIG_DIR', 'HERDR_APP_HOME', 'HC_SESSION', 'XDG_STATE_HOME', 'POKEMON_E2E'])
    assert.equal(modEnv[key], env[key], `a mod's exec sees its own ${key}`)
  assert.deepEqual(
    Object.keys(modEnv).filter(k => /^(HC_SCOPE|HC_TERMINAL|CLAUDE_CODE|CLAUDECODE)/.test(k)),
    [],
  )

  const size = await until(() => state()['smoke.size'])
  assert.ok(size.width > 900 && size.height === 140, JSON.stringify(size))

  // In a tab behind the shown one: a finished agent someone looks at is idle, not done.
  run('space.new', { name: 'e2e', folder: home })
  const tab = run('tab.new', {
    name: 'agent',
    focus: false,
    argv: ['/bin/sh', '-c', `env > "$HOME/terminal.env"; exec ${root}/agent.sh working blocked done`],
  })
  await until(() => state()['smoke.agents'] === 'working', 20_000)
  const terminalEnv = parseEnv(fs.readFileSync(`${home}/terminal.env`, 'utf8'))
  assert.equal(terminalEnv.HOME, home)
  assert.equal(terminalEnv.HC_SESSION, env.HC_SESSION)
  for (const status of ['blocked', 'done']) {
    run('terminal.send_key', { keys: 'enter', terminal: tab.terminal })
    await until(() => state()['smoke.agents'] === status)
  }
  shot('smoke')
  console.log(`mod ${size.width}×${size.height}, window on screen: ${sees.visible}`)

  assert.equal(state()['smoke.starts'], 1)
  await restart()
  // The agent's terminal lived on without the window.
  await until(() => state()['smoke.starts'] === 2 && state()['smoke.agents'] === 'done')
  shot('smoke-restarted')
}
