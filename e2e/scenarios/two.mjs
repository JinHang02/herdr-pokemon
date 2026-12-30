// One party on two computers, each with a Herdr and a person of its own: both do something at the same moment, mostly to
// the same Pokémon, the last item or the last money, while agents work and either Herdr is closed, killed or cut off.
// After each round the party must be what the game's own rules make of the two changes, one after the other in one of the
// two orders; each person must have been told just that; and both must show it. A change that these rules allow may be
// refused only where the line was down. SEED=7 is another game, ROUNDS=40 as long a one as the time holds. A failure
// tells the round and what each was told.
import fs from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

import { crew, vars as noon } from '../crew.mjs'
import { follow } from '../party.mjs'

await import('../../tests/loader.mjs')
const { boxed, inParty, saveOf } = await import('../../tests/desk-sample.ts')
const { changeOf } = await import('../../src/game/desk-do.ts')
const { deskOf } = await import('../../src/game/desk-read.ts')
const { forSale, itemById } = await import('../../src/game/items.ts')
const { levelsOf } = await import('../../src/game/levels.ts')
const saves = await import('../../src/game/save.ts')
const { TRAVEL_REGIONS, speciesIn } = await import('../../src/game/travel-regions.ts')
const { seeded } = await import('../../tests/herdr/world.ts')

const { SEED = '1', ROUNDS = '14', LOG } = process.env
// Nothing goes on to the net: the pictures are those that earlier runs brought.
const NOWHERE = 'http://127.0.0.1:9'
export const vars = { ...noon, HTTPS_PROXY: NOWHERE, https_proxy: NOWHERE }
export const cap = 285_000
// A last round on a slow Mac can take a minute, and so can the start.
const LAST = Date.now() + cap - 75_000
const random = seeded(Number(SEED) * 7919)
const chance = p => random() < p
const pick = list => list[Math.floor(random() * list.length)]
const GOODS = forSale().map(i => i.id)
const HOLD = GOODS.filter(id => itemById(id).kind === 'hold')
// Those that something can be done with, most of them with an item there is one of.
const KINDS =
  'eevee pikachu gloom growlithe vulpix staryu poliwhirl nincada scyther onix charmeleon wartortle haunter machoke dratini abra pidgey rattata'.split(
    ' ',
  )
let count = 0
const one = (make = boxed) => {
  const species = pick(KINDS)
  const more = { ...(chance(0.3) && { heldItem: pick(HOLD) }), ...(chance(0.1) && { isShiny: true }) }
  return make(
    `${make === boxed ? 'b' : 'p'}${count++}`,
    species,
    levelsOf(species, 'regular')[1] + pick([0, 5, 20]),
    more,
  )
}
// Every other game has a second region with its first partner to choose, or they evolve by themselves, or the party has
// room; and one in five a full box.
const PARTY = saveOf({
  party: Array.from({ length: chance(0.3) ? 2 : 3 }, () => one(inParty)),
  box: Array.from({ length: Number(SEED) % 5 === 4 ? saves.MAX_BOX : 18 }, () => one()),
  ...(chance(0.3) && { evolution: 'auto' }),
  bag: { ...Object.fromEntries(GOODS.map(id => [id, 1])), 'rare-candy': 2 },
  money: pick([4800, 21_000, 160_000]),
  sighted: speciesIn(TRAVEL_REGIONS[0]).slice(0, 120),
})
if (chance(0.5)) PARTY.journey.tickets = ['johto']
export const store = { save: saveOf({ party: [inParty('own', 'pidgey', 20)] }) }

// ── The rules, on what the document holds ──

const read = raw => ({
  save: saves.loadSave(raw.save, raw.journey),
  ledgers: Object.fromEntries(
    Object.entries(raw)
      .filter(([key]) => key.startsWith('xp:'))
      .map(([key, l]) => [key, saves.loadLedger(l)]),
  ),
  ms: saves.loadTogether(raw.together).ms,
})
const DAY = { now: { landscape: 'meadow', phase: 'day' }, isFullMoon: false }
const standing = ms => (s, ledgers) => ({
  save: saves.withTogether(saves.withExtra(s, saves.extraXp(ledgers, s.folded, s.foldedXp)), ms),
  cash: saves.extraMoney(ledgers, s.folded, s.foldedMoney),
  ...DAY,
})
const deskIn = it => deskOf(standing(it.ms)(it.save, it.ledgers))
const earn = (it, xp, money) => {
  const next = saves.earnInto(it.ledgers['xp:rules'] ?? saves.loadLedger({}), it.save.party, xp, 1)
  if (!money) next.money = it.ledgers['xp:rules']?.money ?? 0
  return { ...it, ledgers: { ...it.ledgers, 'xp:rules': next } }
}
const everyone = ({ save }) => [...save.party, ...(save.box ?? [])]
const sorted = o => Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))
/** What is compared: all but what goes on by itself, and ids that are made by chance. */
function print(it, known, isBetween) {
  const { save, cash } = standing(it.ms)(it.save, it.ledgers)
  const mon = m =>
    [
      known.has(m.id) ? m.id : `new ${m.species}`,
      ...[m.species, m.form, m.nickname, m.heldItem, m.xp, m.evolutions, m.isShiny, m.isCaught].map(x => x ?? ''),
    ].join('|')
  const { current, tickets, starters } = save.journey
  return JSON.stringify([
    save.party.map(mon),
    (save.box ?? []).map(mon),
    sorted(save.bag),
    [(save.earned ?? 0) + cash, save.spent ?? 0],
    [current, [...tickets].sort(), sorted(starters).map(([r, s]) => [r, s.species ?? s])],
    // A wild one is seen between two rounds.
    sorted(save.dex).flatMap(([species, { seen, shiny, caught = 0 }]) =>
      isBetween ? (caught ? [[species, caught]] : []) : [[species, seen, shiny, caught]],
    ),
  ])
}
/** What a window shows of it, from the game's own desk or from the save. */
const shown = desk =>
  desk &&
  JSON.stringify([
    ...[desk.party, desk.box].map(all =>
      all.map(m => [m.id, m.species, m.form, m.name, m.level, m.isShiny, m.held?.id ?? ''].join('|')),
    ),
    desk.bag.map(i => [i.id, i.count]).sort(),
    desk.money,
    desk.regions.map(r => [r.id, r.isHere, r.ticket, r.seen, r.caught]),
  ])
const apart = (a, b) => {
  if (a === b) return ''
  const [x, y] = [a, b].map(t => JSON.parse(t ?? '[]'))
  const list = (Array.isArray(x) ? x : []).flatMap((p, i) => {
    const [q, r] = [p, y[i]].map(l => (Array.isArray(l) ? l.map(it => JSON.stringify(it)) : [JSON.stringify(l)]))
    const less = [
      ...q.filter(it => !r.includes(it)).map(t => `-${t}`),
      ...r.filter(it => !q.includes(it)).map(t => `+${t}`),
    ]
    return less.length ? less : JSON.stringify(p) === JSON.stringify(y[i]) ? [] : ['another order']
  })
  return list.join(' ')
}

class Wrong extends Error {}
// Told where the change was not made, and the party can be any.
const NOT_MADE =
  /^(Nothing was changed: |Your last change was not saved|One moment|Can't undo|Waiting for |It has changed since|It came too late)|is no longer here|is in your PC Box now|Not done: /
const SAVED = /^Your last change was saved\./
// Whether it is a he or a she is looked up some time after it joined.
const plain = text => text.replace(/ ?[✨♀♂]/gu, '').trim()
// Typed into the command box, that is the last word.
const TYPED =
  /is now called|has no nickname now|is now holding|went back to your Bag|dropped its|grew to Lv|^(You b|B)ought|went into the PC Box/
const UNSURE = /^It may have been saved, but no answer came\. Look/
const OPEN = /^(Saving…|Evolving…|Still waiting)|no answer came/

/**
 * How the changes can have become what is there: each made or not, in an order that keeps each person's own.
 * @returns what became of each; null if there is no way.
 */
function explain(from, after, ops, known, isBetween) {
  const goal = print(after, known, isBetween)
  let near = null
  const go = (it, left, way) => {
    if (!left.length) {
      const got = print(it, known, isBetween)
      if (got === goal) return way
      // Those that evolve by themselves do so after it all, on whichever computer sees it first.
      if (it.save.evolution === 'auto')
        for (const m of it.save.party) {
          const next = after.save.party.concat(after.save.box ?? []).find(o => o.id === m.id)
          if (!next || next.species === m.species) continue
          for (const { into, item, off } of deskIn(it).detail(m.id)?.growth ?? []) {
            if (item || off) continue
            const act = { do: 'evolve', id: m.id, into, as: `${m.species}|${m.form}` }
            const { save, isError } = changeOf(act, { standingOf: standing(it.ms), now: 1 })(it.save, it.ledgers)
            const found = !isError && go({ ...it, save }, [], way)
            if (found) return found
          }
        }
      if (!near || got.length + apart(got, goal).length < near.length) near = apart(got, goal)
      return null
    }
    for (const op of left) {
      if (left.find(o => o.who === op.who) !== op) continue
      const rest = left.filter(o => o !== op)
      for (const { next, made, owes = 0 } of op.ways(it, after)) {
        const found = go(next, rest, [...way, { op, made, owes }])
        if (found) return found
      }
    }
    return null
  }
  return { way: go(from, ops, []), near }
}

export default async function (box) {
  const den = box.second()
  const there = den.window({ save: PARTY, wish: { do: 'share' } })
  const people = {}
  const SPRITES = new URL('../.cache/sprites/regular/', import.meta.url)
  if (!fs.existsSync(SPRITES))
    throw new Error('no pictures of wild ones yet: run the scenario strip-signs or another with a wild one first')
  const { repository } = crew(box)
  const work = repository('work')

  const person = (name, of) => {
    const { now, till } = follow(of)
    const me = { name, of, now, till, undo: null, logged: 0, agent: null, later: 6 }
    me.isOpen = async () => {
      for (let n = 0; n < 5 && !now().desk; n++) {
        of.run('pokemon.party')
        await sleep(500)
        of.shot(`two-${name}`)
      }
      // The other computer is asked for every 10 s, and an answer takes its time.
      await till(s => s.desk && !s.trouble, 25_000)
    }
    me.begins = async begin => {
      const { startedAt } = now()
      await begin()
      await till(s => s.startedAt !== startedAt, 30_000)
      of.run('pokemon.watched yes')
      me.undo = null
    }
    /** All that this one's game holds. */
    me.holds = async () => {
      of.run('pokemon.holds')
      await sleep(260)
      const { answer } = now()
      return answer?.startsWith('{"party"') ? shown(JSON.parse(answer)) : null
    }
    // A drawing that Herdr stopped, and what a timer threw.
    me.heard = () => {
      const log = of.log()
      const news = log.slice(log.length < me.logged ? 0 : me.logged).split('\n')
      me.logged = log.length
      return news.filter(line => /ERROR|Pokémon: /.test(line)).map(line => `${name}: ${line}`)
    }
    return (people[name] = me)
  }
  const here = person('here', box)
  const host = person('den', there)
  const both = [here, host]

  await here.till(s => s.startedAt)
  await host.begins(there.start)
  await host.till(s => s.party && !s.trouble, 30_000)
  await until(() => den.get()?.state === 'live')
  await here.begins(async () => {
    await box.quit()
    fs.writeFileSync(
      `${box.app}/data/pokemon/store.json`,
      JSON.stringify({ ...store, shared: { id: den.id, name: 'den' } }),
    )
    await box.start()
  })
  for (const { of } of both) of.run('space.new', { name: 'e2e', folder: box.home, argv: ['/bin/cat'] })
  for (const p of both) await p.till(s => s.party && !s.trouble, 30_000)

  async function until(check, ms = 30_000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await check()) return
    throw new Wrong(`still not so: ${check}`)
  }
  /** Both show what den's save holds. */
  async function agree(ms = 30_000) {
    let why = ''
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
      const it = read(den.store())
      const want = shown(deskIn(it))
      why = ''
      for (const p of both) {
        const { trouble } = p.now()
        const has = trouble ? null : await p.holds()
        if (has !== want) why += `${p.name}: ${trouble?.text ?? (has ? apart(want, has) : 'nothing')}; `
      }
      if (!why && print(it, new Set()) === print(read(den.store()), new Set())) return it
    }
    throw new Wrong(`not shown as saved: ${why}`)
  }

  let owing = 0
  /** Between two rounds nobody does anything: only what evolves by itself may have changed since `was`. */
  async function rests(was) {
    const now = await agree()
    const known = new Set(everyone(was).map(m => m.id))
    let { way, near } = explain({ ...was, ms: now.ms }, now, [], known, true)
    // What a turn earned as its Herdr went, and that nobody had seen paid by then, can come after all.
    for (let n = 1; n <= owing && !way; n++) {
      const paid = Array.from({ length: n }).reduce(it => earn(it, 2, true), { ...was, ms: now.ms })
      way = explain(paid, now, [], known, true).way
      if (way) owing -= n
    }
    if (!way) throw new Wrong(`changed after the round, by nobody: ${near}`)
    return now
  }

  // ── What a person can do ──

  /** The same as a line for the command box, where there is one. */
  const typed = ({ do: what, id, to, item, name, qty }) =>
    ({
      name: name && `nickname id ${id} ${name}`,
      give: `give ${item} id ${id}`,
      take: `take id ${id}`,
      candy: `give rare-candy id ${id}`,
      buy: !id?.startsWith('ticket-') && `buy ${id} ${qty}`,
      move: to === 'box' && `deposit id ${id}`,
    })[what]
  const act = (p, it, isUndo = false, line = !isUndo && chance(0.25) && typed(it)) => ({
    who: p.name,
    say: `${p.name} ${isUndo ? 'undoes: ' : line ? 'types: ' : ''}${JSON.stringify(it)}`,
    isAct: true,
    isUndo,
    line,
    async fire() {
      // Some seconds may have gone by since Undo was seen, and what isn't drawn can't be pressed.
      const isDrawn = () => Boolean(p.now().desk?.parts.includes('undo'))
      p.saw = isUndo ? [isDrawn()] : null
      if (isUndo && !isDrawn()) (p.of.shot('now'), await sleep(400), p.saw.push(isDrawn()))
      if (!line)
        return p.of.runSoon(
          isUndo ? 'pokemon.desk press undo' : `pokemon.desk act ${JSON.stringify(it).replaceAll(' ', '\\u0020')}`,
        )
      const isAnswer = text => text && !text.startsWith('{"party"')
      await p.of.runSoon(`pokemon.run pokemon ${line}`)
      if (p.isBlown) return
      await until(() => isAnswer(p.now().answer), 60_000)
      p.answer = p.now().answer
    },
    ways(from) {
      // Typed, a candy is one level more, whichever that is by then.
      const made = changeOf(line ? { ...it, level: undefined } : it, { standingOf: standing(from.ms), now: 1 })(
        from.save,
        from.ledgers,
      )
      const text = `${isUndo && !made.isError ? 'Undone. ' : ''}${made.text}`
      const { told } = p
      const isTold = p.answer
        ? TYPED.test(told) !== made.isError
        : told !== null && (plain(told).startsWith(plain(text).slice(0, 40)) || p.isLost)
      const isBall = it.do === 'buy' && /^You bought /.test(told)
      const isSea = it.do === 'sail' && !NOT_MADE.test(told)
      // That the other person's change was in the way is an order of the two in which the rules refuse this one.
      const isCut = p.isBlown || p.isCut
      const isUnknown = isCut && (told === null || UNSURE.test(told))
      const ways = []
      if (!made.isError && (isTold || isBall || isSea || isUnknown || (isCut && SAVED.test(told))))
        ways.push({ next: { ...from, save: made.save }, made })
      if (isUnknown || (made.isError && isTold) || ((made.isError || isCut) && NOT_MADE.test(told)))
        ways.push({ next: from, made: null })
      return ways
    },
  })
  const turn = p => ({
    who: `${p.name}'s agent`,
    say: `${p.name}: an agent's turn ends`,
    fire: () => p.of.runSoon('terminal.send_key', { keys: 'enter', terminal: p.agent }),
    // Its end was seen by nobody if Herdr was closed right then.
    ways: from => [
      { next: earn(from, 2, true), made: null },
      ...(p.isBlown ? [{ next: from, made: null, owes: 1 }] : []),
    ],
  })
  // Without those that a window opened too soon over: they come once more.
  const said = p => {
    const { toasts } = p.now()
    return toasts.slice(p.toasted).filter(text => !toasts.slice(0, p.toasted).includes(text))
  }
  /** A wild one for `p` alone, on the strip; `isOwn`: it came by itself, and only that one pays. */
  async function meets(p, isOwn) {
    const { run } = p.of
    if (p.now().desk) run('pokemon.desk press shut')
    await p.till(s => !s.desk && !s.trouble)
    await sleep(1200)
    if (!p.now().wild) p.isPaid = false
    if (!p.now().wild && isOwn && p.later-- > 0) {
      run('pokemon.later 1300000')
      await sleep(1500)
      // They dozed off meanwhile.
      run('pokemon.run pokemon-play day clear meadow')
      // Some seconds after the window closed, unless its picture can't be had.
      await until(() => (p.of.shot('now'), p.now().wild), 25_000).catch(() => {})
      p.isPaid = Boolean(p.now().wild)
    }
    // None comes while an evolution is on screen, the other person's too.
    // It takes some 10 s, and up to three times that in a Herdr nobody sees.
    // One that is there may still run off, as the other person sails.
    for (let n = 0; n < 18 && !p.now().wild?.isOut; n++) {
      if (!p.now().wild) {
        p.isPaid = false
        run(`pokemon.run pokemon-play wild ${pick(['pidgey', 'rattata', 'sandshrew', 'geodude'])}`)
      }
      await p.till(s => (p.of.shot('now'), s.wild?.isOut), 4000).catch(() => {})
    }
    await p.till(s => s.wild?.isOut, 1000)
  }
  const toStrip = (p, x, y) => p.of.run(`pokemon.click ${Math.round(x)} ${y}`)
  const isQuiet = p => !p.now().ball && !p.now().plays
  let throws = 0
  /** What a ball at `p.foe` can have come to. */
  function thrown(p, from, after) {
    const news = said(p).find(t => t.startsWith('Gotcha!'))
    const m = everyone(after).find(m => m.isCaught && !p.known.has(m.id) && saves.displayName(m.species) === p.foe)
    const ball = s => (p.thrown && p.thrown !== 'poke-ball' && s.bag?.[p.thrown] ? saves.takeFromBag(s, p.thrown) : s)
    const ways = []
    if (m) {
      const it = saves.storeCaught(saves.recordCaught(ball(from.save), m.species, 1), m)
      // What there is to say waits while a window is open.
      const isTold = news ? news.includes(it.isInParty ? 'party' : 'PC Box') : p.now().desk
      if (isTold) ways.push({ next: { ...from, save: it.save }, made: {} })
    } else if (!news) ways.push({ next: from, made: null }, { next: { ...from, save: ball(from.save) }, made: null })
    return ways
  }
  const caught = p => ({
    who: p.name,
    say: `${p.name} throws a ball at ${p.now().wild.name}`,
    kind: 'catch',
    async fire() {
      p.foe = p.now().wild?.name
      for (let n = 0; n < 8 && p.now().wild && !p.now().ball && !p.now().trouble; n++) {
        // It takes its chances as it starts; all else keeps its own. Never the same twice: what an agent earns right then
        // has an id made of it, and a second one of the same id is taken for the first and not paid.
        p.of.run(`pokemon.dice ${0.01 + ++throws / 1e6}`)
        toStrip(p, p.now().wild.x + 5 + (n % 3) * 3, 20 + (n % 2) * 3)
        await sleep(200)
        p.of.run('pokemon.dice')
        await sleep(200)
      }
      p.thrown = p.now().thrown
      await until(() => p.now().trouble || isQuiet(p))
    },
    ways: (from, after) => thrown(p, from, after),
  })
  const fought = p => ({
    who: p.name,
    say: `${p.name} fights ${p.isPaid ? 'its own ' : ''}${p.now().wild.name}, Lv ${p.now().wild.level}`,
    kind: 'fight',
    async fire() {
      Object.assign(p, { level: p.now().wild?.level, foe: p.now().wild?.name, thrown: null })
      const moves = () => (p.now().signs ?? []).filter(id => id.startsWith('move-'))
      for (let n = 0; n < 40 && p.now().wild && !p.now().trouble; n++) {
        const { party } = p.now()
        if (moves().length) p.of.run(`pokemon.sign ${moves()[0]}`)
        else {
          const x = (party[n % party.length].x ?? 0) + 6 + (n % 3) * 3
          const wild = p.now().wild.x
          if (x < wild - 4 || x > wild + 28) toStrip(p, x, 19 + (n % 2) * 3)
        }
        await sleep(450)
        // It walked in front all the same: that was a ball.
        p.thrown = p.now().thrown ?? p.thrown
        for (let i = 0; i < 12 && p.now().plays && !p.now().trouble; i++) await sleep(300)
      }
      await until(() => p.now().trouble || isQuiet(p))
    },
    ways(from, after) {
      if (p.thrown && !p.isPaid) return thrown(p, from, after)
      const isTold = said(p).some(t => /fainted: \+|The XP follow|The XP for the wild/.test(t))
      const ways = []
      if (p.isPaid && (isTold || p.now().desk)) ways.push({ next: earn(from, p.level, false), made: {} })
      if (!isTold) ways.push({ next: from, made: null })
      return p.thrown ? ways.flatMap(({ next, made }) => thrown(p, next, after).map(w => ({ ...w, made }))) : ways
    },
  })
  /** What this one could do to `m`, by what it sees. */
  function choices(it, desk, m) {
    const { party, box = [] } = it.save
    const isIn = party.includes(m)
    const others = party.filter(o => o !== m)
    const d = desk.detail(m.id)
    const list = [
      { do: 'name', id: m.id, name: pick(['Bolt', 'Zed', 'Mochi', '']) },
      { do: 'release', id: m.id, as: `${m.species}|${m.form}`, name: d.name, place: d.place },
      ...(m.heldItem ? [{ do: 'take', id: m.id }] : []),
    ]
    if (!isIn) {
      list.push(...party.map(o => ({ do: 'swap', out: o.id, in: m.id })), { do: 'move', id: m.id, to: 'party' })
      return list
    }
    const back = others.filter(o => party.indexOf(o) < party.indexOf(m))
    list.push(...back.map(o => ({ do: 'switch', up: m.id, down: o.id })))
    list.push({ do: 'move', id: m.id, to: 'box' }, { do: 'move', id: m.id, to: 'party', at: 0 })
    for (let n = 0; n < 2 && box.length; n++) list.push({ do: 'swap', out: m.id, in: pick(box).id })
    const held = HOLD.filter(id => it.save.bag?.[id])
    for (let n = 0; n < 2 && held.length; n++) list.push({ do: 'give', id: m.id, item: pick(held) })
    if (d.candy) list.push({ do: 'candy', id: m.id, level: d.candy.level })
    for (const { into, item, off } of d.growth ?? [])
      if (!off && item?.count !== 0)
        for (let n = 0; n < 3; n++)
          list.push({
            do: 'evolve',
            id: m.id,
            into: { number: into.number, form: into.form },
            ...(item && { item: item.id }),
            as: `${m.species}|${m.form}`,
          })
    return list
  }
  function shops(desk) {
    const wares = desk.shelf().filter(i => i.most > 0)
    if (!wares.length) return []
    const dear = pick(wares)
    const list = [{ do: 'buy', id: dear.id, qty: dear.kind === 'ticket' ? 1 : dear.most }]
    const sea = desk.regions.filter(r => !r.isHere && r.ticket === 'owned')
    if (sea.length) list.push({ do: 'sail', to: pick(sea).id })
    return list
  }
  /** What two persons do at once. */
  function clash(it) {
    const desk = deskIn(it)
    const { party, box = [] } = it.save
    if (desk.partner && chance(0.7))
      return both.map(p =>
        act(p, { do: 'partner', region: desk.partner.region, species: pick(desk.partner.choices).species }),
      )
    if (chance(0.15)) {
      const list = shops(desk)
      if (list.length) return both.map(p => act(p, chance(0.7) ? list[0] : pick(list)))
    }
    // The same one, or two of them.
    const first = chance(0.7) ? pick(party) : pick(box.length ? box : party)
    const second = chance(0.75) ? first : pick(party)
    const mine = choices(it, desk, first)
    const a = pick(mine)
    const same = mine.filter(b => b.do === a.do)
    const b = first === second ? (chance(0.45) ? pick(same) : pick(mine)) : pick(choices(it, desk, second))
    // The last one of an item, to two.
    if (a.do === 'give' && first !== second && party.includes(second)) Object.assign(b, { ...a, id: second.id })
    return [act(here, a), act(host, b)]
  }

  // After some seconds a refusal makes room for what was there: the change that Undo stands for.
  const isNews = (p, text) => text && !OPEN.test(text) && !(p.told && [p.before, p.stands].includes(text))
  const isDone = p => {
    const { desk, trouble, screen } = p.now()
    return !trouble && screen !== 'scene' && desk && !desk.isWaiting && !OPEN.test(desk.line.text ?? '')
  }
  /** What becomes of a Herdr in the middle of it. */
  const blows = {
    'den opened again': async () => host.begins(() => there.restart()),
    'den killed': async () => host.begins(async () => (await there.kill(), await there.start())),
    'here opened again': async () => here.begins(() => box.restart()),
    'here killed': async () => here.begins(async () => (await box.kill(), await box.start())),
    'den gone': () =>
      host.begins(async () => {
        await there.quit()
        den.cut()
        // Its terminals end with its core.
        Object.assign(host, { agent: null, at: undefined })
        await here.till(s => s.trouble && /^Waiting for den\./.test(s.trouble.text), 40_000)
        den.mend()
        await there.start()
      }),
  }

  const met = {}
  const heldUp = []
  let steps = 0
  let it = await agree()
  let round = 0
  let ops = []
  let blow = null
  const from = Date.now()
  try {
    for (; round < Number(ROUNDS) && Date.now() < LAST; round++) {
      for (const p of both) await p.isOpen()
      // What there is to clash about; a third computer brings it.
      if (everyone(it).length < 9 || deskIn(it).money < 300 || Object.keys(it.save.bag ?? {}).length < 5) {
        await rests(it)
        const doc = den.get()
        const all = JSON.parse(doc.store)
        all.save.box = [...(all.save.box ?? []), ...Array.from({ length: 12 }, () => one())]
        for (const m of all.save.box) all.save.dex[m.species] ??= { seen: 1, shiny: 0, first: 1 }
        all.save.earned = (all.save.earned ?? 0) + pick([4800, 21_000])
        for (const id of GOODS) (all.save.bag ??= {})[id] ??= 1
        den.put({ ...doc, store: JSON.stringify(all) })
        it = await rests(read(all))
      }
      // One of them is on the strip, with a wild one: it is caught, or fought by the very one the other changes.
      const p = chance(0.35) ? pick(both) : null
      if (p) {
        await meets(p, chance(0.6))
        it = await rests(it)
      }
      ops = clash(it)
      if (p?.now().wild) ops[both.indexOf(p)] = chance(0.5) ? caught(p) : fought(p)
      // It ran off meanwhile: what this one does instead takes the window, which was closed for it.
      else if (p) await p.isOpen()
      // One takes back what it did, while the other does something else to the same.
      for (const p of both) {
        if (!ops[both.indexOf(p)].isAct || !p.undo || !p.now().desk?.line.canUndo || chance(0.5)) continue
        // Behind another window Herdr draws only for a capture, and only what is drawn can be pressed.
        p.of.shot('now')
        await sleep(400)
        if (p.now().desk?.parts.includes('undo')) ops[both.indexOf(p)] = act(p, p.undo, true)
      }
      // A person's own Herdr goes only while that one is at the window: then what became of it is asked and told.
      blow = chance(0.25) ? pick(Object.keys(blows).filter(name => !p?.now().wild || !name.startsWith(p.name))) : null
      // A payment on its way as the computer goes that it is for: it stays owed, and is paid once.
      for (const p of both)
        if (chance(blow === 'den gone' ? 0.7 : 0.25)) {
          p.agent ??= p.of.run('tab.new', {
            name: 'agent',
            folder: p === here ? work : box.root,
            focus: false,
            argv: ['/bin/sh', `${box.root}/agent.sh`, 'idle', ...Array(60).fill(['working', 'done']).flat()],
          }).terminal
          if (p.at === undefined) (await sleep(1200), (p.at = 0))
          p.of.run('terminal.send_key', { keys: 'enter', terminal: p.agent })
          await p.till(s => s.agents.includes('working'))
          await sleep(1300)
          ops.push(turn(p))
        }
      const known = new Set(everyone(it).map(m => m.id))
      for (const p of both) {
        const { toasts, desk } = p.now()
        Object.assign(p, {
          lines: [],
          told: null,
          answer: null,
          isLost: false,
          isBlown: Boolean(blow?.startsWith(p.name)),
          isCut: blow === 'den gone',
          known,
        })
        Object.assign(p, { toasted: toasts.length, before: desk?.line.text, stood: desk?.line.text })
      }
      if (LOG) console.log(`${round} ${ops.map(o => o.say).join(' + ')}${blow ? `; ${blow}` : ''}`)
      // What the fixed line says goes after some seconds.
      const listen = () => {
        for (const p of both) {
          const { desk, screen } = p.now()
          const text = desk?.line.text
          const is = [text, desk?.isWaiting && 'waits', screen, p.now().trouble?.text].filter(Boolean).join(' · ')
          if (is !== p.lines.at(-1)?.[1]) p.lines.push([Date.now() - from, is])
          // What is told under an evolution counts once it can be seen.
          if (screen === 'scene') continue
          if (text !== p.before && isNews(p, text)) p.told = text
          if (!text) p.before = null
        }
      }
      const listening = setInterval(listen, 120)
      // Into the middle of a throw or a hit.
      const isLong = ops.some(op => op.kind)
      await Promise.all([
        ...ops.map(op => sleep(isLong && !op.kind && !blow ? pick([0, 700, 1500, 3000]) : 0).then(op.fire)),
        blow && sleep(pick(isLong ? [500, 1500, 3000] : [0, 60, 200, 500])).then(() => blows[blow]()),
      ]).finally(() => clearInterval(listening))
      steps += ops.length
      if (blow) for (const p of both) await p.isOpen()
      await sleep(500)
      const asked = Date.now()
      for (const p of both) {
        // On a busy Mac the press itself can come late.
        const isTold = () =>
          p.told ||
          p.answer ||
          p.isBlown ||
          !ops[both.indexOf(p)].isAct ||
          (Date.now() - asked > 8000 && p.now().screen !== 'scene')
        const isAtSea = () => !p.now().desk && !p.now().trouble && !blow
        await until(() => (listen(), isAtSea() || (isDone(p) && isTold())), 45_000)
      }
      for (const p of both) {
        const { desk, toasts } = p.now()
        if (p.isBlown) p.toasted = 0
        // The same words as before; or none, where its Herdr went or its window closed for a crossing.
        const text = desk?.line.text
        if (isNews(p, text)) p.told = text
        // So it did, in the same words as the one before.
        if (p.told && p.told === p.stands) p.told = p.before ?? p.told
        if (p.isBlown && !SAVED.test(p.told) && !NOT_MADE.test(p.told)) p.told = null
        const { isAct, say } = ops[both.indexOf(p)]
        if (isAct && !p.told && !p.answer && !p.isBlown && !say.includes('"sail"')) {
          // Or the same refusal twice, gone from the screen again while the other's Herdr came back.
          if (!p.stood) throw new Wrong(`${p.name} was told nothing`)
          p.told = p.stood
        }
        if (p.answer) p.told = p.answer
        // Another word took its place: that the one chosen here is gone.
        // It may be off the screen again by now.
        const gone = /is (no longer here|in your PC Box now)/
        p.isLost = gone.test(text ?? '') || (gone.test(p.told ?? '') && !p.told.startsWith("Can't"))
        const bad = [text, desk?.toast, ...toasts].find(t => /undefined|NaN|\[object|Infinity/.test(t ?? ''))
        if (bad) throw new Wrong(`${p.name} says: ${bad}`)
      }
      let found
      for (const end = Date.now() + 45_000; ; await sleep(400)) {
        const after = await agree(45_000)
        found = explain(it, after, ops, known)
        if (found.way) {
          it = after
          break
        }
        if (Date.now() > end) throw new Wrong(`no order of the two makes this: ${found.near}`)
      }
      for (const { op, made, owes } of found.way) {
        owing += owes
        const p = people[op.who]
        if (op.kind) p.met = `${op.kind}${made ? '' : ' for nothing'}`
        if (op.kind) met[p.met] = (met[p.met] ?? 0) + 1
        if (!op.isAct) continue
        // What the command box did the window doesn't take back, nor does it forget its own for it.
        if (made && !op.line) {
          p.undo = op.isUndo ? null : (made.undo ?? null)
          p.stands = p.undo && p.told
        }
        const what = `${op.isUndo ? 'undo' : op.say.match(/"do":"(\w+)/)[1]}${made ? '' : ' refused'}`
        met[what] = (met[what] ?? 0) + 1
      }
      if (blow) met[blow] = (met[blow] ?? 0) + 1
      if (LOG) console.log(both.map(p => `  ${p.name}: ${p.told} [${said(p).join(' / ')}]`).join('\n'))
      const news = both.flatMap(p => p.heard())
      const slow = news.filter(line => line.includes('was held up for so long'))
      heldUp.push(...slow.map(line => `round ${round}, ${line}`))
      // A busy Mac holds a Herdr up once; more, and it is the game that takes too long.
      if (news.length > slow.length || heldUp.length > 1) throw new Wrong([...news, ...heldUp].join('\n'))
    }
    // Such as a payment made twice, the second one late.
    await sleep(5000)
    await rests(it)
    console.log(`two ${SEED}: ${round} rounds, ${steps} steps, ${JSON.stringify(met)}`)
  } catch (err) {
    for (const { of, name } of both) if (of.isOpen()) of.shot(`two-wrong-${name}`)
    console.log(`two ${SEED}, round ${round}: ${ops.map(o => o.say).join(' + ')}${blow ? `; ${blow}` : ''}`)
    for (const p of both)
      console.log(
        `${p.name} was told: ${p.told}; Undo there: ${p.saw}; ${JSON.stringify(p.lines)} ${JSON.stringify(p.now().desk?.line)} ${JSON.stringify(p.now().toasts)}`,
      )
    throw err
  }
  await there.quit()
}
