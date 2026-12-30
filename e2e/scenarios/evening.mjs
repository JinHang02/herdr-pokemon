// An evening nobody planned: a player who does anything, by a seed, on the strip, in the five windows and in the command
// box, while agents work and Herdr is closed, killed and started again. After each step the save is read, and what
// changed in it must have a cause; what is shown must be what it holds. SEED=7 is another evening, SAVE=sinnoh another
// save, MINUTES=4 a longer one, SHARED=1 with a party that another computer keeps, which goes away and comes back. A failure names the seed and tells the steps: PLAY=<file with them> makes the same again.
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { crc32, deflateSync } from 'node:zlib'

import { crew, vars as noon } from '../crew.mjs'

await import('../../tests/loader.mjs')
const { boxed, inParty, saveOf, SAVES } = await import('../../tests/desk-sample.ts')
const { stagesOf } = await import('../../src/game/evolutions.ts')
const { forSale, itemById } = await import('../../src/game/items.ts')
const { extraMoney, extraXp, level, loadLedger, loadSave, MAX_BOX, MAX_PARTY, xpForLevel } =
  await import('../../src/game/save.ts')
const { SPECIES } = await import('../../src/game/species-data.ts')
const { TICKET_PRICE, TRAVEL_REGIONS } = await import('../../src/game/travel-regions.ts')
const { seeded } = await import('../../tests/herdr/world.ts')

const { SEED = '1', SAVE, MINUTES = '1.3', PLAY, SHARED } = process.env
const SPRITES = new URL('../.cache/sprites/regular/', import.meta.url)
// Whose pictures earlier runs brought, as nothing goes on to the net; one in ten is somebody it can't show.
const known = fs.existsSync(SPRITES) ? fs.readdirSync(SPRITES).filter(name => Object.hasOwn(SPECIES, name)) : []
const ALL = Object.keys(SPECIES)
const KINDS = known.length > 100 ? known : ALL
const GOODS = forSale().map(i => i.id)
const PAGES = ['party', 'dex', 'box', 'mart', 'region']
// What a person has after months; and what a version from before regions, ids and held items wrote.
const trio = [
  inParty('p0', 'nincada', 19, { heldItem: 'lucky-egg' }),
  inParty('p1', 'eevee', 30, { nickname: 'Mochi' }),
  inParty('p2', 'charmeleon', 35),
]
const ODD = {
  ...SAVES,
  empty: {},
  rich: saveOf({
    party: trio,
    box: Array.from({ length: 40 }, (_, i) => boxed(`b${i}`, ALL[(i * 37) % 905], 1 + ((i * 13) % 100))),
    bag: Object.fromEntries(GOODS.map(id => [id, 999])),
    money: 5_000_000,
  }),
  thrower: saveOf({
    party: trio,
    bag: { 'great-ball': 2, 'ultra-ball': 40, 'net-ball': 1, 'dusk-ball': 5, 'rare-candy': 30 },
    money: 40_000,
  }),
  almostFull: saveOf({
    party: trio,
    box: Array.from({ length: MAX_BOX - 1 }, (_, i) => boxed(`b${i}`, ALL[(i * 7) % 905], 1 + (i % 100))),
    bag: { 'ultra-ball': 40, 'rare-candy': 30, 'lucky-egg': 998 },
  }),
  crammed: saveOf({
    party: trio,
    box: Array.from({ length: MAX_BOX }, (_, i) => boxed(`b${i}`, ALL[(i * 11) % 905], 1 + (i % 100))),
    bag: Object.fromEntries(GOODS.map(id => [id, 999])),
    money: 5_000_000,
  }),
  old: {
    version: 1,
    party: [
      { species: 'pikachu', form: 'regular', isShiny: false, xp: 4000, evolutions: 0, hasEverstone: true },
      { species: 'eevee', form: 'regular', isShiny: true, xp: 900, evolutions: 0, togetherMs: 40_000_000 },
    ],
    dex: { pikachu: { seen: 3, shiny: 0, first: 1 }, eevee: { seen: 1, shiny: 1, first: 1 } },
    recent: ['eevee', 'pikachu'],
  },
}
const names = Object.keys(ODD)
const name = SAVE ?? names[Number(SEED) % names.length]
const OWN = saveOf({ party: [inParty('own', 'pidgey', 20)] })
export const store = { save: SHARED ? OWN : ODD[name] }
const NOWHERE = 'http://127.0.0.1:9'
export const vars = { ...noon, HTTPS_PROXY: NOWHERE, https_proxy: NOWHERE }
export const cap = Number(MINUTES) * 60_000 + (SHARED ? 130_000 : 75_000)

// Large pictures for the windows, all alike.
function picture() {
  const part = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data])
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    size.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([size, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(512, 0)
  head.writeUInt32BE(512, 4)
  head.set([8, 0], 8)
  const rows = Buffer.alloc(513 * 512)
  for (let i = 0; i < rows.length; i++) rows[i] = i % 513 ? (i >> 6) & 255 : 0
  const start = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([start, part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))])
}

const PICTURE = picture()

class Wrong extends Error {}
const holds = (is, what) => {
  if (!is) throw new Wrong(what)
}

// What the save file holds, with what the agents earned beside it.
function read(raw) {
  const save = loadSave(raw.save, raw.journey)
  const ledgers = Object.fromEntries(
    Object.entries(raw)
      .filter(([key]) => key.startsWith('xp:'))
      .map(([key, l]) => [key, loadLedger(l)]),
  )
  const extra = extraXp(ledgers, save.folded, save.foldedXp)
  const total = m => ({ ...m, xp: m.xp + (extra[m.id] ?? 0) })
  const [party, box] = [save.party.map(total), (save.box ?? []).map(total)]
  const items = { ...save.bag }
  for (const { heldItem: it } of [...party, ...box]) if (it && it !== 'everstone') items[it] = (items[it] ?? 0) + 1
  const earned = (save.earned ?? 0) + extraMoney(ledgers, save.folded, save.foldedMoney)
  return { save, party, box, all: [...party, ...box], items, earned, spent: save.spent ?? 0 }
}

/** Every change from `a` to `b` by its cause; throws for one that has none. `may`: what the step can have caused. */
function judge(a, b, may) {
  // Asked twice, a save from before the regions may start anew: all of it goes, and nothing but that.
  // An empty one that is kept has nobody either, but still all it had.
  const isKept = !a.party.length && b.earned >= a.earned && b.spent >= a.spent
  if (a.save.journey.isUndecided && !b.save.journey.isUndecided && !b.party.length && !isKept) {
    holds(!b.all.length && !Object.keys(b.items).length && b.earned === b.spent, 'started fresh with something left')
    return { did: ['fresh'], work: 0 }
  }
  const did = []
  const ids = new Set(b.all.map(m => m.id))
  holds(ids.size === b.all.length, 'somebody is there twice')
  holds(b.party.length <= MAX_PARTY && b.box.length <= Math.max(MAX_BOX, a.box.length), 'more than there is room for')
  holds(b.party.length || !a.party.length, 'nobody is left in the party')
  holds(3000 + b.earned - b.spent >= 0, 'less than no money')
  holds(b.earned >= a.earned, `earned money is gone: ${a.earned - b.earned}`)

  // Whatever is paid for is there, or has just been used.
  let paid = b.spent - a.spent
  const tickets = b.save.journey.tickets.filter(t => !a.save.journey.tickets.includes(t))
  holds(
    a.save.journey.tickets.every(t => b.save.journey.tickets.includes(t)),
    'a ticket is gone',
  )
  paid -= tickets.length * TICKET_PRICE
  if (tickets.length) did.push('ticket')
  const used = {}
  for (const id of new Set([...Object.keys(a.items), ...Object.keys(b.items)])) {
    const n = (b.items[id] ?? 0) - (a.items[id] ?? 0)
    if (n > 0) {
      paid -= n * itemById(id).price
      did.push('buy')
    } else if (n < 0) used[id] = -n
  }
  holds(!paid, `₽${paid} more was paid than was bought`)

  const come = b.all.filter(m => !a.all.some(o => o.id === m.id))
  const gone = a.all.filter(m => !ids.has(m.id))
  holds(gone.length <= (may.release ?? 0), `gone: ${gone.map(m => `${m.id} ${m.species}`)}`)
  if (gone.length) did.push('release')
  const work = (b.earned - a.earned) / 10
  let won = null
  let grown = 0
  for (const m of b.all) {
    const was = a.all.find(o => o.id === m.id)
    if (!was) continue
    holds(was.isShiny === m.isShiny && was.isCaught === m.isCaught, `${m.id} is another one`)
    if (was.nickname !== m.nickname) {
      holds(!m.nickname || may.names.has(m.nickname), `${m.id} is called ${m.nickname}, which nobody typed`)
      did.push('name')
    }
    if (was.heldItem !== m.heldItem) did.push('hold')
    if (was.species !== m.species || was.form !== m.form) {
      const way = stagesOf(was.species, was.form, was.gender).find(s => s.species === m.species)?.way
      holds(way, `${was.species} ${was.form} became ${m.species} ${m.form}`)
      holds(m.evolutions === was.evolutions + 1, `${m.species}: ${m.evolutions} evolutions`)
      grown++
      did.push('evolve')
      if (used[way.item]) used[way.item]--
    }
    let xp = m.xp - was.xp
    holds(xp >= 0, `${m.id} lost ${-xp} XP`)
    const isIn = of => of.party.some(o => o.id === m.id)
    // A candy makes it the next level, whatever it had towards it; what was earned came before that or after it.
    const candied = [xpForLevel(level(was.xp) + 1) + work, xpForLevel(level(was.xp + work) + 1)]
    if (used['rare-candy'] && xp > 0 && candied.includes(m.xp)) {
      used['rare-candy']--
      xp = work
      did.push('candy')
    }
    if (!isIn(a) && !isIn(b)) holds(!xp, `${m.id} earned ${xp} XP in the box`)
    else if (isIn(a) && isIn(b) && ![was.heldItem, m.heldItem].includes('lucky-egg')) {
      won ??= xp - work
      holds(won === xp - work, `${m.id} earned ${xp} XP, and another one ${won + work}`)
    }
  }
  if (won) {
    holds(may.wild.has(won), `${won} XP for nothing; wild ones were ${[...may.wild]}`)
    did.push('won')
  }
  if (work) {
    holds(work <= may.work, `${work} XP for work worth ${may.work}`)
    did.push('work')
  }
  // Whom a region's question was answered with.
  const chosen = new Set(
    Object.entries(b.save.journey.starters)
      .filter(([region, it]) => it.species && !a.save.journey.starters[region]?.species)
      .map(([, it]) => it.species),
  )
  for (const m of come) {
    if (m.species === 'shedinja' && grown) did.push('shed')
    else if (chosen.has(m.species)) (chosen.delete(m.species), did.push('partner'))
    else if (m.isCaught && may.throws) did.push('catch')
    else holds(may.add-- > 0, `${m.species} came from nowhere`)
  }
  for (const [id, n] of Object.entries(used)) {
    if (!n) continue
    holds(itemById(id).kind === 'ball' && n <= may.throws, `gone: ${n} ${id}`)
    did.push('ball')
  }
  const order = of => [of.party, of.box].map(l => l.map(m => m.id).join()).join(' / ')
  if (!come.length && !gone.length && order(a) !== order(b)) did.push('move')
  if (a.save.journey.current !== b.save.journey.current) did.push('sail')
  return { did, work }
}

export default async function (box) {
  const { root, home, app, run, shot } = box
  const { w, now, till, later: jump, repository, commit } = crew(box)
  const file = `${app}/data/pokemon/store.json`
  const events = `${home}/.local/state/pokemon-herdr`
  const until = Date.now() + Number(MINUTES) * 60_000
  const steps = PLAY ? JSON.parse(fs.readFileSync(PLAY, 'utf8')) : null
  const made = []
  const met = {}
  let ahead = Number(vars.POKEMON_E2E)
  let zoom = 0
  let isHidden = false
  let logged = 0
  const agents = []
  let moved = { ticks: -1, at: Date.now() }
  // Such as a throw that ends some steps later.
  // `lost`: how much of the work may never be paid, as its agent or the game went before it was seen, or all are at rest.
  const may = { names: new Set(), wild: new Set(), work: 0, lost: 0, throws: 0, adds: [] }

  // Whatever step it is, its choices are its own: one that went another way doesn't change those after it.
  let random
  const chance = p => random() < p
  const pick = list => list[Math.floor(random() * list.length)]
  const upTo = n => Math.floor(random() * n)
  const nameOf = m => m?.nickname ?? m?.species ?? 'pikachu'

  const kind = () => pick(chance(0.9) ? KINDS : ALL)
  const word = () => pick(['Bolt', 'Mr. T', 'pikachu', '', 'WWWWWWWWWWWW', 'abc 123', "o'neil", 'Zed', '😀'])
  const letters = text => [...text].map(c => ['pokemon.desk', 'key', c === ' ' ? 'space' : c, c].join(' '))
  const command = s => {
    const mine = nameOf(pick(s.all))
    const own = nameOf(pick(s.party))
    const good = pick(chance(0.5) ? GOODS : Object.keys(s.save.bag ?? { potion: 1 }))
    return pick([
      ...['party', 'bag', 'box', 'help', 'on', 'on', 'off', 'random', 'mart', 'evolve auto', 'evolve manual', 'keep'],
      ...[`find ${mine}`, `box ${mine}`, `add ${kind()}`, `shiny ${kind()}`, mine, `deposit ${own}`],
      ...[`release ${mine}`, `nickname ${mine} ${word()}`, `give ${good} ${own}`, `give ${good} ${own}`, `take ${own}`],
      ...[`everstone ${own}`, `evolve ${own}`, `evolve ${own}`, `buy ${good} ${1 + upTo(12)}`, `buy ${good}`],
      ...[
        `buy ${pick(TRAVEL_REGIONS).id} ticket`,
        `travel ${pick(TRAVEL_REGIONS).id}`,
        `size ${pick(['small', 'normal', 'auto'])}`,
      ],
      ...[`evolution ${pick(['rays', 'white', 'gradient'])}`, `region ${pick(['alola', 'galar', 'hisui', 'kanto'])}`],
    ])
  }

  /** The next step, as what to do: only this is written down. */
  function next(s) {
    const at = now()
    const say = line => ['run', `pokemon.run ${line}`]
    const often = []
    const add = (n, make) => often.push(...Array(n).fill(make))
    if (at.connect) return ['run', 'pokemon.key escape']
    // Half a command, or a whole one.
    if (at.box) {
      const line = command(s)
      if (chance(0.35)) return ['run', `pokemon.type ${line.slice(0, 1 + upTo(line.length))}`]
      return ['run', `pokemon.key ${pick(['escape', 'tab', 'enter', 'down', 'up', 'backspace'])}`]
    }
    if (at.desk) {
      const { tab, question } = at.desk
      // Not drawn yet, it has none.
      const parts = at.desk.parts.length ? at.desk.parts : ['undo']
      const rows = {
        party: s.party.map(m => m.id),
        box: s.all.map(m => m.id),
        dex: [String(1 + upTo(905))],
        mart: [...GOODS, 'ticket-johto', 'ticket-hoenn'],
        region: TRAVEL_REGIONS.map(r => r.id),
      }
      add(question ? 12 : 26, () => ['run', `pokemon.desk press ${pick(parts)}`])
      add(5, () => ['run', `pokemon.desk press ${pick(parts)},${pick(parts)}`])
      if (!question) add(12, () => ['choose', tab, pick(rows[tab])])
      add(4, () => [
        'run',
        `pokemon.desk press ${pick(parts.filter(p => /undo|main|yes|grow|works|swap|candy/.test(p)).concat('undo'))}`,
      ])
      add(3, () => ['run', `pokemon.desk press tab-${pick(PAGES)}`])
      add(12, () => [
        'run',
        `pokemon.desk key ${pick(['tab', 'tab', 'enter', 'enter', 'up', 'down', 'left', 'right', 'home', 'end', 'pagedown', 'escape', 'backspace', 'cmd-z', 'space'])}`,
      ])
      add(3, () => ['type', word()])
      // A fight goes on under the window.
      if (!at.wild) add(2, () => pick([['later', 1_300_000], say(`pokemon-play wild ${kind()}`)]))
      else add(5, () => ['fight', upTo(3), upTo(2), pick([1, 8])])
      if (tab === 'region') add(8, () => ['run', 'pokemon.desk press main'])
      add(3, () => ['run', 'pokemon.desk press shut'])
      add(1, () => ['run', `pokemon.${tab}`])
    } else if (at.lines?.length) {
      const hit = at.hits.length && pick(at.hits)
      if (hit) add(10, () => ['run', `pokemon.down ${(hit.x0 + hit.x1) >> 1} ${hit.y}`])
      add(14, () => [
        'run',
        `pokemon.key ${pick(['enter', 'enter', 'down', 'up', 'left', 'right', 'tab', 'escape', 'y', 'n', 'b'])}`,
      ])
      add(2, () => ['run', `pokemon.click ${upTo(at.width / 7)} ${upTo(28)}`])
    } else {
      const who = pick([...at.party.map(m => m.x), at.wild?.x, at.wild?.x, at.wild?.x].filter(Number.isFinite))
      if (who !== undefined)
        add(at.wild ? 24 : 10, () => ['run', `pokemon.click ${Math.round(who) + 4 + upTo(12)} ${14 + upTo(12)}`])
      add(3, () => ['run', `pokemon.click ${upTo(at.width / 7)} ${upTo(28)}`])
      const signs = at.signs ?? []
      if (signs.length) add(12, () => ['run', `pokemon.sign ${pick(signs)}`])
      const moves = signs.filter(id => /^(move-|hint|ball-)/.test(id))
      if (moves.length) add(18, () => ['run', `pokemon.sign ${pick(moves)}`])
      add(3, () => ['run', `pokemon.point ${pick(['over', 'off'])} ${pick(['menu', 'balls'])}`])
      if (!at.wild)
        add(12, () => say(`pokemon-play wild ${pick(['', 'pidgey', 'shiny eevee', kind(), kind(), kind()])}`))
      add(at.wild ? 2 : 8, () => ['run', `pokemon.${pick(PAGES)}`])
      // Now and then one comes by itself, and only that one pays.
      if (!at.wild) add(3, () => ['later', 1_300_000])
      if (at.wild && !at.ball) add(16, () => ['fight', upTo(3), upTo(2), pick([1, 1, 8])])
      if (at.wild && !at.ball) add(16, () => ['throw', pick(['0.01', '0.6', '0.6 0.05', '0.99']), 5 + upTo(9)])
    }
    add(at.wild ? 3 : 6, () => say(`pokemon ${command(s)}`))
    add(2, () =>
      say(
        `pokemon-play ${pick(['night lake', 'rain', 'snow mountains', 'full moon', 'camp', 'evolve', 'faint', 'day clear meadow'])}`,
      ),
    )
    // At rest nothing is earned and nobody walks: not for long.
    if (at.isOff) add(8, () => say('pokemon on'))
    add(1, () => ['ask', command(s)])
    add(1, () => ['run', 'pokemon.ball'])
    add(1, () => ['hide', !isHidden])
    add(1, () => ['zoom', pick([-3, 0, 0, 4, 9])])
    add(1, () => ['theme', pick(['paper', 'atom-one-dark'])])
    add(at.wild || at.desk ? 3 : 1, () => [
      'look',
      pick(['paper', 'atom-one-dark']),
      pick([0, 80, 100, 175, 400]),
      pick([-3, 0, 4, 9]),
    ])
    if (den)
      add(3, () => [
        'away',
        Array.from({ length: upTo(5) }, () =>
          pick([
            ['run', 'pokemon.desk press swap-0'],
            ['run', 'pokemon.desk press main'],
            ['run', `pokemon.${pick(PAGES)}`],
            ['run', `pokemon.sign ${pick(['menu', 'shop', 'move-0'])}`],
            ['agent', upTo(3), 'next'],
            ['run', 'pokemon.desk key cmd-z'],
          ]),
        ),
      ])
    add(1, () => ['later', pick([60_000, 300_000, 1_300_000, 3_600_000, 7 * 3_600_000, 26 * 3_600_000])])
    add(1, () => ['resize', pick([0, 80, 100, 175, 400])])
    add(agents.length ? 4 : 2, () => [
      'agent',
      upTo(3),
      pick(['next', 'next', 'next', 'commit', 'tests', 'look', 'close']),
    ])
    add(1, () => pick([['restart'], ['kill'], ['run', 'pokemon.connect'], ['run', 'pokemon.about']]))
    return pick(often)()
  }

  const work = repository('work')
  const art = `${app}/data/pokemon/claude-code-pokemon/art`
  fs.mkdirSync(art, { recursive: true })
  for (let n = 1; n <= 905; n++) fs.writeFileSync(`${art}/${n}.png`, PICTURE)
  const den = SHARED ? box.second() : null
  const again = async begin => {
    vars.POKEMON_E2E = box.env.POKEMON_E2E = String(ahead)
    const { startedAt } = now()
    await begin()
    await till(s => s.startedAt !== startedAt, 30_000)
    run('pokemon.watched yes')
    await till(s => s.party || s.trouble, 30_000)
  }
  let throws = 0
  const does = {
    // The computer that keeps the party goes in the middle of all this, and comes back.
    async away(steps) {
      if (!den) return
      den.cut()
      for (const [how, ...what] of steps) {
        await does[how](...what)
        await sleep(250)
      }
      await till(s => s.trouble, 40_000)
      den.mend()
      await till(s => !s.trouble, 40_000)
    },
    // The look of all changes in one moment.
    look(name, px, to) {
      this.theme(name)
      this.resize(px)
      this.zoom(to)
    },
    run: line => run(line),
    // Only a row of the page that is there can be clicked.
    async choose(tab, id) {
      // The step before may have led to another page, which is told a moment later.
      await sleep(400)
      if (now().desk?.tab === tab) run(`pokemon.desk choose ${id}`)
    },
    // Opens the moves of one of them, in as many clicks as it takes, and presses one, so many times or until it is over.
    async fight(who, move, times = 1) {
      const signs = () => (now().signs ?? []).filter(id => id.startsWith('move-'))
      for (let n = 0; n < times * 3 && now().wild && times; n++) {
        if (!signs().length) {
          const at = now().party[(who + n) % now().party.length]
          if (!at) return
          run(`pokemon.click ${Math.round(at.x) + 6 + (n % 3) * 3} ${19 + (n % 2) * 3}`)
          await sleep(400)
          continue
        }
        times--
        run(`pokemon.sign ${signs()[move] ?? signs()[0]}`)
        await sleep(700)
        if (times || chance(0.7)) for (let i = 0; i < 12 && now().plays; i++) await sleep(300)
      }
    },
    // It takes its chances as it starts. All else keeps its own. Never the same twice, or what an agent earns right then
    // could get the id of an earning before, and not be paid.
    async throw(dice, x) {
      for (let n = 0; n < 6 && now().wild && !now().ball; n++) {
        throws++
        const chances = String(dice).split(' ')
        run(`pokemon.dice ${chances.map(c => Number(c) + throws / 1e6).join(' ')}`)
        run(`pokemon.click ${Math.round(now().wild.x) + x} ${20 + (n % 2) * 3}`)
        await sleep(300)
        run('pokemon.dice')
      }
    },
    type: text => letters(text).forEach(line => run(line)),
    async ask(line) {
      if (now().desk || now().lines?.length) return
      if (!line.startsWith('mart')) await w.ask(line).catch(() => {})
    },
    hide(is) {
      run(is ? 'layout.hide' : 'layout.show', { id: 'pokemon' })
      isHidden = is
    },
    zoom(to) {
      for (; zoom !== to; zoom += Math.sign(to - zoom)) run(zoom < to ? 'app.zoom_in' : 'app.zoom_out')
    },
    theme: name => run('app.theme', { name }),
    later(ms) {
      ahead += ms
      jump(ms)
    },
    resize: px => run('layout.resize', { id: 'pokemon', px }),
    async agent(i, what) {
      let a = agents[i]
      if (!a) {
        const argv = ['/bin/sh', `${root}/agent.sh`, 'idle', ...Array(60).fill(['working', 'done']).flat()]
        const { terminal } = run('tab.new', { name: `a${i}`, folder: work, focus: false, argv })
        a = agents[i] = { terminal, n: 0 }
        return sleep(1200)
      }
      if (what === 'look') return run('agent.focus', { terminal: a.terminal })
      if (what === 'close') {
        run('terminal.kill', { terminal: a.terminal })
        return void delete agents[i]
      }
      // One made between two turns is nobody's work.
      if (what === 'commit' && a.n % 2) {
        may.work += 10
        return commit(work)
      }
      if (what === 'tests') {
        may.work += 5
        fs.mkdirSync(events, { recursive: true, mode: 0o700 })
        const line = { t: Date.now(), terminal: a.terminal, happenings: ['cheer'], tests: true }
        return fs.appendFileSync(`${events}/events.jsonl`, `${JSON.stringify(line)}\n`, { mode: 0o600 })
      }
      if (++a.n % 2 === 0) may.work += 2
      run('terminal.send_key', { keys: 'enter', terminal: a.terminal })
      // The game looks once a second, later while a strip opens or on a busy Mac: a shorter turn may go unseen.
      await sleep(a.n % 2 ? 2500 : 1500)
    },
    restart: () => again(() => box.restart()),
    kill: () =>
      again(async () => {
        await box.kill()
        await box.start()
      }),
  }

  // What is shown is what the save holds, once all is written.
  async function agrees() {
    let why = ''
    let s
    for (const end = Date.now() + 12_000; ; await sleep(120)) {
      s = read(JSON.parse(fs.readFileSync(file, 'utf8')))
      if (den) {
        // Rest and size are each computer's own.
        const { size, isOff } = s.save
        s = read(den.store())
        Object.assign(s.save, { size, isOff })
      }
      const at = now()
      const [shown, held] = [at.party ?? [], s.party].map(p =>
        p.map(m => `${m.id} ${m.species} ${m.level ?? level(m.xp)}`).join(),
      )
      const money = 3000 + s.earned - s.spent
      const wrong = (at.said ?? []).flatMap(text => {
        const [, ball, n] = text.match(/^(\w+ Ball), (\d+) left/) ?? []
        const has = ball && (s.save.bag?.[ball.toLowerCase().replace(' ', '-')] ?? 0)
        return ball && has !== Number(n) ? [`${text}, not ${has}`] : []
      })
      why =
        (at.trouble && `it rests: ${at.trouble.text}`) ||
        (shown !== held && `shown ${shown}, saved ${held}`) ||
        (at.balance !== money && `shown ₽${at.balance}, saved ₽${money}`) ||
        (at.region !== s.save.journey.current && `shown in ${at.region}, saved in ${s.save.journey.current}`) ||
        (at.isOff !== Boolean(s.save.isOff) && 'shown out, saved at rest, or the other way') ||
        (at.desk?.isWaiting && 'a change is still on its way') ||
        (!at.ball && wrong.join())
      if (!why) break
      holds(Date.now() < end, why)
    }
    const at = now()
    const texts = [...at.toasts, ...(at.said ?? []), ...(at.lines ?? []), at.answer, at.desk?.toast, at.desk?.question]
    const bad = texts.find(t => /undefined|NaN|\[object|Infinity/.test(t ?? ''))
    holds(!bad, `it says: ${bad}`)
    return s
  }
  // A drawing that Herdr stopped, and what a timer threw. A busy Mac holds Herdr up once: the game starts anew then and
  // says so, and has to go on as if nothing had been. Twice in an evening, it is the game that takes too long.
  const heldUp = []
  const heard = step => {
    const log = box.log()
    const news = log
      .slice(logged)
      .split('\n')
      .filter(line => /ERROR|Pokémon: /.test(line))
    const isHeldUp = line => line.includes('was held up for so long')
    logged = log.length
    const bad = news.filter(line => !isHeldUp(line))
    holds(!bad.length, bad.join('; '))
    if (!news.length) return []
    heldUp.push(`${made.length - 1} ${JSON.stringify(step)}, longest ${JSON.stringify(now().longest)}`)
    console.log(`held up at step ${heldUp.at(-1)}`)
    holds(news.length === 1 && heldUp.length === 1, `held up ${heldUp.length} times: ${heldUp.join('; ')}`)
    return ['held up']
  }

  await till(s => s.startedAt)
  run('pokemon.watched yes')
  shot('evening')
  if (den) {
    den.put({ format: 1, state: 'live', writers: {}, store: JSON.stringify({ save: ODD[name] }) })
    await again(async () => {
      await box.quit()
      fs.writeFileSync(file, JSON.stringify({ ...store, shared: { id: den.id, name: 'den' } }))
      await box.start()
    })
  }
  await till(s => s.party && s.isDrawn && !s.trouble, 30_000)
  run('space.new', { name: 'e2e', folder: home, argv: ['/bin/cat'] })
  let was = await agrees()
  for (const m of was.all) if (m.nickname) may.names.add(m.nickname)
  try {
    for (let n = 0; steps ? n < steps.length : Date.now() < until; n++) {
      random = seeded(Number(SEED) * 100_003 + n)
      const before = now()
      const step = steps?.[n] ?? next(was)
      made.push(step)
      const [how, ...what] = step
      const line = String(what[0] ?? '')
      if (how === 'type') for (let i = 1; i <= what[0].length; i++) may.names.add(what[0].slice(0, i).trim())
      // What stands in the field, typed key by key too, is what a press of OK gives.
      for (const l of before.lines ?? []) if (l.includes('▏')) may.names.add(l.replace(/[│▏]/g, '').trim())
      // Where the Pokémon's own name ends the game knows.
      for (const text of [line, before.box?.line ?? '']) {
        const words =
          text
            .match(/nickname (.*)/)?.[1]
            .trim()
            .split(/\s+/) ?? []
        words.forEach((_, i) => may.names.add(words.slice(i).join(' ')))
      }
      const asks = [before.box?.line, before.desk?.question, ...(before.lines ?? []), line].join('\n')
      may.release = /release/i.test(asks) ? 1 : 0
      // Its picture may still be on its way.
      if (/pokemon\.run pokemon |pokemon\.key enter/.test(line) || how === 'ask') may.adds.push(Date.now())
      may.add = may.adds.filter(at => Date.now() - at < 30_000).length
      if (before.wild) may.wild.add(before.wild.level)
      may.throws = before.ball || before.wild ? 2 : may.throws && 1
      // The kit takes a second press at the same spot within half a second for the first.
      if (line.startsWith('pokemon.desk press')) await sleep(450)
      try {
        await does[how](...what)
      } catch (err) {
        throw new Wrong(`${err.message}\n${err.stderr ?? ''}`)
      }
      await sleep(/tab-|page|back/.test(line) ? 400 : 150)
      shot('evening')
      const is = await agrees()
      // One can come by the clock and faint within one step.
      for (const said of now().toasts) {
        const lv = said.match(/Wild .*, Lv (\d+)!/)?.[1]
        if (lv) may.wild.add(Number(lv))
      }
      const { did, work } = judge(was, is, may)
      may.work -= work
      may.lost =
        ['restart', 'kill'].includes(how) || what[1] === 'close' || now().isOff
          ? may.work
          : Math.min(may.lost, may.work)
      if (how === 'restart' || how === 'kill') {
        const order = s => [s.party, s.box].map(l => l.map(m => m.id).join()).join(' / ')
        holds(order(was) === order(is) || did.length, 'after a start they stand in another order')
        const settings = ({ save: s }) =>
          JSON.stringify([s.size, s.evolution, s.evolutionStyle, s.region, s.isOff, s.journey])
        holds(settings(was) === settings(is), `after a start: ${settings(was)}, now ${settings(is)}`)
        did.push(how)
      }
      did.push(...heard(step))
      const { ticks, isDrawn, isOff, desk, screen } = now()
      if (ticks !== moved.ticks || !isDrawn || isOff || desk || screen || isHidden) moved = { ticks, at: Date.now() }
      holds(Date.now() - moved.at < 10_000, 'the strip has stood still for 10 s')
      for (const what of did) met[what] = (met[what] ?? 0) + 1
      if (did.length || steps || process.env.LOG)
        console.log(
          `${n} ${JSON.stringify(step)}: ${did} ${is.party.length}+${is.box.length} ${isOff ? 'off' : ''} ${now().desk?.tab ?? now().screen ?? ''} ${did.includes('held up') ? JSON.stringify(now().longest) : ''}`,
        )
      if (process.env.LOG) run('pokemon.timed')
      was = is
    }
    // In the end all work is paid, and one more turn that ends. With nobody there, nothing is earned.
    if (was.party.length) {
      run('pokemon.desk press shut')
      does.hide(false)
      run('pokemon.run pokemon on')
      if (!agents[0]) await does.agent(0)
      do await does.agent(0, 'next')
      while (agents[0].n % 2)
      // A commit is seen as its turn ends, or once a minute.
      for (const i of agents.keys()) if (agents[i]?.n % 2) await does.agent(i, 'next')
      const end = Date.now() + 20_000
      do {
        await sleep(500)
        const is = await agrees()
        may.work -= judge(was, is, may).work
        may.lost = Math.min(may.lost, may.work)
        was = is
      } while (may.work > may.lost && Date.now() < end)
      holds(may.work <= may.lost, `${may.work} XP of work not paid, of which ${may.lost} can be lost`)
    }
    const own = den && read(JSON.parse(fs.readFileSync(file, 'utf8'))).all.map(m => m.id)
    holds(!den || own.join() === 'own', `the party of this computer is ${own}`)
    console.log(
      `evening ${SEED} on ${name}${den ? ', shared' : ''}: ${made.length} steps, ${JSON.stringify(met)}, work not paid ${may.work}`,
    )
  } catch (err) {
    shot('evening-wrong')
    console.log(`evening ${SEED} on ${name}, step ${made.length - 1} ${JSON.stringify(made.at(-1))}`)
    console.log(`steps: ${JSON.stringify(made)}`)
    console.log(`state: ${JSON.stringify(now())}`)
    throw err
  }
}
