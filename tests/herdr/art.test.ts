import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import { ICONS } from '../../src/game/item-icons'
import { SPECIES } from '../../src/game/species-data'
import { createArt } from '../../src/herdr/art'
import type { Art, PictureOf } from '../../src/herdr/art'
import { COMMIT, FEMALE, FORMS, ITEMS } from '../../src/herdr/art-forms'

const FOLDER = 'mods/pokemon-pictures'
const ART = 'data/pokemon/claude-code-pokemon/art'
const START = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
const END = Buffer.from('0000000049454e44ae426082', 'hex')
const png = (bytes = 100, width = 512, height = width) => {
  const sides = Buffer.alloc(8)
  sides.writeUInt32BE(width)
  sides.writeUInt32BE(height, 4)
  return Buffer.concat([START, sides, Buffer.alloc(bytes - 36, 7), END])
}
const PATH = `${COMMIT}/sprites/`
const CDN = `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@${PATH}`
const GITHUB = `https://raw.githubusercontent.com/PokeAPI/sprites/${PATH}`
// `code`: curl's own, which is not 0 for an answer that broke off, though the status is 200.
type Answer = { status: number; body?: Buffer; code?: number }

// Herdr's calls, on a folder of its own: the mod's own shell commands run, with a curl that only gives what `web` says.
function home(t: { after(fn: () => void): void }, web: (url: string) => Answer | Promise<Answer>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon art '))
  // A download still under way at the end can write there meanwhile.
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20 }))
  fs.mkdirSync(`${dir}/bin`)
  fs.writeFileSync(
    `${dir}/bin/curl`,
    `#!/bin/sh
echo "$*" >> "$CURLED"
while [ $# -gt 0 ]; do [ "$1" != -o ] || out=$2; shift; done
[ -z "$BODY" ] || cp "$BODY" "$out"
printf %s "$STATUS"
exit $CODE`,
    { mode: 0o755 },
  )
  const asked: string[] = []
  const commands: string[][] = []
  let running = 0
  const host = {
    dataDir: `${dir}/data/pokemon`,
    time: 1_000_000,
    now: () => host.time,
    async exec(cmd: string, args: string[]) {
      commands.push(args)
      const env: Record<string, string> = { PATH: `${dir}/bin:${process.env.PATH}`, CURLED: `${dir}/curled` }
      const url = args.find(arg => arg.startsWith('https://'))
      if (url) {
        // A file of its own: several start at once, and one would copy what the next is just writing.
        const nth = asked.push(url.replace(CDN, '').replace(GITHUB, 'github ').replace('pokemon/other/', ''))
        const { status, body, code = 0 } = await web(asked.at(-1)!)
        env.CODE = String(code)
        env.STATUS = String(status).padStart(3, '0')
        if (body) fs.writeFileSync((env.BODY = `${dir}/body-${nth}`), body)
      }
      running++
      return new Promise<{ code: number; stdout: string }>(resolve =>
        execFile(cmd, args, { env, encoding: 'utf8' }, (err, stdout) => {
          running--
          resolve({ code: Number(err?.code ?? 0), stdout })
        }),
      )
    },
  }
  const list = (folder: string) =>
    fs.existsSync(`${dir}/${folder}`)
      ? fs
          .readdirSync(`${dir}/${folder}`, { recursive: true, encoding: 'utf8' })
          .filter(it => /\.\w+$/.test(it))
          .sort()
      : []
  return {
    dir,
    host,
    asked,
    commands,
    running: () => running,
    art: windowed(createArt(host, dir)),
    wraps: () => list(FOLDER),
    kept: () => list(ART),
  }
}
type Home = ReturnType<typeof home>
// As a window does: it draws the same again once there is news, and not once it is closed.
function windowed(art: Art): Art {
  type Asked = [string | undefined, ...Parameters<PictureOf>]
  let asked: Asked[] = []
  let seen = 0
  return {
    ...art,
    close() {
      asked = []
      return art.close()
    },
    clear() {
      asked = []
      return art.clear()
    },
    draw(place) {
      asked = place === undefined ? [] : asked.filter(([at]) => at !== place)
      const picture = art.draw(place)
      return (id, wanted) => {
        asked.push([place, id, wanted])
        return picture(id, wanted)
      }
    },
    make() {
      art.make()
      if (art.changes() === seen) return
      seen = art.changes()
      for (const place of new Set([undefined, ...asked.map(([at]) => at)])) {
        const picture = art.draw(place)
        for (const [at, id, wanted] of asked) if (at === place) picture(id, wanted)
      }
    },
  }
}

// Beats until `done`, 15 s at most: each picture starts programs, which a busy computer takes its time for.
async function until({ art }: Home, done: () => unknown) {
  for (let i = 0; i < 1500 && !done(); i++) {
    art.make()
    await sleep(10)
  }
  assert.ok(done(), `never came: ${done}`)
}
// Each beat lasts until the programs it started have ended, or on a busy computer their answers would come after a later one.
async function beats({ art, running }: Home, n = 15) {
  for (let i = 0; i < n; i++) {
    art.make()
    do await sleep(10)
    while (running())
  }
}
const show = ({ art }: Home, names: string[], size = 64) => {
  const picture = art.draw()
  return names.map(name => picture(name, { size }))
}
const fine = () => ({ status: 200, body: png() })
const ALL = Object.keys(SPECIES)

test('a picture is not there yet, then a file that holds the whole PNG at the size asked for, and that is told once made and once loaded', async t => {
  const h = home(t, fine)
  assert.deepEqual(show(h, ['charizard']), [''])
  assert.equal(h.commands.length, 0, 'a render starts nothing')
  await until(h, () => h.art.changes())
  assert.deepEqual(show(h, ['charizard']), [null])
  await until(h, () => h.art.changes() > 1)
  assert.deepEqual(show(h, ['charizard']), [null], 'its sign stays until Herdr has loaded it')
  assert.equal(h.art.loading().length, 1)
  await until(h, () => h.art.changes() > 2)
  const [file] = show(h, ['charizard'])
  assert.match(file!, /^mods\/pokemon-pictures\/art-\d+\/[\w-]+\.svg$/)
  assert.equal(
    fs.readFileSync(`${h.dir}/${file}`, 'utf8'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 512 512"><image width="512" height="512" href="data:image/png;base64,${png().toString('base64')}"/></svg>`,
  )
  assert.deepEqual(h.asked, ['home/6.png'])
  assert.deepEqual([h.kept(), h.wraps().length], [['6.png'], 1], 'nothing half made is left')
  await beats(h)
  assert.equal(h.art.changes(), 3)
  show(h, ['charizard'], 240)
  await until(h, () => show(h, ['charizard'], 240)[0])
  assert.equal(h.asked.length, 1, 'another size needs no other download')
})

test('a picture takes the place of the one of another size once Herdr has loaded it, and never leaves the place empty', async t => {
  const h = home(t, fine)
  keep(h, [[6, 100, 1]])
  const art = createArt(h.host, h.dir)
  const both = () => {
    const picture = art.draw()
    return [64, 240].map(size => picture('charizard', { size }))
  }
  const step = async (done: () => unknown) => {
    for (let i = 0; i < 1500 && !done(); i++) (art.make(), await sleep(10))
    assert.ok(done())
  }
  art.draw()('charizard', { size: 64 })
  await step(() => art.loading().length === 1)
  assert.deepEqual([art.draw()('charizard', { size: 64 })], art.loading(), 'at once where nothing is yet')
  await step(() => !art.loading().length)
  const [first, stand] = both()
  assert.ok(first)
  assert.equal(stand, first)
  await step(() => art.loading().length)
  const [large] = art.loading()
  assert.deepEqual(both(), [first, first])
  for (let i = 0; i < 20; i++) art.make()
  assert.deepEqual(both(), [first, first])
  const changes = art.changes()
  art.make()
  assert.notEqual(art.changes(), changes, 'and the window is told to draw it')
  assert.deepEqual(both(), [first, large])
  assert.deepEqual(art.loading(), [])
  assert.equal(art.draw()('charizard', { size: 240, ink: '#123456' }), '', 'never in another colour')
})

test('files made at once each have a folder of their own, also when all have been used', async t => {
  const h = home(t, fine)
  keep(
    h,
    ALL.slice(0, 160).map((_, i) => [i + 1, 100, 1]),
  )
  const folders = (names: string[]) => names.map(name => name.slice(0, name.indexOf('/')))
  await until(h, () => show(h, ALL.slice(0, 124)).every(Boolean))
  assert.equal(new Set(folders(h.wraps())).size, 124)
  const before = h.wraps()
  // Four are free; then those longest out of sight are shared, never by two new ones.
  await until(h, () => show(h, ALL.slice(130, 146)).every(Boolean))
  const made = h.wraps().filter(name => !before.includes(name))
  assert.equal(made.length, 16)
  assert.equal(new Set(folders(made)).size, 16)
})

test("curl is never told a folder's name: the one of Git for Windows opens none with letters the PC's code page lacks", async t => {
  const h = home(t, fine)
  show(h, ['charizard'])
  await until(h, () => show(h, ['charizard'])[0])
  assert.match(fs.readFileSync(`${h.dir}/curled`, 'utf8'), / -o 6\.png\.\d+\.part /)
  assert.deepEqual(h.kept(), ['6.png'], 'nothing half made is left')
})

test('a picture is asked for over https alone, wherever the site leads, and one too large is not taken', async t => {
  const h = home(t, fine)
  show(h, ['charizard'])
  await until(h, () => show(h, ['charizard'])[0])
  const flags = fs.readFileSync(`${h.dir}/curled`, 'utf8')
  assert.match(flags, / --proto =https /)
  assert.match(flags, / --max-filesize 4M /)
})

test('a kept file of any length is known as whole, and one without its last byte as broken', async t => {
  const h = home(t, () => ({ status: 0 }))
  const names = ALL.slice(0, 6)
  fs.mkdirSync(`${h.dir}/${ART}`, { recursive: true })
  names.forEach((_, i) => {
    const whole = png(100 + (i % 3))
    fs.writeFileSync(`${h.dir}/${ART}/${i + 1}.png`, i < 3 ? whole : whole.subarray(0, -1))
  })
  await until(h, () => show(h, names).slice(0, 3).every(Boolean) && h.kept().length === 3)
  await beats(h)
  const paths = show(h, names)
  assert.deepEqual(paths.slice(3), [null, null, null])
  for (const i of [0, 1, 2])
    assert.ok(fs.readFileSync(`${h.dir}/${paths[i]}`, 'utf8').endsWith(`,${png(100 + i).toString('base64')}"/></svg>`))
})

test('a silhouette is a file of its own in its colour, never the one in full colour while it is being made', async t => {
  const h = home(t, fine)
  const [dark, light] = ['#141217', '#b6b5b8']
  const mew = (ink?: string) => h.art.draw()('mew', { size: 64, ...(ink ? { ink: ink as `#${string}` } : {}) })
  await until(h, () => mew())
  const colour = mew()
  assert.equal(mew(dark), '')
  await until(h, () => mew(dark))
  const shape = mew(dark)
  assert.notEqual(shape, colour)
  assert.match(
    fs.readFileSync(`${h.dir}/${shape}`, 'utf8'),
    /flood-color="#141217".*<image width="512" height="512" filter="url\(#ink\)" href="data:image\/png;base64,/,
  )
  assert.equal(mew(light), '', 'another theme has another')
  await until(h, () => mew(light))
  await beats(h, 30)
  assert.deepEqual([h.wraps().length, h.asked.length], [1, 1])
})

test('forms and shinies have the names their files have, and a stranger none', async t => {
  const h = home(t, fine)
  const picture = h.art.draw()
  picture('charizard', { size: 64, form: 'mega-x', isShiny: true })
  // A form this version doesn't know may look like anything: no picture of another stands for it.
  assert.equal(picture('charizard', { size: 64, form: '"; touch hacked; "' }), null)
  assert.equal(picture('unown', { size: 64, form: 'constructor' }), null)
  assert.equal(picture('futuremon', { size: 64 }), null)
  assert.equal(picture('constructor', { size: 64 }), null)
  await until(h, () => h.wraps().length === 1)
  assert.deepEqual(h.asked, ['home/shiny/10034.png'])
  assert.deepEqual(h.kept(), ['10034-shiny.png'])
  // The game draws these as the core of that colour, without its shell.
  for (const colour of ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'])
    assert.equal(FORMS.minior![`${colour}-gen7`], FORMS.minior![colour])
  for (const [species, forms] of Object.entries(FORMS))
    for (const [form, file] of Object.entries(forms)) {
      assert.ok(SPECIES[species]?.forms[form], `${species} ${form}`)
      assert.match(file, /^\d+(-[a-z-]+)?$/)
    }
})

test('without a HOME render the official artwork is taken, then the strip picture, never another form', async t => {
  const h = home(t, url =>
    url.startsWith('https://gitlab') ? { status: 200, body: Buffer.from(SPRITE) } : { status: 404 },
  )
  h.art.draw()('charizard', { size: 64, form: 'mega-x' })
  await until(h, () => h.wraps().length)
  const both = (...files: string[]) => files.flatMap(file => [file, `github ${file}`])
  assert.deepEqual(h.asked, [
    ...both('home/10034.png', 'official-artwork/10034.png'),
    `${sprites}regular/charizard-mega-x`,
  ])
  show(h, ['pikachu'])
  await until(h, () => h.asked.length === 10)
  await beats(h)
  h.host.time += 3_600_000
  await beats(h)
  assert.deepEqual(
    h.asked.slice(5),
    [...both('home/25.png', 'official-artwork/25.png'), `${sprites}regular/pikachu`],
    'not asked again',
  )
})

test('a 404 of the first site alone is not believed, and one of both only until the window is closed', async t => {
  let isGone = true
  const h = home(t, url => (isGone && !url.startsWith('github') ? { status: 404 } : { status: 200, body: png(111) }))
  const mega = () => h.art.draw()('charizard', { size: 64, form: 'mega-x' })
  await until(h, mega)
  assert.deepEqual(h.asked, ['home/10034.png', 'github home/10034.png'])
  const none = home(t, () => (isGone ? { status: 404 } : fine()))
  show(none, ['mew'])
  await until(none, () => none.asked.length === 4)
  await beats(none)
  isGone = false
  await none.art.close()
  await until(none, () => show(none, ['mew'])[0])
  assert.equal(none.asked.at(-1), 'home/151.png')
})

test('a female has the picture of her own where there is one, shiny too, and else the usual one', async t => {
  const h = home(t, url => (url.endsWith('female/3.png') ? { status: 404 } : fine()))
  const picture = h.art.draw()
  picture('unfezant', { size: 64, gender: 'female' })
  picture('unfezant', { size: 64, gender: 'male' })
  picture('unfezant', { size: 64, gender: 'female', isShiny: true })
  picture('sneasel', { size: 64, gender: 'female', form: 'hisui' })
  picture('mew', { size: 64, gender: 'female' })
  picture('pikachu', { size: 64, gender: null })
  await until(h, () => h.wraps().length === 6)
  assert.deepEqual(h.asked.sort(), [
    'home/151.png',
    'home/25.png',
    'home/521.png',
    'home/female/10235.png',
    'home/female/521.png',
    'home/shiny/female/521.png',
  ])
  assert.ok(h.kept().includes('521-female-shiny.png'))
  h.art.draw()('venusaur', { size: 64, gender: 'female' })
  await until(h, () => h.kept().includes('3-female.png'))
  assert.equal(h.asked.at(-1), 'home/3.png')
  assert.equal([...FEMALE].filter(file => Number(file) <= ALL.length).length, 101)
})

test('an item has its picture the same way, and a ticket and a stranger have none', async t => {
  const h = home(t, url => (url.includes('everstone') ? { status: 404 } : { status: 200, body: png(100, 88, 90) }))
  const none = ['ticket-johto', 'constructor', '../fire-stone', 'fire-stone"; touch hacked; "']
  await until(h, () => show(h, ['fire-stone', 'mew', 'everstone', ...none])[0] && h.asked.length === 4)
  await beats(h)
  assert.deepEqual(h.asked.sort(), [
    'github items/dream-world/everstone.png',
    'home/151.png',
    'items/dream-world/everstone.png',
    'items/dream-world/fire-stone.png',
  ])
  assert.deepEqual(h.kept(), ['151.png', 'item-fire-stone.png'])
  assert.deepEqual(show(h, ['everstone', ...none]).filter(Boolean), [])
  await h.art.close()
  await until(h, () => show(h, ['fire-stone'], 130)[0])
  assert.equal(h.asked.length, 4, 'kept for the next window')
  await h.art.clear()
  assert.deepEqual([h.kept(), h.wraps()], [[], []])
  assert.deepEqual(Object.keys(ITEMS), Object.keys(ICONS))
  for (const id of Object.keys(ITEMS)) assert.ok(!SPECIES[id], id)
})

test('of a small picture only what is drawn shows, each of its pixels as many whole ones of the screen wide', async t => {
  const h = home(t, fine)
  let was: (string | null)[] = []
  const small = Object.entries(ITEMS).flatMap(([id, crop]) => (crop ? [{ id, ...crop }] : []))
  assert.equal(small.length, 15)
  for (const size of [40, 130]) {
    const names = small.map(({ id }) => id)
    await until(h, () => show(h, names, size).every(file => file && !was.includes(file)))
    const files = (was = show(h, names, size))
    small.forEach(({ id, side, box, pixel }, i) => {
      const svg = fs.readFileSync(`${h.dir}/${files[i]}`, 'utf8')
      const head =
        /^<svg [^>]* width="(\d+)" height="(\d+)" viewBox="([^"]+)"><image width="(\d+)" height="(\d+)"(.*) href=/
      const [, width, height, view, ...image] = head.exec(svg)!
      assert.deepEqual([width, height, ...image.slice(0, 2)].map(Number), [size, size, side, side], id)
      assert.equal(image[2], pixel ? ' image-rendering="optimizeSpeed"' : '', id)
      if (!pixel) return assert.equal(view, box.join(' '), id)
      const [x, y, across, down] = view!.split(' ').map(Number) as [number, number, number, number]
      const [left, top, wide, high] = box
      const scale = (2 * size) / across
      assert.equal(across, down)
      for (const n of [scale * pixel, (left - x) * scale, (top - y) * scale])
        assert.ok(Math.abs(n - Math.round(n)) < 1e-6 && n > -1e-6, `${id} at ${size}: ${n}`)
      assert.ok(left + wide <= x + across + 1e-6 && top + high <= y + down + 1e-6, `${id} at ${size} is cut off`)
      assert.ok(Math.max(wide, high) > across / 2, `${id} at ${size} is small`)
    })
  }
  assert.ok(h.asked.includes('items/tart-apple.png'))
  assert.equal(h.asked.length, 15)
})

test('8 downloads at once, the newest wish first, and those scrolled away never', async t => {
  const waiting: (() => void)[] = []
  const h = home(t, () => new Promise(resolve => waiting.push(() => resolve(fine()))))
  show(h, ALL.slice(0, 14))
  await until(h, () => waiting.length === 8)
  await beats(h)
  assert.deepEqual(
    h.asked,
    [1, 2, 3, 4, 5, 6, 7, 8].map(n => `home/${n}.png`),
  )
  show(h, [...ALL.slice(8, 10), ...ALL.slice(20, 22)])
  for (const go of waiting) go()
  await until(h, () => waiting.length === 12)
  assert.deepEqual(h.asked.slice(8), ['home/21.png', 'home/22.png', 'home/9.png', 'home/10.png'])
  for (const go of waiting) go()
  await until(h, () => show(h, [ALL[8]!])[0])
  await beats(h)
  assert.equal(h.asked.length, 12)
})

test("one kept from before leaves its place empty for a moment, one that isn't there or is broken has its mark", async t => {
  let status = 0
  const h = home(t, () => ({ status, body: png() }))
  keep(h, [
    [1, 100, 1],
    [2, 99, 1],
  ])
  const seen = new Map<string, unknown[]>()
  const look = () =>
    show(h, ['bulbasaur', 'ivysaur', 'mew']).forEach((path, i) => {
      const was = seen.get(`${i}`) ?? []
      const now = path && 'picture'
      if (was.at(-1) !== now) seen.set(`${i}`, [...was, now])
    })
  const come = (n: number) =>
    until(h, () => {
      const changes = h.art.changes()
      if (changes !== drawn) (look(), (drawn = changes))
      return seen.get(`${n}`)?.at(-1) === 'picture'
    })
  // Drawn again only when told to, as the window is.
  let drawn = h.art.changes()
  look()
  await come(0)
  await beats(h, 40)
  if (h.art.changes() !== drawn) (look(), (drawn = h.art.changes()))
  assert.deepEqual(
    [...seen.values()],
    [
      ['', 'picture'],
      ['', null],
      ['', null],
    ],
  )
  status = 200
  h.host.time += 60_000
  await come(1)
  await come(2)
  assert.deepEqual(
    [...seen.values()],
    [
      ['', 'picture'],
      ['', null, 'picture'],
      ['', null, 'picture'],
    ],
    'and no blink',
  )
})

test('one kept from before that no file can be made of has its mark until it is tried again, and so when nothing can be listed', async t => {
  const h = home(t, () => ({ status: 0 }))
  keep(h, [[1, 100, 1]])
  for (const [what, changes] of [
    ['<svg', 2],
    ['ls -tn', 1],
  ] as const) {
    const exec: typeof h.host.exec = async (cmd, args) =>
      args.some(arg => arg.includes(what)) ? { code: 1, stdout: '' } : h.host.exec(cmd, args)
    const it = { ...h, art: windowed(createArt({ ...h.host, exec }, h.dir)) }
    assert.deepEqual(show(it, ['bulbasaur']), [''])
    await until(it, () => show(it, ['bulbasaur'])[0] === null)
    assert.equal(it.art.changes(), changes, 'and the window is told to draw it')
  }
})

test('the large picture of the one chosen comes before those of the list, which asks after it', async t => {
  const h = home(t, fine)
  show(h, ['mew'], 244)
  const row = h.art.draw('list')
  for (const name of ALL.slice(0, 30)) row(name, { size: 76 })
  await until(h, () => h.asked.length)
  assert.equal(h.asked[0], 'home/151.png')
})

test('a list that draws itself again leaves the wishes of the rest of the window', async t => {
  const h = home(t, fine)
  h.art.draw()('mew', { size: 240 })
  h.art.draw('list')('pikachu', { size: 64 })
  h.art.draw('list')('eevee', { size: 64 })
  await until(h, () => h.wraps().length === 2)
  assert.deepEqual(h.asked.sort(), ['home/133.png', 'home/151.png'])
})

const BAD = [
  ['a server that fails', { status: 500, body: Buffer.from('no') }],
  ['half a picture', { status: 200, body: png().subarray(0, 60) }],
  ['a login page', { status: 200, body: Buffer.from('<html>') }],
  ['an empty answer', { status: 200, body: Buffer.alloc(0) }],
  ['too wide a picture', { status: 200, body: png(100, 1025, 512) }],
  ['too high a picture', { status: 200, body: png(100, 512, 65_536) }],
] as const
for (const [what, answer] of BAD)
  test(`${what}: nothing is kept, the other site is asked, and both again after a minute or on opening again`, async t => {
    let now: Answer = fine()
    const h = home(t, () => now)
    show(h, ['mew'])
    await until(h, () => show(h, ['mew'])[0])
    now = answer
    show(h, ['mew', 'pikachu'])
    await until(h, () => h.asked.length === 3)
    await beats(h)
    assert.deepEqual(h.asked.slice(1), ['home/25.png', 'github home/25.png'])
    assert.deepEqual(h.kept(), ['151.png'])
    assert.equal(show(h, ['mew', 'pikachu']).filter(Boolean).length, 1)
    h.host.time += 60_000
    await until(h, () => h.asked.length === 5)
    await beats(h)
    await h.art.close()
    now = fine()
    await until(h, () => show(h, ['mew', 'pikachu']).every(Boolean))
    assert.deepEqual(h.asked.slice(5), ['home/25.png'])
  })

test('one site failing keeps no picture waiting: it comes from the other at once', async t => {
  for (const [, answer] of BAD) {
    const h = home(t, url => (url.startsWith('github') ? fine() : answer))
    await until(h, () => show(h, ['mew'])[0])
    assert.deepEqual(h.asked, ['home/151.png', 'github home/151.png'])
  }
})

test('one answer that gets stuck while the site gives others comes from the other site, and stops nothing else', async t => {
  let end = () => {}
  const h = home(t, url => {
    h.host.time++
    return url === 'home/1.png' ? new Promise(resolve => (end = () => resolve({ status: 0 }))) : fine()
  })
  await until(h, () => show(h, ALL.slice(0, 5)).slice(1).every(Boolean))
  end()
  await until(h, () => show(h, ALL.slice(0, 5))[0])
  await until(h, () => show(h, ALL.slice(5, 20)).every(Boolean))
  assert.deepEqual(
    h.asked.filter(url => url.startsWith('github')),
    ['github home/1.png'],
  )
})

test('a site that does not answer is left alone for a minute, whatever else is wished for, or until the window opens again', async t => {
  const isUp = { cdn: false, github: true }
  const h = home(t, url => (isUp[url.startsWith('github') ? 'github' : 'cdn'] ? fine() : { status: 0 }))
  await until(h, () => show(h, ALL.slice(0, 20)).every(Boolean))
  const toCdn = () => h.asked.filter(url => !url.startsWith('github')).length
  assert.equal(toCdn(), 8)
  isUp.github = false
  show(h, ALL.slice(20, 60))
  await until(h, () => h.asked.length === 8 + 20 + 8)
  await beats(h)
  assert.equal(h.asked.length, 36, 'offline: the first ones asked, not all 40')
  await h.art.close()
  isUp.cdn = true
  await until(h, () => show(h, ALL.slice(20, 60)).every(Boolean))
  assert.equal(toCdn(), 48)
})

for (const status of [429, 403])
  test(`told ${status} by both, it asks for nothing for a minute, then two, an hour at most, and one that comes ends that`, async t => {
    let now: Answer = { status }
    const h = home(t, () => now)
    keep(h, [[151, 100, 1]])
    // Both are asked once more, up to 8 times each: fewer when the first refusal is there before the last has started.
    const isAskedAgain = async () => {
      const { length } = h.asked
      const isGithub = (url: string) => url.startsWith('github')
      await until(h, () => h.asked.slice(length).some(isGithub) && !h.asked.slice(length).every(isGithub))
      await beats(h)
      assert.ok(h.asked.length <= length + 16, `${h.asked.slice(length)}`)
    }
    show(h, ALL.slice(0, 40))
    await isAskedAgain()
    await until(h, () => show(h, [...ALL.slice(0, 40), 'mew'])[40])
    show(h, ALL.slice(0, 40))
    for (const minutes of [1, 2, 4, 8, 16, 32, 60, 60]) {
      const { length } = h.asked
      // The clock set back lengthens none of them.
      h.host.time -= 24 * 3_600_000
      await beats(h, 1)
      h.host.time += minutes * 60_000 - 1
      await beats(h, 3)
      assert.equal(h.asked.length, length, `${minutes} minutes`)
      h.host.time++
      await isAskedAgain()
    }
    now = fine()
    h.host.time += 3_600_000
    await until(h, () => show(h, ALL.slice(0, 40)).every(Boolean))
    now = { status }
    const { length } = h.asked
    show(h, ALL.slice(50, 60))
    await until(h, () => h.asked.length > length)
    await beats(h)
    h.host.time += 60_000
    const cdn = () => h.asked.filter(url => !url.startsWith('github')).length
    const was = cdn()
    await until(h, () => cdn() > was)
  })

test('a site that has had enough stops itself alone: the other goes on, and an opened window does not ask it early', async t => {
  const h = home(t, url => (url.startsWith('github') ? fine() : { status: 429 }))
  await until(h, () => show(h, ALL.slice(0, 20)).every(Boolean))
  assert.deepEqual(h.asked.filter(url => !url.startsWith('github')).length, 8)
  await h.art.close()
  await until(h, () => show(h, ALL.slice(20, 30)).every(Boolean))
  assert.equal(h.asked.length, 38)
})

test('closed, it starts nothing, its files for Herdr go, and opened again it downloads nothing twice', async t => {
  let go = () => {}
  const h = home(t, url => (url === 'home/25.png' ? new Promise(resolve => (go = () => resolve(fine()))) : fine()))
  await until(h, () => show(h, ['mew', 'pikachu', 'eevee']).filter(Boolean).length === 2)
  await h.art.close()
  const { length } = h.commands
  go()
  await until(h, () => h.kept().includes('25.png'))
  await beats(h)
  assert.equal(h.commands.length, length)
  assert.deepEqual(h.wraps(), [])
  assert.deepEqual(h.kept(), ['133.png', '151.png', '25.png'], 'what was under way is kept')
  assert.deepEqual(show(h, ['mew', 'pikachu']), ['', ''], 'no path of a file that is gone')
  await until(h, () => show(h, ['mew', 'pikachu']).every(Boolean))
  assert.equal(h.asked.length, 3)
})

test('at the close the files stay for the last drawing, which Herdr can still make, and one who shows them is told', async t => {
  const h = home(t, fine)
  await until(h, () => show(h, ['mew', 'eevee']).every(Boolean))
  const [files, changes] = [h.wraps(), h.art.changes()]
  const closed = h.art.close()
  assert.notEqual(h.art.changes(), changes, 'a window that is still there draws again and asks for them anew')
  await sleep(300)
  assert.deepEqual(h.wraps(), files)
  await closed
  assert.deepEqual(h.wraps(), [])
})

test('a picture made anew, for another size or theme, keeps its old file until Herdr has drawn the new one', async t => {
  const h = home(t, fine)
  await until(h, () => show(h, ['mew'])[0])
  const [old] = h.wraps()
  await until(h, () => show(h, ['mew'], 70)[0])
  await sleep(300)
  assert.ok(h.wraps().includes(old!))
  await until(h, () => !h.wraps().includes(old!))
})

test('a file for Herdr still being made at the close goes too', async t => {
  const h = home(t, fine)
  let go: (() => void) | undefined
  const exec: typeof h.host.exec = async (cmd, args) => {
    const done = await h.host.exec(cmd, args)
    if (args.at(-1)!.startsWith('<svg')) await new Promise<void>(resolve => (go = resolve))
    return done
  }
  const art = windowed(createArt({ ...h.host, exec }, h.dir))
  art.draw()('mew', { size: 64 })
  await until({ ...h, art }, () => go)
  await art.close()
  assert.equal(h.wraps().length, 1)
  go!()
  await until(h, () => !h.wraps().length)
  assert.equal(art.draw()('mew', { size: 64 }), '')
})

// Herdr never answers what a copy was waiting for when it closed, nor what it cut off for taking too long.
function lost(h: Home, isLost: () => boolean) {
  const exec: typeof h.host.exec = async (cmd, args) => {
    const done = await h.host.exec(cmd, args)
    return isLost() ? new Promise(() => {}) : done
  }
  return { ...h, art: windowed(createArt({ ...h.host, exec }, h.dir)) }
}

test('opened again after a close whose answers never came, it shows everything, and what came meanwhile is not asked for twice', async t => {
  const h = home(t, fine)
  let isLost = false
  const it = lost(h, () => isLost)
  await until(it, () => show(it, ALL.slice(0, 2)).every(Boolean))
  isLost = true
  show(it, ALL.slice(0, 12), 240)
  // Not before the last has ended: a file still being written has a name too, and is given up by a new window.
  await until(it, () => h.kept().length === 10 && h.wraps().length === 4 && !h.running())
  void it.art.close()
  await sleep(50)
  assert.equal(h.asked.length, 10)
  isLost = false
  await until(it, () => show(it, ALL.slice(0, 12)).every(Boolean))
  assert.equal(h.asked.length, 12)
  assert.equal(h.wraps().length, 12, 'and what was left behind is gone')
})

test('a window that takes over does not wait for what the one before it asked for', async t => {
  const h = home(t, fine)
  let isLost = false
  const it = lost(h, () => isLost)
  await until(it, () => show(it, ALL.slice(0, 12)).every(Boolean))
  // Its size changes twice, and both windows are gone before anything they started is answered.
  for (const size of [80, 96]) {
    isLost = true
    show(it, ALL.slice(0, 12), size)
    await beats(it, 3)
    isLost = false
    it.art.leave()
  }
  // The clock stands still: none of it is given up for its age.
  await until(it, () => show(it, ALL.slice(0, 12), 96).every(Boolean))
  assert.equal(h.asked.length, 12, 'and nothing is downloaded again')
})

test('a first look at the folder that only runs once the window is open again takes nothing from it', async t => {
  const h = home(t, fine)
  let go = () => {}
  let isFirst = true
  const exec: typeof h.host.exec = async (cmd, args) => {
    if (isFirst) {
      isFirst = false
      await new Promise<void>(resolve => (go = resolve))
    }
    return h.host.exec(cmd, args)
  }
  const it = { ...h, art: windowed(createArt({ ...h.host, exec }, h.dir)) }
  show(it, ['mew'])
  it.art.make()
  await it.art.close()
  h.host.time += 1000
  await until(it, () => show(it, ['mew'])[0])
  go()
  await beats(it)
  const [file] = show(it, ['mew'])
  assert.ok(file && fs.existsSync(`${h.dir}/${file}`), `${file} is not there`)
})

test('an answer that never comes keeps nothing waiting for longer than it could take', async t => {
  const h = home(t, fine)
  let isLost = true
  const it = lost(h, () => isLost)
  show(it, ALL.slice(0, 12))
  await beats(it)
  isLost = false
  h.host.time += 30_000
  await beats(it)
  isLost = true
  h.host.time += 30_000
  await until(it, () => h.kept().length >= 4)
  isLost = false
  for (let i = 0; i < 3; i++) {
    h.host.time += 30_000
    await beats(it, 30)
  }
  assert.ok(show(it, ALL.slice(0, 12)).every(Boolean))
})

test('a kept file that is broken or gone is downloaded again', async t => {
  const h = home(t, fine)
  fs.mkdirSync(`${h.dir}/${ART}`, { recursive: true })
  fs.writeFileSync(`${h.dir}/${ART}/151.png`, png().subarray(0, 50))
  fs.writeFileSync(`${h.dir}/${ART}/25.png.77.part`, 'left by a crash')
  show(h, ['mew'])
  await until(h, () => !h.kept().length)
  await beats(h)
  assert.equal(h.asked.length, 0)
  h.host.time += 60_000
  await until(h, () => show(h, ['mew'])[0])
  assert.deepEqual(h.kept(), ['151.png'])
})

// Files kept from before that say they are large, and take no room. The higher the day, the later used.
function keep({ dir }: Home, files: [n: number, bytes: number, day: number][]) {
  fs.mkdirSync(`${dir}/${ART}`, { recursive: true })
  for (const [n, bytes, day] of files) {
    const file = `${dir}/${ART}/${n}.png`
    fs.writeFileSync(file, bytes === 100 ? png() : '')
    fs.truncateSync(file, bytes)
    fs.utimesSync(file, day * 86_400, day * 86_400)
  }
}
test('over 100 MB those used longest ago go, never one on screen', async t => {
  const h = home(t, fine)
  keep(h, [
    [151, 100, 1],
    [1, 40e6, 3],
    [2, 40e6, 2],
    [3, 40e6, 4],
  ])
  show(h, ['mew'])
  await until(h, () => show(h, ['mew'])[0])
  await until(h, () => h.kept().length === 3)
  assert.deepEqual(h.kept(), ['1.png', '151.png', '3.png'])
})

test('what is on screen stays, though it is too much on its own', async t => {
  const h = home(t, fine)
  keep(h, [
    [1, 100 * 2 ** 20, 2],
    [2, 100, 1],
  ])
  const exec: typeof h.host.exec = async (cmd, args) =>
    args.some(arg => arg.endsWith('/1.png')) ? { code: 1, stdout: '' } : h.host.exec(cmd, args)
  const art = windowed(createArt({ ...h.host, exec }, h.dir))
  const it = { ...h, art }
  await until(it, () => show(it, ['bulbasaur', 'ivysaur', 'mew'])[2])
  await beats(it)
  assert.deepEqual(h.kept(), ['1.png', '151.png', '2.png'])
  show(it, ['mew'])
  art.draw()('mew', { size: 65 })
  await until(it, () => !h.kept().includes('1.png'))
})

test('the files for Herdr go before the downloads, which would have to come again', async t => {
  const h = home(t, () => ({ status: 200, body: png(300_000) }))
  keep(h, [[1, 100 * 2 ** 20 - 1_200_000, 1]])
  await until(h, () => show(h, ['mew'])[0])
  const [old] = h.wraps()
  await until(h, () => show(h, ['eevee'])[0])
  await until(h, () => !h.wraps().includes(old!))
  assert.deepEqual(h.kept(), ['1.png', '133.png', '151.png'])
  assert.equal(h.wraps().length, 1)
})

test('cleared, the downloads and the files for Herdr are gone, one still under way too, and others can come', async t => {
  let go = () => {}
  const h = home(t, url => (url === 'home/25.png' ? new Promise(resolve => (go = () => resolve(fine()))) : fine()))
  await until(h, () => show(h, ['mew', 'pikachu'])[0])
  await h.art.clear()
  assert.deepEqual([h.wraps(), h.kept()], [[], []])
  go()
  await until(h, () => h.commands.at(-1)!.includes('25.png') && !h.kept().length)
  show(h, ['mew'])
  await until(h, () => show(h, ['mew'])[0])
})

test('a listing that fails is made again, and hides nothing that was kept', async t => {
  const h = home(t, () => ({ status: 0 }))
  keep(h, [[151, 100, 1]])
  let fails = 1
  const exec: typeof h.host.exec = async (cmd, args) =>
    args[1]!.includes('ls -tn') && fails-- > 0 ? assert.fail('timed out') : h.host.exec(cmd, args)
  const it = { ...h, art: windowed(createArt({ ...h.host, exec }, h.dir)) }
  show(it, ['mew'])
  await beats(it)
  assert.deepEqual(h.asked, [])
  h.host.time += 5000
  await until(it, () => show(it, ['mew'])[0])
  assert.deepEqual(h.asked, [])
})

test('a size no longer shown goes once the picture has another', async t => {
  const h = home(t, fine)
  for (const size of [64, 70, 77]) await until(h, () => show(h, ['mew', 'eevee'], size).every(Boolean))
  h.art.draw()('mew', { size: 77 })
  const both = () => {
    const picture = h.art.draw()
    return [picture('mew', { size: 77 }), picture('mew', { size: 240 })].every(Boolean)
  }
  await until(h, both)
  await beats(h, 30)
  assert.equal(h.wraps().length, 3, 'two of Mew, one of Eevee')
})

test('where nothing can be kept, no site is asked, and it is tried again after a minute', async t => {
  const h = home(t, fine)
  fs.mkdirSync(h.host.dataDir, { recursive: true })
  fs.chmodSync(h.host.dataDir, 0o555)
  show(h, ALL.slice(0, 30))
  await beats(h, 60)
  assert.ok(!fs.existsSync(`${h.dir}/curled`))
  const { length } = h.commands
  await beats(h)
  assert.equal(h.commands.length, length)
  fs.chmodSync(h.host.dataDir, 0o755)
  h.host.time += 60_000
  await until(h, () => show(h, ALL.slice(0, 30)).every(Boolean))
})

test('a host whose commands fail stops nothing', async t => {
  const h = home(t, fine)
  const art = createArt({ ...h.host, exec: async () => assert.fail('timed out') }, h.dir)
  art.draw()('mew', { size: 64 })
  await beats({ ...h, art })
  assert.equal(art.draw()('mew', { size: 64 }), null)
  await art.clear()
})

const SPRITE = '\x1b[38;2;255;0;0m\x1b[48;2;0;0;255m▀\x1b[0m\x1b[38;2;0;255;0m▄\n\x1b[38;2;255;0;0m█\x1b[0m'
const sprites = 'https://gitlab.com/phoneybadger/pokemon-colorscripts/-/raw/main/colorscripts/small/'

test('a form with no large picture of its own is its strip picture, crisp, asked for once and kept', async t => {
  const h = home(t, () => ({ status: 200, body: Buffer.from(SPRITE) }))
  const lugia = (ink?: `#${string}`) => h.art.draw()('lugia', { size: 64, form: 'shadow', ...(ink ? { ink } : {}) })
  await until(h, () => lugia())
  assert.deepEqual(h.asked, [`${sprites}regular/lugia-shadow`])
  // Two pixels by four, each a whole number of the screen's.
  assert.equal(
    fs.readFileSync(`${h.dir}/${lugia()}`, 'utf8'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="-1 0 4 4" shape-rendering="crispEdges"><path fill="#ff0000" d="M0 0h1v1h-1zM0 2h1v1h-1zM0 3h1v1h-1z"/><path fill="#0000ff" d="M0 1h1v1h-1z"/><path fill="#00ff00" d="M1 1h1v1h-1z"/></svg>',
  )
  await until(h, () => lugia('#141217'))
  assert.match(fs.readFileSync(`${h.dir}/${lugia('#141217')}`, 'utf8'), /^<svg(?!.*#ff0000).*fill="#141217"/)
  await h.art.close()
  await until(h, () => lugia())
  await beats(h)
  assert.equal(fs.readFileSync(`${h.dir}/curled`, 'utf8').trim().split('\n').length, 1, 'the next window asks no site')
})

test('a strip picture that comes broken is not kept, and one that is nowhere leaves the mark', async t => {
  let status = 200
  const h = home(t, () => ({ status, body: Buffer.from('a login page') }))
  const lugia = () => h.art.draw()('lugia', { size: 64, form: 'shadow' })
  lugia()
  await beats(h)
  assert.equal(lugia(), null)
  assert.equal(h.asked.length, 1)
  assert.ok(!fs.existsSync(`${h.dir}/data/pokemon/claude-code-pokemon/sprites/regular/lugia-shadow`))
  status = 404
  h.host.time += 61_000
  await beats(h)
  assert.equal(lugia(), null)
  await beats(h)
  assert.equal(h.asked.length, 2)
})

test('a strip picture that breaks off after a whole line is not kept for good', async t => {
  // Curl exit 18: less came than the site said. What is here ends as a whole line of art does.
  let answer: Answer = { status: 200, body: Buffer.from(SPRITE.split('\n')[1]!), code: 18 }
  const h = home(t, () => answer)
  const lugia = () => h.art.draw()('lugia', { size: 64, form: 'shadow' })
  lugia()
  await beats(h)
  assert.equal(lugia(), null)
  assert.ok(!fs.existsSync(`${h.dir}/data/pokemon/claude-code-pokemon/sprites/regular/lugia-shadow`))
  answer = { status: 200, body: Buffer.from(SPRITE) }
  h.host.time += 61_000
  await until(h, () => lugia())
  assert.equal(h.asked.length, 2)
})
