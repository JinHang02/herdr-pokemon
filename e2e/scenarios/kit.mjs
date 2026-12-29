// The parts of the five windows on a sample page: pictures of them in light and dark and at three sizes, keys, a drag,
// and how long Herdr is kept by a window of 960 entries.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { build } from '../../build.mjs'

// Called as the mod is, for its icons' paths. Built here, as the harness builds only the game.
const made = fs.mkdtempSync('/private/tmp/herdr-kit-')
process.once('exit', () => fs.rmSync(made, { recursive: true, force: true }))
export const mod = path.join(made, 'pokemon')
fs.mkdirSync(mod)
build(mod, path.join(import.meta.dirname, '../../src/herdr/tiles.ts'))
fs.cpSync(path.join(import.meta.dirname, 'kit-mod'), mod, { recursive: true })
export const cap = 200_000

// Longer than this, and Herdr begins to stop what a mod does.
const MOST_MS = 50
const COLOURS = ['#6fcb5c', '#ff8b3d', '#5fb0ff', '#b4d13c', '#cdbd86', '#ffcf2e', '#ff8aae', '#a594e0', '#f7a3dc']
function standIn(n) {
  const c = COLOURS[(n >> 1) % COLOURS.length]
  const ear = 10 + ((n * 7) % 16)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 100 100"><path d="M${ear} 40 ${ear + 12} 10 45 32zM${100 - ear} 40 ${88 - ear} 10 55 32z" fill="#4a4458"/><ellipse cx="50" cy="60" rx="${28 + (n % 9)}" ry="${26 + (n % 7)}" fill="${c}"/><ellipse cx="50" cy="70" rx="15" ry="14" fill="#fff" opacity=".7"/></svg>`
}

export default async function ({ app, run, state, until, shot, status }) {
  let n = 0
  const ask = async (who, name, arg) => {
    const id = `q${++n}`
    run(`pokemon.${who} ${id} ${name}${arg === undefined ? '' : ` ${JSON.stringify(arg)}`}`)
    const { out } = await until(() => state()['kit.out']?.id === id && state()['kit.out'], 8000)
    if (out?.error) throw new Error(`${name}: ${out.error}`)
    return out
  }
  const set = more => ask('window', 'set', more)
  // Behind a locked screen Herdr draws only for a capture, and a key goes by where the last drawing had the parts.
  const key = async (...keys) => {
    for (const one of keys) {
      shot('kit-key')
      await ask('window', 'key', one)
    }
    shot('kit-key')
  }
  const tally = () => ask('window', 'tally')
  // A picture seen for the first time is there a frame later.
  const picture = async name => {
    shot(name)
    await sleep(250)
    shot(name)
  }
  fs.mkdirSync(`${app}/mods/kit-pictures`, { recursive: true })
  for (let i = 1; i <= 960; i++) {
    fs.writeFileSync(`${app}/mods/kit-pictures/${i}.svg`, standIn(i))
    fs.writeFileSync(`${app}/mods/kit-pictures/${i}-ink.svg`, standIn(i).replace(/fill="#\w+"/g, 'fill="#808080"'))
  }
  run('space.new', { name: 'e2e' })
  await sleep(1200)

  const spent = []
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') {
      const file = `${app}/settings.json`
      fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), appearance: 'light' }))
      run('app.theme', { name: 'paper' })
      await sleep(1000)
    }
    for (const [width, height] of [
      [960, 640],
      [640, 480],
      [1180, 780],
      // The smallest of Herdr's windows at twice the size.
      [616, 376],
    ]) {
      await ask('strip', 'open', { width, height })
      await sleep(200)
      for (const page of ['dex', 'box', 'mart', 'region', 'tiles']) {
        await set({ page })
        await picture(`kit-${page}-${theme}-${width}`)
      }
      const { size, most, mostRows, faces } = await tally()
      assert.deepEqual([Math.round(size.width), Math.round(size.height)], [width, height])
      spent.push(Math.ceil(most + mostRows))
      console.log(`${theme} ${width}: rows of ${faces} cards made, at most ${mostRows.toFixed(1)} ms at once`)
      // The ⋯ button's menu lies over it, inside the window.
      await set({ page: 'tiles' })
      await ask('window', 'go', 'more')
      await key('enter', 'down')
      assert.equal((await tally()).open, 'more')
      await picture(`kit-more-${theme}-${width}`)
      await key('escape')
      assert.deepEqual([(await tally()).open, (await tally()).at], ['', 'more'])
      if (width === 640) {
        // The side by its own keys, to its end and back: nothing of it is out of reach.
        await set({ page: 'dex', isWide: true, chosen: '4' })
        while ((await tally()).at !== 'side') await key('tab')
        const seen = [(await tally()).sideOffset]
        for (let i = 0; i < 20 && seen.at(-1) < (await tally()).sideEnd - 13; i++) {
          await key('down')
          seen.push((await tally()).sideOffset)
          assert.ok(seen.at(-1) > seen.at(-2), `Down moves the side: ${seen}`)
          if (i === 4) await picture(`kit-side-${theme}`)
        }
        assert.ok(seen.length > 8, `${seen}`)
        // It stays there while the same one changes, and another one's starts at the top.
        const end = seen.at(-1)
        await set({ isBare: true })
        shot('kit-now')
        assert.equal((await tally()).sideOffset, end)
        await set({ isBare: false, chosen: '5' })
        shot('kit-now')
        assert.equal((await tally()).sideOffset, 0)
        await set({ chosen: '4' })
        await key('end')
        await key('up')
        await key('home')
        assert.equal((await tally()).sideOffset, 0)
        await set({ isWide: false, whom: 'Crabominable', asks: true })
        await picture(`kit-long-question-${theme}`)
      }
      if (width !== 960) {
        await ask('strip', 'shut')
        continue
      }
      // The states a pointer or a key brings.
      await set({ page: 'dex' })
      // A window opens with the keyboard on its list: Tab comes to the pages from the button before them.
      await ask('window', 'go', 'shut')
      await key('tab')
      await picture(`kit-focus-rail-${theme}`)
      await key('down')
      assert.equal((await tally()).at, 'tab-box')
      await key('tab', 'enter')
      await picture(`kit-select-${theme}`)
      assert.equal((await tally()).open, 'region')
      await key('down', 'enter', 'tab', 'tab')
      assert.equal((await tally()).at, 'search')
      await key('down', 'right')
      const moved = await tally()
      assert.deepEqual([moved.at, moved.chosen], ['list', '5'])
      await picture(`kit-focus-list-${theme}`)
      await key('end')
      await sleep(100)
      shot('kit-end')
      const end = await tally()
      assert.equal(end.chosen, '960')
      assert.ok(end.offset.y > 20_000, `the last entry is in view: ${end.offset.y}`)
      await set({ chosen: '2', hasBack: true, isBare: true, isWide: true })
      await ask('window', 'show', '2')
      await picture(`kit-unseen-${theme}`)
      await key('c')
      const found = await tally()
      assert.deepEqual([found.at, found.search], ['search', 'c'])
      await picture(`kit-found-${theme}`)
      // The keys go to the question, and back to the line they were typed in.
      assert.equal(found.isRoot, false)
      await set({ asks: true })
      await picture(`kit-asked-${theme}`)
      const asked = await tally()
      assert.deepEqual([asked.at, asked.isRoot], ['keep', true])
      await key('escape')
      const back = await tally()
      assert.deepEqual([back.at, back.isRoot], ['search', false])
      await set({ query: 'nobody' })
      await picture(`kit-empty-${theme}`)
      await set({ query: '', chosen: '4', page: 'box', isAway: true })
      await picture(`kit-away-${theme}`)
      await set({
        isAway: false,
        isBusy: true,
        done: true,
        toast: { text: 'Volt evolved into Raichu!', action: { id: 'see', label: 'See it', onPress() {} } },
      })
      await picture(`kit-busy-${theme}`)
      await set({ isBusy: false, toast: null })
      await ask('window', 'hold')
      await picture(`kit-drag-${theme}`)
      await ask('window', 'letGo')
      assert.deepEqual((await tally()).said, ['boxed 4 on party p1'])
      await ask('window', 'rightClick', [940, 620])
      await picture(`kit-menu-edge-${theme}`)
      await ask('window', 'rightClick', [200, 260])
      await key('down')
      await picture(`kit-menu-${theme}`)
      await key('enter')
      await set({ asks: true, whom: 'Crabominable' })
      await picture(`kit-question-${theme}`)
      assert.equal((await tally()).at, 'keep')
      await key('escape')
      await set({ page: 'mart', isPoor: true, quantity: 6 })
      await picture(`kit-poor-${theme}`)
      await set({ isPoor: false, quantity: 1 })
      spent.push((await tally()).most)
      await ask('strip', 'shut')
    }
  }
  console.log(`longest render of each window, with its rows: ${spent.join(', ')} ms`)
  assert.ok(Math.max(...spent) < MOST_MS, `a render took ${Math.max(...spent)} ms`)
  assert.deepEqual(status().errors, [])
}
