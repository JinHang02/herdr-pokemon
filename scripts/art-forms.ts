// Writes src/herdr/art-forms.ts from the list of the files of PokeAPI/sprites at COMMIT, and PokeAPI's ids. Run it when
// SPECIES or ICONS change or a newer commit has pictures that are missing:
//   node --import ./tests/loader.mjs scripts/art-forms.ts
import fs from 'node:fs'
import { inflateSync } from 'node:zlib'

import { ICONS } from '../src/game/item-icons'
import { SPECIES } from '../src/game/species-data'
import type { Crop } from '../src/herdr/art'

const COMMIT = 'd7b009d97244ac1454f6ef44ed808ad5b9f8edab'
const TREES = `https://api.github.com/repos/PokeAPI/sprites/git/trees/${COMMIT}:sprites`
const SMALL = `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@${COMMIT}/sprites/items`
const IDS = 'https://pokeapi.co/api/v2/pokemon?limit=100000'
// Forms that PokeAPI has by another name.
const ALIAS: Record<string, string> = {
  'calyrex-ice-rider': 'calyrex-ice',
  'calyrex-shadow-rider': 'calyrex-shadow',
  'darmanitan-galar': 'darmanitan-galar-standard',
  'toxtricity-gmax': 'toxtricity-amped-gmax',
  'urshifu-gmax': 'urshifu-single-strike-gmax',
}

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return (await res.json()) as T
}

async function filesIn(folder: string) {
  const { tree, truncated } = await get<{ tree: { path: string }[]; truncated: boolean }>(
    `${TREES}/${folder}?recursive=1`,
  )
  if (truncated) throw new Error('GitHub cut the list of files short')
  return new Set(tree.map(({ path }) => path))
}
const files = await filesIn('pokemon/other')
const drawn = await filesIn('items/dream-world')
const { results } = await get<{ results: { name: string; url: string }[] }>(IDS)
const ids = new Map(results.map(({ name, url }) => [name, url.split('/').at(-2)!]))

// The name of a form's file, by its number or by PokeAPI's id.
function fileOf(species: string, number: number, form: string) {
  // The core of a Minior, and a noble Hisuian Pokémon, look like the form without that word.
  const plain = form.replace(/-(gen7|noble)$/, '')
  const name = `${species}-${plain}`
  const all = [`${number}-${plain}`, `${number}-${plain}-sweet`]
  for (const known of [name, ALIAS[name], `${name}-striped`, `${name}-breed`, `${name}-mask`])
    all.push((known && ids.get(known)) || '')
  return all.find(file => files.has(`home/${file}.png`) || files.has(`official-artwork/${file}.png`))
}

const forms = Object.entries(SPECIES).flatMap(([species, info], i) => {
  const own = Object.keys(info.forms).flatMap(form => {
    const file = fileOf(species, i + 1, form)
    return file ? [[form, file]] : []
  })
  return own.length ? [[species, Object.fromEntries(own)]] : []
})

// The alpha and the colour of each pixel of a PNG, row by row: of 8 bits a channel, or with a palette.
function pixelsOf(png: Buffer) {
  const [width, height, depth, type] = [png.readUInt32BE(16), png.readUInt32BE(20), png[24]!, png[25]!]
  if (!(type === 3 || (type === 6 && depth === 8)) || png[28]) throw new Error(`a PNG of type ${type}, depth ${depth}`)
  const chunks: Record<string, Buffer> = {}
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) {
    const name = png.toString('latin1', at + 4, at + 8)
    const data = png.subarray(at + 8, at + 8 + png.readUInt32BE(at))
    chunks[name] = Buffer.concat([chunks[name] ?? Buffer.alloc(0), data])
  }
  const bits = type === 6 ? 32 : depth
  const back = Math.ceil(bits / 8)
  const length = Math.ceil((width * bits) / 8)
  const raw = inflateSync(chunks.IDAT!)
  let above = Buffer.alloc(length)
  return Array.from({ length: height }, (_, y) => {
    const line = raw.subarray(y * (length + 1) + 1, (y + 1) * (length + 1))
    for (let i = 0; i < length; i++) {
      const [a, b, c] = [line[i - back] ?? 0, above[i]!, above[i - back] ?? 0]
      const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
      line[i]! += [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][raw[y * (length + 1)]!]!
    }
    above = line
    return Array.from({ length: width }, (_, x) => {
      if (type === 6) return { alpha: line[x * 4 + 3]!, colour: line.readUIntBE(x * 4, 3) }
      const i = (line[(x * bits) >> 3]! >> (8 - bits - ((x * bits) % 8))) & (2 ** bits - 1)
      return { alpha: chunks.tRNS?.[i] ?? 255, colour: chunks.PLTE!.readUIntBE(i * 3, 3) }
    })
  })
}

async function cropOf(id: string): Promise<Crop> {
  const res = await fetch(`${SMALL}/${id}.png`, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`)
  const rows = pixelsOf(Buffer.from(await res.arrayBuffer()))
  // A shadow's last trace is not seen.
  const seen = rows.flatMap((row, y) => row.flatMap(({ alpha }, x) => (alpha > 8 ? [[x, y] as const] : [])))
  const [xs, ys] = [seen.map(([x]) => x), seen.map(([, y]) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  const crop: Crop = { side: rows.length, box: [x, y, Math.max(...xs) + 1 - x, Math.max(...ys) + 1 - y] }
  // Without a soft edge it is drawn in pixels, and some are kept at twice their size.
  if (rows.flat().some(({ alpha }) => alpha > 0 && alpha < 255)) return crop
  const isDouble = rows.every((row, y) =>
    row.every((pixel, x) => {
      const first = rows[y & ~1]![x & ~1]!
      return first.alpha === pixel.alpha && (!pixel.alpha || first.colour === pixel.colour)
    }),
  )
  return { ...crop, pixel: isDouble ? 2 : 1 }
}

const items: Record<string, Crop | null> = {}
for (const id of Object.keys(ICONS)) items[id] = drawn.has(`${id}.png`) ? null : await cropOf(id)
const female = [...files].flatMap(path => /^home\/female\/(\d+)\.png$/.exec(path)?.[1] ?? [])
fs.writeFileSync(
  new URL('../src/herdr/art-forms.ts', import.meta.url),
  `// Generated by scripts/art-forms.ts: don't edit by hand.
import type { Crop } from './art'

export const COMMIT = '${COMMIT}'
// The name of each form's picture. A form that isn't here has none of its own.
export const FORMS: Record<string, Record<string, string>> = ${JSON.stringify(Object.fromEntries(forms))}
// The pictures that a female has one of her own beside.
export const FEMALE = new Set(${JSON.stringify(female.sort((a, b) => Number(a) - Number(b)))})
// The items; null for one with a smooth picture of some 90 pixels, and what to show of the small one of the others.
export const ITEMS: Record<string, Crop | null> = ${JSON.stringify(items)}
`,
)
