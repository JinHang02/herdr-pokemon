// Agents at work: what the party shows of the one looked at, what every one earns, and commits.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { crew } from '../crew.mjs'

export { store, vars } from '../crew.mjs'

export default async function (box) {
  const { home, run, shot } = box
  const { w, now, till, text, ledgers, earns, later, git, repository, commit, agent, agents, mood } = crew(box)

  await w.ready()
  // Held from the start, for the time together at the end.
  w.say('pokemon give soothe-bell eevee')
  await w.isSaved(s => s.party[1].heldItem === 'soothe-bell')
  const work = repository('work folder')
  const plain = `${home}/plain`
  fs.mkdirSync(plain)
  run('space.new', { name: 'e2e', folder: home })

  // One agent, looked at.
  const a = await agent(
    'a',
    plain,
    'idle working idle working done working blocked working done working error idle working done working done',
  )
  a.look()
  await agents('idle*')
  await earns('first seen at rest', 0)
  shot('agents-idle')
  await a.says('working')
  await mood(s => s.isWorking)
  // The bubble is behind the lead: in full only when the lead is clear of both ends. Its dots come and go.
  // It strolls there when it likes: once in a hundred runs not within 25 s.
  await till(s => s.party[0].x > 15 && s.party[0].x < s.width / 7 - 45, 60_000)
  shot('agents-working')
  await sleep(500)
  shot('agents-working-2')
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
  await sleep(3000)
  assert.deepEqual(
    now().party.map(m => m.x),
    spots,
    'all stand still',
  )
  console.log(
    `3 s blocked: ${now().looks - still.looks} looks at the agents, ${now().asked - still.asked} redraws, ${now().gits - still.gits} gits`,
  )
  await earns('a question', 0)
  await a.says('working')
  await mood(s => s.isWorking && !s.isBlocked)
  await till(s => s.party.every((m, i) => m.x !== spots[i]), 30_000)
  await a.says('done')
  await earns('the turn with a question in it', 2)
  await a.says('working')
  await mood(s => s.isWorking)
  a.next()
  await agents('error*')
  await mood(s => !s.isWorking && s.isBlocked)
  shot('agents-error')
  await earns('a turn that ended in an error', 0)
  a.next()
  await earns('at rest after the error', 0)

  // Two more, in the tabs behind.
  const b = await agent('b', work, 'working blocked working done working done working blocked done')
  const c = await agent('c', work, 'working done working done working done')
  await agents('idle* working working')
  await sleep(1500)
  assert.equal(now().isWorking, false, 'the party is with the one looked at')
  await b.says('blocked')
  await mood(s => s.isBlocked)
  await a.says('working')
  await sleep(1500)
  assert.ok(now().isBlocked && !now().isWorking, 'one waits, whatever the others do')
  shot('agents-three-blocked')
  b.next()
  await mood(s => s.isWorking && !s.isBlocked)
  await sleep(500)
  shot('agents-three-working')
  c.look()
  await mood(s => s.isWorking)
  a.look()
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
  assert.equal(
    Object.values(ledgers()[0].friendship ?? {}).filter(ms => ms > 0).length,
    3,
    'good work builds friendship',
  )

  const d = await agent('d', work, `${Array(10).fill('working done').join(' ')} working idle working`)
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
  git(other, 'checkout', '-q', 'main')
  commit(other)
  git(work, 'fetch', '-q', other, 'main')
  await turn('a rebase', () => git(work, 'rebase', '-q', 'FETCH_HEAD'), 2)
  git(work, 'checkout', '-q', 'main')
  await turn('a merge', () => git(work, 'merge', '-q', '--no-ff', '-m', 'commit: merged', 'side'), 2)
  await turn('three commits', () => [1, 2, 3].forEach(() => commit(work)), 2 + 30)
  await turn('a commit, then a checkout', () => (commit(work), git(work, 'checkout', '-q', '-b', 'later')), 12)
  await turn('a commit, amended', () => (commit(work), git(work, 'commit', '-q', '--amend', '-m', 'again')), 12)
  await turn('an amend alone', () => git(work, 'commit', '-q', '--amend', '-m', 'and again'), 2)

  // One behind commits while the one looked at waits for the person.
  b.look()
  await b.says('working')
  await b.says('blocked')
  await mood(s => s.isBlocked)
  commit(work)
  d.next()
  await mood(s => s.mood === 'cheer' && s.isBlocked)
  await sleep(300)
  shot('agents-commit-blocked')
  await earns('a commit while "!" shows', 12)
  assert.equal(now().isBlocked, true)
  b.next()
  a.look()
  await mood(s => !s.isBlocked)
  d.next()
  await till(s => s.agents.split(' ')[3] === 'working')
  d.next()
  // It says idle, not done; Herdr has one no one looked at since as done all the same.
  await till(s => s.agents.split(' ')[3] === 'done')
  await earns('an interrupted turn, and the one with the question', 2 + 2)
  d.next()
  await till(s => s.agents.split(' ')[3] === 'working')
  d.close()
  await till(s => s.agents.split(' ').length === 3)
  await earns('an agent closed in the middle of a turn', 0)

  // Empty commits, as made to start a CI run, and the commits of a turn that ends in an error.
  const e = await agent('e', work, 'working done working error')
  await till(s => s.agents.split(' ')[3] === 'working')
  for (let n = 0; n < 3; n++) git(work, 'commit', '-q', '--allow-empty', '-m', 'start CI')
  e.next()
  await till(s => s.agents.split(' ')[3] === 'done')
  await earns('three empty commits', 2)
  e.next()
  await till(s => s.agents.split(' ')[3] === 'working')
  e.look()
  await mood(s => s.isWorking && !s.mood)
  commit(work)
  e.next()
  await mood(s => s.mood === 'cheer' && !s.isWorking)
  await sleep(300)
  shot('agents-error-commit')
  await earns('a commit in a turn that ended in an error', 10)
  a.look()
  e.close()
  await till(s => s.agents.split(' ').length === 3)

  // Out of sight.
  await a.says('working')
  await mood(s => s.isWorking)
  run('layout.hide', { id: 'pokemon' })
  await till(s => !s.isDrawn)
  a.next()
  await earns('a turn while the strip is hidden', 2)
  run('layout.show', { id: 'pokemon' })
  await till(s => s.isDrawn)

  // Asleep, and woken by one behind.
  await sleep(1500)
  later(300_000)
  await mood(s => s.isAsleep)
  c.next()
  await mood(s => !s.isAsleep)
  assert.equal(now().isWorking, false)

  assert.deepEqual(now().toasts, [])
  assert.equal(now().party[0].level, 21, 'the work brought a level')

  // With a Lucky Egg half as much again, with a Soothe Bell friends half as fast again: by work, and by the time
  // together, first counted two minutes after the start.
  w.say('pokemon give lucky-egg pikachu')
  await w.isSaved(s => s.party[0].heldItem === 'lucky-egg')
  const [before] = ledgers()
  const gained = of => ['a', 'b', 'c'].map(id => ledgers()[0][of][id] - before[of][id])
  commit(work)
  await c.says('done')
  await w.isSaved(() => gained('xp')[2] === 12)
  assert.deepEqual(gained('xp'), [18, 12, 12])
  assert.deepEqual(gained('friendship'), [600_000, 900_000, 600_000])
  const together = () => JSON.parse(text()).together?.ms ?? {}
  await box.until(() => together().a > 0, 30_000)
  const share = together().b / together().a
  assert.ok(Math.abs(share - 1.5) < 0.01, `${share} times as long`)
  for (const secret of ['work folder', 'secret text', home]) {
    assert.ok(!text().includes(secret), `the save holds ${secret}`)
    assert.ok(!JSON.stringify(now()).includes(secret), `the state shared holds ${secret}`)
  }
}
