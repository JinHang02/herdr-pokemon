// The strip's pictures, as SVG files for Herdr to show: a scene made of blocks alone costs too much to draw.
import type { Pixels } from '../game/sprite'
import { steady } from './host'
import type { Io } from './host'
import { BLOCKS, colourOf, runsOf, sideOf } from './strip'

// Under mods/, where alone Herdr lets go of a picture when its file is deleted, and beside the mod's own folder, where
// a file saved would start the mod again. A hidden folder will not do: Herdr doesn't see its files change.
export const FOLDER = 'mods/pokemon-pictures'
// When a folder changes, Herdr drops every picture it holds from it and shows nothing until it has loaded them again. On
// Windows each new file changes its folder: in one folder for all, the whole strip was gone for a frame. So many there
// are for the strip, and as many for the windows, all made at the start, as a new folder changes the one it is in.
const FOLDERS = 128
/**
 * The folder for a new file: an empty one, else the one that was longest out of sight.
 * @param held each file there is, by its path from FOLDER, and when it was last drawn.
 * @param nth another number for each file, so that several made at once don't meet.
 */
export function folderFor(kind: 'strip' | 'art', held: Iterable<readonly [string, number]>, nth: number): string {
  const usedAt = new Map<string, number>()
  for (const [file, at] of held) {
    const folder = file.slice(0, file.indexOf('/'))
    usedAt.set(folder, Math.max(usedAt.get(folder) ?? 0, at))
  }
  let best = ''
  for (let i = 0; i < FOLDERS; i++) {
    const folder = `${kind}-${(nth + i) % FOLDERS}`
    if (!usedAt.has(folder)) return folder
    if (!best || usedAt.get(folder)! < usedAt.get(best)!) best = folder
  }
  return best
}
// Empties them all and makes those that are missing, in as few programs as can be: Windows is slow to start one.
const START = `mkdir -p "$1" && cd "$1" || exit
rm -f *.svg */*.svg
i=0
set --
while [ $i -lt ${FOLDERS} ]; do
  [ -d "strip-$i" ] && [ -d "art-$i" ] || set -- "$@" "strip-$i" "art-$i"
  i=$((i + 1))
done
[ $# = 0 ] || mkdir -p "$@"`
// The most memory they may take, in bytes. shortcut: rain and snow need more on a window of 5120 points or wider at a
// zoom of 300%: their pictures are then made anew without end, and some of them come and go. Raise it should anyone work
// at that size.
const MOST = 128 * 2 ** 20
// A pixel's four bytes, on a screen of two pixels a point each way.
const BYTES = 16
// Drawn this often, it is worth a picture.
const DRAWS = 10
// Herdr doesn't say when it has loaded one, and shows nothing until then: 1.2 s at most on a Mac with twice as much to
// do as it has cores.
const LOAD_MS = 2000
// After a write that failed, for want of room perhaps.
const RETRY_MS = 60_000
// A landscape in blocks that takes this long is felt, and may be stopped the next time.
const LONG_MS = 20
// So long an old landscape stands for a new one: by then its picture has failed.
const STANDS_MS = 8000
// After a render that Herdr stopped: about as long as a sky lasts.
const SLOW_MS = 60 * 60_000

export type Pictures = {
  /** How a picture is shown, or null while it has to be drawn. `scale`: points a pixel, or its edges would blur. */
  of(img: Pixels, scale: number, tint?: number): { path: string; isLoaded: boolean } | null
  /** Whether Herdr stopped a render not long ago, so that the next must be a simpler one. */
  isSlow(): boolean
  /**
   * The picture of the landscape before `img`, which stands where drawing is slow until the one of `img` has loaded; null
   * for none. To be called for every render.
   */
  before(img: Pixels, scale: number): string | null
  /** Whether an old landscape stands: it must be drawn on until the new one shows, though nothing else changes. */
  isBehind(): boolean
  /** Whether the last render had all it asked for as pictures; if not, it is to be drawn again with the next change. */
  isWhole(): boolean
  /** Says that Herdr stopped a drawing: the landscape is drawn simpler for a while. */
  stopped(): void
  /** Says that a render begins, if it asks for no picture. */
  begin(): void
  /** Says that a render drew what it asked for: only then does Herdr begin to load it. */
  shown(): void
  /** Makes the next picture asked for. Never in a render: Herdr stops one that takes too long. */
  make(): void
  /** Deletes them all with their folder. What is drawn after it makes new ones. */
  clear(): Promise<void>
}
type File = { path: string; bytes: number; isWritten: boolean; isGone: boolean; shownAt: number; usedAt: number }

/** A picture's pixels as one path for each colour. */
export function pathsOf(img: Pixels, colourFor: (c: number) => string) {
  const shapes = new Map<string, string>()
  for (const [x, y, w, c] of runsOf(img)) {
    const colour = colourFor(c)
    shapes.set(colour, `${shapes.get(colour) ?? ''}M${x} ${y}h${w}v1h-${w}z`)
  }
  return [...shapes].map(([colour, d]) => `<path fill="${colour}" d="${d}"/>`).join('')
}

export function svgOf(img: Pixels, scale: number, tint?: number) {
  const [width, height] = [sideOf(img.width), sideOf(img.height)]
  const paths = pathsOf(img, c => colourOf(c, tint))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${paths}</svg>`
}

/** Keeps the pictures in a folder of their own, emptied first, and deletes those drawn longest ago when they are too many. */
export function createPictures(
  { exec, writeTextFile, appHome }: Pick<Io, 'exec'> & Pick<typeof import('herdr'), 'writeTextFile' | 'appHome'>,
  clock = () => Date.now(),
): Pictures {
  const now = steady(clock)
  const files = new Map<string, File>()
  const seen = new WeakMap<Pixels, { key: string; draws: number; file?: File }>()
  // No name is used twice, or Herdr could still show what it was.
  const born = now().toString(36)
  const wanted: (() => void)[] = []
  let fresh: File[] = []
  let isDrawing = false
  let isWhole = true
  let since = 0
  let isLong = false
  type Land = { img: Pixels; scale: number }
  let land: (Land & { at: number }) | null = null
  let old: Land | null = null
  const hasLoaded = (file?: File) => Boolean(file?.shownAt) && Math.abs(now() - file!.shownAt) >= LOAD_MS
  let [count, uses, retryAt, slowUntil] = [0, 0, 0, 0]
  // A file that can't be removed costs its memory, no more.
  const remove = (script: string, ...args: string[]) =>
    exec('sh', ['-c', script, 'sh', ...args], { timeout: 5000 }).catch(() => {})
  // shortcut: a second Herdr on this home, or a person, that empties the folder blanks what this one shows until the next
  // sky or pose. Look whether the files are there should two ever share a home.
  const emptied = remove(START, `${appHome()}/${FOLDER}`)

  const drop = (svg: string, file: File) => {
    files.delete(svg)
    file.isGone = true
  }

  function fileOf(svg: string, bytes: number): File {
    const known = files.get(svg)
    if (known) return known
    const held = [...files.values()].map(f => [f.path.slice(FOLDER.length + 1), f.usedAt] as const)
    const file: File = {
      path: `${FOLDER}/${folderFor('strip', held, count)}/${born}-${count++}.svg`,
      bytes,
      isWritten: false,
      isGone: false,
      shownAt: 0,
      usedAt: uses,
    }
    files.set(svg, file)
    const old: string[] = []
    let sum = [...files.values()].reduce((n, f) => n + f.bytes, 0)
    for (const [key, f] of [...files].sort(([, a], [, b]) => a.usedAt - b.usedAt)) {
      if (sum <= MOST) break
      sum -= f.bytes
      drop(key, f)
      old.push(`${appHome()}/${f.path}`)
    }
    const room = old.length ? remove('rm -f "$@"', ...old) : emptied
    room
      .then(() => (file.isGone ? null : writeTextFile(`${appHome()}/${file.path}`, svg, null)))
      .then(
        () => (file.isWritten = true),
        err => {
          if (!retryAt) console.error(`Pokémon: drawn without new pictures: ${err}`)
          retryAt = now() + RETRY_MS
          drop(svg, file)
        },
      )
    return file
  }

  const pictures: Pictures = {
    isSlow: () => now() < slowUntil,
    before(img, scale) {
      if (img !== land?.img || scale !== land.scale) {
        if (hasLoaded(land ? seen.get(land.img)?.file : undefined)) old = land
        land = { img, scale, at: now() }
        // Decided once, or one drawn in blocks would give way to the old one.
        if (!isLong || old?.scale !== scale || old.img.width !== img.width || old.img.height !== img.height) old = null
      }
      if (hasLoaded(seen.get(img)?.file) || Math.abs(now() - land.at) >= STANDS_MS) old = null
      const file = old && pictures.of(old.img, scale)
      return file?.isLoaded ? file.path : (old = null)
    },
    isBehind: () => old !== null,
    isWhole: () => isWhole,
    stopped: () => void (slowUntil = now() + SLOW_MS),
    begin() {
      if (!isDrawing) [since, isWhole] = [now(), true]
      isDrawing = true
    },
    of(img, scale, tint) {
      pictures.begin()
      if (runsOf(img).length < BLOCKS) return null
      const key = `${scale} ${tint}`
      let it = seen.get(img)
      if (it?.key !== key || it.file?.isGone) seen.set(img, (it = { key, draws: 0 }))
      const mine = it
      if (!mine.file && now() >= retryAt && ++mine.draws === DRAWS)
        wanted.push(() => {
          // Herdr can stop this too: then it is asked for again.
          mine.draws = 0
          const svg = svgOf(img, scale, tint)
          mine.file = fileOf(svg, sideOf(img.width) * sideOf(img.height) * scale ** 2 * BYTES)
        })
      const { file } = mine
      isWhole &&= hasLoaded(file)
      if (!file?.isWritten) return null
      file.usedAt = ++uses
      if (!file.shownAt) fresh.push(file)
      return { path: file.path, isLoaded: hasLoaded(file) }
    },
    shown() {
      for (const file of fresh) file.shownAt ||= now()
      fresh = []
      if (isDrawing && now() - since >= LONG_MS) isLong = true
      isDrawing = false
    },
    make() {
      // Stopped though drawn simpler, so the blocks alone are too many: shown unloaded, a hole for a moment, they are none.
      if (isDrawing && now() < slowUntil) for (const file of fresh) file.shownAt ||= now() - LOAD_MS
      if (isDrawing) pictures.stopped()
      isDrawing = false
      // Those a stopped render asked for.
      fresh = []
      wanted.shift()?.()
    },
    async clear() {
      for (const [svg, file] of files) drop(svg, file)
      await remove('rm -f "$1"/*/*.svg; rmdir "$1"/* "$1"', `${appHome()}/${FOLDER}`)
    },
  }
  return pictures
}
