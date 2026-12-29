// The Pokédex window on sample saves: every way through it by keys and by its parts, at three sizes, light and dark.
// POKEMON_ART: a folder with 1.png to 905.png, for its large pictures; without it the marks stand in their place.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { person } from '../person.mjs'
import { deskOf, stands } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { SAVES, saveOf } = await import('../../tests/desk-sample.ts')
const { SPECIES } = await import('../../src/game/species-data.ts')
const { speciesIn, TRAVEL_REGIONS } = await import('../../src/game/travel-regions.ts')
const { sizesFor } = await import('../../src/herdr/look.ts')

export const cap = 290_000
export const store = { save: SAVES.kanto }
const { POKEMON_ART } = process.env

// Whether the card of the one chosen is all in sight, by the heights of the rows and titles over it.
function isInSight({ s, size, offset, height }) {
  const { columns, cardRow } = sizesFor(...size)
  const [name, isAll] = [Object.keys(SPECIES)[s.at - 1], s.region === 'all']
  let top = 0
  for (const region of TRAVEL_REGIONS.filter(r => isAll || r.id === s.region)) {
    const names = speciesIn(region)
    if (isAll) top += 36
    if (names.includes(name)) {
      top += Math.floor(names.indexOf(name) / columns) * cardRow
      return offset <= top + 1 && top + cardRow <= offset + height + 1
    }
    top += Math.ceil(names.length / columns) * cardRow
  }
  return false
}

export default async function (box) {
  const { app, run, shot, quit, start, until } = box
  const w = person(box)
  const { till, isSaved, saved, windows } = w
  const desk = deskOf(box, till)
  const put = save => fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ save }))
  // Behind a locked screen Herdr draws only for a capture; a picture that has just come is there a capture later.
  const look = async name => {
    for (let n = 0; n < (POKEMON_ART ? 4 : 2); n++) (shot(`dex-${name}`), await sleep(350))
    shot(`dex-${name}`)
  }
  // The kit takes a second press within half a second for the first.
  const ask = async (...how) => {
    await sleep(how[0] === 'press' ? 550 : 60)
    run(`pokemon.desk ${how.join(' ')}`)
    await sleep(150)
    shot('dex-now')
  }
  const type = async text => {
    for (const c of text) await ask('key', c, c)
  }
  const ready = async () => {
    run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
    await sleep(800)
    await open()
  }
  const open = async () => {
    run('pokemon.dex')
    await sleep(400)
    shot('dex-now')
    await desk(d => d.tab === 'dex' && d.renders && d.hasKeys)
  }
  const shut = async () => {
    await ask('press', 'shut')
    await until(() => !windows())
  }
  const anew = async save => {
    await w.again(async () => {
      await quit()
      put(save)
      await start()
    })
    await ready()
  }
  // Nothing is asked of the sites with the large pictures.
  const none = ['cdn.jsdelivr.net', 'raw.githubusercontent.com'].map(site => `connect-to = "${site}:443:127.0.0.1:9"\n`)
  fs.writeFileSync(`${box.home}/.curlrc`, none.join(''))
  if (POKEMON_ART) {
    const to = `${app}/data/pokemon/claude-code-pokemon/art`
    fs.rmSync(to, { recursive: true, force: true })
    fs.cpSync(POKEMON_ART, to, { recursive: true, filter: file => !/\.\w+$/.test(file) || file.endsWith('.png') })
  }
  await w.ready()
  await ready()

  // Looking: the first one caught, in a region of 151, and on by keys.
  const first = await desk(d => d.keys === 151 && d.s.region === 'kanto')
  await look('open')
  await ask('key', 'right')
  await desk(d => +d.s.at === +first.s.at + 1)
  await ask('key', 'end')
  await desk(d => d.s.at === '151' && d.offset > 3000)
  await look('end')
  await ask('key', 'home')
  await desk(d => d.s.at === '1' && d.offset < 50)

  // Finding: by nickname, by nobody's name, by an unseen one's whole name.
  await type('mochi')
  await desk(d => d.s.q === 'mochi' && d.keys === 1 && d.s.at === '133')
  await look('mochi')
  await ask('key', 'escape')
  await desk(d => d.s.q === '' && d.keys === 151 && windows())
  await type('zzz')
  await desk(d => d.keys === 0 && d.s.at === '')
  await look('nobody')
  await ask('press', 'empty')
  await desk(d => d.keys === 151 && d.s.at !== '')
  await type('greninja')
  await desk(d => d.keys === 1 && d.s.at === '658')
  await look('greninja')
  await ask('key', 'escape')

  // Filters, and the way on.
  await ask('press', 'show-unseen')
  const { keys: unseen } = await desk(d => d.s.show === 'unseen' && d.keys < 151)
  await look('unseen')
  await ask('press', 'goal')
  await desk(d => d.tab === 'region' && d.s.at === 'johto')
  await ask('press', 'back')
  await desk(d => d.tab === 'dex' && d.keys === unseen)
  await ask('press', 'show-all')

  // Every region, and all at once: 905 from end to end.
  await ask('press', 'region')
  await desk(d => d.s.isPicking && d.at === 'region-kanto')
  await look('regions')
  await ask('key', 'escape')
  await desk(d => !d.s.isPicking && windows())
  await ask('press', 'region')
  await ask('key', 'end')
  for (let n = 0; n < 8; n++) await ask('key', 'down')
  await desk(d => d.at === 'region-all')
  await ask('key', 'enter')
  await desk(d => d.keys === 905 && d.at === 'list')
  await ask('choose', '898')
  await look('all')
  const { offset } = await desk(d => d.s.at === '898' && d.offset > 15_000)
  for (let n = 0; n < 8; n++) await ask('key', 'pageup')
  // How many rows a page has goes by the screen this runs on.
  await desk(d => +d.s.at < 850 && d.offset < offset - 1500)
  await look('all-up')

  // A family of nine, a stone in the Mart, one of them, and back.
  await ask('choose', '133')
  await look('eevee')
  await ask('press', 'way-0-134-regular-0')
  await desk(d => d.tab === 'mart' && d.s.at === 'water-stone')
  await ask('press', 'back')
  await desk(d => d.tab === 'dex' && d.s.at === '133')
  await ask('press', 'step-0-700-regular')
  await desk(d => d.s.at === '700' && isInSight(d))
  await look('unseen-page')

  // Links from the three other windows show the card they lead to, and Back what was in sight before.
  const { offset: before } = await desk(d => d)
  for (const [tab, at, id, to] of [
    ['box', 'b81', 'over', '130'],
    ['mart', 'water-stone', 'uses-0', ''],
    ['region', 'galar', 'partner-sobble', '816'],
  ]) {
    await ask('press', `tab-${tab}`)
    await desk(d => d.tab === tab)
    await ask('choose', at)
    await ask('press', id)
    const { s } = await desk(d => d.tab === 'dex' && d.s.at !== '700' && isInSight(d))
    if (to) assert.equal(s.at, to)
    await look(`from-${tab}`)
    await ask('press', 'back')
    await desk(d => d.tab === tab)
    await ask('press', 'tab-dex')
    await desk(d => d.tab === 'dex' && d.s.at === '700' && Math.abs(d.offset - before) < 130)
  }
  for (const [n, name] of [
    [265, 'wurmple'],
    [52, 'meowth'],
    [25, 'pikachu'],
  ]) {
    await ask('choose', n)
    await look(name)
  }

  // Another form: by its chip, by its step, and back to the plain one; the list stays where it is. Raichu isn't in it yet.
  await ask('choose', '53')
  const { offset: still } = await desk(d => d.s.at === '53' && isInSight(d))
  await ask('press', 'form-alola')
  await desk(d => d.s.form === '53-alola' && d.s.at === '53' && d.offset === still)
  await look('form-alola')
  await ask('press', 'form-regular')
  await desk(d => d.s.form === '53-regular' && d.offset === still)
  await ask('press', 'form-alola')
  await ask('press', 'step-1-52-alola')
  await desk(d => d.s.at === '52' && d.s.form === '52-alola')
  await look('form-of-another')
  // Its own card in the list is the plain one's.
  await ask('choose', '52')
  await desk(d => d.s.at === '52' && !d.s.form)
  await ask('choose', '25')

  // Volt evolves, after its question.
  await ask('press', 'evolve-0')
  await desk(d => d.question === 'Evolve Volt?')
  await look('question')
  await ask('key', 'escape')
  await desk(d => !d.question && d.s.at === '25')
  await ask('press', 'evolve-0')
  await ask('press', 'yes')
  await isSaved(() => saved().party.some(m => m.species === 'raichu'))
  await w.evolves('dex-evolves')
  assert.equal(windows(), 1)
  await desk(d => !d.isWaiting && d.s.at === '26')
  assert.equal(saved().bag['thunder-stone'] ?? 0, 0)
  await look('evolved-page')

  // Kakuna, under a search that doesn't find what it becomes: told where that is, with the way there and back.
  await type('kakuna')
  await desk(d => d.s.at === '14' && d.keys === 1)
  await ask('press', 'evolve-0')
  await ask('press', 'yes')
  await w.evolves()
  await desk(d => d.toast === 'Kakuna evolved into Beedrill. It is in Kanto, hidden by your filter.')
  await look('evolved-hidden')
  await ask('press', 'see')
  await desk(d => d.s.at === '15' && d.s.q === '')
  await ask('press', 'back')
  await desk(d => d.s.at === '14' && d.s.q === 'kakuna')
  await ask('key', 'escape')
  await desk(d => d.s.q === '')

  // Smaller, in light, and larger.
  const zoom = async (command, times) => {
    for (let n = 0; n < times; n++) run(command)
    for (let n = 0; n < 5; n++) (await sleep(350), shot('dex-now'))
  }
  await ask('choose', '4')
  const { size } = await desk(d => d.size)
  await zoom('app.zoom_in', 9)
  await desk(d => d.tab === 'dex' && d.size[0] < size[0])
  await look('small')
  await ask('choose', '133')
  await look('small-eevee')
  // The keys reach every way of its nine, and what has them is in sight.
  const reached = []
  for (let n = 0; n < 40 && !reached.includes('step-0-700-regular'); n++) {
    const { at } = await desk(d => d)
    await ask('key', 'tab')
    reached.push((await desk(d => d.at !== at)).at)
  }
  for (const id of ['134', '135', '136', '196', '197', '470', '471', '700'].map(n => `step-0-${n}-regular`))
    assert.ok(reached.includes(id), `${id} is not among ${reached}`)
  assert.ok(reached.includes('way-0-471-regular-0'))
  await look('small-eevee-end')
  await ask('press', 'region')
  await look('small-regions')
  await ask('key', 'escape')
  const file = `${app}/settings.json`
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), appearance: 'light' }))
  run('app.theme', { name: 'paper' })
  await sleep(700)
  await look('small-light')
  await zoom('app.zoom_out', 9)
  await desk(d => d.size[0] === size[0])
  await ask('choose', '4')
  await look('light')
  await ask('choose', '2')
  await look('light-unseen')
  await zoom('app.zoom_out', 3)
  await desk(d => d.size[0] > size[0])
  await look('large')
  await zoom('app.zoom_in', 3)
  await shut()

  // The first minute, and everything there is.
  await anew(SAVES.newPlayer)
  await look('first')
  await ask('press', 'partner')
  await desk(d => d.tab === 'region')
  // With the party of before, whose sprites are there already.
  await anew(saveOf({ party: SAVES.kanto.party, released: Object.keys(SPECIES) }))
  await ask('press', 'region')
  await ask('press', 'region-kanto')
  await look('complete')
  await stands(box, desk, 'dex')
  console.log('longest', w.now().longest)
}
