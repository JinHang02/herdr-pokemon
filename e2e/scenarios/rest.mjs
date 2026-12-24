// Agents at rest: sleep and what wakes the party, the campfire of a long turn, a start in the middle of turns, the last one closed.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { crew } from '../crew.mjs'

export { store, vars } from '../crew.mjs'

export default async function (box) {
  const { home, app, run, shot, restart } = box
  const { w, now, till, earned, earns, later, repository, commit, agent, agents, mood, total } = crew(box)

  await w.ready()
  const plain = `${home}/plain`
  fs.mkdirSync(plain)
  // No other agent's: after the restart the clock is back at noon, and the commit would be newer than their turns.
  const work = repository('work')
  run('space.new', { name: 'e2e', folder: home })
  const a = await agent('a', plain, 'idle working done working')
  a.look()
  const b = await agent('b', plain, 'working blocked done working blocked')
  const c = await agent('c', work, 'idle working done working blocked done')
  await b.says('blocked')

  // 5 minutes with `b` waiting for the person out of sight, then as long without work.
  await agents('idle* blocked idle')
  later(300_000)
  await sleep(2000)
  assert.ok(now().isBlocked && !now().isAsleep, 'one that waits keeps them up')
  await b.says('done')
  await earns('a question out of sight, answered', 2)
  assert.equal(now().isAsleep, false)
  later(285_000)
  await sleep(2000)
  assert.equal(now().isAsleep, false, 'not a moment early')
  later(15_000)
  await mood(s => s.isAsleep)
  await sleep(1500)
  shot('agents-asleep')
  const { looks, asked } = now()
  await sleep(3000)
  console.log(`3 s asleep: ${now().looks - looks} looks at the agents, ${now().asked - asked} redraws`)
  c.look()
  await mood(s => !s.isAsleep)
  // A blocked one closed.
  b.look()
  await b.says('working')
  await b.says('blocked')
  await mood(s => s.isBlocked)
  b.close()
  await mood(s => !s.isBlocked && s.agents.split(' ').length === 2)
  await earns('a blocked one closed', 0)
  assert.deepEqual(now().toasts, [])

  // The campfire of the turn looked at.
  a.look()
  await a.says('working')
  await mood(s => s.isWorking && !s.isCamping)
  later(600_000)
  await mood(s => s.isCamping)
  await sleep(2500)
  shot('agents-camp')
  c.look()
  await mood(s => !s.isCamping && !s.isWorking)
  a.look()
  await mood(s => s.isCamping)

  // Out of the layout no copy of the mod is there to look: the turn is paid once one is back.
  c.next()
  await agents('working* working')
  await sleep(1500)
  const file = `${app}/layouts/e2e.json`
  const layout = fs.readFileSync(file, 'utf8')
  const without = JSON.parse(layout)
  const column = without.children[0].children.find(c => c.id === 'work')
  column.children = column.children.filter(c => c.id !== 'pokemon')
  without.children.at(-1).children.pop()
  fs.writeFileSync(file, JSON.stringify(without))
  await sleep(1000)
  assert.throws(() => run('layout.show', { id: 'pokemon' }), 'the layout without the strip and its button is in use')
  commit(work)
  c.next()
  await sleep(3000)
  assert.equal(earned(), total())
  fs.writeFileSync(file, layout)
  await earns('a turn with a commit that ended while the strip was in no layout, once it is back', 12)

  // Started anew with one at work and one waiting.
  // The copy that is back shares no list of the agents: what they say is seen after the start.
  c.next()
  await sleep(1000)
  c.next()
  await sleep(1000)
  await w.again(restart)
  await agents('working* blocked')
  assert.equal(earned(), total(), 'all of it is there after a restart')
  assert.equal(now().balance, 3000 + total() * 10)
  a.look()
  await mood(s => s.isBlocked && !s.isWorking && !s.isCamping)
  shot('agents-restarted')
  c.look()
  await mood(s => s.isBlocked)
  a.look()
  a.next()
  await earns('a turn already going at the start', 2)
  c.next()
  await earns('a question already up at the start, answered', 0)

  // The last one closed, at work.
  c.close()
  a.next()
  await mood(s => s.isWorking && s.agents === 'working*')
  a.close()
  await mood(s => !s.isWorking && s.agents === '')
  await earns('the last agent closed', 0)
  later(300_000)
  await mood(s => s.isAsleep)
  run('layout.hide', { id: 'pokemon' })
  await till(s => !s.isDrawn)
  await sleep(1500)
  assert.equal(now().isAsleep, true)
  run('layout.show', { id: 'pokemon' })
  await mood(s => s.isDrawn && !s.isAsleep)
  console.log('awake once the strip is back in sight')
}
