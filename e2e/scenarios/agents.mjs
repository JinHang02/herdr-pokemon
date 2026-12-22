// Agents at work: what the party shows of the one looked at, what every one earns, commits, and sleep.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { journey, member } from '../party.mjs'
import { person } from '../person.mjs'

// At noon, when no one is hard to see on a capture.
export const vars = { POKEMON_E2E: String(new Date().setHours(12, 0, 0, 0) - Date.now()) }
export const store = { save: { party: [member('a', 'pikachu', 400), member('b', 'eevee', 100), member('c', 'charmander', 100)], journey } }

export default async function (box) {
  const { root, home, app, env, run, shot, restart } = box
  const w = person(box)
  const { now, till, saved, isSaved } = w
  const text = () => fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8')
  const ledgers = () => Object.entries(JSON.parse(text())).filter(([key]) => key.startsWith('xp:')).map(([, l]) => l)
  // What each of the party earned since the start, in the save file: the same for all three.
  const earned = () => {
    const sums = saved().party.map((m, i) => m.xp - [400, 100, 100][i] + ledgers().reduce((n, l) => n + (l.xp[m.id] ?? 0), 0))
    assert.equal(new Set(sums).size, 1, `each earns the same: ${sums}`)
    return sums[0]
  }
  let sum = 0
  // `what` earns `xp`, and nothing more comes after it.
  const earns = async (what, xp) => {
    sum += xp
    await isSaved(() => earned() >= sum).catch(err => { throw new Error(`${what}: ${earned()} of ${sum}\n${err.message}`) })
    await sleep(1500)
    assert.equal(earned(), sum, what)
    console.log(`${what}: +${xp}, ${sum} in the save`)
  }

  const git = (folder, ...args) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...env, GIT_EDITOR: 'true' } })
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
    const { terminal } = run('tab.new', { name, folder, focus: false, argv: ['/bin/sh', `${root}/agent.sh`, ...states.split(' ')] })
    const all = states.split(' ')
    await till(s => s.agents.split(' ').filter(Boolean).length > before)
    return {
      terminal,
      next: () => (all.shift(), run('terminal.send_key', { keys: 'enter', terminal })),
      async says(state) {
        assert.equal(all[1], state, 'the scenario lost count')
        this.next()
        // Done, one that is looked at can be idle at once.
        await till(s => s.agents.split(' ').some(a => a.replace('*', '') === state || (state === 'done' && a === 'idle*')))
      },
      look: () => run('agent.focus', { terminal }),
      close: () => run('terminal.kill', { terminal }),
    }
  }
  // Herdr has not seen one looked at done while its window is behind another.
  const agents = list => till(s => s.agents.replace('done*', 'idle*') === list)
  const mood = check => till(s => check(s))

  await w.ready()
  const work = repository('work folder')
  const plain = `${home}/plain`
  fs.mkdirSync(plain)
  run('space.new', { name: 'e2e', folder: home })

  // One agent, looked at.
  const a = await agent('a', plain, 'idle working idle working done working blocked working done working error idle working done working done')
  a.look()
  await agents('idle*')
  await earns('first seen at rest', 0)
  shot('agents-idle')
  await a.says('working')
  await mood(s => s.isWorking)
  await sleep(1500)
  shot('agents-working')
  a.next()
  a.next()
  await sleep(2500)
  assert.ok(now().isWorking, 'the run goes on')
  await earns('a rest too short to end the turn', 0)
  await a.says('done')
  await mood(s => s.mood === 'hop' && !s.isWorking)
  shot('agents-done')
  await earns('a turn done', 2)
  assert.equal(now().balance, 3000 + 20)
  await a.says('working')
  await a.says('blocked')
  await mood(s => s.isBlocked && !s.isWorking)
  await sleep(1000)
  shot('agents-blocked')
  const [still, spots] = [now(), now().party.map(m => m.x)]
  await sleep(5000)
  assert.deepEqual(now().party.map(m => m.x), spots, 'all stand still')
  console.log(`5 s blocked: ${now().looks - still.looks} looks at the agents, ${now().asked - still.asked} redraws, ${now().gits - still.gits} gits`)
  await earns('a question', 0)
  await a.says('working')
  await mood(s => s.isWorking && !s.isBlocked)
  await a.says('done')
  await earns('the turn with a question in it', 2)
  await a.says('working')
  await mood(s => s.isWorking)
  a.next()
  await agents('error*')
  await mood(s => !s.isWorking && !s.isBlocked)
  shot('agents-error')
  await earns('a turn that ended in an error', 0)
  a.next()
  await earns('at rest after the error', 0)

  // Two more, in the tabs behind.
  const b = await agent('b', work, 'working blocked working done working done working done')
  const c = await agent('c', work, 'working done working done working done')
  await agents('idle* working working')
  await sleep(1500)
  assert.equal(now().isWorking, false, 'the party is with the one looked at')
  await b.says('blocked')
  assert.equal(now().isBlocked, false)
  await a.says('working')
  await mood(s => s.isWorking)
  shot('agents-three-working')
  b.look()
  await mood(s => s.isBlocked)
  await sleep(500)
  shot('agents-three-blocked')
  c.look()
  await mood(s => s.isWorking && !s.isBlocked)
  a.look()
  b.next()
  await agents('working* working working')
  const { gits } = now()
  await a.says('done')
  b.next()
  c.next()
  await agents('idle* done done')
  await earns('three turns, one looked at', 6)
  // `a` is in a folder that is no repository: asked too, and silent.
  assert.equal(now().gits - gits, 3, 'git runs once for each turn')

  // Commits. Two agents end their turns in the one folder.
  a.look()
  await b.says('working')
  c.next()
  await agents('idle* working working')
  commit(work)
  b.next()
  c.next()
  await mood(s => s.mood === 'cheer')
  await sleep(300)
  shot('agents-commit')
  await earns('a commit, two agents in its folder', 2 + 2 + 10)
  assert.equal(Object.values(ledgers()[0].friendship ?? {}).filter(ms => ms > 0).length, 3, 'good work builds friendship')

  const d = await agent('d', work, Array(6).fill('working done').join(' '))
  const turn = async (what, does, xp) => {
    await till(s => s.agents.split(' ')[3] === 'working')
    does()
    d.next()
    await till(s => s.agents.split(' ')[3] === 'done')
    await earns(what, xp)
    d.next()
  }
  await turn('the commit there was', () => {}, 2)
  await turn('a checkout', () => git(work, 'checkout', '-q', '-b', 'side', 'HEAD'), 2)
  const other = `${home}/other`
  git(home, 'clone', '-q', work, other)
  git(other, 'config', 'user.name', 'Nobody')
  git(other, 'config', 'user.email', 'nobody@example.invalid')
  commit(other)
  await turn('a pull', () => git(work, 'pull', '-q', '--ff-only', other, 'side'), 2)
  git(work, 'checkout', '-q', 'main')
  commit(work)
  git(work, 'checkout', '-q', 'side')
  await turn('a rebase', () => git(work, 'rebase', '-q', 'main'), 2)
  git(work, 'checkout', '-q', 'main')
  await turn('a merge', () => git(work, 'merge', '-q', '--no-ff', '-m', 'commit: merged', 'side'), 2)
  await turn('one more commit', () => commit(work), 12)

  // Closed in the middle of its turn.
  await b.says('working')
  b.close()
  await till(s => s.agents.split(' ').length === 3 || s.agents.split(' ').length === 2)
  await earns('an agent closed in the middle of a turn', 0)

  // Out of sight.
  await a.says('working')
  await mood(s => s.isWorking)
  run('layout.hide', { id: 'pokemon' })
  await till(s => !s.isDrawn)
  a.next()
  await earns('a turn while the strip is hidden', 2)
  run('layout.show', { id: 'pokemon' })
  await till(s => s.isDrawn)

  // All at rest: 5 minutes.
  await sleep(1500)
  assert.equal(now().isAsleep, false)
  run('pokemon.later 290000')
  await sleep(2000)
  assert.equal(now().isAsleep, false, 'not a moment early')
  run('pokemon.later 10000')
  await mood(s => s.isAsleep)
  await sleep(1500)
  shot('agents-asleep')
  const { looks, asked } = now()
  await sleep(5000)
  console.log(`5 s asleep: ${now().looks - looks} looks at the agents, ${now().asked - asked} redraws`)
  c.next()
  await mood(s => !s.isAsleep)
  assert.equal(now().isWorking, false, 'woken by one behind')

  for (const secret of ['work folder', 'secret text', home]) {
    assert.ok(!text().includes(secret), `the save holds ${secret}`)
    assert.ok(!JSON.stringify(now()).includes(secret), `the state shared holds ${secret}`)
  }
  assert.deepEqual(now().toasts, [])
  // Out of the layout no copy of the mod is there to look: the turn is paid once one is back.
  const file = `${app}/layouts/e2e.json`
  const layout = fs.readFileSync(file, 'utf8')
  const without = JSON.parse(layout)
  const column = without.children[0].children.find(c => c.id === 'work')
  column.children = column.children.filter(c => c.id !== 'pokemon')
  fs.writeFileSync(file, JSON.stringify(without))
  await sleep(1000)
  assert.throws(() => run('layout.show', { id: 'pokemon' }), 'the layout without the strip is in use')
  c.next()
  await sleep(3000)
  assert.equal(earned(), sum)
  fs.writeFileSync(file, layout)
  await earns('a turn that ended while the strip was in no layout, once it is back', 2)

  await w.again(restart)
  assert.equal(earned(), sum, 'all of it is there after a restart')
  assert.equal(now().balance, 3000 + sum * 10)
  await sleep(1500)
  shot('agents-restarted')
}
