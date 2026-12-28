// Agents for a scenario: what they do, what the party shows and what it earned.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, member } from './party.mjs'
import { person } from './person.mjs'

// At noon, when no one is hard to see on a capture.
export const vars = { POKEMON_E2E: String(new Date().setHours(12, 0, 0, 0) - Date.now()) }
export const store = {
  save: {
    party: [
      member('a', 'pikachu', 1516),
      member('b', 'eevee', 100),
      // The partner, far from its evolution.
      member('c', 'charmander', 0, { isCaught: true, xp: 100 }),
    ],
    bag: { 'lucky-egg': 1, 'soothe-bell': 1 },
    journey,
  },
}

export function crew(box) {
  const { root, home, app, env, run } = box
  const w = person(box)
  const { now, till, isSaved } = w
  const text = () => fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8')
  const ledgersOf = store =>
    Object.entries(store)
      .filter(([key]) => key.startsWith('xp:'))
      .map(([, l]) => l)
  const ledgers = () => ledgersOf(JSON.parse(text()))
  // What each of the party earned since the start, in the save file: the same for all three.
  const earned = () => {
    // Of one reading: the game may save between two.
    const read = JSON.parse(text())
    const sums = read.save.party.map(
      (m, i) => m.xp - store.save.party[i].xp + ledgersOf(read).reduce((n, l) => n + (l.xp[m.id] ?? 0), 0),
    )
    assert.equal(new Set(sums).size, 1, `each earns the same: ${sums}`)
    return sums[0]
  }
  let sum = 0
  // `what` earns `xp`, and nothing more comes after it.
  const earns = async (what, xp) => {
    sum += xp
    await isSaved(() => earned() >= sum).catch(err => {
      throw new Error(`${what}: ${earned()} of ${sum}\n${err.message}`)
    })
    await sleep(1500)
    assert.equal(earned(), sum, what)
    console.log(`${what}: +${xp}, ${sum} in the save`)
  }

  // Git's clock is the game's.
  let ahead = Number(vars.POKEMON_E2E)
  const later = ms => {
    ahead += ms
    run(`pokemon.later ${ms}`)
  }
  const git = (folder, ...args) =>
    execFileSync('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      stdio: 'pipe',
      env: { ...env, GIT_EDITOR: 'true', GIT_COMMITTER_DATE: `@${Math.floor((Date.now() + ahead) / 1000)} +0000` },
    })
  const repository = name => {
    const folder = `${home}/${name}`
    fs.mkdirSync(folder)
    git(folder, 'init', '-q', '-b', 'main')
    git(folder, 'config', 'user.name', 'Nobody')
    git(folder, 'config', 'user.email', 'nobody@example.invalid')
    return folder
  }
  let count = 0
  const commit = folder => {
    fs.writeFileSync(`${folder}/file${++count}`, String(count))
    git(folder, 'add', '.')
    git(folder, 'commit', '-q', '-m', `secret text ${count}`)
  }

  // An agent in a tab of its own, which says the next of `states` at each `next`.
  const agent = async (name, folder, states) => {
    const before = now().agents.split(' ').filter(Boolean).length
    const { terminal } = run('tab.new', {
      name,
      folder,
      focus: false,
      argv: ['/bin/sh', `${root}/agent.sh`, ...states.split(' ')],
    })
    const all = states.split(' ')
    await till(s => s.agents.split(' ').filter(Boolean).length > before)
    return {
      terminal,
      next: () => (all.shift(), run('terminal.send_key', { keys: 'enter', terminal })),
      async says(state) {
        assert.equal(all[1], state, 'the scenario lost count')
        this.next()
        // This one, whatever the others say: moved on before the game saw it work, its turn is none.
        await till(s => {
          const said = s.agents.split(' ')[before]
          // Done, one that is looked at can be idle at once.
          return said?.replace('*', '') === state || (state === 'done' && said === 'idle*')
        })
      },
      // Runs the lines of `script` in the agent's terminal, and answers what they printed.
      async calls(script) {
        const [file, out] = [`${root}/agent.sh.call`, `${root}/agent.sh.out`]
        fs.rmSync(out, { force: true })
        fs.writeFileSync(file, `{ ${script}\n} > ${out}.part 2>&1\nmv ${out}.part ${out}\n`)
        run('terminal.send_key', { keys: 'enter', terminal })
        await box.until(() => fs.existsSync(out))
        return fs.readFileSync(out, 'utf8')
      },
      look: () => run('agent.focus', { terminal }),
      close: () => run('terminal.kill', { terminal }),
    }
  }
  // Herdr has not seen one looked at done while its window is behind another.
  const agents = list => till(s => s.agents.replace('done*', 'idle*') === list)
  const mood = check => till(s => check(s))
  return {
    w,
    now,
    till,
    text,
    ledgers,
    earned,
    earns,
    later,
    git,
    repository,
    commit,
    agent,
    agents,
    mood,
    total: () => sum,
  }
}
