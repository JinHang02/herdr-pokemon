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
  const damaged = Buffer.from('{"save":')
  const untouched = was => assert.deepEqual(fs.readFileSync(theirs), was, "Claude Code's file is as it was")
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
  await till(s => names(s) === ALL && Number.isFinite(s.party[0].x) && s.isDrawn, 30_000)
  assert.equal(saved().imported, true)
  assert.equal(now().balance, 15_345)
  say('pokemon nickname pikachu Sparky')
  await till(s => s.answer.includes('Sparky'))
  say('pokemon size small')
  await till(s => s.height === 127)
  shot('save-changed')

  // A second copy opens and closes, and the game saves on. A write cut off half way is the unit test's.
  run('space.new', { name: 'e2e', folder: home })
  run('tab.new', { name: 'two', mod: 'pokemon' })
  await sleep(1500)
  shot('save-two-copies')
  say('pokemon size normal')
  run('tab.close')
  await sleep(2500)
  say('pokemon nickname eevee Later')
  await until(() => saved().save.party[1].nickname === 'Later' && saved().save.size === 'normal')

  await fresh(restart)
  await till(s => s.party?.[0].name.includes('Sparky') && s.size === 'normal' && s.isDrawn)
  assert.deepEqual(now().toasts, [], 'nothing is brought over twice')
  shot('save-restarted')

  await quit()
  fs.writeFileSync(store, '{"save":{"party":[')
  await fresh(start)
  // Not the party of Claude Code, but the one of the last start.
  await till(s => names(s) === ALL && s.party[0].name.includes('Sparky') && s.isDrawn)
  assert.equal(saved().save.party[1].nickname, 'Later')
  assert.equal(now().toasts.length, 1)
  const [bad] = fs.readdirSync(`${app}/data/pokemon`).filter(f => f.startsWith('store.json.bad-'))
  assert.equal(fs.readFileSync(`${app}/data/pokemon/${bad}`, 'utf8'), '{"save":{"party":[')
  assert.match(now().toasts[0], /was damaged, so an earlier copy of it is used\. The damaged one is kept as/)
  await sleep(500)
  shot('save-damaged')

  // Its copy damaged too, the party of Claude Code is what is left.
  await quit()
  for (const file of [store, `${store}.last`]) fs.writeFileSync(file, '')
  await fresh(start)
  await till(s => names(s) === ALL && !s.party[0].name.includes('Sparky') && s.isDrawn)
  assert.match(now().toasts.join(), /was damaged\. It is kept as.*Brought your party over/)

  // Started over, and damaged before the next start: still started over.
  say('pokemon restart')
  await till(s => s.screen === 'dialog')
  say('pokemon restart yes')
  await till(s => s.party?.length === 0)
  await until(() => !saved().save.party.length)
  await sleep(500)
  await quit()
  fs.writeFileSync(store, '')
  await fresh(start)
  await till(s => s.party?.length === 0 && s.lines?.join().includes('NEW PARTNER'))
  assert.equal(now().toasts.length, 1)
  assert.equal(saved().save.journey.starters.kanto, 'due')
  shot('save-restarted-damaged')

  await quit()
  fs.rmSync(store)
  untouched(given)
  fs.writeFileSync(theirs, damaged)
  await fresh(start)
  await till(s => s.trouble && !s.party)
  assert.match(now().trouble.text, /is damaged: \//)
  shot('save-failed')
  run('pokemon.new')
  await till(s => s.trouble?.isAsking)
  shot('save-asking')
  run('pokemon.back')
  await till(s => s.trouble && !s.trouble.isAsking)
  assert.equal(fs.existsSync(store), false, 'nothing is written before the second yes')
  untouched(damaged)
  fs.writeFileSync(theirs, given)
  run('pokemon.again')
  await till(s => names(s) === ALL && s.isDrawn)
  shot('save-tried-again')

  await quit()
  fs.rmSync(store)
  untouched(given)
  fs.writeFileSync(theirs, damaged)
  await fresh(start)
  await till(s => s.trouble && !s.party)
  run('pokemon.new')
  await till(s => s.trouble?.isAsking)
  run('pokemon.yes')
  await till(s => s.party?.length === 0 && s.isDrawn)
  assert.equal(saved().imported, true)
  await sleep(500)
  shot('save-new')
  untouched(damaged)
  fs.writeFileSync(theirs, given)
  await fresh(restart)
  await till(s => s.party?.length === 0)
  await sleep(1000)
  assert.equal(names(now()), '', 'the new game stays chosen')
  untouched(given)

  // docs/MIGRATE.md, 3B: Herdr's save put aside, Claude Code's party comes as it is by now, whatever was chosen here.
  const later = JSON.parse(given)
  later.save.party[1].nickname = 'Moved'
  later.save.bag = { 'fire-stone': 2 }
  fs.writeFileSync(theirs, JSON.stringify(later))
  await quit()
  fs.renameSync(store, `${store}.before-migration`)
  await fresh(start)
  await till(s => names(s) === ALL && s.party[1].name.includes('Moved') && s.isDrawn)
  assert.match(now().toasts.join(), /Brought your party over/)
  assert.deepEqual(saved().save.bag, later.save.bag)
  untouched(Buffer.from(JSON.stringify(later)))
  shot('save-migrated')
}
