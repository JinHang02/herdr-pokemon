// What must stay as it is while the code gets smaller: loaded saves, the Mart's stock, what each command answers to the
// lines below, and the picture of every screen. guard.json holds them as the game gave them before; each is played here
// on a clock and with dice of its own, through what Herdr itself calls.
import { mock } from 'node:test'

import { insideBox } from '../../src/game/commands'
import { ITEMS } from '../../src/game/items'
import { loadLedger, loadSave, togetherOf } from '../../src/game/save'
import type { Drawn } from '../../src/herdr/game'
import type { Outside } from '../../src/herdr/host'
import { wordsOf } from '../../src/herdr/grid'
import { CHAIN_OF, CHAINS, GENDER_RATES, LIST } from '../game/fixtures/evolutions'
import { claude, CLAUDE, STORE } from './opened'
import { dice, pictureOf } from './scenes'

// The hours in the answers and the times in the save are the same on every Mac.
process.env.TZ = 'Asia/Singapore'
const NOON = new Date(2026, 0, 15, 12).getTime()

const member = (id: string, species: string, xp: number, more = {}) => ({
  id,
  species,
  form: 'regular',
  isShiny: false,
  xp,
  evolutions: 0,
  ...more,
})
const party = [
  member('a', 'pikachu', 400),
  member('b', 'eevee', 1000, { gender: 'male' }),
  member('c', 'charmander', 1100, { nickname: 'Ash' }),
]
const journey = { current: 'kanto', tickets: ['johto'], starters: { kanto: { species: 'charmander' } } }
const played = {
  party,
  box: [member('p', 'pidgey', 100), member('q', 'eevee', 100), member('r', 'unown', 9, { form: 'b', isShiny: true })],
  dex: { pikachu: { seen: 2, shiny: 1, first: 5, caught: 1 }, eevee: { seen: 1, shiny: 0, first: 6 } },
  recent: ['eevee', 'pikachu'],
  earned: 200_000,
  spent: 1000,
  bag: { 'fire-stone': 1, 'water-stone': 2, 'rare-candy': 2, everstone: 1, 'soothe-bell': 1 },
  journey,
}

// A made-up sprite of one colour, by its file.
const colourOf = (name: string) => [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) & 0x7f7f7f, 7)
const spriteOf = (name: string) => {
  const c = [16, 8, 0].map(s => (colourOf(name) >> s) & 255).join(';')
  return Array.from({ length: 6 }, () => `\x1b[38;2;${c}m\x1b[48;2;${c}m▀\x1b[0m`.repeat(12)).join('\n')
}
function answerTo(url: string): string {
  const name = url.split('/').filter(Boolean).at(-1)!
  if (url.endsWith('/pokemon.json')) return JSON.stringify(LIST)
  if (url.includes('/colorscripts/')) return spriteOf(name)
  if (url.includes('/pokemon-species/'))
    return JSON.stringify({
      evolution_chain: { url: `https://pokeapi.co/api/v2/evolution-chain/${CHAIN_OF[name]}/` },
      gender_rate: GENDER_RATES[name],
      capture_rate: 45,
    })
  if (url.includes('/evolution-chain/')) return JSON.stringify({ chain: CHAINS[Number(name)] })
  return JSON.stringify({ types: [{ type: { name: 'normal' } }] })
}

let copies = 0
/** The game over `save` as Claude Code left it, or over nothing: a new player. */
async function open(save?: object, screen = [100, 24] as const) {
  mock.timers.reset()
  mock.timers.enable({ apis: ['Date'], now: NOON })
  Math.random = dice()
  const { game } = (await import(`../../src/herdr/game.ts?test=${++copies}`)) as typeof import('../../src/herdr/game')
  const files: Record<string, string> = save ? claude(JSON.stringify({ save })) : {}
  const toasts: string[] = []
  const outside: Outside = {
    read: async path => files[path] ?? null,
    write: async (path, text) => void (files[path] = text),
    exec: async cmd => ({ code: 0, stdout: cmd === 'sh' && save ? `${CLAUDE.split('/').at(-1)}\n` : '' }),
    fetch: async url => ({ status: 200, text: answerTo(url) }),
    agents: () => [],
    now: () => Date.now(),
    toast: text => (toasts.push(text), () => {}),
    fill: () => {},
    home: '/home',
    dataDir: '/data',
    claudeDir: '/claude',
    codexDir: '/codex',
    piDir: '/pi',
    hook: '/hook.mjs',
  }
  const strip = () => game.view('strip', 200, 14) as Extract<Drawn, { kind: 'pixels' }> | null
  const cells = () => game.view('screen', ...screen) as Extract<Drawn, { kind: 'cells' }> | null
  // All in memory: a turn of the event loop lets everything run as far as it can.
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      mock.timers.tick(50)
      strip()
      cells()
      game.beat()
      await new Promise(resolve => setImmediate(resolve))
    }
  }
  const settled = async <T>(work: Promise<T>) => {
    let answer: { is: T } | undefined
    void work.then(is => (answer = { is }))
    for (let i = 0; i < 400 && !answer; i++) await pass(50)
    if (!answer) throw new Error('no answer in 20 s')
    return answer.is
  }
  // As wide as the box gives it, and in its words.
  const command = async (name: string, args: string) => insideBox(await settled(game.command(name, args, 74)))
  // What a cell holds and its colours, however the text is cut into runs.
  const picture = () => {
    const drawn = cells()
    if (!drawn) return null
    let hash = 0x811c9dc5
    const add = (s: string) => {
      for (const c of `${s};`) hash = Math.imul(hash ^ c.codePointAt(0)!, 0x01000193) >>> 0
    }
    for (const line of drawn.lines) {
      for (const [text, fg, bg] of line) for (const c of text) [c, fg, bg].forEach(add)
      add('\n')
    }
    const text = drawn.lines.map(line => line.map(([t]) => t).join(''))
    return drawn.element === 'scene'
      ? [drawn.element, hash.toString(16), wordsOf(drawn.lines)]
      : [drawn.element, hash.toString(16), ...text]
  }
  const choose = async (text: string) => {
    const { lines, hits } = cells()!
    const at = lines.map(line => line.map(([t]) => t).join(''))
    const hit = hits.find(h => at[h.y]!.slice(h.x0, h.x1).includes(text))
    if (!hit) throw new Error(`no ${text} among\n${at.join('\n')}`)
    game.input('screen', { type: 'down', button: 'left', x: (hit.x0 + hit.x1) >> 1, y: hit.y })
    await pass(200)
  }
  const key = async (name: string) => {
    game.input('screen', { key: name })
    await pass(200)
  }
  // Clicks the party member drawn in its sprite's colour, waiting for one that stands behind another.
  const menuOf = async (species: string) => {
    const colour = colourOf(species)
    for (let i = 0; i < 100; i++) {
      const scene = strip()?.scene
      const at = scene ? pictureOf(scene).pixels.indexOf(colour) : -1
      if (at >= 0) {
        game.input('strip', { x: (at % 200) + 0.5, y: Math.floor(at / 200) + 0.5 })
        return await pass(200)
      }
      await pass(250)
    }
    throw new Error(`no ${species} on the strip`)
  }
  const close = async () => {
    game.close()
    await pass(200)
  }
  game.start(outside)
  await pass(3000)
  return { game, files, toasts, strip, pass, settled, command, picture, choose, key, menuOf, close }
}

const LINES = `
party|box|box pidgey|box 2|box nobody|find eevee|find|find zzz|bag|give rare-candy eevee|give rare-candy|give nothing eevee
give soothe-bell pikachu|give fire-stone pikachu|give water-stone eevee|everstone charmander|everstone charmander|take pikachu
take pikachu|take|nickname pikachu Bolt|nickname bolt|nickname pikachu Wild|nickname pikachu waytoolonganame|nickname
deposit charmander|deposit charmander|add squirtle|add squirtle|add zzz|add|ask-release squirtle|release squirtle|release squirtle no
release squirtle|release squirtle yes|release|release eevee|remove pidgey|remove pidgey yes|unown|shiny ditto|charizard mega x
pikachu lv 5|random|evolve|evolve charmander|evolve pikachu|evolve auto|evolve manual|buy|buy water-stone 2|buy water-stone 0
buy gimmighoul-coin|buy master-ball|buy johto ticket|buy hoenn ticket|size|size small|size auto|size normal|size huge|evolution
evolution white|evolution gradient|evolution rays|evolution sparkly|region|region alola|region narnia|region off|travel|travel hoenn
travel kanto|travel narnia|choose|choose totodile|keep|fresh|fresh yes|restart no|on|off|party|mart|on|on|help|zzz|pikachoo
`
  .trim()
  .split(/[|\n]/)
const DEX = ['', 'pikachu', 'eevee', 'nidoran', 'zzz', 'mr mime', 'charizard']
const PLAY =
  `hop|cheer|faint|sleep|squash|work|clones|push|boulder|boxes|confused|stash|rebase|camp|sparkle|eyes|day|dusk
night|dawn|night rain lake|dusk lake|lake dusk|snow|fog|rain|clear|moon|full moon|new moon|half moon||zzz|evolve zzz
wild zzz|wild pidgey|wild eevee`.split(/[|\n]/)
const TYPED =
  `/pokemon|/pokemon |/pokemon g|/pokemon give |/pokemon give fire-stone |/pokemon travel |/pokemon release e
/pokemon size |/pokemon buy t|/pokemon mr m|/pokemon-play |/pokemon-play dusk |/pokemon-play wild p|/pokedex |/pokedex pi|/zzz`.split(
    /[|\n]/,
  )

/**
 * What each command answers to these lines, in this order on one save; what is offered as each is typed; and the store
 * they leave.
 */
export async function answers() {
  const w = await open(played)
  const out: [string, string][] = []
  // Each line has dice of its own: one that rolls more or less often changes no other's answer.
  const ask = async (name: string, args: string, seed: number) => {
    Math.random = dice(seed * 9_999_991)
    out.push([`/${name} ${args}`.trim(), await w.command(name, args)])
    await w.pass(8000)
  }
  let seed = 100
  for (const line of LINES) await ask('pokemon', line, seed++)
  for (const line of DEX) await ask('pokedex', line, seed++)
  await ask('pokemon-help', '', seed++)
  for (const line of PLAY) await ask('pokemon-play', line, seed++)
  const offers: [string, unknown][] = []
  for (const text of TYPED) offers.push([text, await w.settled(w.game.suggest(text))])
  // A session's own keys have a random name.
  const store = Object.entries(JSON.parse(w.files[STORE]!)).map(([k, v]) => [k.replace(/^xp:.*/, 'xp:'), v])
  return { answers: out, offers, toasts: w.toasts, store: Object.fromEntries(store) }
}

/** Every screen, as it opens or at a few moments of it. */
export async function screens() {
  const out: Record<string, unknown> = {}
  const moments = async (w: Awaited<ReturnType<typeof open>>, name: string, ms: number) => {
    for (let t = 0; t < ms; t += 700) {
      out[`${name} ${t}`] = w.picture()
      await w.pass(700)
    }
  }
  const w = await open(played)
  out.pills = w.strip()!.pills
  await w.menuOf('eevee')
  out.menu = w.picture()
  for (const row of ['SUMMARY', 'ITEM', 'EVOLVE', 'SWAP W/ PC', 'NICKNAME', 'MOVE TO PC', 'RELEASE']) {
    await w.close()
    await w.menuOf('eevee')
    await w.choose(row)
    out[`menu ${row}`] = w.picture()
  }
  await w.close()
  await w.command('pokemon', 'mart')
  for (let i = 0; i < 6; i++) {
    await w.pass(200)
    out[`mart ${i}`] = w.picture()
    await w.key('down')
    await w.key('+')
    out[`mart ${i}, the second and one more`] = w.picture()
    await w.key('right')
  }
  await w.close()
  await w.command('pokemon', 'restart')
  await w.pass(200)
  out.restart = w.picture()
  await w.close()
  for (const style of ['rays', 'white', 'gradient']) {
    Math.random = dice()
    await w.command('pokemon-play', `evolve ${style}`)
    await moments(w, `evolution ${style}`, 10_500)
  }
  Math.random = dice()
  await w.command('pokemon', 'travel johto')
  await moments(w, 'crossing', 8400)
  out['starter of Johto'] = w.picture()
  for (const size of [
    [100, 24],
    [38, 12],
  ] as const) {
    const fresh = await open(undefined, size)
    out[`starter, ${size}`] = fresh.picture()
    await fresh.key('right')
    await fresh.key('return')
    out[`starter chosen, ${size}`] = fresh.picture()
    const { journey: _, ...old } = played
    const kept = await open(old, size)
    out[`keep or start fresh, ${size}`] = kept.picture()
    const small = await open(played, size)
    await small.command('pokemon', 'mart')
    await small.pass(200)
    out[`mart, ${size}`] = small.picture()
  }
  return out
}

// A save of each age: what a version before this one left out or kept elsewhere.
const { journey: _, ...beforeJourney } = played
const RAW: Record<string, unknown> = {
  'before ids, the box and the Bag': {
    party: ['pikachu', 'eevee', 'pikachu', 'mew'].map(species => ({ species, form: 'regular', xp: 9 })),
    size: 'small',
  },
  'with hasEverstone and the time together in each member': {
    party: [
      { ...member('a', 'pikachu', 400), hasEverstone: true, togetherMs: 7_200_000 },
      { ...member('a', 'eevee', 5), togetherMs: 60_000, evolvedTo: 'x' },
    ],
    togetherAt: 99,
    evolution: 'auto',
  },
  'before catches counted': {
    party: [{ ...member('a', 'raichu', 400), evolutions: 1, evolvedAt: 7 }],
    dex: { raichu: { seen: 3, shiny: 0, first: 2 } },
  },
  'with folded ledgers, some without what they added': {
    ...played,
    folded: ['xp:one', 'xp:two', 'nope', 4],
    foldedXp: { 'xp:one': { a: 50, b: -1 }, nope: { a: 1 } },
    foldedMoney: { 'xp:one': 500, nope: 5 },
  },
  'before journeys': beforeJourney,
  'of today, every field set': {
    ...played,
    version: 3,
    size: 'normal',
    evolution: 'auto',
    evolutionStyle: 'white',
    region: 'hisui',
    isOff: true,
    party: [
      {
        ...member('a', 'eevee', 400),
        next: [
          { species: 'espeon', way: { kind: 'friendship', time: 'day' } },
          { species: 'sylveon', way: { kind: 'level', level: 30, isFallback: true } },
        ],
        heldItem: 'soothe-bell',
        gender: null,
        isCaught: true,
        isAnnounced: true,
        nickname: 'Vee',
      },
    ],
  },
  damaged: { party: [{ species: 3 }, null, member('a', '../x', 1)], box: 'x', bag: { zzz: 3 }, earned: -4, dex: [] },
}
export const saves = () =>
  Object.fromEntries(
    Object.entries(RAW).map(([name, raw]) => [name, { save: loadSave(raw), together: togetherOf(raw) }]),
  )
export const ledgers = () => [
  loadLedger({ at: 5, xp: { a: 7.9, b: -1, c: 'x' }, money: 70, friendship: { a: 60_000, b: 0 } }),
  loadLedger({ xp: { a: 7 } }),
  loadLedger(null),
]
export const items = () => ITEMS
