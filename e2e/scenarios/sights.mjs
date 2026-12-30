// Pictures of the five windows and the strip to be judged by eye, on saves that stretch them: LOOKS names the walks,
// POKEMON_ART a folder with large pictures. It holds nothing against them; a part to press that isn't there is told.
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { person } from '../person.mjs'
import { deskOf } from '../windows.mjs'
await import('../../tests/loader.mjs')
const { SAVES, boxed, inParty, saveOf } = await import('../../tests/desk-sample.ts')
const { SPECIES } = await import('../../src/game/species-data.ts')
const { TRAVEL_REGIONS } = await import('../../src/game/travel-regions.ts')

const { LOOKS = 'dex', POKEMON_ART } = process.env
const EVERY = Object.keys(SPECIES)
const TICKETS = TRAVEL_REGIONS.slice(1).map(r => r.id)
const names = saveOf({
  party: [
    inParty('p0', 'crabominable', 100, { nickname: 'WWWWWWWWWWWW', isShiny: true, heldItem: 'strawberry-sweet' }),
    inParty('p1', 'muk', 1, { form: 'alola' }),
    inParty('p2', 'crabominable', 100, { isShiny: true, heldItem: 'strawberry-sweet', gender: 'female' }),
  ],
  box: [
    boxed('b0', 'mr-mime', 9, { form: 'galar' }),
    boxed('b1', 'barraskewda', 88, { isShiny: true, heldItem: 'soothe-bell' }),
    boxed('b2', 'type-null', 40),
    boxed('b3', 'nidoran-f', 5),
    boxed('b4', 'togedemaru', 100, { nickname: 'MMMMMMMMMMMM' }),
    boxed('b5', 'alcremie', 50, { form: 'caramel-swirl-strawberry' }),
    boxed('b6', 'unown', 20, { form: 'b' }),
    boxed('b7', 'basculegion', 71, { gender: 'female', isShiny: true, heldItem: 'everstone' }),
    boxed('b8', 'pikachu', 30, { form: 'gmax', nickname: "l'i.l" }),
    boxed('b9', 'eevee', 22, { nickname: 'Mochi', heldItem: 'lucky-egg' }),
    boxed('b10', 'eevee', 22),
    boxed('b11', 'eevee', 22),
    boxed('b12', 'ninetales', 36, { form: 'alola' }),
    boxed('b13', 'wailord', 60),
    boxed('b14', 'rayquaza', 70),
  ],
  released: EVERY,
  tickets: TICKETS,
  bag: Object.fromEntries(
    ['strawberry-sweet', 'scroll-of-darkness', 'razor-claw', 'lucky-egg', 'rare-candy'].map(i => [i, 999]),
  ),
  money: 999_999_999,
})
const full = saveOf({ party: SAVES.kanto.party, released: EVERY, tickets: TICKETS, money: 5_000 })
const thrower = saveOf({
  party: SAVES.kanto.party,
  released: EVERY,
  bag: { 'great-ball': 12, 'ultra-ball': 3, 'dusk-ball': 1, 'net-ball': 999 },
  spent: 1_500,
})
const poor = saveOf({ party: SAVES.kanto.party, bag: { 'great-ball': 1 }, spent: 2_750 })

// `>name`: a picture. `+3`, `-9`: Herdr's zoom, from its normal one. A save by its name: the game anew on it.
const WALKS = {
  balls: [
    [
      'thrower',
      'mart >open',
      'press use >use',
      'choose poke-ball >poke',
      'choose great-ball >great',
      'press most >great-most',
      'choose ultra-ball >ultra',
      'press most >ultra-most',
      'choose dusk-ball >dusk',
      'choose timer-ball >timer',
      'choose net-ball >net',
      'press use >net-used',
      'zoom 9 >small',
      'theme paper >small-light',
      'zoom 0 >light',
      'press shut >strip',
    ],
    ['newPlayer', 'mart >new', 'choose ultra-ball >new-ultra'],
    ['poor', 'mart >poor', 'choose great-ball >poor-great', 'press shut', 'wait 6000 >poor-strip'],
  ],
  dex: [
    ['kanto', 'dex >open', 'choose 25 >volt', 'choose 14 >kakuna', 'choose 133 >eevee', 'choose 1 >1'],
    [
      'full',
      'dex',
      'press region',
      'press region-all',
      'choose 869 >alcremie',
      'choose 774 >minior',
      'choose 25 >pikachu',
    ],
  ],
  box: [
    [
      'names',
      'box >open',
      ...['b13', 'b12', 'b9', 'b8', 'b7', 'b5', 'b4', 'b3', 'b1', 'b0', 'p0', 'p1', 'p2'].map(b => `choose ${b} >${b}`),
      'press sort >sort',
      'key escape',
      'press type >type',
      'key escape',
      'press only-shiny >shiny',
      'press only-shiny',
      'type zz >none',
      'key escape',
      'choose b9',
      'press alike >alike',
      'key escape',
      // One without an item: the Bag has no room for another Lucky Egg, and nobody is released then.
      'choose b10',
      'more',
      'key end',
      'key enter >release',
      'press keep',
      'press nick >nick',
      'type yes >nick-bad',
      'key escape',
      'choose p1',
      'press item >gifts',
      'key escape',
      'press aim >aim',
      'key escape',
      'choose p2',
      'key tab',
      'key tab',
      'key tab >focus-1',
      'key tab >focus-2',
      'key tab >focus-3',
      'key tab >focus-4',
      'key tab >focus-5',
      'key tab >focus-6',
      'key tab >focus-7',
    ],
    ['first', 'box >first'],
    ['onePokemon', 'box >one'],
    ['sinnoh', 'box >full-box'],
    ['roomInParty', 'box >room', 'choose p0 >room-lead'],
  ],
  party: [
    [
      'names',
      'party >open',
      'press p1 >second',
      'press p2 >third',
      'press item >item',
      'more',
      'key enter >nick',
      'key escape',
      'press p1',
      'more',
      'key end',
      'key enter >release',
      'press keep',
      'zoom 4 >mid',
      'zoom 9 >small',
      'press p0 >small-lead',
      'more',
      'key enter >small-nick',
      'key escape',
      'theme paper >small-light',
      'zoom -3 >large-light',
      'zoom 0 >light',
      'press p1 >light-second',
    ],
    ['newPlayer', 'party >first'],
    ['onePokemon', 'party >one', 'zoom 9 >one-small', 'zoom 0'],
    [
      'kanto',
      'party >kanto',
      'press p1 >ready',
      'press grow-0 >evolve',
      'press keep',
      'press p2 >volt',
      'key tab >focus-1',
      'key tab >focus-2',
      'key tab >focus-3',
      'key tab >focus-4',
    ],
  ],
  mart: [
    [
      'names',
      'mart >open',
      'press shelves-for >for-evolving',
      'choose strawberry-sweet >sweet',
      'choose razor-claw >claw',
      'choose kings-rock >rock',
      'press shelves-special >special',
      'choose scroll-of-darkness >scroll',
      'choose linking-cord >cord',
      'press shelves-hold >held',
      'choose lucky-egg >egg',
      'zoom 9 >small-egg',
      'zoom 0',
      'press shelves-other >other',
      'press shelves-tickets >tickets',
      'type zz >none',
      'key escape',
      'key escape',
    ],
    [
      'kanto',
      'mart >kanto',
      'choose thunder-stone >thunder',
      'press about >about',
      'press about',
      'press works-do-p2 >use',
      'press keep',
      'press count-more >two',
      'press shelves-other >candy',
      'press shelves-tickets >johto',
      'choose ticket-hoenn >hoenn',
      'zoom 9 >small-hoenn',
      'press shelves-stones >small',
      'choose thunder-stone >small-thunder',
      'theme paper >small-light',
      'zoom 0 >light',
      'press shelves-tickets >light-tickets',
      'zoom 4 >mid-light',
    ],
    ['newPlayer', 'mart >first'],
    ['sinnoh', 'mart', 'press shelves-tickets >unova', 'choose ticket-johto >owned'],
  ],
  region: [
    [
      'newPlayer',
      'region >first',
      'press partner-charmander >pick',
      'press main >ask',
      'press keep',
      'zoom 9',
      'wait 1500 >first-small',
      'zoom 0',
    ],
    [
      'kanto',
      'region >kanto',
      'choose kanto >here',
      'choose galar >far',
      'zoom 9 >small-far',
      'choose johto >small',
      'zoom 4 >mid',
      'zoom 0',
      'key tab >focus-1',
      'key tab >focus-2',
      'key tab >focus-3',
      'key tab >focus-4',
      'theme paper >light',
      'choose johto >light-johto',
      'choose galar >light-galar',
      'zoom 9 >light-small',
    ],
    ['full', 'region >full', ...TICKETS.map(id => `choose ${id} >${id}`)],
    ['undecided', 'region >undecided', 'press more >fresh', 'press keep'],
    ['sinnoh', 'region >sinnoh'],
  ],
  acts: [
    [
      'kanto',
      'box',
      'more',
      'key end',
      'key enter >release',
      'press yes >released',
      'press swap-1 >swapped',
      'press undo >undone',
      'theme paper',
      'choose p2',
      'press tobox >boxed',
      'mart',
      'press shelves-stones',
      'press main >bought',
      'zoom 9',
      'press main >bought-small',
      'zoom 0',
      'theme atom-one-dark',
      'press shelves-other',
      'press works-0 >candy',
      'party',
      'press p1',
      'press grow-0',
      'press yes >evolved',
      'wait 9000 >grown',
      'zoom 9',
      'more',
      'key end',
      'key enter >release-small',
      'press keep',
    ],
    ['rare', 'zoom 0', 'party >rare', 'dex', 'box >rare-box', 'choose b0 >female', 'zoom 9 >female-small'],
  ],
  light: [
    [
      'sinnoh',
      'theme paper',
      'dex >dex',
      'press region >regions',
      'key escape',
      'choose 403 >unseen',
      'press region',
      'press region-all',
      'choose 400 >border',
      'box >box',
      'press region >box-regions',
      'key escape',
      'more',
      'key enter >nick',
      'key escape',
      'press only-shiny >shiny',
      'press only-shiny',
      'party >party',
      'press item >gifts',
      'key escape',
      'mart',
      'press shelves-for >mart',
      'region >region',
      'zoom 9 >region-small',
      'party >party-small',
      'dex >dex-small',
    ],
  ],
  rest: [
    [
      'kanto',
      'run pokemon.run pokemon off',
      'wait 2000 >strip',
      'party >party',
      'box >box',
      'mart >mart',
      'region >region',
      'zoom 9',
      'party >party-small',
    ],
  ],
  rings: [
    [
      'kanto',
      'dex',
      'key down 5 >dex',
      'box',
      'key down 5 >box',
      'mart',
      'press shelves-stones',
      'key down 10 >mart',
      'zoom 9',
      'key down 2 >mart-small',
      'dex',
      'key down 3 >dex-small',
    ],
  ],
  strip: [
    [
      'kanto',
      'wait 3000 >shut',
      'run pokemon.point over',
      'wait 900 >menu',
      'theme paper >light',
      'zoom 4 >mid',
      'zoom 9 >narrow',
      'zoom -3 >large',
      'run pokemon.point off',
      'wait 2500',
      'zoom 9 >narrow-shut',
    ],
    ['names', 'zoom 0', 'wait 2000 >rich', 'zoom 9 >rich-narrow', 'zoom 0'],
    ['newPlayer', 'wait 2000 >new', 'zoom 9 >new-narrow', 'zoom 0'],
    ['undecided', 'wait 2000 >undecided'],
  ],
  small: [
    [
      'kanto',
      'dex',
      'zoom 9 >open',
      'choose 25 >volt',
      'choose 133 >eevee',
      'press region >regions',
      'key escape',
      'type zzz >none',
      'key escape',
      'theme paper >light',
      'press tab-box >box-light',
      'choose p2 >box-party-light',
      'more',
      'key enter >box-nick',
      'key escape',
      'zoom 4 >box-mid',
      'press tab-dex >dex-mid',
      'zoom 2 >dex-2',
      'zoom 6 >dex-6',
    ],
    [
      'full',
      'dex',
      'press region',
      'press region-all',
      'choose 740 >crab',
      'choose 38',
      'press form-alola >ninetales',
      'choose 869 >alcremie',
      'choose 133 >eevee-full',
    ],
    [
      'names',
      'box >names',
      'choose b1 >barraskewda',
      'choose b7 >basculegion',
      'choose p0 >wide',
      'choose b9 >eevee-box',
      'choose b0 >mime',
    ],
  ],
}

const rare = saveOf({
  party: [inParty('p0', 'greninja', 45, { isShiny: true }), inParty('p1', 'pikachu', 12, { gender: 'female' })],
  box: [boxed('b0', 'pikachu', 9, { gender: 'female' }), boxed('b1', 'greninja', 40, { isShiny: true })],
})

export const cap = 290_000
const saves = { ...SAVES, names, full, rare, thrower, poor }
const walk = LOOKS.split(',').flatMap(of => WALKS[of].map(([save, ...steps]) => ({ of, save, steps })))
export const store = { save: saves[walk[0].save] }

export default async function (box) {
  const { app, run, shot, quit, start } = box
  const w = person(box)
  const desk = deskOf(box, w.till)
  fs.writeFileSync(
    `${box.home}/.curlrc`,
    ['cdn.jsdelivr.net', 'raw.githubusercontent.com'].map(site => `connect-to = "${site}:443:127.0.0.1:9"\n`).join(''),
  )
  if (POKEMON_ART) fs.cpSync(POKEMON_ART, `${app}/data/pokemon/claude-code-pokemon/art`, { recursive: true })
  let level = 0
  const ask = async (how, what, char = '') => {
    await sleep(how === 'press' ? 550 : 60)
    if (how === 'press' && !w.now().desk?.parts.includes(what)) console.log(`no ${what} in ${w.now().desk?.parts}`)
    run(`pokemon.desk ${how} ${what} ${char}`.trim())
    await sleep(150)
    shot('now')
  }
  let part
  const look = async name => {
    for (let n = 0; n < (POKEMON_ART ? 4 : 2); n++) (await sleep(300), shot('now'))
    shot(`${part}-${name}`)
    console.log(`${part}-${name} ${w.now().desk?.size}`)
  }
  const does = {
    press: what => ask('press', what),
    choose: what => ask('choose', what),
    // By the keys, which go on in what it opens.
    async more() {
      for (let n = 0, was; n < 60 && (was = w.now().desk.at) !== 'more'; n++) {
        await ask('key', 'tab')
        await desk(d => d.at !== was)
      }
      await ask('key', 'enter')
      // Another Enter at once would be the same press again.
      await sleep(600)
    },
    async key(name, times = 1) {
      for (let n = 0; n < times; n++) await ask('key', name)
    },
    async type(text) {
      for (const c of text) await ask('key', c === '_' ? 'space' : c, c === '_' ? ' ' : c)
    },
    async zoom(to) {
      while (level !== +to) {
        run(level < +to ? 'app.zoom_in' : 'app.zoom_out')
        level += level < +to ? 1 : -1
      }
      for (let n = 0; n < 5; n++) (await sleep(350), shot('now'))
    },
    async theme(name) {
      const file = `${app}/settings.json`
      const appearance = name === 'paper' ? 'light' : 'dark'
      fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), appearance }))
      run('app.theme', { name })
      await sleep(700)
    },
    wait: ms => sleep(+ms),
    run: (...command) => run(command.join(' ')),
  }
  await w.ready()
  for (const [i, { of, save, steps }] of walk.entries()) {
    part = of
    if (i)
      await w.again(async () => {
        await quit()
        fs.writeFileSync(`${app}/data/pokemon/store.json`, JSON.stringify({ save: saves[save] }))
        await start()
      })
    if (!box.status().focused_pane) run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
    await sleep(800)
    for (const step of steps) {
      const [words, name] = step.split('>').map(s => s.trim())
      const [how, ...what] = words.split(' ')
      if (how in saves || does[how]) await does[how](...what)
      else if (how) {
        if (w.now().desk) await ask('press', `tab-${how}`)
        else run(`pokemon.${how}`)
        await sleep(400)
        shot('now')
        await desk(d => d.tab === how && d.renders)
      }
      if (name) await look(name)
    }
    if (w.now().desk) await ask('press', 'shut')
  }
}
