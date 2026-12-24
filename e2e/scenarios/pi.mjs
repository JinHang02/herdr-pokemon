// The real Pi in a terminal of this Herdr, with a stand-in for its model: PI=<path to pi> npm run e2e -- pi
// Herdr sees its turns, git its commits, and the extension its tests: each is paid once.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { crew, store } from '../crew.mjs'
import { settle, standIn } from '../pi.mjs'

export { store }
// The clock of git, which Pi's commits have.
export const vars = { POKEMON_E2E: '1' }

export default async function (box) {
  const { root, home, run, shot } = box
  const { w, till, earns, repository, mood } = crew(box)
  const [PI, bin] = [path.resolve(process.env.PI), path.dirname(process.execPath)]
  fs.mkdirSync(`${root}/bin`)
  for (const name of ['node', 'npm']) fs.symlinkSync(`${bin}/${name}`, `${root}/bin/${name}`)
  const model = await standIn()
  // No model answers at once, and Herdr shows a turn of some milliseconds to no one.
  model.thinks = 1500
  settle(`${home}/.pi/agent`, model.port)
  const work = repository('work')
  const scripts = { test: 'node --test pass.mjs', 'test:fail': 'node --test fail.mjs' }
  fs.writeFileSync(`${work}/package.json`, JSON.stringify({ private: true, scripts }))
  fs.writeFileSync(`${work}/pass.mjs`, "import { test } from 'node:test'\ntest('adds', () => {})\n")
  fs.writeFileSync(`${work}/fail.mjs`, "import { test } from 'node:test'\ntest('breaks', () => { throw 1 })\n")

  await w.ready()
  run('space.new', { name: 'e2e', folder: home })
  const argv = ['/usr/bin/env', 'PI_OFFLINE=1', PI]
  const { terminal } = run('tab.new', { name: 'pi', folder: work, focus: true, argv })
  await till(s => s.agents.includes('idle'), 20_000)
  const type = async text => {
    for (const keys of [...text, 'enter']) {
      run('terminal.send_key', { keys, terminal })
      await sleep(50)
    }
  }
  const turn = async (what, xp, ...commands) => {
    model.plan = commands.length ? [commands.map(command => ['bash', { command }])] : []
    const asked = model.asked
    await type('go')
    await box.until(() => model.asked > asked + (commands.length ? 1 : 0), 20_000)
    await earns(what, xp)
    await till(s => !s.mood)
  }
  const dialog = async how => {
    run(`pokemon.${how}`)
    for (const id of ['claude', 'codex', 'pi']) {
      await till(s => s.connect?.agent === id && s.connect.buttons.length)
      await sleep(700)
      if (id !== 'pi') w.key('enter')
    }
    w.key('right')
    w.key('enter')
    await till(s => /^(Conn|Disconn)ected/.test(s.connect?.text))
    w.key('escape')
    await till(s => !s.connect)
    run('agent.focus', { terminal })
    await type('/reload')
    await sleep(2500)
  }

  await turn('a turn', 2)
  await turn('not connected: tests, and the turn alone is paid', 2, 'npm test')
  await dialog('connect')
  await turn('tests that pass and their turn', 7, 'npm test')
  shot('pi-passed')
  const fails = turn('tests that fail and their turn', 2, 'npm run test:fail')
  await mood(s => s.mood === 'faint')
  shot('pi-failed')
  await fails
  await turn('a commit and its turn, by git and by the hook: once', 12, 'git add -A && git commit -m one')
  await turn('two at once', 7, 'npm test', 'npm run test:fail')
  await turn('tests and a commit in one', 17, 'echo > x && npm test && git add -A && git commit -m two')
  await turn('a push that fails', 2, 'git push nowhere')
  await dialog('disconnect')
  assert.deepEqual(fs.readdirSync(`${home}/.pi/agent/extensions`), [])
  await turn('disconnected: the turn alone', 2, 'npm test')
  model.close()
}
