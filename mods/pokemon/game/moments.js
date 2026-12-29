// The pictures of the party's smaller moments: a Pidgey flying a push off with a letter, the boulder a long test or
// build is pushed as, the boxes carried after an install, the "?!" of a merge conflict, the Poké Ball buried at a
// stash, the campfire of a long turn and the "><" of an `rm -rf`. `scene.ts` places them.
import { CLEAR, mix } from './sprite.js'
                                      

const PALETTE                         = {
  // Pidgey: dark and light brown, its tan breast, eye and beak.
  d: 0x6b4423,
  b: 0xb07a45,
  t: 0xf2dcae,
  k: 0x1a1a1a,
  y: 0xe8a03c,
  // The letter: paper, its fold and a red seal.
  w: 0xfaf6ea,
  e: 0xb9b3a3,
  r: 0xd23c3c,
  // The boulder: highlight, stone and shadow.
  h: 0xc4c4c4,
  m: 0x8f8f8f,
  s: 0x5a5a5a,
  // A cardboard box: its sides, its edges and the tape.
  c: 0xc89a5a,
  C: 0x8f6534,
  T: 0xeedcae,
  // The confused bubble: white, a purple "?" and a red "!".
  o: 0xf4f4f4,
  q: 0x7a4fd6,
  x: 0xe0352b,
  // Dirt heaped over a buried stash.
  D: 0x7a5230,
  E: 0x5e3d22,
  // Campfire flames: orange and yellow over the red.
  O: 0xff8c1a,
  Y: 0xffd84a,
}

const art = (rows          )         => ({
  width: rows[0]?.length ?? 0,
  height: rows.length,
  pixels: [...rows.join('')].map(ch => PALETTE[ch] ?? CLEAR),
})

// Flying right, wings up then down; the same height, so the letter it carries hangs still.
export const PIDGEY                   = [
  art(['...dd......', '...dbd.....', '....dbd.bb.', 'dd.tbbbbkby', '.dttttbbb..', '...........']),
  art(['...........', '........bb.', 'dd..bbbbkby', '.dttdbbbb..', '..ttdbd....', '....dd.....']),
]
export const LETTER = art(['wwwww', 'ewwwe', 'wewew', 'wwrww'])
export const BOULDER = art(['..mmmmm..', '.mhhmmmm.', 'mhhmmmmms', 'mhmmmsmms', 'mmmmmmmms', '.mmsmmms.', '..sssss..'])
export const BOX = art(['CCCCC', 'ccTcc', 'ccTcc', 'CCCCC'])
// A Poké Ball buried at a `git stash`, and the heap of dirt left over it.
export const STASH_BALL = art(['.rrr.', 'kkokk', '.www.'])
export const MOUND = art(['.DDD.', 'DDEDD'])
// Crossed logs and three flickers of flame over them.
export const LOGS = art(['Cc...cC', '.cCCCc.'])
export const FLAMES           = [
  art(['..Y..', '.YOY.', '.OYOx', 'xOOOx']),
  art(['.Y...', '.OY..', 'xOYO.', 'xOOOx']),
  art(['...Y.', '..YO.', '.OYOx', 'xOOOx']),
]
// Eyes squeezed shut, "><", at an `rm -rf`.
export const SQUINT = art(['.ooooo.', 'okoooko', 'ookokoo', 'okoooko', '.ooooo.'])
export const CONFUSED = art(['.ooooo.', 'oqqqoxo', 'oooqoxo', 'ooqqoxo', 'ooooooo', 'ooqooxo', '.ooooo.'])

// Twice the size, each pixel doubled: the boulder a tall Pokémon pushes.
const double = (img        )         => ({
  width: img.width * 2,
  height: img.height * 2,
  pixels: Array.from({ length: img.width * img.height * 4 }, (_, i) => {
    const [x, y] = [i % (img.width * 2), Math.floor(i / (img.width * 2))]
    return img.pixels[(y >> 1) * img.width + (x >> 1)] ?? CLEAR
  }),
})
export const BIG_BOULDER = double(BOULDER)

// ── A fight ──

export const TYPE_COLOURS                               = {
  fire: '#ff8b3d',
  water: '#5fb0ff',
  grass: '#6fcb5c',
  electric: '#ffcf2e',
  normal: '#c3c5cc',
  fighting: '#f0705f',
  flying: '#a9bef5',
  poison: '#cb8de6',
  ground: '#e0a065',
  rock: '#cdbd86',
  bug: '#b4d13c',
  ghost: '#a594e0',
  steel: '#9cc3d1',
  psychic: '#ff8aae',
  ice: '#7fdddd',
  dragon: '#8d95f7',
  dark: '#9a8fb0',
  fairy: '#f7a3dc',
}
// `#` its colour, `+` a lighter one, `o` white.
const SHAPES                           = {
  fire: ['..#..', '.##..', '.#+#.', '#+o+#', '#+oo#', '.###.'],
  electric: ['...##', '..##.', '.####', '..##.', '.##..', '.#...'],
  flying: ['.###.', '#+..#', '+o...', '#+..#', '.###.'],
  ghost: ['.###.', '##+##', '#+o+#', '##+##', '.###.'],
  psychic: ['.###.', '#...#', '#.o.#', '#...#', '.###.'],
  normal: ['..#..', '..+..', '#+o+#', '..+..', '..#..'],
  small: ['#...#', '.+.+.', '..o..', '.+.+.', '#...#'],
  big: [
    '#...#...#',
    '.#..+..#.',
    '..+.o.+..',
    '...ooo...',
    '#+ooooo+#',
    '...ooo...',
    '..+.o.+..',
    '.#..+..#.',
    '#...#...#',
  ],
  dizzy: ['.#.......', '#o#...#..', '.#...#o#.', '......#..'],
  dizzy2: ['......#..', '.#...#o#.', '#o#...#..', '.#.......'],
  rest: ['....####', '......#.', '.....#..', '###.####', '..#.....', '.#......', '###.....'],
}
const shapes = new Map                ()
/** A type's colour as the scene paints; Struggle's, which has none, is grey. */
export const typeInk = (type               ) =>
  parseInt((TYPE_COLOURS[type ?? ''] ?? TYPE_COLOURS.normal ).slice(1), 16)
/** The same picture each time it is asked for. A type without a shape of its own has a spark. */
export function shapeOf(name        , ink        )         {
  const key = `${name} ${ink}`
  const known = shapes.get(key)
  if (known) return known
  const inks                         = { '#': ink, '+': mix(ink, 0xffffff, 0.5), o: 0xffffff }
  const rows = SHAPES[name] ?? SHAPES.normal 
  const img = { width: rows[0] .length, height: rows.length, pixels: [...rows.join('')].map(c => inks[c] ?? CLEAR) }
  shapes.set(key, img)
  return img
}
