// The save: brought over from Claude Code, kept over a restart and a closed copy, and what happens when it is damaged.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { CLAUDE_FILE, claudeStore, follow } from '../party.mjs'

export const claude = claudeStore

export default async function (box) {
  const { home, app, run, shot, until, quit, start, restart } = box
  const { now, till } = follow(box)
  const theirs = `${home}/.claude/plugins/store/${CLAUDE_FILE}`
  const store = `${app}/data/pokemon/store.json`
  const given = fs.readFileSync(theirs)
  const saved = () => JSON.parse(fs.readFileSync(store, 'utf8'))
  // What the last window shared is still there when the next one opens.
  const fresh = async begin => {
    const { startedAt } = now()
    await begin()
    await till(s => s.startedAt !== startedAt)
    run('pokemon.watched yes')
  }
  const say = command => run(`pokemon.run ${command}`)
  const names = s => s.party?.map(m => m.species).join()
  const ALL = 'pikachu,eevee,charmander'

  await till(s => s.startedAt)
  run('pokemon.watched yes')
  await till(s => names(s) === ALL && s.party[0].x !== null && s.isDrawn, 30_000)
  assert.equal(saved().imported, true)
  assert.equal(now().balance, 15_345)
  say('pokemon nickname pikachu Sparky')
  await till(s => s.answer.includes('Sparky'))
  say('pokemon size small')
  await till(s => s.height === 91)
  shot('save-changed')

  // A second copy, closed while what it is asked to save is on its way.
  run('space.new', { name: 'e2e', folder: home })
  run('tab.new', { name: 'two', mod: 'pokemon' })
  await sleep(1500)
  shot('save-two-copies')
  for (const size of ['normal', 'small']) say(`pokemon size ${size}`)
  run('tab.close')
  await sleep(2500)
  say('pokemon size normal')
  await until(() => saved().save.size === 'normal')

  await fresh(restart)
  await till(s => s.party?.[0].name.includes('Sparky') && s.size === 'normal' && s.isDrawn)
  assert.deepEqual(now().toasts, [], 'nothing is brought over twice')
  shot('save-restarted')

  await quit()
  fs.writeFileSync(store, '{"save":{"party":[')
  await fresh(start)
  await till(s => names(s) === ALL && !s.party[0].name.includes('Sparky') && s.isDrawn)
  const bad = fs.readdirSync(`${app}/data/pokemon`).filter(f => f.startsWith('store.json.bad-'))
  assert.equal(fs.readFileSync(`${app}/data/pokemon/${bad}`, 'utf8'), '{"save":{"party":[')
  assert.match(now().toasts[0], /was damaged\. It is kept as/)
  shot('save-damaged')

  await quit()
  fs.rmSync(store)
  fs.writeFileSync(theirs, '{"save":')
  await fresh(start)
  await till(s => s.trouble && !s.party)
  assert.match(now().trouble.text, /is damaged/)
  shot('save-failed')
  run('pokemon.new')
  await till(s => s.trouble?.isAsking)
  shot('save-asking')
  run('pokemon.back')
  await till(s => s.trouble && !s.trouble.isAsking)
  assert.equal(fs.existsSync(store), false, 'nothing is written before the second yes')
  fs.writeFileSync(theirs, given)
  run('pokemon.again')
  await till(s => names(s) === ALL && s.isDrawn)
  shot('save-tried-again')

  await quit()
  fs.rmSync(store)
  fs.writeFileSync(theirs, '{"save":')
  await fresh(start)
  await till(s => s.trouble && !s.party)
  run('pokemon.new')
  await till(s => s.trouble?.isAsking)
  run('pokemon.new')
  await till(s => s.party?.length === 0 && s.isDrawn)
  assert.equal(saved().imported, true)
  await sleep(500)
  shot('save-new')
  fs.writeFileSync(theirs, given)
  await fresh(restart)
  await till(s => s.party?.length === 0)
  await sleep(1000)
  assert.equal(names(now()), '', 'the new game stays chosen')
  assert.deepEqual(fs.readFileSync(theirs), given)
}
