// What the five windows look like, as numbers and colours alone: light and dark, the types' colours, sizes and text.
                                     

import { TYPE_COLOURS } from './game/moments.js'

                                                                
/** As the game names them: `fire`. One it doesn't know is grey. */
                                
/** A coloured field: a species' types, a region or a window's own colour. */
                     
              
                                       
             
                                                       
             
                                            
            
 
/** Something to press: at rest, pointed at, pressed. */
                                                                          
                       
                 
            
              
               
             
                                                   
             
                                                                           
             
                                                                       
            
             
           
                                                    
             
                                                                                                            
                   
              
              
                              
 

const INK = '#17131a'
const WHITE = '#ffffff'
/** Of a medal, and of the rarest there is, a shiny one: in light and dark alike. */
export const GOLD = { fill: '#ffd75e', ink: INK }         

/** Remembers its answers, for what the window asks again at every drawing. Only for a few different ones. */
const kept =                         (make                    ) => {
  const known = new Map           ()
  return (...asked   )    => {
    const key = asked.join('|')
    if (!known.has(key)) known.set(key, make(...asked))
    return known.get(key) 
  }
}
const channels = (c       ) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
/** `share` of the second colour in the first. */
export const mix = kept((a       , b       , share        )        => {
  const to = channels(b)
  return `#${channels(a)
    .map((v, i) =>
      Math.round(v + (to[i]  - v) * share)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
})
const luminance = (c       ) => {
  const [r, g, b] = channels(c).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r  + 0.7152 * g  + 0.0722 * b 
}
/** As WCAG counts it: 1 to 21. */
export const contrast = (a       , b       ) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light  + 0.05) / (dark  + 0.05)
}
export const isLight = (c       ) => luminance(c) > 0.18
const inkOn = (c       )        => (contrast(c, INK) > contrast(c, WHITE) ? INK : WHITE)

const fillOf = (fill       , ink        = WHITE)       => ({
  fill,
  hover: mix(fill, '#000000', 0.13),
  press: mix(fill, '#000000', 0.22),
  ink,
})
const LIGHT          = {
  isDark: false,
  ink: INK,
  muted: '#5b5663',
  ground: '#efeef2',
  card: WHITE,
  line: '#d2cfd9',
  edge: '#85808f',
  off: '#e6e4eb',
  good: '#0b6b3a',
  bad: fillOf('#a31a17'),
  seen: '#c95761',
  silhouette: '#86848a',
  shade: '#6f6a7a',
  scrim: '#0a080c9e',
  family: {
    party: fillOf('#f7b71d', INK),
    dex: fillOf('#cf2429'),
    box: fillOf('#f7b71d', INK),
    mart: fillOf('#1e5fd8'),
    region: fillOf('#0a7787'),
  },
}
const DARK          = {
  isDark: true,
  ink: '#f6f4f8',
  muted: '#b9b4c3',
  ground: '#17151b',
  card: '#26232c',
  line: '#47424f',
  edge: '#7c7588',
  off: '#35313c',
  good: '#7fdda6',
  bad: fillOf('#ff9c93', '#26232c'),
  seen: '#c8626b',
  silhouette: '#6f6a7a',
  shade: '#6f6a7a',
  scrim: '#0a080c9e',
  family: {
    party: fillOf('#e9aa14', INK),
    dex: fillOf('#b01f25'),
    box: fillOf('#e9aa14', INK),
    mart: fillOf('#1c4fb4'),
    region: fillOf('#0b5e6c'),
  },
}
/** `background`: Herdr's theme's, whatever the theme is called. */
export const paletteFor = (background       ) => (isLight(background) ? LIGHT : DARK)

// Of each type its field in the dark; in light it is the game's own colour of it.
const DARK_TYPES                             = {
  fire: '#a63a12',
  water: '#1b5fa8',
  grass: '#2f7335',
  electric: '#7d5c00',
  normal: '#5f6068',
  fighting: '#9c2f3d',
  flying: '#4a62a8',
  poison: '#7a3a96',
  ground: '#8c5526',
  rock: '#6a5d3e',
  bug: '#556c15',
  ghost: '#55458c',
  steel: '#406374',
  psychic: '#a92f5c',
  ice: '#1c6a75',
  dragon: '#3f47b8',
  dark: '#453e55',
  fairy: '#9a3d7a',
}
const GREY                 = ['#c9c6d0', '#3a3642']
const paint = (first       , second                   , isDark         , ink       )        => ({
  field: first,
  // In light pale enough for a body of the field's own colour to stand out.
  disc: isDark ? mix(second ?? first, INK, 0.4) : mix(second ?? first, WHITE, second ? 0.55 : 0.68),
  tint: isDark ? mix(first, DARK.card, 0.35) : mix(first, WHITE, 0.6),
  ink,
})
/** Of one or two types; of none, the grey of what isn't seen yet. */
export function paintOf(types                        , isDark         )        {
  const side = isDark ? 1 : 0
  const [first, second] = types.map(type => (isDark ? DARK_TYPES : TYPE_COLOURS)[type] ?? GREY[side])
  return paint(first ?? GREY[side], second, isDark, isDark ? WHITE : INK)
}
/** Of a colour from the game, such as a region's: darkened until text can be read on it. */
export function paintFrom(colour       )        {
  let field = colour
  while (contrast(field, inkOn(field)) < 4.6) field = mix(field, '#241a30', 0.04)
  const ink = inkOn(field)
  // Away from the ink, whatever the theme is.
  const away = ink === INK ? WHITE : INK
  return { field, disc: mix(field, away, 0.32), tint: mix(field, away, 0.5), ink }
}

/** Of a window, in points: it is a share of the app's window, so nothing in it has a fixed place. */
export function sizesFor(width        , height        ) {
  const isSmall = width <= 800
  const isShort = height <= (isSmall ? 450 : 665)
  const rail = isSmall ? 70 : 84
  // In the narrowest windows it gives way to the list, as far as its own parts let it.
  const side = isSmall ? Math.max(276, Math.min(286, width - rail - 200)) : 420
  const list = Math.max(0, width - rail - side)
  return {
    width,
    height,
    isSmall,
    isShort,
    rail,
    /** The coloured half, on the right; of the Region window it is a card of its own. */
    side,
    sideCard: isSmall ? 266 : 368,
    /** The half with the list. */
    list,
    /** A row of the list's half has no room for two things in words. */
    isNarrow: list < (isSmall ? 252 : 310),
    /** Round the list and the header. */
    pad: isSmall ? 12 : 20,
    gap: isSmall ? 6 : 8,
    // On a card of less than 82 points Crabominable can't be read.
    columns: Math.min(
      isSmall ? 3 : Math.max(4, Math.floor((list - 40) / 150)),
      Math.max(1, Math.floor((list - (isSmall ? 18 : 32)) / (isSmall ? 88 : 90))),
    ),
    /** A row of cards with its gap. */
    cardRow: isSmall ? 104 : 124,
    /** The picture on a card. */
    picture: isSmall ? 58 : 76,
    text: isSmall
      ? { note: 12, label: 12, body: 13, strong: 14, heading: 15, count: 15, number: 21, name: 29, title: 22 }
      : { note: 12, label: 13, body: 14, strong: 15, heading: 16, count: 16, number: 32, name: 46, title: 28 },
  }
}
                                               

// How wide a bold letter of the system's font is, in its own height: native text can't be measured before it is drawn.
const WIDTHS                     = [
  [/[ijlI.,:;'’|!]/, 0.31],
  [/[ \u00a0frt()-]/, 0.4],
  [/[mwMW♀♂]/, 0.93],
  [/[A-Z0-9]/, 0.7],
]
export const widthOf = kept((text        ) =>
  [...text.normalize('NFC')].reduce((sum, c) => sum + (WIDTHS.find(([of]) => of.test(c))?.[1] ?? 0.61), 0),
)
/** The size, from `most` down to `least`, at which a bold line fits `room` points. */
export const fitText = (text        , room        , most        , least        ) =>
  Math.max(least, Math.min(most, Math.floor(room / Math.max(widthOf(text), 0.1))))
/**
 * A name in whole: on one line from `most` points down to `least`, else on more, from `many` points down, broken at a
 * space or after a hyphen. What is too wide even so is a nickname.
 */
export function nameFit(text        , room        , most        , least        , many = most) {
  const isIn = (line        , size        ) => widthOf(line) * size <= room
  const fold = (size        ) =>
    text.split(/ |(?<=-)/).reduce          ((lines, word) => {
      const last = lines.at(-1)
      const longer = last === undefined ? word : last + (last.endsWith('-') ? '' : ' ') + word
      return isIn(longer, size) ? [...lines.slice(0, -1), longer] : [...lines, word]
    }, [])
  if (isIn(text, least)) return { size: fitText(text, room, most, least), lines: [text] }
  for (const [count, high, low] of [
    [2, many, least],
    [2, many, 9],
    [3, 10, 9],
    [4, 10, 9],
  ]         )
    for (let size = high; size >= low; size--) {
      const lines = fold(size)
      if (lines.length <= count && lines.every(line => isIn(line, size))) return { size, lines }
    }
  return { size: least, lines: fold(least) }
}
