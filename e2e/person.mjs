import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { follow } from './party.mjs'

// What a person does: looks for words on the screen, clicks them, types; and what the save file holds after it.
export function person(box) {
  const { run, app, shot, status, until } = box
  const { now, till } = follow(box)
  const words = () => (now().lines ?? []).join('\n')
  const says = (...texts) =>
    till(s => s.overlay && texts.every(t => s.lines?.join('\n').includes(t))).catch(err => {
      throw new Error(`the screen does not say ${texts}\n${err.message}`)
    })
  const told = text =>
    till(s => s.toasts.at(-1)?.match(text instanceof RegExp ? text : RegExp.escape(text))).catch(err => {
      throw new Error(`no toast says ${text}\n${err.message}`)
    })
  // On the middle of the control these words are on.
  const point = async (how, text, clicks = 1) => {
    await says(text)
    const { lines, hits } = now()
    const said = h => [...lines[h.y]].slice(h.x0, h.x1).join('').trim()
    const hit = hits.find(h => said(h) === text) ?? hits.find(h => said(h).includes(text))
    if (!hit) throw new Error(`nothing to click says ${text}\n${words()}`)
    for (let n = 1; n <= clicks; n++) run(`pokemon.${how} ${(hit.x0 + hit.x1) >> 1} ${hit.y} ${n}`)
  }
  const key = (name, char = name.length === 1 ? name : '') => run(`pokemon.key ${name} ${char}`.trim())
  const saved = () => JSON.parse(fs.readFileSync(`${app}/data/pokemon/store.json`, 'utf8')).save
  // How many of the mod's windows Herdr itself says are open.
  const windows = () => status().overlays.filter(name => name === 'pokemon').length
  const isShut = async () => {
    await till(s => !s.screen && !s.menu && !s.overlay)
    await until(() => !windows())
  }
  // Also with another one's menu open. The party walks: a click can miss, or land on one in front, which now and then
  // walks along with it for ten seconds.
  const menuNow = async species => {
    for (let tries = 0; tries < 60; tries++) {
      const at = now().party.find(m => m.species === species)
      if (now().menu === at.id) return says('What will you do')
      run(`pokemon.click ${Math.round(at.x) + 7 + (tries % 3) * 4} ${18 + (tries % 2) * 4}`)
      await sleep(400)
    }
    throw new Error(`no menu for ${species}: ${JSON.stringify(now().party)}`)
  }
  // It walks in, and the party can stand in front of it: some balls miss. A throw takes its chances as it starts; all
  // else keeps its own.
  const hit = async rolls => {
    for (let tries = 0; tries < 30; tries++) {
      const { wild, ticks } = await till(s => !s.ball)
      run(`pokemon.dice ${rolls}`)
      run(`pokemon.click ${Math.round(wild.x) + 5 + (tries % 3) * 3} ${20 + (tries % 2) * 3}`)
      // It starts with the next tick, whenever that is.
      await sleep(200)
      await till(s => s.ticks > ticks + 2)
      run('pokemon.dice')
      if (!now().ball) continue
      const { ball } = await till(s => s.ball !== 'fly')
      if (ball && ball !== 'miss') return
    }
    throw new Error(`no ball hit: ${JSON.stringify(now())}`)
  }
  const isBoxShut = () => till(s => !s.box)
  const openBox = async () => {
    if (now().box) return
    run('mod.open', { name: 'pokemon' })
    await till(s => s.box)
  }
  // Types a line into the command box, a letter at a time, over the one before it.
  const write = async line => {
    await openBox()
    run(`pokemon.type ${line}`)
    await till(s => s.box?.line === line)
  }
  let enteredAt = 0
  const enter = async () => {
    // On an empty line, the box takes a quicker Enter for the last one held down.
    await sleep(Math.max(0, 700 - (Date.now() - enteredAt)))
    enteredAt = Date.now()
    key('enter')
  }
  return {
    openBox,
    write,
    enter,
    isBoxShut,
    // What the box answers to a line.
    async ask(line) {
      await write(line)
      await enter()
      return (await till(s => s.box?.asked === line && s.box.answer !== '…')).box.answer
    },
    async inBox(text) {
      await till(s => s.box?.line === text)
      key('escape')
      await isBoxShut()
    },
    now,
    till,
    // An evolution asked for in one of the five windows plays over it. Escape ends it at once, and the window goes on.
    async evolves(name) {
      await till(s => s.screen === 'scene')
      if (name) (await sleep(700), shot(name))
      run('pokemon.key escape')
      // A search it was asked from has a focus of its own.
      await till(s => s.screen !== 'scene' && (s.desk?.hasKeys || s.desk?.at === 'search') && !s.desk.isWaiting, 3000)
    },
    words,
    says,
    told,
    key,
    saved,
    windows,
    click: text => point('down', text),
    doubleClick: text => point('down', text, 2),
    hover: text => point('move', text),
    type: text => [...text].forEach(c => (c === ' ' ? key('space') : key(c.toLowerCase(), c))),
    isSaved: check =>
      box
        .until(() => check(saved()), 20_000)
        .catch(err => {
          throw new Error(`${err.message}\n${JSON.stringify(saved())}\n${JSON.stringify(now().toasts)}`)
        }),
    isShut,
    menuNow,
    hit,
    say: command => run(`pokemon.run ${command}`),
    async menuOf(species) {
      // The state shared may still be the one from before the last answer.
      await sleep(300)
      await isShut()
      return menuNow(species)
    },
    async ready() {
      await till(s => s.startedAt)
      run('pokemon.watched yes')
      // Behind a locked screen Herdr draws only for a capture.
      await till(s => (shot('ready'), s.isDrawn && s.party?.every(m => Number.isFinite(m.x))), 30_000)
    },
    // What the last window shared is still there when the next one opens.
    async again(begin) {
      const { startedAt } = now()
      await begin()
      await till(s => s.startedAt !== startedAt)
      await this.ready()
    },
  }
}
