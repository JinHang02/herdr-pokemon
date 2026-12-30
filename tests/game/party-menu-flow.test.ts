// The party menu in the band: a click on one of your own Pokémon opens its menu (fullscreen, no wild Pokémon out),
// each choice runs the command it stands for and toasts its answer, and the menu closes by a click elsewhere, by itself
// after a minute without input, when a prompt is sent, or when the prompt is edited (a paste).
import { expect, test } from 'claude-code/testing'

import { startLevel } from '../../src/game/levels'
import { MENU_IDLE_MS } from '../../src/game/party-menu'
import { emptySave, XP, xpForLevel } from '../../src/game/save'
import type { Member, Save } from '../../src/game/save'
import type { TextRun } from '../../src/game/sprite'
import { begin, cellIn, cmd, commit, hourAt, KIT, LIST, lucky, lv, member, mountBand, seenIn } from './world'
import type { Net } from './world'
import { CHAIN_OF, CHAINS as ALL_CHAINS, LIST as ALL } from './fixtures/evolutions'

const SLOW = { timeoutMs: 180_000 }
type Hit = { y: number; x0: number; x1: number; act: unknown }

// A sprite whose left half is one colour and right half another, so which way it faces shows.
const halves = (left: number, right: number) => {
  const c = (rgb: number) => `${(rgb >> 16) & 255};${(rgb >> 8) & 255};${rgb & 255}`
  const cell = (rgb: number) => `\x1b[38;2;${c(rgb)}m\x1b[48;2;${c(rgb)}m▀\x1b[0m`
  return Array.from({ length: 4 }, () => cell(left).repeat(2) + cell(right).repeat(2)).join('\n')
}
const PIKA = [0xff0000, 0xff8000] as const
const EEVEE = [0x00a000, 0x00ff00] as const
const RATTATA = [0x0000c0, 0x6060ff] as const
const CHARMANDER = [0xc000c0, 0xff60ff] as const
// Noon, so no night dims the colours.
const net = (): Net => ({
  isOnline: true,
  list: JSON.stringify(LIST),
  now: hourAt(12),
  sprites: {
    pikachu: halves(...PIKA),
    eevee: halves(...EEVEE),
    rattata: halves(...RATTATA),
    charmander: halves(...CHARMANDER),
    caterpie: halves(0x30c030, 0x30c030),
  },
})

type Band = Awaited<ReturnType<typeof mountBand>>

type Menu = { lines: TextRun[][]; hits: Hit[] }
const rowsOf = async (band: Band): Promise<Menu> => (await band.node('menu')).props.props
const isMenuOpen = async (band: Band) => (await band.node('menu')) !== null
type Cell = { ch: string; fg: string; bg: string }
const cells = (lines: TextRun[][]): Cell[][] =>
  lines.map(row => row.flatMap(([t, fg, bg]) => [...t].map(ch => ({ ch, fg, bg }))))
const textOf = (lines: TextRun[][]) => cells(lines).map(r => r.map(c => c.ch).join(''))
// Clicks the Pokémon drawn in `rgb`.
const clickOn = async (band: Band, rgb: number, clock: { advance: (ms: number) => Promise<void> }) => {
  await band.pointer(await seenIn({ clock }, band, rgb))
  await band.redraw()
}
// Clicks the menu's choice labelled `label`, as the person does.
async function choose(band: Band, label: string) {
  const { lines, hits } = await rowsOf(band)
  const rows = textOf(lines)
  const hit = hits.find(h => (rows[h.y] ?? '').slice(h.x0, h.x1).includes(label))
  expect([label, Boolean(hit)]).toEqual([label, true])
  await band.pointer({ type: 'down', x: hit?.x0 ?? 0, y: hit?.y ?? 0, button: 'left', in: 'menu' })
}
const menuText = async (band: Band) => textOf((await rowsOf(band)).lines).join('\n')
const last = (toasts: string[]) => toasts[toasts.length - 1]

const pair = (extra: Partial<Save> = {}, a: Partial<Member> = {}) => ({
  ...emptySave(),
  party: [member('pikachu'), member('eevee', a)],
  ...extra,
})
async function setUp($: never, on: never, saved: Save, maxRows = 30) {
  const w = await begin($, on, saved, undefined, undefined, net())
  await cmd($, 'pokemon', 'party')
  return { w, band: await mountBand($, maxRows, 140) }
}

test('a click on your own Pokémon opens its menu; a click on empty band opens nothing', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await band.pointer({ x: 3, y: 0 })
  expect(await isMenuOpen(band)).toBe(false)
  await clickOn(band, EEVEE[0], w.clock)
  expect(await isMenuOpen(band)).toBe(true)
  expect(await menuText(band)).toContain('What will you do with EEVEE?')
})

test('a click on empty band closes the menu, a click on another of yours opens its menu', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  await clickOn(band, PIKA[0], w.clock)
  expect(await menuText(band)).toContain('What will you do with PIKACHU?')
  const { lines } = await rowsOf(band)
  // A click on the panel itself, past its choices (one gives it the keys), keeps it open.
  const corner = textOf(lines).findIndex(r => r.includes('┌'))
  const x = textOf(lines)[corner]?.indexOf('┌') ?? 0
  await band.pointer({ type: 'down', x: x + 1, y: corner, button: 'left', in: 'menu' })
  expect(await menuText(band)).toContain('What will you do with PIKACHU?')
  await band.pointer({ x: 3, y: 0 })
  expect(await isMenuOpen(band)).toBe(false)
  await clickOn(band, EEVEE[0], w.clock)
  await band.post({ x: 3, y: 0 }, { in: 'edge' })
  expect(await isMenuOpen(band)).toBe(false)
})

// Two of a kind: the menu acts on one, the command on the other, and both answer alike.
const twins = (extra: Partial<Save> = {}, a: Partial<Member> = {}) => {
  const [e1, e2] = [member('eevee', a), member('eevee', a)]
  return { e1, e2, saved: { ...emptySave(), party: [member('pikachu'), e1, e2], ...extra } as Save }
}
const eevees = (w: { saveNow: () => Save }) => w.saveNow().party.filter(m => m.species === 'eevee')

test('MOVE TO PC and RELEASE answer as /pokemon deposit and release do', SLOW, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, twins().saved)
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'MOVE TO PC')
  await choose(band, 'YES, MOVE IT')
  expect(eevees(w)).toHaveLength(1)
  expect(await isMenuOpen(band)).toBe(false)
  const viaMenu = last(w.toasts)
  expect(viaMenu).toBe(await cmd($, 'pokemon', `deposit id ${eevees(w)[0]?.id}`))
  expect(viaMenu).toBe('Eevee (Lv 20) went into the PC Box.')
  for (const m of w.saveNow().box ?? []) await cmd($, 'pokemon', `add id ${m.id}`)
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'RELEASE')
  await choose(band, 'YES')
  expect(eevees(w)).toHaveLength(1)
  const released = last(w.toasts)
  expect(released).toBe(await cmd($, 'pokemon', `release id ${eevees(w)[0]?.id}`))
  expect(released).toBe('Bye bye, Eevee (Lv 20, party)! It went back to the wild.')
})

test('LEAD answers as /pokemon <name> does', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  const eevee = w.saveNow().party[1]
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'LEAD')
  expect(w.saveNow().party[0]?.id).toBe(eevee?.id)
  expect(last(w.toasts)).toBe(await cmd($, 'pokemon', `id ${eevee?.id}`))
})

test('ITEM gives a stone that evolves it, refuses one it cannot use, and takes what it holds', SLOW, async ($, on) => {
  const { saved } = twins({ bag: { 'water-stone': 2, 'fire-stone': 2, 'soothe-bell': 1 } }, { gender: 'male' })
  const { w, band } = await setUp($ as never, on as never, saved)
  for (let i = 0; i < 40 && !eevees(w).every(m => m.next); i++) await w.clock.advance(250)
  // Fire first: refused, and it stays in the Bag.
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'ITEM')
  await choose(band, 'Fire Stone')
  const refused = last(w.toasts)
  expect(refused).toBe("Eevee can't use a Fire Stone.")
  expect(w.saveNow().bag?.['fire-stone']).toBe(2)
  const twin = w.saveNow().party[2]
  expect(await cmd($, 'pokemon', `give fire-stone id ${twin?.id}`)).toBe(refused)
  // A hold item, then TAKE it back.
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'ITEM')
  await choose(band, 'Soothe Bell')
  expect(last(w.toasts)).toBe('Eevee is now holding a Soothe Bell.')
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'ITEM')
  await choose(band, 'TAKE Soothe Bell')
  expect(last(w.toasts)).toBe("Eevee's Soothe Bell went back to your Bag.")
  // A Water Stone evolves it, as the command does.
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'ITEM')
  expect(await menuText(band)).toContain('→ Vaporeon')
  await choose(band, 'Water Stone')
  // The band grew for the menu, so the evolution screen plays, and its toast comes as it ends.
  const evolved = () => w.toasts.some(t => /Eevee evolved into Vaporeon!/.test(t))
  for (let i = 0; i < 80 && !evolved(); i++) await w.clock.advance(250)
  expect(w.saveNow().party.some(m => m.species === 'vaporeon')).toBe(true)
  // Told once: the animation's own toast says it, as for /pokemon give.
  expect(w.toasts.filter(t => /Eevee evolved into Vaporeon!/.test(t))).toHaveLength(1)
})

test('the Bag of the menu shows no Poké Balls: they are thrown, not given', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair({ bag: { 'great-ball': 3, 'timer-ball': 1 } }))
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'ITEM')
  const text = textOf((await rowsOf(band)).lines).join('\n')
  expect(text).toMatch(/Nothing to give or take\./)
  expect(text).not.toMatch(/Ball/)
})

test('the Bag turns its pages with the band at one height, and no item shows on two pages', KIT, async ($, on) => {
  const ids = ['fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone', 'ice-stone', 'moon-stone', 'sun-stone']
  const { w, band } = await setUp($ as never, on as never, pair({ bag: Object.fromEntries(ids.map(i => [i, 1])) }))
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'ITEM')
  const seen: string[] = []
  const heights = new Set<number>()
  for (let page = 0; page < 4; page++) {
    const { lines, hits } = await rowsOf(band)
    heights.add(lines.length)
    const text = textOf(lines)
    seen.push(
      ...hits
        .filter(h => typeof h.act === 'object' && h.act !== null && 'pick' in h.act)
        .map(h =>
          (text[h.y] ?? '')
            .slice(h.x0, h.x1)
            .replace(/[▸×\d]/g, '')
            .trim(),
        )
        .filter(l => /Stone/.test(l)),
    )
    const next = hits.find(h => h.act === 'next')
    if (!next || /◂ (\d+)\/\1 ▸/.test(text.join('\n'))) break
    await band.pointer({ type: 'down', x: next.x0 + 1, y: next.y, button: 'left', in: 'menu' })
  }
  expect(heights.size).toBe(1)
  expect(seen.length).toBe(new Set(seen).size)
  expect(new Set(seen).size).toBe(ids.length)
})

test('EVOLVE stops and restarts evolving as /pokemon everstone does', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair({ evolution: 'manual' }))
  for (let i = 0; i < 40 && !w.saveNow().party[1]?.next; i++) await w.clock.advance(250)
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'EVOLVE')
  await choose(band, 'STOP EVOLVING')
  expect(last(w.toasts)).toBe("Eevee holds an Everstone: it won't evolve by itself.")
  expect(w.saveNow().party[1]?.heldItem).toBe('everstone')
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'EVOLVE')
  expect((await menuText(band)).replace(/[\s│]+/g, ' ')).toContain(
    "Won't evolve by itself while it holds the Everstone",
  )
  await choose(band, 'LET IT EVOLVE AGAIN')
  expect(last(w.toasts)).toBe('Eevee dropped its Everstone and can evolve again.')
})

test('EVOLVE INTO … NOW evolves one that is ready, even one whose id reads like a level', SLOW, async ($, on) => {
  const ready = member('charmander', { id: 'lv123456', xp: xpForLevel(16) })
  const saved = { ...emptySave(), evolution: 'manual', party: [member('pikachu'), ready] } as Save
  const { w, band } = await setUp($ as never, on as never, saved)
  for (let i = 0; i < 80 && !w.toasts.some(t => /ready to evolve/.test(t)); i++) await w.clock.advance(250)
  await clickOn(band, CHARMANDER[0], w.clock)
  await choose(band, 'EVOLVE')
  await choose(band, 'EVOLVE INTO CHARMELEON NOW')
  for (let i = 0; i < 40 && w.saveNow().party[1]?.species !== 'charmeleon'; i++) await w.clock.advance(250)
  expect(w.saveNow().party[1]?.species).toBe('charmeleon')
  // Its screen plays first.
  for (let i = 0; i < 80; i++) await w.clock.advance(250)
  expect(w.toasts.filter(t => /Charmander evolved into Charmeleon!/.test(t))).toHaveLength(1)
})

test('SWAP W/ PC swaps it for a boxed one, and the band draws the new one', KIT, async ($, on) => {
  const boxed = member('rattata')
  const { w, band } = await setUp($ as never, on as never, pair({ box: [boxed] }))
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'SWAP W/ PC')
  await choose(band, 'Rattata')
  expect(last(w.toasts)).toBe('Eevee went to the PC Box, and Rattata joined the party!')
  expect(w.saveNow().party[1]?.id).toBe(boxed.id)
  expect(await isMenuOpen(band)).toBe(false)
  await seenIn(w, band, RATTATA[0])
  expect(await cellIn(band, EEVEE[0])).toBeNull()
})

test('a nickname too long is refused whole, never cut: its end stays in sight to be fixed', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'NICKNAME')
  for (const key of [...'abcdefghijklm']) await band.key({ key, in: 'menu' })
  expect(await menuText(band)).toContain('…cdefghijklm▏')
  await band.key({ key: 'return', in: 'menu' })
  expect(last(w.toasts)).toBe('A nickname is at most 12 characters.')
  expect(w.saveNow().party[1]?.nickname).toBeUndefined()
  await band.key({ key: 'backspace', in: 'menu' })
  expect(await menuText(band)).toContain('abcdefghijkl▏')
})

test('NICKNAME names it as /pokemon nickname does', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'NICKNAME')
  for (const key of ['S', 'p', 'a', 'r', 'k', 'y']) await band.key({ key, in: 'menu' })
  expect(await menuText(band)).toContain('Sparky')
  await band.key({ key: 'return', in: 'menu' })
  expect(last(w.toasts)).toBe('Eevee is now called Sparky.')
  expect(w.saveNow().party[1]?.nickname).toBe('Sparky')
})

test('a refused nickname keeps the field open with its text, and says why', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'NICKNAME')
  // The field's keys (x a letter) reach the client with its next drawing.
  await band.redraw()
  for (const key of ['b', 'o', 'x']) await band.key({ key, in: 'menu' })
  await band.key({ key: 'return', in: 'menu' })
  expect(last(w.toasts)).toBe('"box" is a command word. Pick another name.')
  expect(await menuText(band)).toContain('box▏')
  await band.key({ key: 'y', in: 'menu' })
  await band.key({ key: 'return', in: 'menu' })
  expect(last(w.toasts)).toBe('Eevee is now called boxy.')
  expect(await isMenuOpen(band)).toBe(false)
})

test(
  'typing a prompt into the open Bag closes the menu and puts it in the prompt; nothing is given',
  KIT,
  async ($, on) => {
    const box = { text: '' }
    on('prompt.fill', async (_$, e) => {
      box.text = e.mode === 'replace' ? e.text : box.text + e.text
      return {}
    })
    const saved = pair({ bag: { 'fire-stone': 1 } })
    const { w, band } = await setUp($ as never, on as never, saved)
    await clickOn(band, EEVEE[0], w.clock)
    await choose(band, 'ITEM')
    await band.redraw()
    // A key that reaches the client before it is gone follows the first one there.
    for (const key of ['/', 'p', 'o']) await band.key({ key, in: 'menu' })
    expect(box.text).toBe('/po')
    expect(await isMenuOpen(band)).toBe(false)
    expect(w.saveNow().bag?.['fire-stone']).toBe(1)
    expect(w.saveNow().party[1]?.species).toBe('eevee')
  },
)

// Claude Code delivers one post per frame: a later one replaces one not yet sent, so a letter and Enter in one frame
// arrive as the Enter alone, carrying the text typed before it.
test(
  'a letter and Enter in one frame on the Bag: the letter goes to the prompt and nothing is given',
  KIT,
  async ($, on) => {
    const box = { text: '' }
    on('prompt.fill', async (_$, e) => {
      box.text = e.mode === 'replace' ? e.text : box.text + e.text
      return {}
    })
    const { w, band } = await setUp($ as never, on as never, pair({ bag: { 'fire-stone': 1 } }))
    await clickOn(band, EEVEE[0], w.clock)
    await choose(band, 'ITEM')
    await band.post({ act: 'enter', typed: 'y', field: 'items' }, { in: 'menu' })
    expect(box.text).toBe('y')
    expect(await isMenuOpen(band)).toBe(false)
    expect(w.saveNow().bag?.['fire-stone']).toBe(1)
    expect(w.saveNow().party[1]?.species).toBe('eevee')
  },
)

test('the last letter and Enter in one frame in NICKNAME: the whole name is saved', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'NICKNAME')
  for (const typed of ['S', 'Sp', 'Spa', 'Spar', 'Spark', 'Sparky']) await band.post({ typed }, { in: 'menu' })
  await band.post({ act: 'enter', typed: 'Sparky2', field: 'name' }, { in: 'menu' })
  expect(w.saveNow().party[1]?.nickname).toBe('Sparky2')
})

test(
  "a key sent before the client saw the screen change carries the old field's text, which is ignored",
  KIT,
  async ($, on) => {
    const { w, band } = await setUp($ as never, on as never, pair())
    await clickOn(band, EEVEE[0], w.clock)
    await choose(band, 'NICKNAME')
    await band.post({ typed: 'Sparky' }, { in: 'menu' })
    await choose(band, 'CANCEL')
    await band.post({ act: 'down', typed: 'Sparky', field: 'name' }, { in: 'menu' })
    expect(await isMenuOpen(band)).toBe(true)
    expect(await menuText(band)).toContain('SUMMARY')
  },
)

test('SUMMARY shows the Pokédex number without waiting for the species list', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'SUMMARY')
  expect(await menuText(band)).toContain('#133 · Eevee · Normal')
})

test("SUMMARY names a nicknamed one's species", KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair({}, { nickname: 'Sparky' }))
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'SUMMARY')
  const text = await menuText(band)
  expect(text).toContain('SUMMARY SPARKY')
  expect(text).toContain('#133 · Eevee · Normal')
})

test('SUMMARY says the types of the form it is', KIT, async ($, on) => {
  const sprites = { ...net().sprites, 'rattata-alola': halves(...RATTATA) }
  const saved = { ...emptySave(), party: [member('rattata', { form: 'alola' })] }
  const w = await begin($ as never, on as never, saved, undefined, undefined, { ...net(), sprites })
  await cmd($, 'pokemon', 'party')
  const band = await mountBand($, 30, 140)
  await clickOn(band, RATTATA[0], w.clock)
  await choose(band, 'SUMMARY')
  expect(await menuText(band)).toContain('#19 · Rattata (Alola) · Dark/Normal')
})

test('PET makes it happy and writes nothing', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  const before = JSON.stringify(w.saveNow())
  await clickOn(band, EEVEE[0], w.clock)
  const { length } = w.toasts
  await choose(band, 'PET')
  expect(w.toasts).toHaveLength(length)
  expect(JSON.stringify(w.saveNow())).toBe(before)
  expect(await isMenuOpen(band)).toBe(false)
})

test('a click on the Pokémon whose menu is open leaves the menu as it is', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, { ...emptySave(), party: [member('eevee')] })
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'SUMMARY')
  await clickOn(band, EEVEE[0], w.clock)
  expect(await menuText(band)).toContain('SUMMARY EEVEE')
})

test(
  'the open menu closes, naming who left, once this window learns another released its Pokémon',
  KIT,
  async ($, on) => {
    const { w, band } = await setUp($ as never, on as never, pair())
    await clickOn(band, EEVEE[0], w.clock)
    const s = w.saveNow()
    w.store.set('save', { ...s, party: s.party.slice(0, 1) })
    // An answer earns XP: the write reads the other window's save.
    await $.agent.earn({ xp: XP.reply, isWork: false })
    await w.clock.advance(100)
    await band.redraw()
    expect(await isMenuOpen(band)).toBe(false)
    expect(w.toasts).toContain('Eevee left the party.')
  },
)

test('a slash command sent closes the menu, its own answer the only word on it', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  expect(await cmd($ as never, 'pokemon', 'party')).toContain('Eevee')
  expect(await isMenuOpen(band)).toBe(false)
  await clickOn(band, EEVEE[0], w.clock)
  expect(await cmd($ as never, 'pokemon', 'deposit eevee')).toContain('went into the PC Box')
  await band.redraw()
  expect(await isMenuOpen(band)).toBe(false)
  expect(w.toasts.filter(t => /left the party|No Pokémon/.test(t))).toEqual([])
})

test('a Pokémon another window released answers not found, and the menu closes', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'MOVE TO PC')
  const s = w.saveNow()
  w.store.set('save', { ...s, party: s.party.slice(0, 1) })
  await choose(band, 'YES, MOVE IT')
  expect(last(w.toasts)).toBe('No Pokémon with that id in your party.')
  expect(await isMenuOpen(band)).toBe(false)
})

test('a minute without input closes the menu', SLOW, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  for (let t = 0; t < MENU_IDLE_MS - 1000; t += 1000) await w.clock.advance(1000)
  expect(await isMenuOpen(band)).toBe(true)
  for (let t = 0; t < 2000 && (await isMenuOpen(band)); t += 250) await w.clock.advance(250)
  expect(await isMenuOpen(band)).toBe(false)
})

test('with the clock set back an hour the menu still closes by itself', SLOW, async ($, on) => {
  let back = 0
  on('clock.now', async (_$, e, next) => ({ value: (await next(e)).value - back }))
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  expect(await isMenuOpen(band)).toBe(true)
  back = 3_600_000
  for (let t = 0; t < MENU_IDLE_MS + 2000 && (await isMenuOpen(band)); t += 1000) await w.clock.advance(1000)
  expect(await isMenuOpen(band)).toBe(false)
})

test('no wild visitor comes while a menu is open', SLOW, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  const appeared = () => w.toasts.filter(t => /Wild .+! Click it to throw a ball\.$/.test(t))
  // An agent at work keeps the party from dozing off, which would hold visitors back too.
  await $.agent.mood({ mood: 'turn-start' })
  await clickOn(band, EEVEE[0], w.clock)
  // Past the first visitor's time, the menu kept open by the pointer.
  for (let t = 0; t < 11 * 60_000; t += 30_000) {
    await band.post({ act: { hover: 0 } }, { in: 'menu' })
    await w.clock.advance(30_000)
  }
  expect(await isMenuOpen(band)).toBe(true)
  expect(appeared()).toEqual([])
  await choose(band, 'CANCEL')
  for (let i = 0; i < 40 && !appeared().length; i++) await w.clock.advance(250)
  expect(appeared()).toHaveLength(1)
})

test('an evolution screen that starts mid-turn closes the open menu', SLOW, async ($, on) => {
  const charmander = member('charmander', { xp: xpForLevel(16) - 5, next: [lv('charmeleon', 16)] })
  const saved = { ...emptySave(), evolution: 'auto', party: [member('pikachu'), charmander] } as Save
  // Tall enough for the evolution screen, which needs 8 rows.
  const tall = [halves(...CHARMANDER), halves(...CHARMANDER)].join('\n')
  const sprites = { ...net().sprites, charmander: tall, charmeleon: tall }
  const w = await begin($ as never, on as never, saved, undefined, undefined, { ...net(), sprites })
  await cmd($, 'pokemon', 'party')
  const band = await mountBand($, 30, 140)
  await clickOn(band, PIKA[0], w.clock)
  expect(await isMenuOpen(band)).toBe(true)
  await commit($)
  // The screen draws alone; the evolution is told once it has played, and the band comes back with no menu.
  for (let i = 0; i < 40 && (await isMenuOpen(band)); i++) await w.clock.advance(100)
  expect(await band.node('menu')).toBeNull()
  expect((await band.screen.findAll({ type: 'Raster' })).length).toBe(1)
  const told = () => w.toasts.some(t => t.includes('evolved into Charmeleon'))
  for (let i = 0; i < 150 && !told(); i++) await w.clock.advance(100)
  expect(told()).toBe(true)
  expect(await isMenuOpen(band)).toBe(false)
})

test('a click on a dozing Pokémon wakes the party as any click does, and opens its menu', KIT, async ($, on) => {
  // Eevee alone: asleep nobody moves, so another dozing in front of it would hide it for good.
  const { w, band } = await setUp($ as never, on as never, { ...emptySave(), party: [member('eevee')] })
  expect(await cmd($, 'pokemon-play', 'sleep')).toBeDefined()
  await w.clock.advance(500)
  // Asleep, it is drawn dimmer.
  const DOZING = 0x008000
  const at = await cellIn(band, DOZING)
  expect(at).not.toBeNull()
  expect(await cellIn(band, EEVEE[0])).toBeNull()
  await band.pointer({ ...at })
  await w.clock.advance(500)
  expect(await isMenuOpen(band)).toBe(true)
  expect(await cellIn(band, EEVEE[0])).not.toBeNull()
})

// ── What the menu names, and when it opens ──

const chainsOf = (...names: string[]) => Object.fromEntries(names.map(n => [n, ALL_CHAINS[CHAIN_OF[n] ?? -1]]))
const spriteOf = (species: string) => ({ [species]: halves(...CHARMANDER) })
const READY = [
  ['koffing', 35, 'galar', 'WEEZING (GALAR)', 'galar'],
  ['koffing', 35, undefined, 'WEEZING', 'regular'],
  ['quilava', 36, 'hisui', 'TYPHLOSION (HISUI)', 'hisui'],
  ['quilava', 36, undefined, 'TYPHLOSION', 'regular'],
  // At night there is only the one of Alola.
  ['cubone', 28, undefined, 'MAROWAK (ALOLA)', 'alola'],
] as const
for (const [species, at, region, row, form] of READY)
  test(`${species} in region ${region}: menu, command and by itself make the same ${row}`, SLOW, async ($, on) => {
    const saved = (extra: Partial<Save>): Save => ({
      ...emptySave(),
      ...(region ? { region } : {}),
      party: [member('pikachu', { next: [] }), member(species, { id: 'x', xp: xpForLevel(at) })],
      ...extra,
    })
    const world: Net = {
      ...net(),
      now: hourAt(23),
      list: JSON.stringify(ALL),
      chains: chainsOf(species),
      genderRates: {},
      sprites: { pikachu: halves(...PIKA), ...spriteOf(species) },
    }
    const w = await begin($ as never, on as never, saved({}), undefined, undefined, world)
    const evolved = () => w.saveNow().party.find(m => m.id === 'x')!
    const wait = async (done: () => boolean) => {
      for (let i = 0; i < 200 && !done(); i++) await w.clock.advance(250)
      expect(done()).toBe(true)
    }
    await wait(() => w.toasts.some(t => t.includes('ready to evolve')))
    const band = await mountBand($, 30, 140)
    await cmd($, 'pokemon-play', 'day')
    await clickOn(band, CHARMANDER[0], w.clock)
    await choose(band, 'EVOLVE')
    expect(await menuText(band)).toContain(`EVOLVE INTO ${row} NOW`)
    await choose(band, 'EVOLVE INTO')
    await wait(() => evolved().species !== species)
    const byMenu = [evolved().species, evolved().form]
    expect(byMenu[1]).toBe(form)
    // The command, then left to itself, each from the save as it was.
    for (const how of [`evolve ${species}`, 'evolve auto']) {
      w.store.set('save', saved({}))
      await wait(() => evolved().species === species && evolved().next !== undefined)
      // With no region chosen and two forms to pick from, the command asks which.
      if ((await cmd($, 'pokemon', how)).includes('Pick one')) await cmd($, 'pokemon', `${how} ${byMenu[0]}`)
      await wait(() => evolved().species !== species)
      expect([how, evolved().species, evolved().form]).toEqual([how, ...byMenu])
    }
  })

for (const [region, name, form] of [
  ['alola', 'Raichu (Alola)', 'alola'],
  [undefined, 'Raichu', 'regular'],
] as const)
  test(`in region ${region} the Bag's row of a Thunder Stone says ${name}, which it makes`, SLOW, async ($, on) => {
    const saved = {
      ...emptySave(),
      ...(region && { region }),
      party: [member('pikachu'), member('eevee', { next: [] })],
      bag: { 'thunder-stone': 1 },
    } as Save
    const world = { ...net(), list: JSON.stringify(ALL), chains: chainsOf('pikachu'), genderRates: {} }
    const w = await begin($ as never, on as never, saved, undefined, undefined, world)
    await cmd($, 'pokemon', 'party')
    const band = await mountBand($, 30, 140)
    for (let i = 0; i < 40 && !w.saveNow().party[0]!.next; i++) await w.clock.advance(250)
    await clickOn(band, PIKA[0], w.clock)
    await choose(band, 'ITEM')
    expect((await menuText(band)).match(/→ [A-Z][a-z]+( \(\w+\))?/)?.[0]).toBe(`→ ${name}`)
    await choose(band, 'Thunder Stone')
    for (let i = 0; i < 200 && w.saveNow().party[0]!.species === 'pikachu'; i++) await w.clock.advance(250)
    expect([w.saveNow().party[0]!.species, w.saveNow().party[0]!.form]).toEqual(['raichu', form])
  })

test('a Pokémon clicked beside an open Mart or question opens no menu, then or later', SLOW, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  for (const [open, key] of [
    ['mart', 'mart'],
    ['restart', 'dialog'],
  ] as const) {
    await cmd($, 'pokemon', open)
    expect(await band.node(key)).not.toBeNull()
    await clickOn(band, EEVEE[0], w.clock)
    await band.post({ act: 'close' }, { in: key })
    expect([await band.node(key), await isMenuOpen(band)]).toEqual([null, false])
    await w.clock.advance(1000)
    expect(await isMenuOpen(band)).toBe(false)
  }
})

test('a menu open as the strip is hidden is gone when it shows again', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  await clickOn(band, EEVEE[0], w.clock)
  expect(await isMenuOpen(band)).toBe(true)
  await $.ui.mount({
    surface: 'terminal',
    component: 'AbovePrompt',
    place: 'strip',
    props: { maxRows: 14, bodyColumns: 0 },
  } as never)
  await w.clock.advance(61_000)
  expect(await isMenuOpen(band)).toBe(false)
})

test('with no one in the party a wild visitor has its size', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, { ...emptySave(), party: [] })
  await cmd($, 'pokemon-play', 'day')
  await cmd($, 'pokemon-play', 'wild eevee')
  const drawn = async () => (await band.picture()).pixels.filter(c => EEVEE.includes(c as never)).length
  let most = 0
  for (let i = 0; i < 60; i++) {
    await w.clock.advance(100)
    most = Math.max(most, await drawn())
  }
  // All 4 by 8 pixels of its picture.
  expect(most).toBe(32)
})

// A write that fails: nothing was stored, or no answer came and it may have been (src/herdr/shared.ts).
const UNSURE = 'it may have been saved, but no answer came'
const failing = (name: string, message: string) => (key: string) => {
  if (key === 'save') throw Object.assign(new Error(message), { name })
}

for (const [name, message] of [
  ['Error', 'No space left on device'],
  ['Unsure', UNSURE],
] as const)
  test(`a catch and a menu choice whose write ends in "${message}" say so`, SLOW, async ($, on) => {
    const { w, band } = await setUp($ as never, on as never, pair())
    await clickOn(band, EEVEE[0], w.clock)
    await choose(band, 'RELEASE')
    w.net.beforeSet = failing(name, message)
    await choose(band, 'YES')
    await w.clock.advance(1000)
    expect(w.toasts.at(-1)).toBe(`Couldn't do that: ${message}`)
    delete w.net.beforeSet
    await cmd($, 'pokemon-play', 'day')
    await cmd($, 'pokemon-play', 'wild caterpie')
    const caterpie = async () => {
      for (let i = 0; i < 40; i++) {
        const at = await cellIn(band, 0x30c030)
        if (at) return at
        await w.clock.advance(100)
      }
      return null
    }
    const at = (await caterpie())!
    await lucky(() => band.pointer(at))
    w.net.beforeSet = failing(name, message)
    await w.clock.advance(12_000)
    if (name === 'Unsure') expect(await caterpie()).toBeNull()
    delete w.net.beforeSet
    expect(w.saveNow().party.map(m => m.species)).toEqual(['pikachu', 'eevee'])
    if (name === 'Unsure') {
      // Nobody can say yet: the ball wobbles on, and shuts once the save has it.
      expect(w.toasts.at(-1)).toContain('Wild ')
      await w.clock.advance(4000)
      expect(w.saveNow().party.map(m => m.species)).toEqual(['pikachu', 'eevee', 'caterpie'])
      expect(w.toasts.filter(t => t.startsWith('Gotcha'))).toHaveLength(1)
      return
    }
    // Told once.
    expect(w.toasts.slice(w.toasts.findLastIndex(t => t.includes('Wild ')) + 1)).toEqual([
      "Caterpie couldn't be kept: the save can't be written now.",
    ])
    // It is back, and the next ball catches it.
    const back = (await caterpie())!
    await lucky(() => band.pointer(back))
    await w.clock.advance(12_000)
    expect(w.saveNow().party.map(m => m.species)).toEqual(['pikachu', 'eevee', 'caterpie'])
  })

test('SUMMARY and the question before a release say that one is shiny', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair({}, { isShiny: true }))
  await clickOn(band, EEVEE[0], w.clock)
  await choose(band, 'SUMMARY')
  expect(await menuText(band)).toContain('#133 · Shiny Eevee · Normal')
  await choose(band, 'back')
  await choose(band, 'RELEASE')
  expect(await menuText(band)).toContain('Release your shiny EEVEE back to the wild?')
})

test('work done before the next look finds one an older version caught at its level already', KIT, async ($, on) => {
  const { w, band } = await setUp($ as never, on as never, pair())
  const [pikachu, eevee] = w.saveNow().party
  w.store.set('save', { ...w.saveNow(), party: [pikachu, { ...eevee, xp: 0 }] })
  await ($ as any).agent.earn({ xp: 1, isWork: false })
  await clickOn(band, EEVEE[0], w.clock)
  const at = startLevel({ id: eevee!.id, species: 'eevee', form: 'regular' })
  expect(await menuText(band)).toContain(`Lv${at} `)
})

for (const [name, message] of [
  ['Error', 'No space left on device'],
  ['Away', 'nobody there'],
  ['Unsure', UNSURE],
] as const)
  test(`an evolution asked for whose write ends in "${message}" says so to who asked, once`, SLOW, async ($, on) => {
    const party = [member('pikachu', { xp: xpForLevel(30) }), member('eevee')]
    const saved = { ...emptySave(), party, bag: { 'water-stone': 1 }, evolution: 'manual' as const }
    const { w, band } = await setUp($ as never, on as never, saved)
    await w.clock.advance(12_000)
    const why = (who: string) => `${who} couldn't evolve right now: ${message}`
    for (const [line, who] of [
      ['evolve pikachu', 'Pikachu'],
      ['give water-stone eevee', 'Eevee'],
    ] as const) {
      w.toasts.length = 0
      w.net.beforeSet = failing(name, message)
      expect(await cmd($, 'pokemon', line)).toBe(why(who))
      await w.clock.advance(3000)
      expect(w.toasts).toEqual([])
    }
    delete w.net.beforeSet
    await clickOn(band, PIKA[0], w.clock)
    await choose(band, 'EVOLVE')
    w.net.beforeSet = failing(name, message)
    await choose(band, 'EVOLVE INTO RAICHU NOW')
    await w.clock.advance(3000)
    expect(w.toasts).toEqual([why('Pikachu')])
    expect(w.saveNow().party.map(m => m.species)).toEqual(['pikachu', 'eevee'])
  })

test(
  'one whose evolution was saved, though no answer came, evolves on the screen all the same',
  SLOW,
  async ($, on) => {
    const party = [member('pikachu', { xp: xpForLevel(30) }), member('eevee')]
    const { w, band } = await setUp($ as never, on as never, { ...emptySave(), party, evolution: 'manual' })
    await w.clock.advance(12_000)
    const set = w.store.set.bind(w.store)
    w.store.set = (key, value) => {
      set(key, value)
      if (key !== 'save') return w.store
      w.store.set = set
      return failing('Unsure', UNSURE)(key) ?? w.store
    }
    await cmd($, 'pokemon', 'evolve pikachu')
    expect(w.saveNow().party[0]?.species).toBe('raichu')
    const isPlaying = async () => (await band.screen.findAll({ type: 'Raster' })).length > 0
    let isSeen = false
    for (let i = 0; i < 40 && !isSeen; i++) {
      await w.clock.advance(100)
      await band.redraw()
      isSeen = await isPlaying()
    }
    expect(isSeen).toBe(true)
  },
)
